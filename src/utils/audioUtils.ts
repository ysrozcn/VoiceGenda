import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system/legacy';

/** Maksimum kayıt süresi: 60 dakika */
export const MAX_RECORDING_DURATION_SEC = 60 * 60;

/** API'ye güvenli gönderim için parça başına maksimum süre: 25 dakika */
export const AUDIO_CHUNK_DURATION_SEC = 25 * 60;

/**
 * Ses dosyasının süresini saniye cinsinden döndürür.
 */
export const getAudioDuration = async (audioUri: string): Promise<number> => {
  try {
    const { sound } = await Audio.Sound.createAsync(
      { uri: audioUri },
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
 * FFmpeg kullanır; yoksa veya hata olursa null döner.
 */
export const splitAudioIntoChunks = async (
  audioUri: string,
  totalDurationSec: number,
  chunkDurationSec: number = AUDIO_CHUNK_DURATION_SEC
): Promise<string[] | null> => {
  try {
    const { FFmpegKit, ReturnCode } = require('ffmpeg-kit-react-native');

    const rawDir =
      (FileSystem as any).documentDirectory || (FileSystem as any).cacheDirectory;
    if (!rawDir) return null;
    const documentDir = rawDir.replace(/^file:\/\//, '');

    // file:// prefix'ini kaldır (FFmpeg için)
    const inputPath = audioUri.replace(/^file:\/\//, '');

    // Giriş dosyasının uzantısını kullan (-c copy ile format uyumu için)
    const extMatch = inputPath.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/);
    const ext = extMatch ? extMatch[1].toLowerCase() : 'm4a';
    const supportedExt = ['m4a', 'mp4', 'mp3', 'wav', 'webm', 'ogg', 'flac', 'aac'];
    const outputExt = supportedExt.includes(ext) ? ext : 'm4a';

    const chunkUris: string[] = [];
    let startSec = 0;
    let chunkIndex = 0;
    const timestamp = Date.now();

    while (startSec < totalDurationSec) {
      const duration = Math.min(chunkDurationSec, totalDurationSec - startSec);
      const outputPath = `${documentDir}chunk_${timestamp}_${chunkIndex}.${outputExt}`;

      // -ss start -i input -t duration -c copy output (seek before input = hızlı)
      const cmd = `-ss ${startSec} -i "${inputPath}" -t ${duration} -c copy -y "${outputPath}"`;
      const session = await FFmpegKit.execute(cmd);
      const returnCode = await session.getReturnCode();

      if (!ReturnCode.isSuccess(returnCode)) {
        console.error('FFmpeg chunk hatası:', await session.getFailStackTrace());
        return null;
      }

      chunkUris.push(`file://${outputPath}`);
      startSec += duration;
      chunkIndex++;
    }

    return chunkUris;
  } catch (error) {
    console.warn('Ses bölme başarısız (ffmpeg kullanılamıyor olabilir):', error);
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
