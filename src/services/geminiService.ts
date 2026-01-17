import * as FileSystem from 'expo-file-system';
import { NoteSummary, QuizQuestion } from '../types';

const GEMINI_API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY;

// Free tier'da kullanılabilir model
const GEMINI_MODEL = 'gemini-2.5-flash-lite';
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

interface GeminiResponse {
  candidates: Array<{
    content: {
      parts: Array<{
        text: string;
      }>;
    };
  }>;
}

// Ses dosyasını base64'e çevir
const audioToBase64 = async (audioUri: string): Promise<string> => {
  try {
    const base64 = await FileSystem.readAsStringAsync(audioUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return base64;
  } catch (error) {
    console.error('Ses dosyası base64\'e çevrilirken hata:', error);
    throw error;
  }
};

// Gemini API'ye istek gönder
const callGeminiAPI = async (prompt: string, audioBase64?: string): Promise<string> => {
  if (!GEMINI_API_KEY) {
    throw new Error('Gemini API anahtarı bulunamadı. Lütfen .env dosyasında EXPO_PUBLIC_GEMINI_API_KEY değişkenini tanımlayın.');
  }

  const parts: any[] = [{ text: prompt }];
  
  if (audioBase64) {
    parts.unshift({
      inline_data: {
        mime_type: 'audio/mp4',
        data: audioBase64,
      },
    });
  }

  const response = await fetch(`${GEMINI_API_URL}?key=${GEMINI_API_KEY}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      contents: [
        {
          parts,
        },
      ],
      generationConfig: {
        temperature: 0.7,
        topK: 40,
        topP: 0.95,
        maxOutputTokens: 8192,
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini API hatası: ${response.status} - ${errorText}`);
  }

  const data: GeminiResponse = await response.json();
  
  if (!data.candidates || data.candidates.length === 0) {
    throw new Error('Gemini API boş yanıt döndü');
  }

  return data.candidates[0].content.parts[0].text;
};

// Ses dosyasını metne çevir ve özet oluştur
export const generateSummaryFromAudio = async (audioUri: string): Promise<NoteSummary> => {
  try {
    const audioBase64 = await audioToBase64(audioUri);
    
    const prompt = `
Bu ses kaydını dinle ve aşağıdaki formatta detaylı bir özet oluştur.
Yanıtını kesinlikle JSON formatında ver, başka hiçbir şey ekleme.

Beklenen JSON formatı:
{
  "mainPoints": ["Ana nokta 1", "Ana nokta 2", "Ana nokta 3"],
  "detailedSummary": "Konunun detaylı özeti. Her önemli konuyu ayrı paragraflar halinde açıkla. Konuşmacının bahsettiği tüm önemli noktaları, örnekleri ve detayları içer.",
  "keywords": ["anahtar kelime 1", "anahtar kelime 2", "anahtar kelime 3"]
}

Önemli kurallar:
- mainPoints en az 3, en fazla 7 madde olmalı
- detailedSummary en az 200 kelime olmalı
- keywords en az 5, en fazla 10 adet olmalı
- Türkçe yanıt ver
- Sadece JSON döndür, açıklama ekleme
`;

    const responseText = await callGeminiAPI(prompt, audioBase64);
    
    // JSON'u parse et
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('JSON formatında yanıt alınamadı');
    }
    
    const summaryData = JSON.parse(jsonMatch[0]);
    
    return {
      mainPoints: summaryData.mainPoints || [],
      detailedSummary: summaryData.detailedSummary || '',
      keywords: summaryData.keywords || [],
      generatedAt: new Date(),
    };
  } catch (error) {
    console.error('Özet oluşturulurken hata:', error);
    throw error;
  }
};

// Transkripsiyon oluştur
export const generateTranscription = async (audioUri: string): Promise<string> => {
  try {
    const audioBase64 = await audioToBase64(audioUri);
    
    const prompt = `
Bu ses kaydını dinle ve tam transkriptini oluştur.
Konuşulanları kelimesi kelimesine yaz.
Sadece transkripti döndür, başka açıklama ekleme.
Türkçe olarak yaz.
`;

    const transcription = await callGeminiAPI(prompt, audioBase64);
    return transcription.trim();
  } catch (error) {
    console.error('Transkripsiyon oluşturulurken hata:', error);
    throw error;
  }
};

// Quiz soruları oluştur
export const generateQuizQuestions = async (
  summary: string,
  transcription: string,
  questionCount: number = 5
): Promise<QuizQuestion[]> => {
  try {
    const prompt = `
Aşağıdaki ders notu içeriğine dayanarak ${questionCount} adet çoktan seçmeli soru hazırla.

İÇERİK:
${summary}

${transcription ? `TRANSKRİPSİYON:\n${transcription}` : ''}

Yanıtını kesinlikle JSON formatında ver. Örnek format:
{
  "questions": [
    {
      "id": "q1",
      "question": "Soru metni?",
      "options": ["A şıkkı", "B şıkkı", "C şıkkı", "D şıkkı"],
      "correctAnswer": 0,
      "explanation": "Doğru cevabın açıklaması"
    }
  ]
}

Önemli kurallar:
- Her soru 4 şıklı olmalı
- correctAnswer 0-3 arası bir sayı (A=0, B=1, C=2, D=3)
- Sorular içerikle doğrudan ilgili olmalı
- Farklı zorluk seviyelerinde sorular olmalı
- Türkçe yanıt ver
- Sadece JSON döndür
`;

    const responseText = await callGeminiAPI(prompt);
    
    // JSON'u parse et
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('JSON formatında yanıt alınamadı');
    }
    
    const quizData = JSON.parse(jsonMatch[0]);
    
    return quizData.questions || [];
  } catch (error) {
    console.error('Quiz soruları oluşturulurken hata:', error);
    throw error;
  }
};

// Özet varsa text'ten, yoksa ses dosyasından soru oluştur
export const generateQuizFromNote = async (
  audioUri: string,
  summary?: NoteSummary,
  transcription?: string,
  questionCount: number = 5
): Promise<QuizQuestion[]> => {
  if (summary && summary.detailedSummary) {
    return generateQuizQuestions(
      summary.detailedSummary,
      transcription || '',
      questionCount
    );
  }
  
  // Özet yoksa önce oluştur
  const newSummary = await generateSummaryFromAudio(audioUri);
  return generateQuizQuestions(
    newSummary.detailedSummary,
    transcription || '',
    questionCount
  );
};
