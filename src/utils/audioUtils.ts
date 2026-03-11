import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system/legacy';
import { trimAudio } from '@siteed/expo-audio-studio';
import { getCachedAudioUri } from './audioCache';

/** Maksimum kayıt süresi: 60 dakika */
export const MAX_RECORDING_DURATION_SEC = 60 * 60;

/** API'ye güvenli gönderim için parça başına maksimum süre: 25 dakika */
export const AUDIO_CHUNK_DURATION_SEC = 25 * 60;

/**
 * Ses dosyasının süresini saniye cinsinden döndürür.
 * Remote URL ise önce cache'e indirilir.
 */
export const getAudioDuration = async (audioUri: string): Promise<number> => {
  try {
    const localUri = await getCachedAudioUri(audioUri);
    const { sound } = await Audio.Sound.createAsync(
      { uri: localUri },
      { shouldPlay: false }
    );
    const status = await sound.getStatusAsync();
    await sound.unloadAsync();
    if (status.isLoaded && status.durationMillis != null) {
      return Math.ceil(status.durationMillis / 1000);
    }
    return 0;
  } catch {
    return 0;
  }
};

/**
 * Ses dosyasını parçalara böler. Her parça en fazla chunkDurationSec saniye.
 * @siteed/expo-audio-studio trimAudio kullanır.
 */
export const splitAudioIntoChunks = async (
  audioUri: string,
  totalDurationSec: number,
  chunkDurationSec: number = AUDIO_CHUNK_DURATION_SEC
): Promise<string[] | null> => {
  try {
    const localUri = await getCachedAudioUri(audioUri);
    const chunkUris: string[] = [];
    let startSec = 0;

    while (startSec < totalDurationSec) {
      const duration = Math.min(chunkDurationSec, totalDurationSec - startSec);
      const endSec = startSec + duration;
      const startTimeMs = Math.floor(startSec * 1000);
      const endTimeMs = Math.floor(endSec * 1000);

      const result = await trimAudio({
        fileUri: localUri,
        startTimeMs,
        endTimeMs,
        outputFormat: { format: 'wav' },
      });

      chunkUris.push(result.uri);
      startSec = endSec;
    }

    return chunkUris;
  } catch (error) {
    console.warn('Ses bölme başarısız:', error);
    return null;
  }
};

/**
 * Bölme işlemi sonrası geçici parça dosyalarını siler.
 */
export const cleanupChunkFiles = async (chunkUris: string[]): Promise<void> => {
  for (const uri of chunkUris) {
    try {
      const path = uri.replace(/^file:\/\//, '');
      const info = await FileSystem.getInfoAsync(path);
      if (info.exists) {
        await FileSystem.deleteAsync(path, { idempotent: true });
      }
    } catch {
      // Sessizce geç
    }
  }
};
