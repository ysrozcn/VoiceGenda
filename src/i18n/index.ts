import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';

const LOCALE_STORAGE_KEY = '@voicebook_locale';

export type Locale = 'tr' | 'en';

const resources = {
  tr: { translation: require('./locales/tr.json') },
  en: { translation: require('./locales/en.json') },
};

// expo-localization native modülü Expo Go'da bulunamayabiliyor; varsayılan 'tr' kullanıyoruz
const getDeviceLocale = (): Locale => 'tr';

export const getStoredLocale = async (): Promise<Locale | null> => {
  try {
    const stored = await AsyncStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored === 'tr' || stored === 'en') return stored;
    return null;
  } catch {
    return null;
  }
};

export const setStoredLocale = async (locale: Locale): Promise<void> => {
  try {
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch (e) {
    console.warn('Failed to store locale:', e);
  }
};

i18n.use(initReactI18next).init({
  resources,
  lng: 'tr',
  fallbackLng: 'tr',
  supportedLngs: ['tr', 'en'],
  interpolation: {
    escapeValue: false,
  },
});

export const initI18n = async (): Promise<Locale> => {
  const stored = await getStoredLocale();
  const locale = stored ?? getDeviceLocale();
  await i18n.changeLanguage(locale);
  return locale;
};

export default i18n;
