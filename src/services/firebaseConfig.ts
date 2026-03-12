import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { initializeAuth, getAuth, Auth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Firebase v9+ için React Native persistence
let getReactNativePersistence: any;
try {
  getReactNativePersistence = require('firebase/auth/react-native').getReactNativePersistence;
} catch {
  try {
    getReactNativePersistence = require('firebase/auth').getReactNativePersistence;
  } catch {
    getReactNativePersistence = null;
  }
}

// Firebase configuration - EXPO_PUBLIC_* env vars (EAS build için EAS Secrets'ta tanımlanmalı)
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? 'voicegenda.firebasestorage.app',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '',
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID ?? '',
};

const isFirebaseConfigValid = () =>
  !!(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId);

// Firebase App - asla throw etme, production'da siyah ekran önleme
let app: FirebaseApp;
let auth: Auth;
let db: ReturnType<typeof getFirestore>;

try {
  app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  if (!isFirebaseConfigValid()) {
    if (__DEV__) {
      console.warn('Firebase config eksik - EAS production build için EAS Secrets\'ta EXPO_PUBLIC_FIREBASE_* tanımlayın');
    }
  }

  try {
    auth = getReactNativePersistence
      ? initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) })
      : initializeAuth(app);
  } catch (authErr: any) {
    auth = authErr?.code === 'auth/already-initialized' ? getAuth(app) : getAuth(app);
  }

  db = getFirestore(app);
} catch (err) {
  if (__DEV__) console.error('Firebase init error:', err);
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

export { app, auth, db };
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';
