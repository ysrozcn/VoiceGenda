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
}

class IAPService {
  private purchaseUpdateSubscription: any = null;
  private purchaseErrorSubscription: any = null;
  private isInitialized: boolean = false;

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
        console.error('3. react-native-iap paketi yüklü mü? (npm list react-native-iap)');
        throw new Error('react-native-iap modülü yüklenemedi. Pod install yapıp uygulamayı yeniden build edin.');
      }

      // Bağlantıyı başlat
      await RNIap.initConnection();
      
      // Purchase güncellemelerini dinle
      this.setupPurchaseListeners();
      
      this.isInitialized = true;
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
    // Başarılı purchase'ları dinle
    this.purchaseUpdateSubscription = RNIap.purchaseUpdatedListener(
      async (purchase: any) => {
        try {
          // Purchase'ı doğrula ve tamamla
          await this.finishTransaction(purchase);
          
          // Purchase başarılı event'ini tetikle
          if (this.onPurchaseSuccess) {
            this.onPurchaseSuccess({
              transactionReceipt: purchase.transactionReceipt || '',
              productId: purchase.productId,
              transactionId: purchase.transactionId || '',
              purchaseDate: Date.now(),
            });
          }
        } catch (error) {
          console.error('Purchase işleme hatası:', error);
          if (this.onPurchaseError) {
            this.onPurchaseError(error as Error);
          }
        }
      }
    );

    // Purchase hatalarını dinle
    this.purchaseErrorSubscription = RNIap.purchaseErrorListener(
      (error: any) => {
        console.error('Purchase hatası:', error);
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

      console.log('🔍 App Store\'dan subscription ürünleri getiriliyor...');
      console.log('📦 Product ID\'ler:', productIds);
      console.log('📱 Platform:', Platform.OS);
      console.log('📦 Bundle ID: com.voicebook.app');

      // Expo SDK 54'te NitroModules ile fetchProducts kullanılmalı (getSubscriptions yok)
      if (!RNIap || typeof RNIap.fetchProducts !== 'function') {
        console.error('❌ RNIap.fetchProducts fonksiyonu bulunamadı!');
        console.error('RNIap objesi:', RNIap);
        console.error('RNIap tipi:', typeof RNIap);
        console.error('Mevcut fonksiyonlar:', Object.keys(RNIap || {}));
        throw new Error('react-native-iap modülü düzgün yüklenmemiş. Pod install yapıp uygulamayı yeniden build edin.');
      }

      // Expo SDK 54'te NitroModules: fetchProducts kullan (getSubscriptions yerine)
      console.log('🔄 fetchProducts çağrılıyor...');
      console.log('Parametreler:', { skus: productIds, type: 'subs' });
      
      let products: any[];
      try {
        // Önce type: 'subs' ile dene
        products = await RNIap.fetchProducts({ skus: productIds, type: 'subs' });
        console.log('fetchProducts sonucu (type: subs):', products);
      } catch (error: any) {
        console.warn('type: subs ile hata, type olmadan deneniyor:', error);
        // Type olmadan dene
        try {
          products = await RNIap.fetchProducts({ skus: productIds });
          console.log('fetchProducts sonucu (type yok):', products);
        } catch (error2: any) {
          console.error('fetchProducts hatası:', error2);
          throw error2;
        }
      }
      
      console.log(`✅ ${products.length} adet subscription ürünü bulundu`);
      if (products.length > 0) {
        console.log('Bulunan ürünler:', products.map((p: any) => ({
          productId: p.productId,
          title: p.title,
          price: p.localizedPrice || p.price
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
          console.log(`${index + 1}. ✅ ${product.productId}`);
          console.log(`   Başlık: ${product.title}`);
          console.log(`   Fiyat: ${product.localizedPrice || product.price}`);
          console.log(`   Açıklama: ${product.description?.substring(0, 50)}...`);
        });
      }

      return products.map((product: any) => {
        // react-native-iap v14+ için type casting
        const subProduct = product as any;
        return {
          productId: product.productId,
          title: product.title,
          description: product.description,
          price: subProduct.price || subProduct.localizedPrice || '0',
          currency: subProduct.currency || '',
          localizedPrice: subProduct.localizedPrice || subProduct.price || '0',
          subscriptionPeriodUnitIOS: subProduct.subscriptionPeriodUnitIOS,
          freeTrialPeriod: subProduct.freeTrialPeriod,
        };
      });
    } catch (error: any) {
      console.error('❌ Subscription ürünleri getirme hatası:', error);
      console.error('Hata kodu:', error.code);
      console.error('Hata mesajı:', error.message);
      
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
   * Subscription satın al
   */
  async purchaseSubscription(productId: string): Promise<void> {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      // Expo SDK 54'te NitroModules: requestPurchase kullan (requestSubscription yerine)
      await RNIap.requestPurchase({ sku: productId });
    } catch (error: any) {
      console.error('Subscription satın alma hatası:', error);
      
      // Kullanıcı iptal ettiyse hata fırlatma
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
}

// Singleton instance
export const iapService = new IAPService();
