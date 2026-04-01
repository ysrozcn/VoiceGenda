import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  useWindowDimensions,
  Image,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { Colors } from '../constants/colors';
import { SubscriptionLegalFooter } from '../components/SubscriptionLegalFooter';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { usePremium } from '../context/PremiumContext';
import {
  setUserPremium,
  setUserStudyBuddyPremium,
  getUserPremiumStatus,
  getExpirationDateFromPurchase,
} from '../services/premiumService';
import { requestAppStoreServerSync } from '../services/appStoreServerSync';
import { formatMonthlyEquivalentYearly } from '../utils/subscriptionDisplay';
import {
  isSubscriptionStoreUISupported,
  presentSubscriptionStoreUI,
} from 'expo-storekit-subscription-view';
import {
  IOS_SUBSCRIPTION_STORE_PRODUCT_IDS_ORDERED,
  SUBSCRIPTION_IDS,
  isPurchaseActiveForSync,
} from '../services/iapService';
import { getPrivacyPolicyUrl, getTermsOfUseUrl } from '../constants/legalUrls';

// SubscriptionProduct type'ı (IAP servisinden bağımsız)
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

// IAP servisini lazy load yap (Expo Go'da hata vermemesi için)
let iapService: any = null;

const getIapService = () => {
  if (iapService === null) {
    try {
      // IAP servisini yükle
      const iapModule = require('../services/iapService');
      iapService = iapModule.iapService;
      return iapService;
    } catch (e: any) {
      console.log('IAP servisi yüklenemedi (Expo Go olabilir):', e?.message);
      return null;
    }
  }
  return iapService;
};

// StudyBuddy ürün ID'leri - bu ürünler normal premium içeriğini de kapsar
const STUDY_BUDDY_PRODUCT_IDS = [
  'com.voicebook.app.premium.studybudyMonthly',
  'com.voicebook.app.premium.studybudyYearly',
];

const isStudyBuddyProduct = (productId: string) => STUDY_BUDDY_PRODUCT_IDS.includes(productId);

const getPurchaseProductId = (p: any) =>
  String(p?.productId ?? p?.productIdentifier ?? p?.id ?? '').trim();

// Expo Go'da mock data (görsel test için)
const MOCK_PRODUCTS: SubscriptionProduct[] = [
  {
    productId: 'com.voicebook.app.monthly',
    title: 'Aylık Premium',
    description: 'Aylık premium abonelik',
    price: '99.99',
    currency: 'TRY',
    localizedPrice: '₺99,99',
    subscriptionPeriodUnitIOS: undefined,
    freeTrialPeriod: undefined,
  },
  {
    productId: 'com.voicebook.app.yearly',
    title: 'Yıllık Premium',
    description: 'Yıllık premium abonelik',
    price: '799.99',
    currency: 'TRY',
    localizedPrice: '₺799,99',
    subscriptionPeriodUnitIOS: undefined,
    freeTrialPeriod: undefined,
  },
  {
    productId: 'com.voicebook.app.premium.studybuddyMonthly',
    title: 'StudyBuddy Aylık',
    description: 'Aylık StudyBuddy - Premium + StudyBuddy',
    price: '49.99',
    currency: 'TRY',
    localizedPrice: '₺49,99',
    subscriptionPeriodUnitIOS: undefined,
    freeTrialPeriod: undefined,
  },
  {
    productId: 'com.voicebook.app.premium.studybuddyYearly',
    title: 'StudyBuddy Yıllık',
    description: 'Yıllık StudyBuddy - Premium + StudyBuddy',
    price: '399.99',
    currency: 'TRY',
    localizedPrice: '₺399,99',
    subscriptionPeriodUnitIOS: undefined,
    freeTrialPeriod: undefined,
  },
];

// Expo Go kontrolü: `storeClient` Expo Go’yu işaret eder.
// TestFlight / App Store / Standalone için false olmalı.
const isExpoGo = (): boolean => Constants.executionEnvironment === 'storeClient';

const SubscriptionScreen: React.FC = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { isPremium, refreshPremium } = usePremium();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  
  const [products, setProducts] = useState<SubscriptionProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [openingAppleStore, setOpeningAppleStore] = useState(false);
  const [appleSubscriptionStoreSupported, setAppleSubscriptionStoreSupported] = useState(() =>
    Platform.OS === 'ios' && isSubscriptionStoreUISupported()
  );

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    if (isSubscriptionStoreUISupported()) {
      setAppleSubscriptionStoreSupported(true);
      return;
    }
    const trySync = () => {
      if (isSubscriptionStoreUISupported()) {
        setAppleSubscriptionStoreSupported(true);
      }
    };
    trySync();
    const id = setInterval(trySync, 120);
    const t = setTimeout(() => clearInterval(id), 5000);
    return () => {
      clearInterval(id);
      clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    loadSubscriptions();

    // Purchase event handler'ları ayarla (sadece IAP servisi varsa)
    const service = getIapService();
    if (service) {
      service.onPurchaseSuccess = handlePurchaseSuccess;
      service.onPurchaseError = handlePurchaseError;
      service.onPurchaseAlreadyOwned = handlePurchaseAlreadyOwned;
      service.onPurchaseCancelled = handlePurchaseCancelled;
    }

    return () => {
      const service = getIapService();
      if (service) {
        service.onPurchaseSuccess = undefined;
        service.onPurchaseError = undefined;
        service.onPurchaseAlreadyOwned = undefined;
        service.onPurchaseCancelled = undefined;
      }
    };
  }, [user?.uid]);

  const loadSubscriptions = async () => {
    try {
      console.log('[IAP] SubscriptionScreen: loadSubscriptions başladı');
      setLoading(true);
      
      // Expo Go kontrolü
      const isExpo = isExpoGo();
      
      // Expo Go'da mock data göster (görsel test için)
      if (isExpo) {
        console.log('✅ Expo Go modunda - Mock subscription data gösteriliyor');
        setProducts(MOCK_PRODUCTS);
        setLoading(false);
        return;
      }
      
      // Production/Development build'de gerçek IAP servisi
      const service = getIapService();
      if (!service) {
        // IAP servisi yoksa (sadece Expo Go'da olur) mock data göster
        console.log('⚠️ IAP servisi kullanılamıyor - Mock data gösteriliyor');
        setProducts(MOCK_PRODUCTS);
        return;
      }
      
      // Production build'de gerçek IAP servisi çalışıyor
      console.log('✅ Production build - Gerçek IAP servisi kullanılıyor');
      console.log('[IAP] SubscriptionScreen: IAP servisi initialize ediliyor');
      await service.initialize();
      console.log('[IAP] SubscriptionScreen: Normal + StudyBuddy abonelikleri yükleniyor');
      const [normalProducts, studyBuddyProducts] = await Promise.all([
        service.getAvailableSubscriptions(),
        service.getStudyBuddySubscriptions?.() ?? Promise.resolve([]),
      ]);
      // StudyBuddy planları normal abonelik alanında da gösterilir (StudyBuddy premium içeriğini kapsar)
      const allProducts = [...normalProducts, ...(studyBuddyProducts || [])];
      console.log('[IAP] SubscriptionScreen:', allProducts.length, 'ürün alındı (normal:', normalProducts.length, ', StudyBuddy:', studyBuddyProducts?.length ?? 0, ')');
      
      // Planları sırala: StudyBuddy önce, sonra normal premium
      const sortedProducts = allProducts.sort((a, b) => {
        const aIsStudyBuddy = isStudyBuddyProduct(a.productId);
        const bIsStudyBuddy = isStudyBuddyProduct(b.productId);
        if (aIsStudyBuddy && !bIsStudyBuddy) return -1;
        if (!aIsStudyBuddy && bIsStudyBuddy) return 1;
        // Aynı tip ise yearly önce
        const aIsYearly = a.productId.toLowerCase().includes('yearly');
        const bIsYearly = b.productId.toLowerCase().includes('yearly');
        if (aIsYearly && !bIsYearly) return -1;
        if (!aIsYearly && bIsYearly) return 1;
        return 0;
      });
      
      setProducts(sortedProducts);
    } catch (error: any) {
      console.error('[IAP] SubscriptionScreen: Hata:', error?.message);
      
      // Herhangi bir hata durumunda mock data göster (güvenli fallback)
      const errorMessage = error?.message || '';
      if (
        errorMessage.includes('NitroModules') || 
        errorMessage.includes('Expo Go') ||
        errorMessage.includes('not supported')
      ) {
        console.log('⚠️ IAP servisi kullanılamıyor - Mock data gösteriliyor');
        setProducts(MOCK_PRODUCTS);
      } else {
        // Diğer hatalar için de mock data göster (kullanıcı deneyimi için)
        console.log('⚠️ Hata nedeniyle mock data gösteriliyor');
        setProducts(MOCK_PRODUCTS);
        // Alert gösterme - sessizce devam et
      }
    } finally {
      setLoading(false);
    }
  };

  const handlePurchase = async (productId: string) => {
    try {
      setPurchasing(productId);
      
      // Expo Go kontrolü
      const isExpo = isExpoGo();
      
      // Expo Go'da satın alma simülasyonu (görsel test için)
      if (isExpo) {
        // 2 saniye bekle (loading animasyonu için)
        await new Promise(resolve => setTimeout(resolve, 2000));
        Alert.alert(
          t('subscription.testMode'),
          t('subscription.testModePurchase'),
          [{ text: t('common.ok') }]
        );
        setPurchasing(null);
        return;
      }
      
      const service = getIapService();
      if (!service) {
        throw new Error('IAP servisi kullanılamıyor');
      }
      
      await service.purchaseSubscription(productId);
    } catch (error: any) {
      setPurchasing(null);
      const msg = (error?.message || '').toLowerCase();
      if (msg.includes('iptal') || msg.includes('cancelled') || error?.code === 'E_USER_CANCELLED') {
        handlePurchaseCancelled();
        return;
      }
      Alert.alert(t('common.error'), error?.message || t('subscription.purchaseError'));
    }
  };

  const handlePurchaseSuccess = async (result: any) => {
    setPurchasing(null);
    const productId = result?.productId ?? '';
    if (user?.uid) {
      try {
        const expiresAt = getExpirationDateFromPurchase(result, productId);
        if (isStudyBuddyProduct(productId)) {
          await setUserStudyBuddyPremium(user.uid, expiresAt);
          await refreshPremium({
            optimistic: { isPremium: true, isStudyBuddyPremium: true },
          });
        } else {
          await setUserPremium(user.uid, expiresAt);
          await refreshPremium({ optimistic: { isPremium: true } });
        }
        void requestAppStoreServerSync({
          originalTransactionId: result?.originalTransactionId,
          environmentIOS: result?.environmentIOS,
        });
      } catch (err) {
        console.error('[IAP] Premium Firestore kaydı hatası:', err);
      }
    }

    if (!result?.silent) {
      Alert.alert(
        t('subscription.purchaseSuccess'),
        t('subscription.purchaseSuccessMessage'),
        [{ text: t('subscription.awesome') }]
      );
    }
  };

  const handlePurchaseError = (error: Error) => {
    setPurchasing(null);
    Alert.alert(t('common.error'), error.message || t('subscription.purchaseError'));
  };

  // Kullanıcı satın alımı iptal etti - hata yerine yönlendirme popup'ı
  const handlePurchaseCancelled = () => {
    setPurchasing(null);
    Alert.alert(
      t('subscription.goPremium'),
      t('subscription.goPremiumMessage'),
      [
        { text: t('subscription.later'), style: 'cancel' },
        { text: t('quiz.retry'), onPress: () => {} },
      ]
    );
  };

  // "already-owned" - Cihazda eski satın alım var, hesap bazlı kontrol
  const handlePurchaseAlreadyOwned = async () => {
    setPurchasing(null);
    if (!user?.uid) {
      Alert.alert(
        t('subscription.accountRequired'),
        t('subscription.accountRequiredMessage'),
        [{ text: t('common.ok') }]
      );
      return;
    }
    const accountHasPremium = await getUserPremiumStatus(user.uid, user.email);
    if (accountHasPremium) {
      await refreshPremium();
      Alert.alert(t('subscription.alreadyPremium'), t('subscription.alreadyPremiumMessage'));
      return;
    }
    // Hesapta premium yok - cihazda eski receipt var ama otomatik bağlama
    // Bu hesap için yeni satın alım gerektiğini bildir
    Alert.alert(
      t('subscription.purchaseNotFound'),
      t('subscription.purchaseNotFoundMessage'),
      [{ text: t('common.ok') }]
    );
  };

  const handleRestore = async () => {
    try {
      setLoading(true);
      
      // Expo Go kontrolü
      const isExpo = isExpoGo();
      
      // Expo Go'da restore simülasyonu
      if (isExpo) {
        await new Promise(resolve => setTimeout(resolve, 1500));
        Alert.alert(
          t('subscription.testMode'),
          t('subscription.testModeRestore'),
          [{ text: t('common.ok') }]
        );
        setLoading(false);
        return;
      }
      
      if (!user?.uid) {
        Alert.alert(t('subscription.accountRequired'), t('subscription.accountRequiredMessage'));
        return;
      }

      // Önce Firestore'daki hesap durumunu kontrol et
      const accountHasPremium = await getUserPremiumStatus(user.uid, user.email);
      if (accountHasPremium) {
        await refreshPremium();
        Alert.alert(t('subscription.alreadyPremium'), t('subscription.alreadyPremiumMessage'));
        return;
      }

      const service = getIapService();
      if (!service) {
        throw new Error('IAP servisi kullanılamıyor');
      }
      
      const purchases = await service.restorePurchases();
      const allProductIds = [
        ...STUDY_BUDDY_PRODUCT_IDS,
        'com.voicebook.app.premium.monthly',
        'com.voicebook.app.premium.yearly',
      ];
      const relevantPurchases = Array.isArray(purchases)
        ? purchases.filter((p: any) => allProductIds.includes(getPurchaseProductId(p)))
        : [];

      if (relevantPurchases.length === 0) {
        Alert.alert(t('subscription.info'), t('subscription.restoreInfo'));
        return;
      }

      const validPurchases = relevantPurchases.filter((p: any) =>
        isPurchaseActiveForSync(p)
      );

      if (validPurchases.length === 0) {
        Alert.alert(
          t('subscription.info'),
          t('subscription.subscriptionExpired') || 'Aboneliğinizin süresi dolmuş. Yeni bir abonelik satın alabilirsiniz.'
        );
        return;
      }

      // Geçerli purchase'lar ile hesabı premium yap
      try {
        const sbPurchase = validPurchases.find((p: any) =>
          isStudyBuddyProduct(getPurchaseProductId(p))
        );
        const normalPurchase = validPurchases.find((p: any) =>
          !isStudyBuddyProduct(getPurchaseProductId(p))
        );
        if (sbPurchase) {
          await setUserStudyBuddyPremium(
            user.uid,
            getExpirationDateFromPurchase(sbPurchase, getPurchaseProductId(sbPurchase))
          );
        }
        if (normalPurchase) {
          await setUserPremium(
            user.uid,
            getExpirationDateFromPurchase(normalPurchase, getPurchaseProductId(normalPurchase))
          );
        }
        const optimistic: { isPremium?: boolean; isStudyBuddyPremium?: boolean } = {};
        if (normalPurchase || sbPurchase) optimistic.isPremium = true;
        if (sbPurchase) optimistic.isStudyBuddyPremium = true;
        await refreshPremium(
          Object.keys(optimistic).length ? { optimistic } : undefined
        );
      } catch (err) {
        console.error('[IAP] Restore Firestore kaydı hatası:', err);
      }

      Alert.alert(t('common.success'), t('subscription.restoreSuccess'));
    } catch (error: any) {
      Alert.alert(t('common.error'), error?.message || t('subscription.restoreError'));
    } finally {
      setLoading(false);
    }
  };

  const syncPurchasesFromDeviceSilently = async (): Promise<boolean> => {
    if (!user?.uid || isExpoGo()) return false;
    try {
      const service = getIapService();
      if (!service) return false;
      const purchases = await service.restorePurchases();
      const allProductIds = [
        ...STUDY_BUDDY_PRODUCT_IDS,
        'com.voicebook.app.premium.monthly',
        'com.voicebook.app.premium.yearly',
      ];
      const relevantPurchases = Array.isArray(purchases)
        ? purchases.filter((p: any) => allProductIds.includes(getPurchaseProductId(p)))
        : [];
      if (relevantPurchases.length === 0) return false;
      const validPurchases = relevantPurchases.filter((p: any) =>
        isPurchaseActiveForSync(p)
      );
      if (validPurchases.length === 0) return false;
      const sbPurchase = validPurchases.find((p: any) => isStudyBuddyProduct(getPurchaseProductId(p)));
      const normalPurchase = validPurchases.find((p: any) => !isStudyBuddyProduct(getPurchaseProductId(p)));
      if (sbPurchase) {
        await setUserStudyBuddyPremium(
          user.uid,
          getExpirationDateFromPurchase(sbPurchase, getPurchaseProductId(sbPurchase))
        );
      }
      if (normalPurchase) {
        await setUserPremium(
          user.uid,
          getExpirationDateFromPurchase(normalPurchase, getPurchaseProductId(normalPurchase))
        );
      }
      const optimistic: { isPremium?: boolean; isStudyBuddyPremium?: boolean } = {};
      if (normalPurchase || sbPurchase) optimistic.isPremium = true;
      if (sbPurchase) optimistic.isStudyBuddyPremium = true;
      await refreshPremium({ optimistic });
      return true;
    } catch (err) {
      console.warn('[IAP] sync after SubscriptionStoreView:', err);
      return false;
    }
  };

  const syncPurchasesAfterAppleStoreWithRetry = async () => {
    for (let attempt = 0; attempt < 18; attempt++) {
      const ok = await syncPurchasesFromDeviceSilently();
      if (ok) return;
      await new Promise((r) =>
        setTimeout(r, Math.min(450 + attempt * 400, 6500))
      );
    }
  };

  /** Apple sheet / StoreKit gecikmesi: sayfa her odaklandığında cihazdaki satın alımları tekrar senkronla */
  useFocusEffect(
    useCallback(() => {
      if (!user?.uid || isExpoGo()) return;
      let cancelled = false;
      const timer = setTimeout(() => {
        void (async () => {
          const service = getIapService();
          if (!service || cancelled) return;
          try {
            await service.initialize();
          } catch {
            /* ignore */
          }
          const ok = await syncPurchasesFromDeviceSilently();
          if (!ok && !cancelled) {
            await refreshPremium();
          }
        })();
      }, 600);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }, [user?.uid, refreshPremium])
  );

  const handleOpenAppleSubscriptionStore = async (productIds: string[]) => {
    if (productIds.length === 0) return;
    try {
      setOpeningAppleStore(true);
      await presentSubscriptionStoreUI(productIds, {
        privacyPolicyUrl: getPrivacyPolicyUrl() || undefined,
        termsOfUseUrl: getTermsOfUseUrl() || undefined,
      });
      await syncPurchasesAfterAppleStoreWithRetry();
    } catch (error: any) {
      const msg = (error?.message || '').toLowerCase();
      if (msg.includes('not available')) {
        return;
      }
      Alert.alert(t('common.error'), error?.message || t('subscription.purchaseError'));
    } finally {
      setOpeningAppleStore(false);
    }
  };

  const getPlanType = (productId: string): 'monthly' | 'yearly' => {
    return productId.toLowerCase().includes('monthly') ? 'monthly' : 'yearly';
  };

  const getPlanName = (productId: string, type: 'monthly' | 'yearly'): string => {
    const period = type === 'monthly' ? t('subscription.monthly') : t('subscription.yearly');
    return isStudyBuddyProduct(productId)
      ? `${period} StudyBuddy`
      : `${period} ${t('subscription.plan')}`;
  };

  const getSavings = (): number => {
    const normalProducts = products.filter((p) => !isStudyBuddyProduct(p?.productId ?? ''));
    const monthly = normalProducts.find((p) => getPlanType(p?.productId ?? '') === 'monthly');
    const yearly = normalProducts.find((p) => getPlanType(p?.productId ?? '') === 'yearly');
    
    if (!monthly || !yearly) return 0;
    
    const monthlyPrice = parseFloat(monthly.price);
    const yearlyPrice = parseFloat(yearly.price);
    const monthlyYearlyTotal = monthlyPrice * 12;
    
    if (monthlyYearlyTotal > yearlyPrice) {
      return Math.round(((monthlyYearlyTotal - yearlyPrice) / monthlyYearlyTotal) * 100);
    }
    
    return 0;
  };

  // `appleSubscriptionStoreSupported`: iPad’de native modül köprüsü ilk render’da hazır olmayabiliyor; kısa aralıkla tekrar kontrol edilir.
  const useAppleSubscriptionStoreUI = appleSubscriptionStoreSupported;

  if (loading && products.length === 0) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>{t('subscription.loadingPlans')}</Text>
      </View>
    );
  }

  if (isPremium) {
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, isTablet && styles.contentTablet]}
      >
        <View style={[styles.premiumCard, isTablet && styles.premiumCardTablet]}>
          <View style={styles.premiumMascotContainer}>
            <Image 
              source={require('../assets/images/mascot.png')} 
              style={styles.premiumMascotImage}
              resizeMode="contain"
            />
          </View>
          <View style={styles.premiumIconContainer}>
            <Ionicons name="diamond" size={64} color={Colors.accent} />
          </View>
          <Text style={[styles.premiumTitle, isTablet && styles.premiumTitleTablet]}>
            {t('subscription.premiumMember')}
          </Text>
          <Text style={[styles.premiumDescription, isTablet && styles.premiumDescriptionTablet]}>
            {t('subscription.premiumMemberDesc')}
          </Text>
          <TouchableOpacity style={styles.restoreButton} onPress={handleRestore}>
            <Text style={styles.restoreButtonText}>{t('subscription.renewSubscription')}</Text>
          </TouchableOpacity>
          <SubscriptionLegalFooter containerStyle={styles.legalFooterPremium} />
        </View>
      </ScrollView>
    );
  }

  const savings = getSavings();
  /** Katalogda hangi planların yüklendiği (tek Apple butonunda da kullanılabilir). */
  const showPremiumAppleBtn = products.some((p) => SUBSCRIPTION_IDS.ios.includes(p.productId));
  const showStudyBuddyAppleBtn = products.some((p) => isStudyBuddyProduct(p.productId));

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, isTablet && styles.contentTablet]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header with Mascot */}
      <View style={styles.header}>
        <View style={styles.mascotContainer}>
          <Image 
            source={require('../assets/images/mascot.png')} 
            style={styles.mascotImage}
            resizeMode="contain"
          />
        </View>
        <Text style={[styles.title, isTablet && styles.titleTablet]}>{t('subscription.title')}</Text>
        <Text style={[styles.subtitle, isTablet && styles.subtitleTablet]}>
          {t('subscription.unlimitedFeatures')}
        </Text>
      </View>

      {/* Features */}
      <View style={[styles.featuresCard, isTablet && styles.featuresCardTablet]}>
        <View style={styles.featuresHeader}>
          <Ionicons name="sparkles" size={28} color={Colors.accent} />
          <Text style={[styles.sectionTitle, isTablet && styles.sectionTitleTablet]}>
            {t('subscription.premiumFeatures')}
          </Text>
        </View>
        <View style={styles.featuresGrid}>
          {[
            { icon: 'mic', text: t('subscription.unlimitedRecording') },
            { icon: 'sparkles', text: t('subscription.unlimitedSummaries') },
            { icon: 'school', text: t('subscription.unlimitedQuiz') },
            { icon: 'map', text: t('subscription.advancedMindMap') },
            { icon: 'shield-checkmark', text: t('subscription.adFree') },
          ].map((feature, index) => (
            <View key={index} style={styles.featureItem}>
              <View style={styles.featureIconContainer}>
                <Ionicons name={feature.icon as any} size={20} color={Colors.accent} />
              </View>
              <Text style={[styles.featureText, isTablet && styles.featureTextTablet]}>
                {feature.text}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {/* Plan Karşılaştırması */}
      <View style={styles.comparisonContainer}>
        <View style={styles.sectionHeader}>
          <Ionicons name="git-compare" size={28} color={Colors.accent} />
          <Text style={[styles.sectionTitle, isTablet && styles.sectionTitleTablet]}>
            {t('subscription.compareFeatures')}
          </Text>
        </View>
        
        <View style={styles.comparisonTable}>
          {/* StudyBuddy Premium */}
          <View style={styles.comparisonRow}>
            <View style={styles.comparisonHeader}>
              <Ionicons name="school" size={20} color={Colors.primary} />
              <Text style={styles.comparisonTitle}>{t('subscription.studyBuddyPremium')}</Text>
            </View>
            <View style={styles.comparisonFeatures}>
              <View style={styles.comparisonFeature}>
                <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
                <Text style={styles.comparisonFeatureText}>
                  {t('subscription.compareStudyBuddyAllPremiumFeatures')}
                </Text>
              </View>
              <View style={styles.comparisonFeature}>
                <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
                <Text style={styles.comparisonFeatureText}>
                  {t('subscription.compareStudyBuddyPdfAnalysis')}
                </Text>
              </View>
              <View style={styles.comparisonFeature}>
                <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
                <Text style={styles.comparisonFeatureText}>
                  {t('subscription.compareStudyBuddyVoiceExplanation')}
                </Text>
              </View>
              <View style={styles.comparisonFeature}>
                <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
                <Text style={styles.comparisonFeatureText}>
                  {t('subscription.compareStudyBuddyAiFeedback')}
                </Text>
              </View>
            </View>
          </View>

          {/* Normal Premium */}
          <View style={styles.comparisonRow}>
            <View style={styles.comparisonHeader}>
              <Ionicons name="diamond" size={20} color={Colors.accent} />
              <Text style={styles.comparisonTitle}>{t('subscription.comparePremiumPlanName')}</Text>
            </View>
            <View style={styles.comparisonFeatures}>
              <View style={styles.comparisonFeature}>
                <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
                <Text style={styles.comparisonFeatureText}>
                  {t('subscription.comparePremiumUnlimitedContent')}
                </Text>
              </View>
              <View style={styles.comparisonFeature}>
                <Ionicons name="close-circle" size={18} color={Colors.error} />
                <Text style={[styles.comparisonFeatureText, { color: Colors.textSecondary }]}>
                  {t('subscription.comparePremiumExcludesStudyBuddy')}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Fiyat notu */}
        <View style={styles.priceNoteContainer}>
          <Ionicons name="information-circle-outline" size={16} color={Colors.textSecondary} />
          <Text style={styles.priceNoteText}>{t('subscription.priceNote')}</Text>
        </View>
      </View>

      {/* Plans */}
      {products.length > 0 ? (
        <View style={styles.plansContainer}>
          {useAppleSubscriptionStoreUI ? (
            <View style={styles.appleStoreCard}>
              <Ionicons name="logo-apple" size={28} color={Colors.textPrimary} />
              <Text style={[styles.appleStoreTitle, isTablet && styles.appleStoreTitleTablet]}>
                {t('subscription.appleSubscriptionStore')}
              </Text>
              <Text style={styles.appleStoreHint}>{t('subscription.appleSubscriptionStoreHint')}</Text>
              <TouchableOpacity
                style={[styles.appleStoreButton, openingAppleStore && styles.purchaseButtonDisabled]}
                disabled={openingAppleStore || (!showPremiumAppleBtn && !showStudyBuddyAppleBtn)}
                onPress={() => handleOpenAppleSubscriptionStore(IOS_SUBSCRIPTION_STORE_PRODUCT_IDS_ORDERED)}
                activeOpacity={0.85}
              >
                {openingAppleStore ? (
                  <ActivityIndicator size="small" color={Colors.textPrimary} />
                ) : (
                  <Text style={styles.appleStoreButtonText}>{t('subscription.appleStoreOpenAllSubscriptions')}</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : (
            <>
          {savings > 0 && (
            <View style={styles.savingsBadge}>
              <Text style={styles.savingsText}>
                {t('subscription.savingsBadge', { savings })}
              </Text>
            </View>
          )}

          {products.map((product) => {
            const productId = product?.productId ?? '';
            const planType = getPlanType(productId);
            const isYearly = planType === 'yearly';
            const isPurchasing = purchasing === productId;
            const isStudyBuddy = isStudyBuddyProduct(productId);
            const planImage = isYearly 
              ? require('../assets/images/yearly.png')
              : require('../assets/images/monthly.png');

            return (
              <TouchableOpacity
                key={productId || `product-${Math.random()}`}
                style={[
                  styles.planCard,
                  isTablet && styles.planCardTablet,
                  isYearly && styles.planCardFeatured,
                ]}
                onPress={() => handlePurchase(productId)}
                disabled={isPurchasing}
                activeOpacity={0.8}
              >
                {isStudyBuddy && (
                  <View style={[styles.popularBadge, styles.studyBuddyBadge]}>
                    <Ionicons name="school" size={12} color={Colors.textPrimary} />
                    <Text style={styles.popularBadgeText}>
                      {t('subscription.studyBuddyPlusPremiumBadge')}
                    </Text>
                  </View>
                )}
                {isYearly && savings > 0 && !isStudyBuddy && (
                  <View style={styles.popularBadge}>
                    <Ionicons name="star" size={12} color={Colors.textPrimary} />
                    <Text style={styles.popularBadgeText}>{t('subscription.savingsPercent', { savings })}</Text>
                  </View>
                )}

                {/* Plan Image */}
                <View style={styles.planImageContainer}>
                  <Image 
                    source={planImage} 
                    style={styles.planImage}
                    resizeMode="contain"
                  />
                </View>

                <View style={styles.planHeader}>
                  <Text style={styles.iapProductCaption}>{t('subscription.iapProductTitle')}</Text>
                  <Text style={[styles.planName, isTablet && styles.planNameTablet]}>
                    {product?.title?.trim()
                      ? product.title
                      : getPlanName(productId, planType)}
                  </Text>
                  <Text style={styles.subscriptionPeriodLine}>
                    {t('subscription.subscriptionDuration')}:{' '}
                    {isYearly ? t('subscription.periodOneYear') : t('subscription.periodOneMonth')}
                  </Text>
                  {!!product?.description?.trim() && (
                    <Text style={styles.subscriptionDescription} numberOfLines={4}>
                      {product.description}
                    </Text>
                  )}
                  <View style={styles.priceContainer}>
                    <Text style={[styles.price, isTablet && styles.priceTablet]}>
                      {product?.localizedPrice ?? t('subscription.loading')}
                    </Text>
                    <Text style={[styles.pricePeriod, isTablet && styles.pricePeriodTablet]}>
                      /{planType === 'monthly' ? t('subscription.perMonth') : t('subscription.perYear')}
                    </Text>
                  </View>
                  {isYearly && formatMonthlyEquivalentYearly(product) ? (
                    <Text style={styles.equivMonthlyPrice}>
                      {t('subscription.billedAnnuallyEquiv', {
                        price: formatMonthlyEquivalentYearly(product),
                      })}
                    </Text>
                  ) : null}
                </View>

                {/* StudyBuddy içerik bilgisi */}
                {isStudyBuddy && (
                  <View style={styles.includesBadge}>
                    <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
                    <Text style={styles.includesText}>
                      {t('subscription.includesPremiumFeatures')}
                    </Text>
                  </View>
                )}

                {/* Normal Premium uyarısı */}
                {!isStudyBuddy && (
                  <View style={styles.warningBadge}>
                    <Ionicons name="information-circle" size={16} color={Colors.warning || '#FF9500'} />
                    <Text style={styles.warningText}>
                      {t('subscription.studyBuddyNotIncluded')}
                    </Text>
                  </View>
                )}

                {product?.freeTrialPeriod && (
                  <View style={styles.trialBadge}>
                    <Ionicons name="gift-outline" size={16} color={Colors.success} />
                    <Text style={styles.trialText}>
                      {t('subscription.freeTrialWithPeriod', { period: product.freeTrialPeriod })}
                    </Text>
                  </View>
                )}

                <TouchableOpacity
                  style={[
                    styles.purchaseButton,
                    isPurchasing && styles.purchaseButtonDisabled,
                    isYearly && styles.purchaseButtonFeatured,
                  ]}
                  disabled={isPurchasing}
                  onPress={() => handlePurchase(productId)}
                >
                  {isPurchasing ? (
                    <ActivityIndicator size="small" color={Colors.textPrimary} />
                  ) : (
                    <>
                      <Text
                        style={[
                          styles.purchaseButtonText,
                          isYearly && styles.purchaseButtonTextFeatured,
                        ]}
                      >
                        {isYearly ? t('subscription.selectYearly') : t('subscription.selectMonthly')}
                      </Text>
                      <Ionicons 
                        name="arrow-forward" 
                        size={18} 
                        color={Colors.textPrimary}
                        style={styles.purchaseButtonIcon}
                      />
                    </>
                  )}
                </TouchableOpacity>
              </TouchableOpacity>
            );
          })}
            </>
          )}
        </View>
      ) : !loading && (
        <View style={styles.emptyPlansContainer}>
          <Ionicons name="alert-circle-outline" size={48} color={Colors.textSecondary} />
          <Text style={styles.emptyPlansTitle}>{t('subscription.subscriptionsLoadError')}</Text>
          <Text style={styles.emptyPlansText}>{t('subscription.subscriptionsSandboxHelp')}</Text>
        </View>
      )}

      {/* Restore Button */}
      <TouchableOpacity style={styles.restoreButton} onPress={handleRestore}>
        <Ionicons name="refresh-outline" size={16} color={Colors.textSecondary} />
        <Text style={styles.restoreButtonText}>{t('subscription.restorePurchases')}</Text>
      </TouchableOpacity>

      <SubscriptionLegalFooter />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  contentTablet: {
    padding: 40,
    maxWidth: 800,
    alignSelf: 'center',
    width: '100%',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: Colors.textSecondary,
  },
  header: {
    marginBottom: 32,
    alignItems: 'center',
  },
  mascotContainer: {
    marginBottom: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mascotImage: {
    width: 120,
    height: 120,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 8,
    textAlign: 'center',
  },
  titleTablet: {
    fontSize: 40,
  },
  subtitle: {
    fontSize: 16,
    color: Colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  subtitleTablet: {
    fontSize: 18,
  },
  featuresCard: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 24,
    padding: 24,
    marginBottom: 32,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  featuresCardTablet: {
    padding: 32,
    borderRadius: 28,
  },
  featuresHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 12,
  },
  legalFooterPremium: {
    marginTop: 24,
    paddingHorizontal: 8,
  },
  iapProductCaption: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  subscriptionPeriodLine: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  subscriptionDescription: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
    marginBottom: 12,
  },
  equivMonthlyPrice: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 6,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.textPrimary,
    flex: 1,
  },
  sectionTitleTablet: {
    fontSize: 26,
  },
  featuresGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '48%',
    gap: 10,
  },
  featureIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.accent + '20',
    justifyContent: 'center',
    alignItems: 'center',
  },
  featureText: {
    fontSize: 14,
    color: Colors.textSecondary,
    flex: 1,
    fontWeight: '500',
  },
  featureTextTablet: {
    fontSize: 16,
  },
  plansContainer: {
    marginBottom: 24,
  },
  emptyPlansContainer: {
    marginBottom: 24,
    padding: 24,
    alignItems: 'center',
    backgroundColor: Colors.backgroundSecondary + '80',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.textSecondary + '40',
  },
  emptyPlansTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginTop: 12,
    marginBottom: 8,
  },
  emptyPlansText: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  savingsBadge: {
    backgroundColor: Colors.success + '20',
    borderWidth: 2,
    borderColor: Colors.success,
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  savingsText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.success,
  },
  planCard: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 24,
    padding: 0,
    marginBottom: 20,
    borderWidth: 2,
    borderColor: Colors.border,
    position: 'relative',
    overflow: 'hidden',
    shadowColor: Colors.primary,
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  planCardTablet: {
    borderRadius: 28,
    marginBottom: 24,
  },
  planCardFeatured: {
    borderColor: Colors.accent,
    borderWidth: 3,
    backgroundColor: Colors.backgroundSecondary,
    shadowColor: Colors.accent,
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  planImageContainer: {
    width: '100%',
    height: 180,
    backgroundColor: Colors.backgroundTertiary,
    justifyContent: 'center',
    alignItems: 'center',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    overflow: 'hidden',
  },
  planImage: {
    width: '100%',
    height: '100%',
  },
  popularBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: Colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    zIndex: 10,
    shadowColor: Colors.accent,
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  studyBuddyBadge: {
    backgroundColor: Colors.primary,
    shadowColor: Colors.primary,
  },
  includesBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 24,
    paddingVertical: 8,
    backgroundColor: Colors.success + '15',
    borderRadius: 8,
    marginBottom: 8,
    marginHorizontal: 24,
  },
  includesText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.success,
  },
  warningBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 24,
    paddingVertical: 8,
    backgroundColor: '#FF950015',
    borderRadius: 8,
    marginBottom: 8,
    marginHorizontal: 24,
  },
  warningText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FF9500',
  },
  comparisonContainer: {
    marginBottom: 32,
  },
  comparisonTable: {
    gap: 16,
  },
  comparisonRow: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  comparisonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  comparisonTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  comparisonFeatures: {
    gap: 10,
  },
  comparisonFeature: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  comparisonFeatureText: {
    fontSize: 14,
    color: Colors.textPrimary,
    fontWeight: '500',
  },
  priceNoteContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    paddingHorizontal: 12,
  },
  priceNoteText: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontStyle: 'italic',
    flex: 1,
  },
  popularBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  planHeader: {
    marginBottom: 12,
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  planName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  planNameTablet: {
    fontSize: 28,
  },
  priceContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  price: {
    fontSize: 32,
    fontWeight: 'bold',
    color: Colors.primary,
  },
  priceTablet: {
    fontSize: 36,
  },
  pricePeriod: {
    fontSize: 16,
    color: Colors.textSecondary,
    marginLeft: 4,
  },
  pricePeriodTablet: {
    fontSize: 18,
  },
  trialBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.success + '15',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    marginHorizontal: 20,
    marginBottom: 16,
    gap: 8,
  },
  trialText: {
    fontSize: 14,
    color: Colors.success,
    fontWeight: '600',
  },
  purchaseButton: {
    backgroundColor: Colors.primary,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 20,
    marginHorizontal: 20,
    marginBottom: 20,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    shadowColor: Colors.primary,
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  purchaseButtonDisabled: {
    opacity: 0.6,
  },
  purchaseButtonFeatured: {
    backgroundColor: Colors.accent,
    shadowColor: Colors.accent,
    shadowOpacity: 0.4,
  },
  appleStoreCard: {
    alignItems: 'center',
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 24,
    padding: 24,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 12,
  },
  appleStoreTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  appleStoreTitleTablet: {
    fontSize: 22,
  },
  appleStoreHint: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 8,
  },
  appleStoreButton: {
    width: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appleStoreButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  purchaseButtonText: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: 0.5,
  },
  purchaseButtonTextFeatured: {
    color: Colors.textPrimary,
  },
  purchaseButtonIcon: {
    marginLeft: 4,
  },
  premiumCard: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 28,
    padding: 32,
    alignItems: 'center',
    borderWidth: 3,
    borderColor: Colors.accent,
    marginTop: 40,
    shadowColor: Colors.accent,
    shadowOffset: {
      width: 0,
      height: 8,
    },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
  },
  premiumCardTablet: {
    padding: 48,
    borderRadius: 32,
  },
  premiumMascotContainer: {
    marginBottom: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  premiumMascotImage: {
    width: 100,
    height: 100,
    opacity: 0.9,
  },
  premiumIconContainer: {
    marginBottom: 24,
  },
  premiumTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 12,
    textAlign: 'center',
  },
  premiumTitleTablet: {
    fontSize: 36,
  },
  premiumDescription: {
    fontSize: 16,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: 24,
  },
  premiumDescriptionTablet: {
    fontSize: 18,
  },
  restoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  restoreButtonText: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginLeft: 8,
  },
});

export default SubscriptionScreen;
