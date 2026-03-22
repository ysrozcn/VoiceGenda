import Constants from 'expo-constants';

/**
 * App Store — otomatik yenilenen abonelikler (Guideline 3.1.2):
 *
 * Uygulama içi (abonelik ekranı): ürün adı, süre, fiyat (+ uygunsa birim fiyat), çalışan Gizlilik ve EULA linkleri.
 *
 * App Store Connect metadata:
 * - Privacy Policy alanı: canlı gizlilik URL’si (EXPO_PUBLIC_PRIVACY_POLICY_URL / extra.privacyPolicyUrl ile aynı olmalı).
 * - Terms of Use (EULA): Uygulama açıklaması veya EULA alanında çalışan şartlar linki (veya Apple Standart EULA).
 *
 * İnceleme: Abonelik ekranından Privacy + Terms linklerinin tarayıcıda açıldığını gösteren kısa not veya kayıt.
 *
 * URL önceliği: EXPO_PUBLIC_* ortam değişkenleri, ardından app.json → expo.extra (EAS / yerel build).
 */
/** Apple’ın standart lisans metni (özel EULA URL’si verilmezse abonelik ekranında kullanılır). */
export const APPLE_STANDARD_EULA_URL =
  'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

type LegalExtra = {
  privacyPolicyUrl?: string;
  termsOfUseUrl?: string;
};

function extra(): LegalExtra {
  return (Constants.expoConfig?.extra ?? {}) as LegalExtra;
}

export function getPrivacyPolicyUrl(): string {
  const fromEnv = (process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL || '').trim();
  if (fromEnv) return fromEnv;
  return (extra().privacyPolicyUrl || '').trim();
}

export function getTermsOfUseUrl(): string {
  const fromEnv =
    (process.env.EXPO_PUBLIC_TERMS_OF_USE_URL || '').trim() ||
    (process.env.EXPO_PUBLIC_EULA_URL || '').trim();
  if (fromEnv) return fromEnv;
  const fromExtra = (extra().termsOfUseUrl || '').trim();
  return fromExtra || APPLE_STANDARD_EULA_URL;
}
