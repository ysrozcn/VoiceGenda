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
  Platform,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { Colors } from '../constants/colors';
import { SubscriptionLegalFooter } from '../components/SubscriptionLegalFooter';
import { useAuth } from '../context/AuthContext';
import { usePremium } from '../context/PremiumContext';
import {
  setUserStudyBuddyPremium,
  setUserPremium,
  getUserStudyBuddyStatus,
  getExpirationDateFromPurchase,
} from '../services/premiumService';
import { requestAppStoreServerSync } from '../services/appStoreServerSync';
import {
  iapService,
  IOS_SUBSCRIPTION_STORE_PRODUCT_IDS_ORDERED,
  isPurchaseActiveForSync,
} from '../services/iapService';
import {
  isSubscriptionStoreUISupported,
  presentSubscriptionStoreUI,
} from 'expo-storekit-subscription-view';
import { getPrivacyPolicyUrl, getTermsOfUseUrl } from '../constants/legalUrls';
import { formatMonthlyEquivalentYearly } from '../utils/subscriptionDisplay';

interface SubscriptionProduct {
  productId: string;
  title: string;
  description: string;
  price: string;
  currency: string;
  localizedPrice: string;
  subscriptionPeriodUnitIOS?: string;
  freeTrialPeriod?: string;
}

const STUDY_BUDDY_PRODUCT_IDS = [
  'com.voicebook.app.premium.studybudyMonthly',
  'com.voicebook.app.premium.studybudyYearly',
];

const isStudyBuddyProduct = (productId: string) => STUDY_BUDDY_PRODUCT_IDS.includes(productId);

const getPurchaseProductId = (p: any) =>
  String(p?.productId ?? p?.productIdentifier ?? p?.id ?? '').trim();

const isExpoGo = (): boolean => {
  try {
    return Constants.executionEnvironment === 'storeClient';
  } catch {
    return true;
  }
};

const MOCK_PRODUCTS: SubscriptionProduct[] = [
  {
    productId: 'com.voicebook.app.premium.studybuddyMonthly',
    title: 'StudyBuddy Aylık',
    description: 'Aylık StudyBuddy abonelik',
    price: '49.99',
    currency: 'TRY',
    localizedPrice: '₺49,99',
  },
  {
    productId: 'com.voicebook.app.premium.studybuddyYearly',
    title: 'StudyBuddy Yıllık',
    description: 'Yıllık StudyBuddy abonelik',
    price: '399.99',
    currency: 'TRY',
    localizedPrice: '₺399,99',
  },
];

const StudyBuddySubscriptionScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { user } = useAuth();
  const { isStudyBuddyPremium, refreshPremium } = usePremium();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const [products, setProducts] = useState<SubscriptionProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [openingAppleStore, setOpeningAppleStore] = useState(false);
  const [appleSubscriptionStoreSupported, setAppleSubscriptionStoreSupported] = useState(() =>
    Platform.OS === 'ios' && !isExpoGo() && isSubscriptionStoreUISupported()
  );

  useEffect(() => {
    if (Platform.OS !== 'ios' || isExpoGo()) return;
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
    loadProducts();

    const service = iapService;
    let savedHandler: ((result: any) => void) | undefined;
    if (service) {
      savedHandler = service.onPurchaseSuccess;
      service.onPurchaseSuccess = async (result: any) => {
        setPurchasing(null);
        if (user?.uid && isStudyBuddyProduct(result.productId)) {
          try {
            const expiresAt = getExpirationDateFromPurchase(result, result.productId);
            await setUserStudyBuddyPremium(user.uid, expiresAt);
            await refreshPremium({
              optimistic: { isPremium: true, isStudyBuddyPremium: true },
            });
            void requestAppStoreServerSync({
              originalTransactionId: result?.originalTransactionId,
              environmentIOS: result?.environmentIOS,
            });
          } catch (err) {
            console.error('[IAP] StudyBuddy Firestore kaydı hatası:', err);
          }
          if (!result?.silent) {
            Alert.alert(
              t('studyBuddy.purchaseSuccess'),
              t('studyBuddy.purchaseSuccessMessage'),
              [{ text: t('common.ok'), onPress: () => navigation.goBack() }]
            );
          }
        } else if (savedHandler) {
          savedHandler(result);
        }
      };
    }

    return () => {
      if (service) {
        service.onPurchaseSuccess = savedHandler ?? undefined;
      }
    };
  }, [user?.uid]);

  const loadProducts = async () => {
    try {
      setLoading(true);
      if (isExpoGo()) {
        setProducts(MOCK_PRODUCTS);
        setLoading(false);
        return;
      }
      await iapService.initialize();
      const prods = await iapService.getStudyBuddySubscriptions();
      setProducts(prods.length > 0 ? prods : MOCK_PRODUCTS);
    } catch (error: any) {
      console.error('[IAP] StudyBuddy products:', error);
      setProducts(MOCK_PRODUCTS);
    } finally {
      setLoading(false);
    }
  };

  const handlePurchase = async (productId: string) => {
    try {
      setPurchasing(productId);
      if (isExpoGo()) {
        await new Promise((r) => setTimeout(r, 2000));
        Alert.alert(t('subscription.testMode'), t('subscription.testModePurchase'), [
          { text: t('common.ok') },
        ]);
        setPurchasing(null);
        return;
      }
      await iapService.purchaseSubscription(productId);
    } catch (error: any) {
      setPurchasing(null);
      const msg = (error?.message || '').toLowerCase();
      if (msg.includes('iptal') || msg.includes('cancelled') || error?.code === 'E_USER_CANCELLED') {
        return;
      }
      Alert.alert(t('common.error'), error?.message || t('subscription.purchaseError'));
    }
  };

  const handleRestore = async () => {
    try {
      setLoading(true);
      if (isExpoGo()) {
        await new Promise((r) => setTimeout(r, 1500));
        Alert.alert(t('subscription.testMode'), t('subscription.testModeRestore'), [
          { text: t('common.ok') },
        ]);
        setLoading(false);
        return;
      }
      if (!user?.uid) {
        Alert.alert(t('subscription.accountRequired'), t('subscription.accountRequiredMessage'));
        return;
      }

      // Önce Firestore'daki hesap durumunu kontrol et
      const accountHasStudyBuddy = await getUserStudyBuddyStatus(user.uid, user.email);
      if (accountHasStudyBuddy) {
        await refreshPremium();
        Alert.alert(t('subscription.alreadyPremium'), t('subscription.alreadyPremiumMessage'));
        return;
      }

      const purchases = await iapService.restorePurchases();
      const sbPurchases = Array.isArray(purchases)
        ? purchases.filter((p: any) => isStudyBuddyProduct(p.productId))
        : [];

      // Receipt'in süresini kontrol et
      const now = Date.now();
      const validPurchase = sbPurchases.find((p: any) => {
        const txDate = p.transactionDate || p.purchaseDate || 0;
        const txTime = typeof txDate === 'number' ? txDate : new Date(txDate).getTime();
        if (!txTime) return true;
        const isYearly = (p.productId || '').toLowerCase().includes('yearly');
        const maxDuration = isYearly ? 365 * 24 * 60 * 60 * 1000 : 35 * 24 * 60 * 60 * 1000;
        return (now - txTime) < maxDuration;
      });

      if (validPurchase) {
        await setUserStudyBuddyPremium(
          user.uid,
          getExpirationDateFromPurchase(validPurchase, validPurchase.productId)
        );
        await refreshPremium({
          optimistic: { isPremium: true, isStudyBuddyPremium: true },
        });
        Alert.alert(t('common.success'), t('subscription.restoreSuccess'), [
          { text: t('common.ok'), onPress: () => navigation.goBack() },
        ]);
      } else if (sbPurchases.length > 0) {
        Alert.alert(
          t('subscription.info'),
          t('subscription.subscriptionExpired') || 'Aboneliğinizin süresi dolmuş. Yeni bir abonelik satın alabilirsiniz.'
        );
      } else {
        Alert.alert(t('subscription.info'), t('subscription.restoreInfo'));
      }
    } catch (error: any) {
      Alert.alert(t('common.error'), error?.message || t('subscription.restoreError'));
    } finally {
      setLoading(false);
    }
  };

  /** Ana abonelik ekranıyla aynı: birleşik mağazada Premium veya StudyBuddy satın alındığında Firestore güncellenir. */
  const syncPurchasesFromDeviceSilently = async (): Promise<boolean> => {
    if (!user?.uid || isExpoGo()) return false;
    try {
      const purchases = await iapService.restorePurchases();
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
    } catch (e) {
      console.warn('[IAP] sync after SubscriptionStoreView:', e);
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

  useFocusEffect(
    useCallback(() => {
      if (!user?.uid || isExpoGo()) return;
      let cancelled = false;
      const timer = setTimeout(() => {
        void (async () => {
          if (cancelled) return;
          try {
            await iapService.initialize();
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

  const handleOpenAppleSubscriptionStore = async () => {
    try {
      setOpeningAppleStore(true);
      await presentSubscriptionStoreUI(IOS_SUBSCRIPTION_STORE_PRODUCT_IDS_ORDERED, {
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

  const useAppleSubscriptionStoreUI =
    Platform.OS === 'ios' && !isExpoGo() && appleSubscriptionStoreSupported;

  if (isStudyBuddyPremium) {
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, isTablet && styles.contentTablet]}
      >
        <View style={styles.premiumCard}>
          <Ionicons name="school" size={64} color={Colors.accent} />
          <Text style={[styles.premiumTitle, isTablet && styles.premiumTitleTablet]}>
            StudyBuddy Aktif!
          </Text>
          <Text style={[styles.premiumDesc, isTablet && styles.premiumDescTablet]}>
            StudyBuddy özelliklerine erişiminiz var.
          </Text>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Text style={styles.backButtonText}>Geri Dön</Text>
          </TouchableOpacity>
          <SubscriptionLegalFooter containerStyle={styles.legalFooterPremium} />
        </View>
      </ScrollView>
    );
  }

  if (loading && products.length === 0) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>{t('subscription.loadingPlans')}</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, isTablet && styles.contentTablet]}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.closeBtn}>
          <Ionicons name="close" size={28} color={Colors.textSecondary} />
        </TouchableOpacity>
        <Text style={[styles.title, isTablet && styles.titleTablet]}>
          {t('studyBuddy.subscriptionTitle')}
        </Text>
        <Text style={[styles.subtitle, isTablet && styles.subtitleTablet]}>
          {t('studyBuddy.subscriptionDesc')}
        </Text>
      </View>

      {useAppleSubscriptionStoreUI && products.length > 0 ? (
        <View style={styles.appleStoreCard}>
          <Ionicons name="logo-apple" size={28} color={Colors.textPrimary} />
          <Text style={[styles.appleStoreTitle, isTablet && styles.appleStoreTitleTablet]}>
            {t('subscription.appleSubscriptionStore')}
          </Text>
          <Text style={styles.appleStoreHint}>{t('subscription.appleSubscriptionStoreHint')}</Text>
          <TouchableOpacity
            style={[styles.appleStoreButton, openingAppleStore && styles.purchaseBtnDisabled]}
            disabled={openingAppleStore}
            onPress={handleOpenAppleSubscriptionStore}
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
      products.map((product) => {
        const isYearly = product.productId.includes('Yearly');
        const isPurchasing = purchasing === product.productId;
        const fallbackName = `${isYearly ? t('subscription.yearly') : t('subscription.monthly')} StudyBuddy`;
        return (
          <TouchableOpacity
            key={product.productId}
            style={[styles.planCard, isYearly && styles.planCardFeatured]}
            onPress={() => handlePurchase(product.productId)}
            disabled={isPurchasing}
          >
            <Text style={styles.iapProductCaption}>{t('subscription.iapProductTitle')}</Text>
            <Text style={styles.planName}>
              {product.title?.trim() ? product.title : fallbackName}
            </Text>
            <Text style={styles.subscriptionPeriodLine}>
              {t('subscription.subscriptionDuration')}:{' '}
              {isYearly ? t('subscription.periodOneYear') : t('subscription.periodOneMonth')}
            </Text>
            {!!product.description?.trim() && (
              <Text style={styles.subscriptionDescription} numberOfLines={4}>
                {product.description}
              </Text>
            )}
            <View style={styles.priceRow}>
              <Text style={styles.price}>{product.localizedPrice}</Text>
              <Text style={styles.pricePeriod}>
                /{isYearly ? t('subscription.perYear') : t('subscription.perMonth')}
              </Text>
            </View>
            {isYearly && formatMonthlyEquivalentYearly(product) ? (
              <Text style={styles.equivMonthlyPrice}>
                {t('subscription.billedAnnuallyEquiv', {
                  price: formatMonthlyEquivalentYearly(product),
                })}
              </Text>
            ) : null}
            <TouchableOpacity
              style={[styles.purchaseBtn, isPurchasing && styles.purchaseBtnDisabled]}
              disabled={isPurchasing}
              onPress={() => handlePurchase(product.productId)}
            >
              {isPurchasing ? (
                <ActivityIndicator size="small" color={Colors.textPrimary} />
              ) : (
                <Text style={styles.purchaseBtnText}>
                  {isYearly ? t('studyBuddy.selectYearly') : t('studyBuddy.selectMonthly')}
                </Text>
              )}
            </TouchableOpacity>
          </TouchableOpacity>
        );
      })
      )}

      <TouchableOpacity style={styles.restoreBtn} onPress={handleRestore}>
        <Ionicons name="refresh-outline" size={16} color={Colors.textSecondary} />
        <Text style={styles.restoreBtnText}>{t('subscription.restorePurchases')}</Text>
      </TouchableOpacity>

      <SubscriptionLegalFooter containerStyle={styles.legalFooter} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: 24,
    paddingBottom: 40,
  },
  contentTablet: {
    padding: 40,
    maxWidth: 500,
    alignSelf: 'center',
    width: '100%',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: Colors.textSecondary,
  },
  header: {
    marginBottom: 32,
  },
  closeBtn: {
    alignSelf: 'flex-end',
    padding: 8,
    marginBottom: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  titleTablet: {
    fontSize: 32,
  },
  subtitle: {
    fontSize: 15,
    color: Colors.textSecondary,
  },
  subtitleTablet: {
    fontSize: 16,
  },
  planCard: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 20,
    padding: 24,
    marginBottom: 16,
    borderWidth: 2,
    borderColor: Colors.border,
  },
  planCardFeatured: {
    borderColor: Colors.accent,
  },
  iapProductCaption: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  planName: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 8,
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
    marginBottom: 16,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  price: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.primary,
  },
  pricePeriod: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginLeft: 4,
  },
  purchaseBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  purchaseBtnDisabled: {
    opacity: 0.6,
  },
  purchaseBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  appleStoreCard: {
    alignItems: 'center',
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 20,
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
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appleStoreButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  restoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: 8,
  },
  restoreBtnText: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  legalFooter: {
    marginTop: 16,
  },
  legalFooterPremium: {
    marginTop: 24,
    paddingHorizontal: 4,
  },
  premiumCard: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 24,
    padding: 40,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.accent,
    marginTop: 40,
  },
  premiumTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginTop: 20,
    marginBottom: 12,
  },
  premiumTitleTablet: {
    fontSize: 28,
  },
  premiumDesc: {
    fontSize: 16,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: 24,
  },
  premiumDescTablet: {
    fontSize: 17,
  },
  backButton: {
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 14,
  },
  backButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
});

export default StudyBuddySubscriptionScreen;
