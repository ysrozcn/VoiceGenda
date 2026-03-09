import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import i18n, { Locale } from '../i18n';
import { setStoredLocale, initI18n } from '../i18n';

interface LanguageContextType {
  locale: Locale;
  setLocale: (locale: Locale) => Promise<void>;
  isLoading: boolean;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<Locale>('tr');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    initI18n().then((initialLocale) => {
      setLocaleState(initialLocale);
      setIsLoading(false);
    });
  }, []);

  const setLocale = async (newLocale: Locale) => {
    await setStoredLocale(newLocale);
    await i18n.changeLanguage(newLocale);
    setLocaleState(newLocale);
  };

  return (
    <LanguageContext.Provider value={{ locale, setLocale, isLoading }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
