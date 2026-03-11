/**
 * Ses dosyaları için cache - URL'den indirilen dosyalar local cache'de tutulur,
 * her dinlemede tekrar indirilmez.
 */
import * as FileSystem from 'expo-file-system/legacy';

const CACHE_DIR = (FileSystem as any).cacheDirectory + 'audio_cache/';

const isRemoteUri = (uri: string): boolean =>
  uri.startsWith('http://') || uri.startsWith('https://');

const getCacheKey = (uri: string): string => {
  const hash = uri.split('').reduce((acc, char) => {
    return ((acc << 5) - acc + char.charCodeAt(0)) | 0;
  }, 0);
  const ext = uri.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/)?.[1] || 'm4a';
  return `cache_${Math.abs(hash).toString(36)}.${ext}`;
};

let cacheDirReady = false;

const ensureCacheDir = async (): Promise<void> => {
  if (cacheDirReady) return;
  try {
    const info = await FileSystem.getInfoAsync(CACHE_DIR);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(CACHE_DIR, { intermediates: true });
    }
    cacheDirReady = true;
  } catch (e) {
    console.warn('[AudioCache] Cache dizini oluşturulamadı:', e);
  }
};

/**
 * Ses URI'si için local path döndürür.
 * - file:// ise aynen döner
 * - https:// ise cache'e indirir (varsa cache'den kullanır) ve file:// path döner
 */
export const getCachedAudioUri = async (uri: string): Promise<string> => {
  if (!isRemoteUri(uri)) {
    return uri;
  }

  await ensureCacheDir();
  const cacheKey = getCacheKey(uri);
  const cachedPath = CACHE_DIR + cacheKey;

  const toFileUri = (p: string) => (p.startsWith('file://') ? p : `file://${p}`);

  try {
    const info = await FileSystem.getInfoAsync(cachedPath);
    if (info.exists) {
      return toFileUri(cachedPath);
    }
  } catch {
    // Cache kontrolü başarısız, indir
  }

  try {
    await FileSystem.downloadAsync(uri, cachedPath);
    return toFileUri(cachedPath);
  } catch (error) {
    console.error('[AudioCache] İndirme hatası:', error);
    throw error;
  }
};
