import React from 'react';
import { View, Text, StyleSheet, Pressable, Platform, Linking } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Colors } from '../constants/colors';
import { getPrivacyPolicyUrl, getTermsOfUseUrl } from '../constants/legalUrls';

type Props = {
  /** Ek stil (ör. üst boşluk) */
  containerStyle?: object;
};

/**
 * Otomatik yenilemeli abonelikler için: iptal bilgisi + Gizlilik ve Kullanım Şartları bağlantıları (App Store 3.1.2).
 */
export const SubscriptionLegalFooter: React.FC<Props> = ({ containerStyle }) => {
  const { t } = useTranslation();
  const privacyUrl = getPrivacyPolicyUrl();
  const termsUrl = getTermsOfUseUrl();

  const openUrl = (url: string) => {
    if (!url) return;
    Linking.openURL(url).catch(() => {
      /* İnceleme sırasında kırık URL’yi sessizce yutma; gerekiyorsa burada log eklenebilir */
    });
  };

  return (
    <View style={[styles.wrap, containerStyle]}>
      <Text style={styles.disclaimer}>
        {Platform.OS === 'ios'
          ? t('subscription.autoRenewDisclaimerIos')
          : t('subscription.autoRenewDisclaimerAndroid')}
      </Text>
      <View style={styles.linksRow}>
        {privacyUrl ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t('subscription.privacyPolicy')}
            onPress={() => openUrl(privacyUrl)}
            hitSlop={8}
          >
            <Text style={styles.link}>{t('subscription.privacyPolicy')}</Text>
          </Pressable>
        ) : null}
        {privacyUrl && termsUrl ? <Text style={styles.dot}> · </Text> : null}
        {termsUrl ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t('subscription.termsOfUse')}
            onPress={() => openUrl(termsUrl)}
            hitSlop={8}
          >
            <Text style={styles.link}>{t('subscription.termsOfUse')}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    marginTop: 8,
  },
  disclaimer: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 18,
    textAlign: 'center',
  },
  linksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
    gap: 4,
  },
  link: {
    fontSize: 13,
    color: Colors.primaryLight,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  dot: {
    fontSize: 13,
    color: Colors.textMuted,
  },
});
