import * as SplashScreen from 'expo-splash-screen';

SplashScreen.preventAutoHideAsync().catch(() => {});

import './src/i18n';
import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { StatusBar } from 'expo-status-bar';
import { View, StyleSheet, Text } from 'react-native';
import { AppProvider, useApp } from './src/context/AppContext';
import { LanguageProvider } from './src/context/LanguageContext';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { PremiumProvider } from './src/context/PremiumContext';
import AppNavigator from './src/navigation/AppNavigator';
import OnboardingScreen from './src/screens/OnboardingScreen';
import LoadingScreen from './src/components/LoadingScreen';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { isOnboardingComplete } from './src/utils/storage';
import { Colors } from './src/constants/colors';

const LOADING_TIMEOUT_MS = 6000;

const AppContent: React.FC = () => {
  const { t } = useTranslation();
  const { state } = useApp();
  const { user, loading: authLoading } = useAuth();
  const [showOnboarding, setShowOnboarding] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingTimedOut, setLoadingTimedOut] = useState(false);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  useEffect(() => {
    checkOnboarding().catch(() => setShowOnboarding(false));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setLoadingTimedOut(true), LOADING_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  const checkOnboarding = async () => {
    try {
      const completed = await isOnboardingComplete();
      setShowOnboarding(!completed);
    } catch {
      setShowOnboarding(false);
    }
  };

  const handleOnboardingComplete = useCallback(() => setShowOnboarding(false), []);

  if (error) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>{t(error)}</Text>
        <Text style={styles.errorSubtext}>{t('app.restartHint')}</Text>
      </View>
    );
  }

  const loading = showOnboarding === null || state.isLoading || authLoading;
  if (loading && !loadingTimedOut) {
    return <LoadingScreen message={t('app.loadingVoiceGenda')} />;
  }

  if ((showOnboarding ?? false) && !user) {
    return <OnboardingScreen onComplete={handleOnboardingComplete} />;
  }

  return <AppNavigator />;
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <LanguageProvider>
          <AppProvider>
            <PremiumProvider>
              <StatusBar style="light" />
              <AppContent />
            </PremiumProvider>
          </AppProvider>
        </LanguageProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
    padding: 20,
  },
  errorText: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.error,
    textAlign: 'center',
    marginBottom: 12,
  },
  errorSubtext: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});
