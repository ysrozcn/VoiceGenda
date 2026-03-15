import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  Alert,
  Image,
} from 'react-native';
import { Audio } from 'expo-av';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/colors';
import { setOnboardingComplete } from '../utils/storage';
import { useApp } from '../context/AppContext';

const { width, height } = Dimensions.get('window');

interface OnboardingScreenProps {
  onComplete: () => void;
}

const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ onComplete }) => {
  const { t } = useTranslation();
  const { dispatch } = useApp();
  const [currentStep, setCurrentStep] = useState(0);
  const [permissionsGranted, setPermissionsGranted] = useState(false);

  const steps = [
    { icon: 'mic', title: t('onboarding.welcome'), description: t('onboarding.welcomeDesc'), isPermission: false },
    { icon: 'book', title: t('onboarding.studyBuddyTitle'), description: t('onboarding.studyBuddyDesc'), isPermission: false, highlight: t('onboarding.studyBuddyFreeTrial') },
    { icon: 'folder', title: t('onboarding.organizeNotes'), description: t('onboarding.organizeNotesDesc'), isPermission: false },
    { icon: 'sparkles', title: t('onboarding.aiSummaries'), description: t('onboarding.aiSummariesDesc'), isPermission: false },
    { icon: 'lock-closed', title: t('onboarding.permissions'), description: t('onboarding.permissionsDesc'), isPermission: true },
  ];

  const requestPermissions = async () => {
    try {
      // Mikrofon izni
      const audioPermission = await Audio.requestPermissionsAsync();
      
      if (audioPermission.status !== 'granted') {
        Alert.alert(
          t('onboarding.permissionRequired'),
          t('onboarding.permissionRequiredMessage'),
          [{ text: t('common.ok') }]
        );
        return;
      }

      // Audio modu ayarla
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      setPermissionsGranted(true);
      dispatch({ type: 'SET_PERMISSIONS', payload: true });
    } catch (error) {
      console.error('İzin alınırken hata:', error);
      Alert.alert(t('common.error'), t('onboarding.permissionError'));
    }
  };

  const handleNext = async () => {
    if (currentStep === steps.length - 1) {
      if (!permissionsGranted) {
        await requestPermissions();
        return;
      }
      await setOnboardingComplete();
      onComplete();
    } else {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleSkip = async () => {
    if (currentStep === steps.length - 1) {
      await requestPermissions();
    } else {
      setCurrentStep(steps.length - 1);
    }
  };

  const currentStepData = steps[currentStep];

  return (
    <View style={styles.container}>
      {/* Background decoration */}
      <View style={styles.bgDecoration1} />
      <View style={styles.bgDecoration2} />

      {/* Skip button */}
      {currentStep < steps.length - 1 && (
        <TouchableOpacity style={styles.skipButton} onPress={handleSkip}>
          <Text style={styles.skipText}>{t('common.skip')}</Text>
        </TouchableOpacity>
      )}

      {/* Content */}
      <View style={styles.content}>
        {currentStep === 0 ? (
          <View style={styles.mascotContainer}>
            <Image 
              source={require('../assets/images/mascot.png')} 
              style={styles.mascotImage}
              resizeMode="contain"
            />
          </View>
        ) : (
          <View style={styles.iconContainer}>
            <Ionicons name={currentStepData.icon as keyof typeof Ionicons.glyphMap} size={64} color={Colors.primary} />
          </View>
        )}

        <Text style={styles.title}>{currentStepData.title}</Text>
        <Text style={styles.description}>{currentStepData.description}</Text>

        {/* StudyBuddy highlight */}
        {currentStepData.highlight && (
          <View style={styles.highlightContainer}>
            <Text style={styles.highlightText}>{currentStepData.highlight}</Text>
          </View>
        )}

        {/* Permission status */}
        {currentStepData.isPermission && permissionsGranted && (
          <View style={styles.permissionGranted}>
            <Text style={styles.permissionGrantedText}>{t('onboarding.permissionsGranted')}</Text>
          </View>
        )}
      </View>

      {/* Dots indicator */}
      <View style={styles.dotsContainer}>
        {steps.map((_, index) => (
          <View
            key={index}
            style={[
              styles.dot,
              index === currentStep && styles.dotActive,
            ]}
          />
        ))}
      </View>

      {/* Button */}
      <TouchableOpacity style={styles.button} onPress={handleNext}>
        <Text style={styles.buttonText}>
          {currentStep === steps.length - 1
            ? permissionsGranted
              ? t('common.start')
              : t('common.grantPermission')
            : t('common.continue')}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 40,
  },
  bgDecoration1: {
    position: 'absolute',
    top: -100,
    right: -100,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: Colors.primary,
    opacity: 0.1,
  },
  bgDecoration2: {
    position: 'absolute',
    bottom: -50,
    left: -80,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: Colors.accent,
    opacity: 0.1,
  },
  skipButton: {
    alignSelf: 'flex-end',
    padding: 8,
  },
  skipText: {
    color: Colors.textSecondary,
    fontSize: 16,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mascotContainer: {
    width: 180,
    height: 180,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 40,
  },
  mascotImage: {
    width: '100%',
    height: '100%',
  },
  iconContainer: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: Colors.backgroundSecondary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 40,
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  icon: {
    fontSize: 64,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    textAlign: 'center',
    marginBottom: 16,
  },
  description: {
    fontSize: 16,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    paddingHorizontal: 20,
  },
  permissionGranted: {
    marginTop: 24,
    paddingVertical: 12,
    paddingHorizontal: 24,
    backgroundColor: Colors.success + '20',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.success,
  },
  permissionGrantedText: {
    color: Colors.success,
    fontSize: 16,
    fontWeight: '600',
  },
  highlightContainer: {
    marginTop: 24,
    paddingVertical: 12,
    paddingHorizontal: 24,
    backgroundColor: Colors.success + '15',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.success + '40',
  },
  highlightText: {
    color: Colors.success,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  dotsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 40,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.backgroundTertiary,
    marginHorizontal: 6,
  },
  dotActive: {
    backgroundColor: Colors.primary,
    width: 30,
  },
  button: {
    backgroundColor: Colors.primary,
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: 'center',
  },
  buttonText: {
    color: Colors.textPrimary,
    fontSize: 18,
    fontWeight: '600',
  },
});

export default OnboardingScreen;
