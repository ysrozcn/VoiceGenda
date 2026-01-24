import * as RNIap from 'react-native-iap';
import { Platform } from 'react-native';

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
      async (purchase: RNIap.Purchase) => {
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
      (error: RNIap.PurchaseError) => {
        console.error('Purchase hatası:', error);
        if (this.onPurchaseError) {
          this.onPurchaseError(new Error(error.message));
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

      const products = await RNIap.getSubscriptions({ skus: productIds });

      return products.map((product) => {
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
      console.error('Subscription ürünleri getirme hatası:', error);
      throw new Error(`Ürünler getirilemedi: ${error.message}`);
    }
  }

  /**
   * Mevcut aktif subscription'ları kontrol et
   */
  async getActiveSubscriptions(): Promise<RNIap.SubscriptionPurchase[]> {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      const productIds = Platform.OS === 'ios' 
        ? SUBSCRIPTION_IDS.ios 
        : SUBSCRIPTION_IDS.android;

      const purchases = await RNIap.getAvailablePurchases();
      
      // Sadece subscription'ları filtrele
      return purchases.filter((purchase) =>
        productIds.includes(purchase.productId)
      ) as RNIap.SubscriptionPurchase[];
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

      await RNIap.requestSubscription({ sku: productId });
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
  async finishTransaction(purchase: RNIap.Purchase): Promise<void> {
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
  async restorePurchases(): Promise<RNIap.Purchase[]> {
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
