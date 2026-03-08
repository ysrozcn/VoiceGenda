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
  
  // iOS için iosClientId de gerekli (GoogleService-Info.plist'ten REVERSED_CLIENT_ID)
  // Eğer GoogleService-Info.plist yoksa, environment variable'dan oku
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '';
  
  GoogleSignin.configure({
    webClientId: GOOGLE_WEB_CLIENT_ID,
    // iOS için client ID (GoogleService-Info.plist'teki REVERSED_CLIENT_ID)
    // Eğer boşsa, GoogleService-Info.plist dosyasından otomatik okunur
    ...(Platform.OS === 'ios' && iosClientId ? { iosClientId } : {}),
  });
  isGoogleSignInAvailable = true;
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
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Auth state listener - giriş yapınca Firestore'a email sync
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setLoading(false);
      if (firebaseUser?.uid) {
        syncUserProfile(firebaseUser.uid, firebaseUser.email ?? undefined).catch(() => {});
      }
    });

    return unsubscribe;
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
        'Kullanılamıyor',
        'Google ile giriş Expo Go\'da çalışmaz. Development build kullanmanız gerekiyor.'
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
      setError('Apple ile giriş sadece iOS cihazlarda kullanılabilir');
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
        setError('Apple ile giriş yapılamadı');
      }
      throw err;
    } finally {
      setLoading(false);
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

// Firebase hata mesajlarını Türkçe'ye çevir
function getErrorMessage(errorCode: string): string {
  switch (errorCode) {
    case 'auth/invalid-email':
      return 'Geçersiz e-posta adresi';
    case 'auth/user-disabled':
      return 'Bu hesap devre dışı bırakılmış';
    case 'auth/user-not-found':
      return 'Bu e-posta ile kayıtlı kullanıcı bulunamadı';
    case 'auth/wrong-password':
      return 'Hatalı şifre';
    case 'auth/email-already-in-use':
      return 'Bu e-posta adresi zaten kullanımda';
    case 'auth/weak-password':
      return 'Şifre en az 6 karakter olmalıdır';
    case 'auth/too-many-requests':
      return 'Çok fazla başarısız deneme. Lütfen daha sonra tekrar deneyin';
    case 'auth/network-request-failed':
      return 'İnternet bağlantısı yok';
    case 'auth/requires-recent-login':
      return 'Bu işlem için yeniden giriş yapmanız gerekiyor';
    case 'auth/invalid-credential':
      return 'E-posta veya şifre hatalı';
    default:
      return 'Bir hata oluştu. Lütfen tekrar deneyin';
  }
}

function getGoogleErrorMessage(errorCode: string): string {
  switch (errorCode) {
    case 'SIGN_IN_CANCELLED':
      return 'Giriş iptal edildi';
    case 'IN_PROGRESS':
      return 'Giriş işlemi devam ediyor';
    case 'PLAY_SERVICES_NOT_AVAILABLE':
      return 'Google Play Hizmetleri kullanılamıyor';
    default:
      return 'Google ile giriş yapılamadı';
  }
}
