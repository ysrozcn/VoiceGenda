// Expo SDK 54'te NitroModules kullanılıyor
import * as RNIapModule from 'react-native-iap';
import { Platform } from 'react-native';

// Expo SDK 54'te NitroModules ile default export olmayabilir
const RNIap: any = (RNIapModule as any).default || RNIapModule;

// Subscription Product ID'leri
// Bu ID'ler App Store Connect ve Google Play Console'da oluşturulacak
export const SUBSCRIPTION_IDS = {
  ios: [
    'com.voicebook.app.premium.monthly',
    'com.voicebook.app.premium.yearly',
  ],
  android: [
    'com.voicebook.app.premium.monthly',
    'com.voicebook.app.premium.yearly',
  ],
};

export const STUDY_BUDDY_SUBSCRIPTION_IDS = {
  ios: [
    'com.voicebook.app.premium.studybudyMonthly',
    'com.voicebook.app.premium.studybudyYearly',
  ],
  android: [
    'com.voicebook.app.premium.studybudyMonthly',
    'com.voicebook.app.premium.studybudyYearly',
  ],
};

/** iOS `SubscriptionStoreView(productIDs:)`: StudyBuddy planları üstte, ardından Premium (Apple dizilimi bu sırayı korur). */
export const IOS_SUBSCRIPTION_STORE_PRODUCT_IDS_ORDERED: string[] = [
  ...STUDY_BUDDY_SUBSCRIPTION_IDS.ios,
  ...SUBSCRIPTION_IDS.ios,
];

/** Tüm platformlardaki abonelik SKU'ları (listener'da doğrulama için) */
const ALL_SUBSCRIPTION_PRODUCT_IDS = new Set<string>([
  ...SUBSCRIPTION_IDS.ios,
  ...SUBSCRIPTION_IDS.android,
  ...STUDY_BUDDY_SUBSCRIPTION_IDS.ios,
  ...STUDY_BUDDY_SUBSCRIPTION_IDS.android,
]);

/** initConnection sonrası eski pending işlemleri "yeni satın alma" sanmamak için üst sınır */
const RECENT_PURCHASE_MAX_AGE_MS = 30 * 60 * 1000;

export interface SubscriptionProduct {
  productId: string;
  title: string;
  description: string;
  price: string;
  currency: string;
  localizedPrice: string;
  subscriptionPeriodUnitIOS?: string;
  freeTrialPeriod?: string;
}

export interface PurchaseResult {
  transactionReceipt: string;
  productId: string;
  transactionId: string;
  purchaseDate: number;
  /** StoreKit 2 — abonelik döneminin bitişi (ms). Yenilemede güncellenir. */
  expirationDateMs?: number;
  /**
   * true: yalnızca Firestore güncelle (otomatik yenileme / gecikmeli senkron). Başarı popup'ı gösterme.
   */
  silent?: boolean;
  /** App Store Server API / yenileme zinciri için */
  originalTransactionId?: string;
  /** iOS: Sandbox mu (sunucu ortamı seçimi) */
  environmentIOS?: string | null;
}

class IAPService {
  private purchaseUpdateSubscription: any = null;
  private purchaseErrorSubscription: any = null;
  private isInitialized: boolean = false;
  private _isPurchasing: boolean = false;
  private _processedPurchaseKeys: Set<string> = new Set();

  private normalizePurchaseProductId(purchase: any): string {
    const raw =
      purchase?.productId ??
      purchase?.productIdentifier ??
      purchase?.id ??
      '';
    return String(raw).trim();
  }

  private isKnownSubscriptionProductId(productId: string): boolean {
    return Boolean(productId) && ALL_SUBSCRIPTION_PRODUCT_IDS.has(productId);
  }

  /**
   * Güncel işlem zamanı — listener'da "yakın zamanda satın alındı" için.
   * ÖNEMLİ: originalTransactionDateIOS aboneliğin ilk tarihidir; yenileme / yeniden satın almada
   * eski kalır ve yanlışlıkla "eski işlem" sanılıp Firestore atlanırdı. Bu yüzden önce transactionDate.
   */
  private getRecencyReferenceTimeMs(purchase: any): number {
    const d = purchase?.transactionDate ?? purchase?.purchaseDate;
    if (d != null) {
      if (typeof d === 'number') return d < 1e12 ? d * 1000 : d;
      const t = new Date(d).getTime();
      if (Number.isFinite(t)) return t;
    }
    const o = purchase?.originalTransactionDateIOS;
    if (typeof o === 'number' && o > 0) {
      return o < 1e12 ? o * 1000 : o;
    }
    return Date.now();
  }

  /** onPurchaseSuccess / UI için anlamlı satın alma zamanı */
  private getPurchaseTransactionTimeMs(purchase: any): number {
    return this.getRecencyReferenceTimeMs(purchase);
  }

  private isTransactionRecentEnoughForNotify(purchase: any): boolean {
    const tx = this.getRecencyReferenceTimeMs(purchase);
    const age = Date.now() - tx;
    return age >= -120_000 && age <= RECENT_PURCHASE_MAX_AGE_MS;
  }

  /** iOS: Apple hâlâ geçerli abonelik bildiriyor (yenileme dahil) — Firestore süresi uzatılmalı */
  private hasActiveSubscriptionExpiration(purchase: any): boolean {
    const exp = purchase?.expirationDateIOS;
    if (typeof exp !== 'number' || exp <= 0) return false;
    const expMs = exp < 1e12 ? exp * 1000 : exp;
    return expMs > Date.now() - 120_000;
  }

  private getExpirationDateMsFromPurchase(purchase: any): number | undefined {
    const exp = purchase?.expirationDateIOS;
    if (typeof exp !== 'number' || exp <= 0) return undefined;
    return exp < 1e12 ? exp * 1000 : exp;
  }

  /**
   * IAP servisini başlat
   */
  async initialize(): Promise<boolean> {
    try {
      if (this.isInitialized) {
        return true;
      }

      // Modülün yüklü olup olmadığını kontrol et
      if (!RNIap || typeof RNIap.initConnection !== 'function') {
        console.error('❌ react-native-iap modülü düzgün yüklenmemiş!');
        console.error('RNIap:', RNIap);
        console.error('Kontrol edilmesi gerekenler:');
        console.error('1. Pod install yapıldı mı? (cd ios && pod install)');
        console.error('2. Uygulama yeniden build edildi mi?');
        console.error('3. react-native-iap paketi yüklü mü? (pnpm list react-native-iap)');
        throw new Error('react-native-iap modülü yüklenemedi. Pod install yapıp uygulamayı yeniden build edin.');
      }

      // Bağlantıyı başlat
      console.log('[IAP] initConnection başlatılıyor...');
      await RNIap.initConnection();
      console.log('[IAP] initConnection tamamlandı');
      
      // Purchase güncellemelerini dinle
      this.setupPurchaseListeners();
      
      this.isInitialized = true;
      console.log('[IAP] Servis başarıyla başlatıldı');
      return true;
    } catch (error: any) {
      console.error('IAP başlatma hatası:', error);
      throw new Error(`IAP başlatılamadı: ${error.message}`);
    }
  }

  /**
   * Purchase güncellemelerini dinle
   */
  private setupPurchaseListeners() {
    this.purchaseUpdateSubscription = RNIap.purchaseUpdatedListener(
      async (purchase: any) => {
        try {
          await this.finishTransaction(purchase);

          const productId = this.normalizePurchaseProductId(purchase);
          if (!productId || !this.isKnownSubscriptionProductId(productId)) {
            this._isPurchasing = false;
            return;
          }

          const tid = String(purchase.transactionId ?? purchase.id ?? '').trim();
          const txKey = tid ? `${tid}:${productId}` : '';
          if (txKey && this._processedPurchaseKeys.has(txKey)) {
            this._isPurchasing = false;
            return;
          }
          if (txKey) {
            this._processedPurchaseKeys.add(txKey);
          }

          // Kullanıcı akışı: requestPurchase veya yakın zamandaki işlem → alert göster.
          // expirationDateIOS: Apple aktif abonelik (ilk satın alma gecikmesi + otomatik yenileme) → Firestore mutlaka güncelle.
          const userInitiatedPurchase =
            this._isPurchasing || this.isTransactionRecentEnoughForNotify(purchase);
          const shouldSyncFirestore =
            userInitiatedPurchase || this.hasActiveSubscriptionExpiration(purchase);

          if (shouldSyncFirestore && this.onPurchaseSuccess) {
            this._isPurchasing = false;
            const expirationDateMs = this.getExpirationDateMsFromPurchase(purchase);
            const originalTransactionId = String(
              purchase.originalTransactionIdentifierIOS ??
                purchase.originalTransactionId ??
                ''
            ).trim();
            this.onPurchaseSuccess({
              transactionReceipt: purchase.transactionReceipt || '',
              productId,
              transactionId: String(purchase.transactionId ?? purchase.id ?? ''),
              purchaseDate: this.getPurchaseTransactionTimeMs(purchase),
              ...(expirationDateMs != null ? { expirationDateMs } : {}),
              silent: !userInitiatedPurchase,
              ...(originalTransactionId
                ? { originalTransactionId }
                : {}),
              environmentIOS: purchase.environmentIOS ?? null,
            });
          } else {
            this._isPurchasing = false;
          }
        } catch (error) {
          console.error('Purchase işleme hatası:', error);
          this._isPurchasing = false;
          if (this.onPurchaseError) {
            this.onPurchaseError(error as Error);
          }
        }
      }
    );

    // Purchase hatalarını dinle
    this.purchaseErrorSubscription = RNIap.purchaseErrorListener(
      (error: any) => {
        const isCancelled = error?.code === 'user-cancelled' || error?.message?.includes('cancelled');
        if (!isCancelled) console.error('Purchase hatası:', error);
        // "already-owned" = Cihazda eski Sandbox satın alımı var, hesap bazlı kontrol gerekli
        if (error?.code === 'already-owned' || error?.message?.includes('already owned')) {
          if (this.onPurchaseAlreadyOwned) {
            this.onPurchaseAlreadyOwned();
            return;
          }
        }
        // "user-cancelled" = Kullanıcı iptal etti, hata gösterme
        if (error?.code === 'user-cancelled' || error?.message?.includes('cancelled')) {
          if (this.onPurchaseCancelled) {
            this.onPurchaseCancelled();
            return;
          }
        }
        if (this.onPurchaseError) {
          this.onPurchaseError(new Error(error.message || 'Bilinmeyen hata'));
        }
      }
    );
  }

  /**
   * Mevcut subscription ürünlerini getir
   */
  async getAvailableSubscriptions(): Promise<SubscriptionProduct[]> {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      const productIds = Platform.OS === 'ios' 
        ? SUBSCRIPTION_IDS.ios 
        : SUBSCRIPTION_IDS.android;

      console.log('[IAP] getAvailableSubscriptions başladı');
      console.log('[IAP] Product ID\'ler:', JSON.stringify(productIds));
      console.log('[IAP] Platform:', Platform.OS);

      // Expo SDK 54'te NitroModules ile fetchProducts kullanılmalı (getSubscriptions yok)
      if (!RNIap || typeof RNIap.fetchProducts !== 'function') {
        console.error('❌ RNIap.fetchProducts fonksiyonu bulunamadı!');
        console.error('RNIap objesi:', RNIap);
        console.error('RNIap tipi:', typeof RNIap);
        console.error('Mevcut fonksiyonlar:', Object.keys(RNIap || {}));
        throw new Error('react-native-iap modülü düzgün yüklenmemiş. Pod install yapıp uygulamayı yeniden build edin.');
      }

      // initConnection sonrası bağlantının oturması için kısa bekleme
      console.log('[IAP] 1 saniye bekleniyor (bağlantı oturması için)...');
      await new Promise((r) => setTimeout(r, 1000));
      console.log('[IAP] Bekleme tamamlandı, fetchProducts çağrılıyor');

      let products: any[] = [];

      try {
        console.log('[IAP] fetchProducts({ skus, type: "subs" }) çağrılıyor...');
        const result = await RNIap.fetchProducts({ skus: productIds, type: 'subs' });
        console.log('[IAP] fetchProducts yanıt aldı, result tipi:', typeof result, 'isArray:', Array.isArray(result));
        if (result !== undefined && result !== null) {
          console.log('[IAP] Raw result length:', Array.isArray(result) ? result.length : 'N/A');
          console.log('[IAP] Raw result (ilk 500 char):', JSON.stringify(result).substring(0, 500));
        }
        products = Array.isArray(result) ? result : [];
      } catch (err: any) {
        console.warn('[IAP] type: subs ile hata:', err?.code, err?.message);
        console.warn('[IAP] Full error:', JSON.stringify(err, Object.getOwnPropertyNames(err)));
        try {
          console.log('[IAP] type olmadan fetchProducts deneniyor...');
          const result = await RNIap.fetchProducts({ skus: productIds });
          products = Array.isArray(result) ? result : [];
          console.log('[IAP] type olmadan başarılı, products:', products.length);
        } catch (err2: any) {
          console.error('[IAP] type olmadan da hata:', err2?.code, err2?.message);
          throw err2;
        }
      }

      if (!products || !Array.isArray(products)) {
        console.log('[IAP] products geçersiz, boş array kullanılıyor');
        products = [];
      }

      console.log('[IAP] Sonuç:', products.length, 'adet subscription ürünü');
      if (products.length > 0) {
        console.log('Bulunan ürünler:', products.map((p: any) => ({
          productId: p.productId ?? p.productIdentifier ?? p.id,
          title: p.title,
          price: p.localizedPrice ?? p.displayPrice ?? p.price
        })));
      }
      
      if (products.length === 0) {
        console.warn('⚠️ Hiç subscription ürünü bulunamadı!');
        console.warn('🔍 Detaylı Kontrol:');
        console.warn('1. App Store Connect\'te subscription\'lar "Ready to Submit" durumunda mı?');
        console.warn('   ⚠️ ÖNEMLİ: "Ready to Submit" yeterli olmayabilir!');
        console.warn('   ✅ Subscription\'ların aynı zamanda "Active" durumunda olması gerekebilir');
        console.warn('2. Product ID\'ler eşleşiyor mu? (Beklenen: ' + productIds.join(', ') + ')');
        console.warn('3. Bundle ID eşleşiyor mu? (com.voicebook.app)');
        console.warn('4. ⚠️ EN ÖNEMLİ: Sandbox test hesabı ile giriş yapıldı mı?');
        console.warn('   → iOS Simulator: Settings > App Store > Sandbox Account');
        console.warn('   → Fiziksel cihaz: Settings > App Store > Sandbox Account');
        console.warn('   → Sandbox hesabı App Store Connect > Users and Access > Sandbox Testers\'da olmalı');
        console.warn('5. Uygulama development build ile mi çalışıyor? (Expo Go\'da çalışmaz)');
        console.warn('6. App Store Connect\'te subscription group oluşturuldu mu?');
        console.warn('7. Subscription\'lar aynı subscription group içinde mi?');
        
        // App Store Connect durumunu kontrol etmek için ek bilgi
        console.warn('\n💡 İPUÇLARI:');
        console.warn('- Sandbox test hesabı ile giriş yapmadan subscription\'lar görünmez');
        console.warn('- Subscription\'lar "Ready to Submit" olsa bile test için aktif olmalı');
        console.warn('- İlk kez test ediyorsanız, App Store Connect\'te subscription\'ların onaylanmasını bekleyin');
      } else {
        products.forEach((product: any, index: number) => {
          const pid = product.productId ?? product.productIdentifier ?? product.id;
          console.log(`${index + 1}. ✅ ${pid}`);
          console.log(`   Başlık: ${product.title}`);
          console.log(`   Fiyat: ${product.localizedPrice ?? product.displayPrice ?? product.price}`);
          console.log(`   Açıklama: ${product.description?.substring(0, 50)}...`);
        });
      }

      return products
        .filter((p: any) => p && (p.productId || p.productIdentifier || p.id))
        .map((product: any) => {
          const subProduct = product as any;
          const productId = subProduct.productId ?? subProduct.productIdentifier ?? subProduct.id ?? '';
          const priceVal = subProduct.price ?? subProduct.localizedPrice ?? subProduct.displayPrice ?? '0';
          const localizedVal = subProduct.localizedPrice ?? subProduct.displayPrice ?? subProduct.price ?? '0';
          return {
            productId,
            title: subProduct.title ?? '',
            description: subProduct.description ?? '',
            price: String(priceVal),
            currency: subProduct.currency ?? '',
            localizedPrice: String(localizedVal),
            subscriptionPeriodUnitIOS: subProduct.subscriptionPeriodUnitIOS,
            freeTrialPeriod: subProduct.freeTrialPeriod,
          };
        });
    } catch (error: any) {
      console.error('[IAP] Subscription getirme hatası:', error?.code, error?.message);
      console.error('[IAP] Full error:', JSON.stringify(error, Object.getOwnPropertyNames(error)));
      
      // Daha açıklayıcı hata mesajları
      if (error.code === 'E_ITEM_UNAVAILABLE') {
        const errorMsg = 'Ürünler App Store\'da bulunamadı.\n\n' +
          'Kontrol edilmesi gerekenler:\n' +
          '• App Store Connect\'te subscription\'lar "Ready to Submit" durumunda mı?\n' +
          '• Product ID\'ler doğru mu? (com.voicebook.app.premium.monthly, com.voicebook.app.premium.yearly)\n' +
          '• Bundle ID eşleşiyor mu? (com.voicebook.app)\n' +
          '• Sandbox test hesabı ile giriş yapıldı mı?';
        console.error(errorMsg);
        throw new Error(errorMsg);
      } else if (error.code === 'E_NETWORK_ERROR') {
        throw new Error('Ağ hatası. İnternet bağlantınızı kontrol edin.');
      } else if (error.code === 'E_SERVICE_ERROR') {
        throw new Error('App Store servisi hatası. Lütfen daha sonra tekrar deneyin.');
      }
      
      throw new Error(`Ürünler getirilemedi: ${error.message}`);
    }
  }

  /**
   * Mevcut aktif subscription'ları kontrol et
   */
  async getActiveSubscriptions(): Promise<any[]> {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      const productIds = Platform.OS === 'ios'
        ? SUBSCRIPTION_IDS.ios
        : SUBSCRIPTION_IDS.android;

      const purchases = await RNIap.getAvailablePurchases();

      // Sadece subscription'ları filtrele
      return purchases.filter((purchase: any) =>
        productIds.includes(purchase.productId)
      );
    } catch (error: any) {
      console.error('Aktif subscription kontrol hatası:', error);
      return [];
    }
  }

  /**
   * StudyBuddy subscription ürünlerini getir
   */
  async getStudyBuddySubscriptions(): Promise<SubscriptionProduct[]> {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      const productIds =
        Platform.OS === 'ios'
          ? STUDY_BUDDY_SUBSCRIPTION_IDS.ios
          : STUDY_BUDDY_SUBSCRIPTION_IDS.android;

      let products: any[] = [];
      try {
        const result = await RNIap.fetchProducts({ skus: productIds, type: 'subs' });
        products = Array.isArray(result) ? result : [];
      } catch {
        try {
          const result = await RNIap.fetchProducts({ skus: productIds });
          products = Array.isArray(result) ? result : [];
        } catch {
          products = [];
        }
      }

      return products
        .filter((p: any) => p && (p.productId || p.productIdentifier || p.id))
        .map((product: any) => {
          const pid = product.productId ?? product.productIdentifier ?? product.id ?? '';
          const priceVal = product.price ?? product.localizedPrice ?? product.displayPrice ?? '0';
          const localizedVal = product.localizedPrice ?? product.displayPrice ?? product.price ?? '0';
          return {
            productId: pid,
            title: product.title ?? '',
            description: product.description ?? '',
            price: String(priceVal),
            currency: product.currency ?? '',
            localizedPrice: String(localizedVal),
            subscriptionPeriodUnitIOS: product.subscriptionPeriodUnitIOS,
            freeTrialPeriod: product.freeTrialPeriod,
          };
        });
    } catch (error: any) {
      console.error('[IAP] StudyBuddy subscription getirme hatası:', error);
      return [];
    }
  }

  /**
   * Aktif StudyBuddy subscription'ları kontrol et
   */
  async getActiveStudyBuddySubscriptions(): Promise<any[]> {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      const productIds =
        Platform.OS === 'ios'
          ? STUDY_BUDDY_SUBSCRIPTION_IDS.ios
          : STUDY_BUDDY_SUBSCRIPTION_IDS.android;

      const purchases = await RNIap.getAvailablePurchases();
      return purchases.filter((purchase: any) =>
        productIds.includes(purchase.productId)
      );
    } catch (error: any) {
      console.error('StudyBuddy subscription kontrol hatası:', error);
      return [];
    }
  }

  /**
   * Kullanıcının StudyBuddy üyeliği var mı kontrol et (IAP cihaz bazlı)
   * Firestore ile senkron için premiumService.getUserStudyBuddyStatus kullanılmalı
   */
  async isStudyBuddyUser(): Promise<boolean> {
    try {
      const active = await this.getActiveStudyBuddySubscriptions();
      return active.length > 0;
    } catch (error) {
      console.error('StudyBuddy kontrol hatası:', error);
      return false;
    }
  }

  /**
   * Subscription satın al
   */
  async purchaseSubscription(productId: string): Promise<void> {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      this._isPurchasing = true;

      await RNIap.requestPurchase({
        request: {
          apple: { sku: productId },
          google: { skus: [productId] },
        },
        type: 'subs',
      });
    } catch (error: any) {
      this._isPurchasing = false;
      console.error('Subscription satın alma hatası:', error);
      
      if (error.code === 'E_USER_CANCELLED') {
        throw new Error('Satın alma iptal edildi');
      }
      
      throw new Error(`Satın alma başarısız: ${error.message}`);
    }
  }

  /**
   * Purchase transaction'ını tamamla
   */
  async finishTransaction(purchase: any): Promise<void> {
    try {
      if (Platform.OS === 'ios') {
        // iOS için finishTransaction kullan
        await RNIap.finishTransaction({ purchase, isConsumable: false });
      } else {
        await RNIap.finishTransaction({ purchase, isConsumable: false });
      }
    } catch (error: any) {
      console.error('Transaction tamamlama hatası:', error);
      throw error;
    }
  }

  /**
   * Subscription'ı iptal et (kullanıcı App Store/Play Store'dan iptal eder)
   * Bu fonksiyon sadece durumu kontrol eder
   */
  async restorePurchases(): Promise<any[]> {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      const purchases = await RNIap.getAvailablePurchases();
      return purchases;
    } catch (error: any) {
      console.error('Purchase restore hatası:', error);
      throw new Error(`Purchase'lar geri yüklenemedi: ${error.message}`);
    }
  }

  /**
   * Kullanıcının premium üyeliği var mı kontrol et
   */
  async isPremiumUser(): Promise<boolean> {
    try {
      const activeSubscriptions = await this.getActiveSubscriptions();
      return activeSubscriptions.length > 0;
    } catch (error) {
      console.error('Premium kontrol hatası:', error);
      return false;
    }
  }

  /**
   * Servisi kapat ve listener'ları temizle
   */
  async disconnect(): Promise<void> {
    try {
      if (this.purchaseUpdateSubscription) {
        this.purchaseUpdateSubscription.remove();
        this.purchaseUpdateSubscription = null;
      }
      
      if (this.purchaseErrorSubscription) {
        this.purchaseErrorSubscription.remove();
        this.purchaseErrorSubscription = null;
      }

      await RNIap.endConnection();
      this.isInitialized = false;
    } catch (error) {
      console.error('IAP bağlantı kapatma hatası:', error);
    }
  }

  // Event handler'lar
  onPurchaseSuccess?: (result: PurchaseResult) => void;
  onPurchaseError?: (error: Error) => void;
  onPurchaseAlreadyOwned?: () => void;
  onPurchaseCancelled?: () => void;
}

// Singleton instance
export const iapService = new IAPService();

/**
 * Cihazdan gelen purchase kaydı: abonelik hâlâ geçerli kabul edilebilir mi.
 * iOS: expirationDateIOS varsa (StoreKit 2) öncelik; yoksa işlem tarihine göre süre penceresi.
 */
export function isPurchaseActiveForSync(purchase: any): boolean {
  const exp = purchase?.expirationDateIOS;
  if (typeof exp === 'number' && exp > 0) {
    const expMs = exp < 1e12 ? exp * 1000 : exp;
    if (expMs > Date.now()) return true;
  }
  const now = Date.now();
  const txDate = purchase?.transactionDate ?? purchase?.purchaseDate ?? 0;
  let txTime = 0;
  if (typeof txDate === 'number') {
    txTime = txDate < 1e12 ? txDate * 1000 : txDate;
  } else if (txDate) {
    txTime = new Date(txDate).getTime();
  }
  if (!txTime) return true;
  const pid = String(
    purchase?.productId ?? purchase?.productIdentifier ?? purchase?.id ?? ''
  );
  const isYearly =
    pid.toLowerCase().includes('yearly') || pid.toLowerCase().includes('year');
  const maxDuration = isYearly
    ? 365 * 24 * 60 * 60 * 1000
    : 35 * 24 * 60 * 60 * 1000;
  return now - txTime < maxDuration;
}
