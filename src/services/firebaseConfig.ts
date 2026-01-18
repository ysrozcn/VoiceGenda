import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeAuth, getAuth } from 'firebase/auth';

// Firebase configuration - .env dosyasından oku
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// Firebase App başlatma
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Auth başlatma
// Not: Expo Go'da getReactNativePersistence kullanılamıyor
// Production build'de veya development build'de düzgün çalışır
let auth: ReturnType<typeof getAuth>;
try {
  auth = initializeAuth(app);
} catch (error) {
  // Auth zaten başlatılmışsa mevcut instance'ı al
  auth = getAuth(app);
}

export { app, auth };

// Google Sign-In için web client ID
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '';
