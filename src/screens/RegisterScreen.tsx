import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import {
  AppleAuthenticationButton,
  AppleAuthenticationButtonType,
  AppleAuthenticationButtonStyle,
} from 'expo-apple-authentication';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors } from '../constants/colors';
import { useAuth } from '../context/AuthContext';
import { AuthStackParamList } from '../navigation/types';

type NavigationProp = NativeStackNavigationProp<AuthStackParamList, 'Register'>;

const RegisterScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp>();
  const { signUp, signInWithGoogle, signInWithApple, loading, error, clearError } = useAuth();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [localError, setLocalError] = useState('');
  const [appleAuthAvailable, setAppleAuthAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    if (Platform.OS === 'ios') {
      AppleAuthentication.isAvailableAsync().then((ok) => {
        if (active) setAppleAuthAvailable(ok);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  const validateForm = () => {
    if (!displayName.trim()) {
      setLocalError(t('auth.nameRequired'));
      return false;
    }
    if (!email.trim()) {
      setLocalError(t('auth.emailRequired'));
      return false;
    }
    if (!password) {
      setLocalError(t('auth.passwordRequired'));
      return false;
    }
    if (password.length < 6) {
      setLocalError(t('auth.passwordMinLength'));
      return false;
    }
    if (password !== confirmPassword) {
      setLocalError(t('auth.passwordMismatch'));
      return false;
    }
    setLocalError('');
    return true;
  };

  const handleRegister = async () => {
    if (!validateForm()) return;
    
    try {
      clearError();
      await signUp(email.trim(), password, displayName.trim());
    } catch (err) {
      // Error is handled by AuthContext
    }
  };

  const handleGoogleLogin = async () => {
    try {
      clearError();
      await signInWithGoogle();
    } catch (err) {
      // Error is handled by AuthContext
    }
  };

  const handleAppleLogin = () => {
    void (async () => {
      try {
        clearError();
        await signInWithApple();
      } catch (err) {
        // Error is handled by AuthContext
      }
    })();
  };

  const displayError = localError || error;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          isTablet && styles.scrollContentTablet,
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.content, isTablet && styles.contentTablet]}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="arrow-back" size={24} color={Colors.textPrimary} />
            </TouchableOpacity>
            <Text style={[styles.title, isTablet && styles.titleTablet]}>{t('auth.createAccount')}</Text>
            <Text style={[styles.subtitle, isTablet && styles.subtitleTablet]}>
              {t('auth.welcomeToVoiceGenda')}
            </Text>
          </View>

          {/* Form */}
          <View style={styles.form}>
            {/* Display Name */}
            <View style={styles.inputContainer}>
              <Ionicons
                name="person-outline"
                size={20}
                color={Colors.textSecondary}
                style={styles.inputIcon}
              />
              <TextInput
                style={[styles.input, isTablet && styles.inputTablet]}
                placeholder={t('auth.name')}
                placeholderTextColor={Colors.textMuted}
                value={displayName}
                onChangeText={(text) => {
                  setDisplayName(text);
                  setLocalError('');
                  clearError();
                }}
                autoCapitalize="words"
              />
            </View>

            {/* Email */}
            <View style={styles.inputContainer}>
              <Ionicons
                name="mail-outline"
                size={20}
                color={Colors.textSecondary}
                style={styles.inputIcon}
              />
              <TextInput
                style={[styles.input, isTablet && styles.inputTablet]}
                placeholder={t('auth.email')}
                placeholderTextColor={Colors.textMuted}
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  setLocalError('');
                  clearError();
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            {/* Password */}
            <View style={styles.inputContainer}>
              <Ionicons
                name="lock-closed-outline"
                size={20}
                color={Colors.textSecondary}
                style={styles.inputIcon}
              />
              <TextInput
                style={[styles.input, isTablet && styles.inputTablet]}
                placeholder={t('auth.password')}
                placeholderTextColor={Colors.textMuted}
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  setLocalError('');
                  clearError();
                }}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                style={styles.eyeIcon}
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={Colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            {/* Confirm Password */}
            <View style={styles.inputContainer}>
              <Ionicons
                name="lock-closed-outline"
                size={20}
                color={Colors.textSecondary}
                style={styles.inputIcon}
              />
              <TextInput
                style={[styles.input, isTablet && styles.inputTablet]}
                placeholder={t('auth.passwordRepeat')}
                placeholderTextColor={Colors.textMuted}
                value={confirmPassword}
                onChangeText={(text) => {
                  setConfirmPassword(text);
                  setLocalError('');
                  clearError();
                }}
                secureTextEntry={!showConfirmPassword}
              />
              <TouchableOpacity
                onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                style={styles.eyeIcon}
              >
                <Ionicons
                  name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={Colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            {/* Error Message */}
            {displayError ? (
              <View style={styles.errorContainer}>
                <Ionicons name="alert-circle" size={16} color={Colors.error} />
                <Text style={styles.errorText}>{displayError}</Text>
              </View>
            ) : null}

            {/* Data Storage Notice */}
            <View style={styles.dataNotice}>
              <Ionicons name="shield-checkmark" size={18} color={Colors.accentSecondary} style={styles.dataNoticeIcon} />
              <View style={styles.dataNoticeContent}>
                <Text style={styles.dataNoticeTitle}>{t('auth.dataNoticeTitle')}</Text>
                <Text style={styles.dataNoticeBody}>{t('auth.dataNoticeBody')}</Text>
              </View>
            </View>

            {/* Register Button */}
            <TouchableOpacity
              style={[styles.button, styles.primaryButton, loading && styles.buttonDisabled]}
              onPress={handleRegister}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color={Colors.textPrimary} />
              ) : (
                <Text style={styles.buttonText}>{t('auth.register')}</Text>
              )}
            </TouchableOpacity>

            {/* Divider */}
            <View style={styles.divider}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>{t('common.or')}</Text>
              <View style={styles.dividerLine} />
            </View>

            {Platform.OS === 'ios' && appleAuthAvailable ? (
              <View
                style={[loading && styles.socialAuthDisabled]}
                pointerEvents={loading ? 'none' : 'auto'}
              >
                <AppleAuthenticationButton
                  buttonType={AppleAuthenticationButtonType.SIGN_UP}
                  buttonStyle={AppleAuthenticationButtonStyle.WHITE}
                  cornerRadius={12}
                  style={styles.appleAuthButton}
                  onPress={handleAppleLogin}
                />
              </View>
            ) : null}

            <TouchableOpacity
              style={[
                styles.button,
                styles.socialButton,
                styles.googleButton,
                Platform.OS === 'ios' && styles.googleButtonLight,
              ]}
              onPress={handleGoogleLogin}
              disabled={loading}
            >
              <Ionicons name="logo-google" size={20} color="#DB4437" />
              <Text
                style={[
                  styles.socialButtonText,
                  Platform.OS === 'ios' && styles.googleButtonTextLight,
                ]}
              >
                {t('auth.continueWithGoogle')}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Login Link */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>{t('auth.alreadyHaveAccount')}</Text>
            <TouchableOpacity onPress={() => navigation.goBack()}>
              <Text style={styles.footerLink}>{t('auth.login')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  scrollContentTablet: {
    padding: 48,
  },
  content: {
    width: '100%',
  },
  contentTablet: {
    maxWidth: 480,
    alignSelf: 'center',
  },
  header: {
    marginBottom: 32,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.backgroundSecondary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  titleTablet: {
    fontSize: 36,
  },
  subtitle: {
    fontSize: 16,
    color: Colors.textSecondary,
  },
  subtitleTablet: {
    fontSize: 18,
  },
  form: {
    marginBottom: 24,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    height: 52,
    fontSize: 16,
    color: Colors.textPrimary,
  },
  inputTablet: {
    height: 56,
    fontSize: 17,
  },
  eyeIcon: {
    padding: 8,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.error + '15',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  errorText: {
    color: Colors.error,
    fontSize: 14,
    marginLeft: 8,
    flex: 1,
  },
  button: {
    height: 52,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  primaryButton: {
    backgroundColor: Colors.primary,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 24,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
  },
  dividerText: {
    color: Colors.textMuted,
    fontSize: 14,
    marginHorizontal: 16,
  },
  socialButton: {
    backgroundColor: Colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 12,
  },
  googleButton: {},
  googleButtonLight: {
    backgroundColor: '#FFFFFF',
    borderColor: 'rgba(255,255,255,0.22)',
  },
  googleButtonTextLight: {
    color: '#1C1C1E',
  },
  appleAuthButton: {
    width: '100%',
    height: 52,
    marginBottom: 12,
  },
  socialAuthDisabled: {
    opacity: 0.65,
  },
  socialButtonText: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '500',
    marginLeft: 12,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerText: {
    color: Colors.textSecondary,
    fontSize: 14,
  },
  footerLink: {
    color: Colors.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  dataNotice: {
    flexDirection: 'row',
    backgroundColor: Colors.accentSecondary + '12',
    borderWidth: 1,
    borderColor: Colors.accentSecondary + '35',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
    gap: 10,
    alignItems: 'flex-start',
  },
  dataNoticeIcon: {
    marginTop: 1,
    flexShrink: 0,
  },
  dataNoticeContent: {
    flex: 1,
    gap: 4,
  },
  dataNoticeTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.accentSecondary,
    letterSpacing: 0.2,
  },
  dataNoticeBody: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
});

export default RegisterScreen;
