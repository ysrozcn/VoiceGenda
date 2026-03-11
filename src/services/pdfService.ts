/**
 * PDF metin çıkarma servisi - expo-pdf-text-extract kullanır
 * Not: Expo Go'da çalışmaz, development build gerekir
 */
let extractTextModule: any = null;
let isAvailableFn: (() => boolean) | null = null;

const loadPdfExtract = () => {
  if (extractTextModule) return extractTextModule;
  try {
    const pdfModule = require('expo-pdf-text-extract');
    extractTextModule = pdfModule.extractText;
    isAvailableFn = pdfModule.isAvailable;
    return extractTextModule;
  } catch {
    return null;
  }
};

export const isPdfExtractAvailable = (): boolean => {
  try {
    if (isAvailableFn) return isAvailableFn();
    const module = require('expo-pdf-text-extract');
    return typeof module.isAvailable === 'function' ? module.isAvailable() : false;
  } catch {
    return false;
  }
};

/**
 * PDF dosyasından metin çıkarır
 * @param fileUri - PDF dosya URI'si (file:// veya content://)
 * @returns Çıkarılan metin
 */
export const extractTextFromPdf = async (fileUri: string): Promise<string> => {
  const extractText = loadPdfExtract();
  if (!extractText) {
    throw new Error(
      'PDF metin çıkarma kullanılamıyor. Bu özellik için development build gerekir.' +
        ' (Expo Go\'da çalışmaz)'
    );
  }

  if (!isPdfExtractAvailable()) {
    throw new Error(
      'PDF metin çıkarma kullanılamıyor. Bu özellik için development build gerekir.'
    );
  }

  try {
    // file://, content:// ve absolute path desteklenir
    const text = await extractText(fileUri);
    return text?.trim() || '';
  } catch (error: any) {
    const msg = error?.message || '';
    if (
      msg.includes('scanned') ||
      msg.includes('image') ||
      msg.includes('OCR')
    ) {
      throw new Error(
        'Bu PDF\'den metin çıkarılamadı. Taranmış veya görsel tabanlı PDF\'ler desteklenmiyor.'
      );
    }
    throw new Error(
      error?.message || 'PDF\'den metin çıkarılırken bir hata oluştu.'
    );
  }
};
