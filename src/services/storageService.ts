/**
 * Firebase Storage servisi - dosya yükleme, email ile path
 * Bucket: voicegenda.firebasestorage.app
 */
import { getStorage, ref, uploadString, getDownloadURL, deleteObject } from 'firebase/storage';
import { app } from './firebaseConfig';
import * as FileSystem from 'expo-file-system/legacy';

const BUCKET = 'voicegenda.firebasestorage.app';

const getStorageRef = () => {
  const storage = getStorage(app, `gs://${BUCKET}`);
  return storage;
};

const sanitizeEmail = (email: string | null | undefined): string => {
  if (!email || !email.trim()) return 'anonymous';
  return email
    .trim()
    .toLowerCase()
    .replace(/@/g, '_at_')
    .replace(/\./g, '_dot_')
    .replace(/[^a-z0-9_-]/g, '_');
};

const getBasePath = (userEmail: string | null | undefined, userId: string): string => {
  const emailPart = sanitizeEmail(userEmail);
  return `users/${emailPart}_${userId}/`;
};

const readFileAsBase64 = async (localUri: string): Promise<string> => {
  return FileSystem.readAsStringAsync(localUri, {
    encoding: (FileSystem as any).EncodingType?.Base64 || 'base64',
  });
};

/**
 * Ses kaydını Storage'a yükle
 * Path: users/{email}_{userId}/recordings/{noteId}.m4a
 */
export const uploadRecording = async (
  localUri: string,
  noteId: string,
  userEmail: string | null | undefined,
  userId: string
): Promise<string> => {
  const storage = getStorageRef();
  const basePath = getBasePath(userEmail, userId);
  const ext = localUri.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/)?.[1] || 'm4a';
  const storageRef = ref(storage, `${basePath}recordings/${noteId}.${ext}`);

  const base64 = await readFileAsBase64(localUri);
  await uploadString(storageRef, base64, 'base64', { contentType: `audio/${ext}` });
  return getDownloadURL(storageRef);
};

/**
 * StudyBuddy PDF'ini Storage'a yükle
 * Path: users/{email}_{userId}/documents/{docId}.pdf
 */
export const uploadStudyDocument = async (
  localUri: string,
  docId: string,
  fileName: string,
  userEmail: string | null | undefined,
  userId: string
): Promise<string> => {
  const storage = getStorageRef();
  const basePath = getBasePath(userEmail, userId);
  const safeName = (fileName || 'document').replace(/[^a-zA-Z0-9.-]/g, '_');
  const storageRef = ref(storage, `${basePath}documents/${docId}_${safeName}`);

  const base64 = await readFileAsBase64(localUri);
  await uploadString(storageRef, base64, 'base64', { contentType: 'application/pdf' });
  return getDownloadURL(storageRef);
};

/**
 * StudyBuddy oturum sesini Storage'a yükle
 * Path: users/{email}_{userId}/study_sessions/{sessionId}.m4a
 */
export const uploadStudySessionAudio = async (
  localUri: string,
  sessionId: string,
  userEmail: string | null | undefined,
  userId: string
): Promise<string> => {
  const storage = getStorageRef();
  const basePath = getBasePath(userEmail, userId);
  const ext = localUri.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/)?.[1] || 'm4a';
  const storageRef = ref(storage, `${basePath}study_sessions/${sessionId}.${ext}`);

  const base64 = await readFileAsBase64(localUri);
  await uploadString(storageRef, base64, 'base64', { contentType: `audio/${ext}` });
  return getDownloadURL(storageRef);
};

/**
 * Storage URL'den dosyayı sil (path'i URL'den çıkar)
 * URL format: .../o/{encodedPath}?alt=media&token=...
 */
export const deleteStorageFile = async (downloadUrl: string): Promise<void> => {
  try {
    const storage = getStorageRef();
    const match = downloadUrl.match(/\/o\/(.+?)\?/);
    if (!match) return;
    const path = decodeURIComponent(match[1]);
    const storageRef = ref(storage, path);
    await deleteObject(storageRef);
  } catch (error) {
    console.warn('[Storage] Silme hatası:', error);
  }
};

export const isStorageUrl = (uri: string): boolean =>
  uri.startsWith('https://firebasestorage.googleapis.com/');
