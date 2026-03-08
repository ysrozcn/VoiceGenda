import React, { useState, useEffect, ErrorInfo } from 'react';
import { StatusBar } from 'expo-status-bar';
import { View, StyleSheet, Text } from 'react-native';
import { AppProvider, useApp } from './src/context/AppContext';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { PremiumProvider } from './src/context/PremiumContext';
import AppNavigator from './src/navigation/AppNavigator';
import OnboardingScreen from './src/screens/OnboardingScreen';
import LoadingScreen from './src/components/LoadingScreen';
import { isOnboardingComplete } from './src/utils/storage';
import { Colors } from './src/constants/colors';

const AppContent: React.FC = () => {
  const { state } = useApp();
  const { user, loading: authLoading } = useAuth();
  const [showOnboarding, setShowOnboarding] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    checkOnboarding().catch((err) => {
      console.error('Onboarding check error:', err);
      setError('Uygulama başlatılamadı. Lütfen tekrar deneyin.');
    });
  }, []);

  const checkOnboarding = async () => {
    try {
      const completed = await isOnboardingComplete();
      setShowOnboarding(!completed);
    } catch (err) {
      console.error('Onboarding check failed:', err);
      // Hata durumunda onboarding gösterme
      setShowOnboarding(false);
    }
  };

  const handleOnboardingComplete = () => {
    setShowOnboarding(false);
  };

  // Error state
  if (error) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>{error}</Text>
        <Text style={styles.errorSubtext}>Lütfen uygulamayı kapatıp tekrar açın.</Text>
      </View>
    );
  }

  // Loading state
  if (showOnboarding === null || state.isLoading || authLoading) {
    return <LoadingScreen message="VoiceGenda yükleniyor..." />;
  }

  // Onboarding (sadece giriş yapmamış kullanıcılar için)
  if (showOnboarding && !user) {
    return <OnboardingScreen onComplete={handleOnboardingComplete} />;
  }

  // Main app
  return <AppNavigator />;
};

export default function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <PremiumProvider>
          <StatusBar style="light" />
          <AppContent />
        </PremiumProvider>
      </AppProvider>
    </AuthProvider>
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
