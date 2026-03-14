/**
 * Firebase Storage servisi - dosya yükleme, email ile path
 * Bucket: voicegenda.firebasestorage.app
 * React Native'da Blob kısıtı nedeniyle yükleme Cloud Function (uploadBase64ToStorage) üzerinden yapılıyor.
 */
import { getStorage, ref, getDownloadURL, deleteObject } from 'firebase/storage';
import { app, auth } from './firebaseConfig';
import * as FileSystem from 'expo-file-system/legacy';

const BUCKET = 'voicegenda.firebasestorage.app';

const getStorageRef = () => {
  const { getStorage } = require('firebase/storage');
  return getStorage(app, `gs://${BUCKET}`);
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
 * React Native'da getFunctions RN'de çalışmadığı için callable'a doğrudan HTTP ile istek atıyoruz.
 * Body: { data: { base64, path, contentType } }, yanıt: { result: { downloadUrl } }.
 */
const uploadFileViaCallable = async (
  storagePath: string,
  localUri: string,
  contentType: string
): Promise<string> => {
  const user = auth.currentUser;
  if (__DEV__) console.log('[Storage] currentUser:', user ? user.uid : 'null');
  if (!user) throw new Error('STORAGE_ERR: currentUser yok - giriş yapılmamış.');
  const idToken = await user.getIdToken(true);
  if (__DEV__) console.log('[Storage] idToken:', idToken ? 'var' : 'yok');
  if (!idToken) throw new Error('STORAGE_ERR: Token alınamadı.');

  const base64 = await readFileAsBase64(localUri);
  // 2nd gen bazen Cloud Run URL döner; Console'daki trigger URL'yi EXPO_PUBLIC_CLOUD_FUNCTION_UPLOAD_URL ile verebilirsin
  const url =
    process.env.EXPO_PUBLIC_CLOUD_FUNCTION_UPLOAD_URL ||
    `https://us-central1-${(app.options as { projectId?: string })?.projectId || 'voicegenda'}.cloudfunctions.net/uploadBase64ToStorage`;

  if (__DEV__) console.log('[Storage] Callable URL:', url?.substring(0, 50) + '...');

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      data: { base64, path: storagePath, contentType },
    }),
  });

  const text = await res.text();
  if (__DEV__) {
    console.log('[Storage] Response status:', res.status);
    console.log('[Storage] Response body (first 300 chars):', text.substring(0, 300));
  }
  type CallableResponse = { result?: { downloadUrl?: string }; error?: { message?: string; code?: string } };
  let json: CallableResponse | null = null;
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) {
    try {
      json = JSON.parse(text) as CallableResponse;
    } catch {
      // response looked like JSON but failed to parse
    }
  }
  if (__DEV__ && json?.error) console.log('[Storage] Sunucu error:', JSON.stringify(json.error));
  if (!json) {
    const snippet = trimmed.substring(0, 80);
    throw new Error(
      `Storage yanıtı JSON değil (${res.status}). Sunucu muhtemelen hata sayfası döndü. URL doğru mu? ${snippet}...`
    );
  }
  if (!res.ok) {
    const msg = json.error?.message || res.statusText || 'Storage upload failed';
    if (__DEV__) console.log('[Storage] Hata mesajı:', msg, 'error obj:', json.error);
    throw new Error(msg);
  }
  if (!json.result?.downloadUrl) throw new Error('Storage upload: download URL alınamadı.');
  return json.result.downloadUrl;
};

const uploadFile = uploadFileViaCallable;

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
  const basePath = getBasePath(userEmail, userId);
  const ext = localUri.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/)?.[1] || 'm4a';
  return uploadFile(`${basePath}recordings/${noteId}.${ext}`, localUri, `audio/${ext}`);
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
  const basePath = getBasePath(userEmail, userId);
  const safeName = (fileName || 'document').replace(/[^a-zA-Z0-9.-]/g, '_');
  return uploadFile(`${basePath}documents/${docId}_${safeName}`, localUri, 'application/pdf');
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
  const basePath = getBasePath(userEmail, userId);
  const ext = localUri.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/)?.[1] || 'm4a';
  return uploadFile(`${basePath}study_sessions/${sessionId}.${ext}`, localUri, `audio/${ext}`);
};

// --- Fallback: cloud yüklenemezse local path kullan (mevcut upload koduna dokunulmaz) ---

/**
 * Önce cloud'a yüklemeyi dene; başarısız olursa undefined döner, çağıran localUri kullanır.
 */
export const uploadStudyDocumentWithFallback = async (
  localUri: string,
  docId: string,
  fileName: string,
  userEmail: string | null | undefined,
  userId: string
): Promise<string | undefined> => {
  try {
    return await uploadStudyDocument(localUri, docId, fileName, userEmail, userId);
  } catch (e) {
    if (__DEV__) console.warn('[Storage] PDF cloud yükleme başarısız, local kullanılacak:', (e as Error)?.message);
    return undefined;
  }
};

/**
 * Önce cloud'a yükle; başarısız olursa localUri döner (session/note local'de saklanır).
 */
export const uploadStudySessionAudioWithFallback = async (
  localUri: string,
  sessionId: string,
  userEmail: string | null | undefined,
  userId: string
): Promise<string> => {
  try {
    return await uploadStudySessionAudio(localUri, sessionId, userEmail, userId);
  } catch (e) {
    if (__DEV__) console.warn('[Storage] Study session ses cloud yükleme başarısız, local kullanılacak:', (e as Error)?.message);
    return localUri;
  }
};

/**
 * Önce cloud'a yükle; başarısız olursa localUri döner (premium not local'de saklanır).
 */
export const uploadRecordingWithFallback = async (
  localUri: string,
  noteId: string,
  userEmail: string | null | undefined,
  userId: string
): Promise<string> => {
  try {
    return await uploadRecording(localUri, noteId, userEmail, userId);
  } catch (e) {
    if (__DEV__) console.warn('[Storage] Ses kaydı cloud yükleme başarısız, local kullanılacak:', (e as Error)?.message);
    return localUri;
  }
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
