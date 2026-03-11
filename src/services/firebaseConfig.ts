import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { initializeAuth, getAuth, Auth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Firebase v9+ için React Native persistence
// getReactNativePersistence Firebase v10+ ile geldi
let getReactNativePersistence: any;
try {
  // Önce react-native path'inden dene
  getReactNativePersistence = require('firebase/auth/react-native').getReactNativePersistence;
} catch {
  try {
    // Alternatif: direkt auth'dan dene (Firebase v12+)
    getReactNativePersistence = require('firebase/auth').getReactNativePersistence;
  } catch {
    console.warn('getReactNativePersistence bulunamadı - persistence olmadan devam edilecek');
    getReactNativePersistence = null;
  }
}

// Firebase configuration - .env dosyasından oku
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || '',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || 'voicegenda.firebasestorage.app',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '',
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID || '',
};

// Firebase config validation
const isFirebaseConfigValid = () => {
  return !!(
    firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
  );
};

// Firebase App başlatma
let app: FirebaseApp;
try {
  if (!isFirebaseConfigValid()) {
    console.error('Firebase config eksik! Environment variable\'lar kontrol edilmeli.');
    throw new Error('Firebase configuration is missing required fields');
  }
  
  app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
} catch (error) {
  console.error('Firebase initialization error:', error);
  // Fallback: Boş config ile başlat (hata gösterilecek)
  app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
}

// Auth başlatma - AsyncStorage persistence ile
// Bu sayede kullanıcı giriş yaptıktan sonra uygulama kapanıp açılsa bile giriş durumu korunur
let auth: Auth;
try {
  // getReactNativePersistence varsa persistence ile başlat
  if (getReactNativePersistence) {
    auth = initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
    console.log('✅ Firebase Auth başlatıldı - AsyncStorage persistence aktif');
  } else {
    // Fallback: persistence olmadan başlat
    auth = initializeAuth(app);
    console.warn('⚠️ Firebase Auth persistence olmadan başlatıldı (getReactNativePersistence bulunamadı)');
  }
} catch (error: any) {
  // Auth zaten başlatılmışsa mevcut instance'ı al
  if (error.code === 'auth/already-initialized') {
    auth = getAuth(app);
    console.log('✅ Firebase Auth zaten başlatılmış - mevcut instance kullanılıyor');
  } else {
    console.error('Auth initialization error:', error);
    // Fallback: persistence olmadan başlat
    try {
      auth = getAuth(app);
    } catch (fallbackError) {
      // Son çare: persistence olmadan initialize et
      auth = initializeAuth(app);
      console.warn('⚠️ Firebase Auth persistence olmadan başlatıldı (fallback)');
    }
  }
}

// Firestore
const db = getFirestore(app);

export { app, auth, db };

// Google Sign-In için web client ID
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '';
