import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { initializeAuth, getAuth, Auth } from 'firebase/auth';

// Firebase configuration - .env dosyasından oku
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || '',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || '',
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

// Auth başlatma
// Not: Expo Go'da getReactNativePersistence kullanılamıyor
// Production build'de veya development build'de düzgün çalışır
let auth: Auth;
try {
  auth = initializeAuth(app);
} catch (error: any) {
  // Auth zaten başlatılmışsa mevcut instance'ı al
  if (error.code === 'auth/already-initialized') {
    auth = getAuth(app);
  } else {
    console.error('Auth initialization error:', error);
    auth = getAuth(app);
  }
}

export { app, auth };

// Google Sign-In için web client ID
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '';
