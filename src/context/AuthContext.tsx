import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  GoogleAuthProvider,
  signInWithCredential,
  OAuthProvider,
  deleteUser,
} from 'firebase/auth';
import i18n from '../i18n';
import { auth, GOOGLE_WEB_CLIENT_ID } from '../services/firebaseConfig';
import { syncUserProfile } from '../services/userService';
import { Platform, Alert } from 'react-native';

// Apple Authentication import
import * as AppleAuthentication from 'expo-apple-authentication';

// Google Sign-In - Expo Go'da çalışmaz, sadece development/production build'de çalışır
let GoogleSignin: any = null;
let isGoogleSignInAvailable = false;

try {
  // Dynamic import - Expo Go'da hata vermemesi için
  const googleSignIn = require('@react-native-google-signin/google-signin');
  GoogleSignin = googleSignIn.GoogleSignin;
  
  const webClientId = GOOGLE_WEB_CLIENT_ID || '';
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '';
  
  // iOS: googleServicesFile veya iosClientId gerekli; yoksa configure etme (crash önlenir)
  const canConfigure =
    webClientId &&
    (Platform.OS !== 'ios' || !!iosClientId);
  
  if (canConfigure) {
    GoogleSignin.configure({
      webClientId,
      ...(Platform.OS === 'ios' && iosClientId ? { iosClientId } : {}),
    });
    isGoogleSignInAvailable = true;
  } else if (Platform.OS === 'ios') {
    console.log('Google Sign-In: iOS için EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID veya GoogleService-Info.plist gerekli.');
  }
} catch (e) {
  console.log('Google Sign-In not available (expected in Expo Go)');
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  updateProfile: (displayName: string) => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let resolved = false;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      resolved = true;
      setUser(firebaseUser);
      setLoading(false);
      if (firebaseUser?.uid) {
        syncUserProfile(firebaseUser.uid, firebaseUser.email ?? undefined).catch(() => {});
      }
    });

    const fallbackTimer = setTimeout(() => {
      if (!resolved) {
        console.warn('onAuthStateChanged timed out, proceeding without auth');
        setLoading(false);
      }
    }, 5000);

    return () => {
      clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, []);

  // Email/Password ile giriş
  const signIn = async (email: string, password: string) => {
    try {
      setLoading(true);
      setError(null);
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err: any) {
      setError(getErrorMessage(err.code));
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Email/Password ile kayıt
  const signUp = async (email: string, password: string, displayName: string) => {
    try {
      setLoading(true);
      setError(null);
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      
      // Kullanıcı adını güncelle
      await updateProfile(userCredential.user, { displayName });
    } catch (err: any) {
      setError(getErrorMessage(err.code));
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Çıkış yap
  const signOut = async () => {
    try {
      setLoading(true);
      await firebaseSignOut(auth);
      
      // Google oturumunu da kapat
      if (isGoogleSignInAvailable && GoogleSignin) {
        try {
          await GoogleSignin.signOut();
        } catch (e) {
          // Google ile giriş yapılmamış olabilir
        }
      }
    } catch (err: any) {
      setError(getErrorMessage(err.code));
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Google ile giriş
  const signInWithGoogle = async () => {
    if (!isGoogleSignInAvailable || !GoogleSignin) {
      Alert.alert(
        i18n.t('auth.unavailable'),
        i18n.t('auth.googleSignInExpoMessage')
      );
      return;
    }
    
    try {
      setLoading(true);
      setError(null);
      
      // Google Play Services kontrolü
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      
      // Google ile giriş
      const signInResult = await GoogleSignin.signIn();
      const idToken = signInResult.data?.idToken;
      
      if (!idToken) {
        throw new Error('Google ID token alınamadı');
      }
      
      // Firebase credential oluştur
      const googleCredential = GoogleAuthProvider.credential(idToken);
      
      // Firebase ile giriş
      await signInWithCredential(auth, googleCredential);
    } catch (err: any) {
      console.error('Google Sign-In Error:', err);
      setError(getGoogleErrorMessage(err.code || err.message));
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Apple ile giriş (sadece iOS)
  const signInWithApple = async () => {
    if (Platform.OS !== 'ios') {
      setError(i18n.t('auth.appleSignInOnlyIOS'));
      return;
    }

    try {
      setLoading(true);
      setError(null);
      
      // Apple ile giriş
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      
      // Firebase credential oluştur
      const provider = new OAuthProvider('apple.com');
      const oAuthCredential = provider.credential({
        idToken: credential.identityToken!,
        rawNonce: credential.authorizationCode!,
      });
      
      // Firebase ile giriş
      const userCredential = await signInWithCredential(auth, oAuthCredential);
      
      // İsim bilgisi varsa güncelle
      if (credential.fullName?.givenName && !userCredential.user.displayName) {
        const displayName = [credential.fullName.givenName, credential.fullName.familyName]
          .filter(Boolean)
          .join(' ');
        await updateProfile(userCredential.user, { displayName });
      }
    } catch (err: any) {
      console.error('Apple Sign-In Error:', err);
      if (err.code !== 'ERR_CANCELED') {
        setError(i18n.t('auth.appleSignInFailed'));
      }
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Profil güncelle (display name)
  const updateProfileHandler = async (displayName: string) => {
    try {
      if (user) {
        await updateProfile(user, { displayName: displayName.trim() });
      }
    } catch (err: any) {
      setError(getErrorMessage(err.code));
      throw err;
    }
  };

  // Hesabı sil
  const deleteAccount = async () => {
    try {
      setLoading(true);
      if (user) {
        await deleteUser(user);
      }
    } catch (err: any) {
      setError(getErrorMessage(err.code));
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const clearError = () => setError(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        signIn,
        signUp,
        signOut,
        signInWithGoogle,
        signInWithApple,
        deleteAccount,
        updateProfile: updateProfileHandler,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

function getErrorMessage(errorCode: string): string {
  const keyMap: Record<string, string> = {
    'auth/invalid-email': 'auth.invalidEmail',
    'auth/user-disabled': 'auth.userDisabled',
    'auth/user-not-found': 'auth.userNotFound',
    'auth/wrong-password': 'auth.wrongPassword',
    'auth/email-already-in-use': 'auth.emailInUse',
    'auth/weak-password': 'auth.weakPassword',
    'auth/too-many-requests': 'auth.tooManyRequests',
    'auth/network-request-failed': 'auth.networkError',
    'auth/requires-recent-login': 'auth.requiresRecentLogin',
    'auth/invalid-credential': 'auth.invalidCredential',
  };
  return i18n.t(keyMap[errorCode] || 'auth.genericError');
}

function getGoogleErrorMessage(errorCode: string): string {
  const keyMap: Record<string, string> = {
    'SIGN_IN_CANCELLED': 'auth.signInCancelled',
    'IN_PROGRESS': 'auth.signInProgress',
    'PLAY_SERVICES_NOT_AVAILABLE': 'auth.playServicesUnavailable',
  };
  return i18n.t(keyMap[errorCode] || 'auth.googleSignInFailed');
}
