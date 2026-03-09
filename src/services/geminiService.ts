import * as FileSystem from 'expo-file-system/legacy';
import { NoteSummary, QuizQuestion, MindMap, MindMapNode, MindMapEdge } from '../types';
import type { Locale } from '../i18n';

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
    // expo-file-system v19 legacy API kullanımı
    // EncodingType.Base64 yerine string olarak 'base64' kullan
    const base64 = await FileSystem.readAsStringAsync(audioUri, {
      encoding: (FileSystem as any).EncodingType?.Base64 || 'base64',
    });
    return base64;
  } catch (error) {
    console.error('Ses dosyası base64\'e çevrilirken hata:', error);
    // Fallback: direkt base64 string kullan
    try {
      const base64 = await (FileSystem as any).readAsStringAsync(audioUri, 'base64');
      return base64;
    } catch (fallbackError) {
      console.error('Base64 fallback hatası:', fallbackError);
      throw error;
    }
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

const getLanguageInstruction = (locale: Locale): string =>
  locale === 'en'
    ? 'Respond in English only. Output only valid JSON, no extra text.'
    : 'Türkçe yanıt ver. Sadece JSON döndür, açıklama ekleme';

// Ses dosyasını metne çevir ve özet oluştur
export const generateSummaryFromAudio = async (
  audioUri: string,
  locale: Locale = 'tr'
): Promise<NoteSummary> => {
  try {
    const audioBase64 = await audioToBase64(audioUri);
    const langInstr = getLanguageInstruction(locale);

    const prompt = locale === 'en'
      ? `
Listen to this audio recording and create a detailed summary in the following format.
Respond strictly in JSON format, nothing else.

Expected JSON format:
{
  "mainPoints": ["Main point 1", "Main point 2", "Main point 3"],
  "detailedSummary": "Detailed summary of the topic. Explain each important topic in separate paragraphs. Include all important points, examples and details mentioned by the speaker.",
  "keywords": ["keyword 1", "keyword 2", "keyword 3"]
}

Important rules:
- mainPoints: at least 3, at most 7 items
- detailedSummary: at least 200 words
- keywords: at least 5, at most 10 items
- ${langInstr}
`
      : `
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
- ${langInstr}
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
export const generateTranscription = async (
  audioUri: string,
  locale: Locale = 'tr'
): Promise<string> => {
  try {
    const audioBase64 = await audioToBase64(audioUri);

    const prompt = locale === 'en'
      ? `
Listen to this audio recording and create a full transcript.
Write exactly what is said, word for word.
Return only the transcript, no extra explanation.
Write in English.
`
      : `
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
  questionCount: number = 5,
  locale: Locale = 'tr'
): Promise<QuizQuestion[]> => {
  try {
    const langInstr = getLanguageInstruction(locale);

    const prompt = locale === 'en'
      ? `
Based on the following lecture note content, create ${questionCount} multiple choice questions.

CONTENT:
${summary}

${transcription ? `TRANSCRIPTION:\n${transcription}` : ''}

Respond strictly in JSON format. Example format:
{
  "questions": [
    {
      "id": "q1",
      "question": "Question text?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": 0,
      "explanation": "Explanation of the correct answer"
    }
  ]
}

Important rules:
- Each question must have 4 options
- correctAnswer is 0-3 (A=0, B=1, C=2, D=3)
- Questions must be directly related to the content
- Include questions of varying difficulty
- ${langInstr}
`
      : `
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
- ${langInstr}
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
  questionCount: number = 5,
  locale: Locale = 'tr'
): Promise<QuizQuestion[]> => {
  if (summary && summary.detailedSummary) {
    return generateQuizQuestions(
      summary.detailedSummary,
      transcription || '',
      questionCount,
      locale
    );
  }

  const newSummary = await generateSummaryFromAudio(audioUri, locale);
  return generateQuizQuestions(
    newSummary.detailedSummary,
    transcription || '',
    questionCount,
    locale
  );
};

// Beyin haritası oluştur
export const generateMindMapFromSummary = async (
  title: string,
  summary: NoteSummary,
  transcription?: string,
  locale: Locale = 'tr'
): Promise<MindMap> => {
  try {
    const langInstr = getLanguageInstruction(locale);

    const prompt = locale === 'en'
      ? `
Create a detailed mind map from the following lecture note content.
The mind map should be hierarchical: Center -> Main Branches -> Sub Branches -> Details

CONTENT TITLE: ${title}

MAIN POINTS:
${summary.mainPoints.map((p, i) => `${i + 1}. ${p}`).join('\n')}

DETAILED SUMMARY:
${summary.detailedSummary}

KEYWORDS:
${summary.keywords.join(', ')}

${transcription ? `TRANSCRIPTION:\n${transcription}` : ''}

Respond strictly in JSON format. Example format:
{
  "nodes": [
    { "id": "root", "label": "Main Topic", "type": "root" },
    { "id": "main1", "label": "Main Branch 1", "type": "main" },
    { "id": "main2", "label": "Main Branch 2", "type": "main" },
    { "id": "sub1_1", "label": "Sub Topic 1.1", "type": "sub" },
    { "id": "sub1_2", "label": "Sub Topic 1.2", "type": "sub" },
    { "id": "detail1_1_1", "label": "Detail", "type": "detail" }
  ],
  "edges": [
    { "id": "e1", "source": "root", "target": "main1" },
    { "id": "e2", "source": "root", "target": "main2" },
    { "id": "e3", "source": "main1", "target": "sub1_1" },
    { "id": "e4", "source": "main1", "target": "sub1_2" },
    { "id": "e5", "source": "sub1_1", "target": "detail1_1_1" }
  ]
}

Important rules:
- Root node (type: "root") must be exactly 1 and contain the main topic title
- Main branches (type: "main") 3-6 items representing main concepts
- Sub branches (type: "sub") 2-4 per main branch
- Detail nodes (type: "detail") for important points and examples
- Total nodes: 15-30
- Use unique ids (e.g. main1, sub1_1, detail1_1_1)
- Labels should be short (max 5-6 words)
- Edges show parent-child relationships
- ${langInstr}
`
      : `
Aşağıdaki ders notu içeriğinden detaylı bir beyin haritası (mind map) oluştur.
Beyin haritası hiyerarşik bir yapıda olmalı: Merkez -> Ana Dallar -> Alt Dallar -> Detaylar

İÇERİK BAŞLIĞI: ${title}

ANA NOKTALAR:
${summary.mainPoints.map((p, i) => `${i + 1}. ${p}`).join('\n')}

DETAYLI ÖZET:
${summary.detailedSummary}

ANAHTAR KELİMELER:
${summary.keywords.join(', ')}

${transcription ? `TRANSKRİPSİYON:\n${transcription}` : ''}

Yanıtını kesinlikle JSON formatında ver. Örnek format:
{
  "nodes": [
    { "id": "root", "label": "Ana Konu", "type": "root" },
    { "id": "main1", "label": "Ana Dal 1", "type": "main" },
    { "id": "main2", "label": "Ana Dal 2", "type": "main" },
    { "id": "sub1_1", "label": "Alt Konu 1.1", "type": "sub" },
    { "id": "sub1_2", "label": "Alt Konu 1.2", "type": "sub" },
    { "id": "detail1_1_1", "label": "Detay", "type": "detail" }
  ],
  "edges": [
    { "id": "e1", "source": "root", "target": "main1" },
    { "id": "e2", "source": "root", "target": "main2" },
    { "id": "e3", "source": "main1", "target": "sub1_1" },
    { "id": "e4", "source": "main1", "target": "sub1_2" },
    { "id": "e5", "source": "sub1_1", "target": "detail1_1_1" }
  ]
}

Önemli kurallar:
- Root node (type: "root") sadece 1 tane olmalı ve konunun ana başlığını içermeli
- Ana dallar (type: "main") 3-6 adet olmalı ve ana kavramları temsil etmeli
- Alt dallar (type: "sub") her ana dal için 2-4 adet olmalı
- Detay düğümleri (type: "detail") önemli noktalar ve örnekler için kullanılmalı
- Toplam node sayısı 15-30 arasında olmalı
- Her node için benzersiz id kullan (örn: main1, sub1_1, detail1_1_1)
- Label'lar kısa ve öz olmalı (max 5-6 kelime)
- Edge'ler parent-child ilişkisini göstermeli
- ${langInstr}
`;

    const responseText = await callGeminiAPI(prompt);
    
    // JSON'u parse et
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('JSON formatında yanıt alınamadı');
    }
    
    const mindMapData = JSON.parse(jsonMatch[0]);
    
    // Node'lara pozisyon hesapla
    const nodesWithPositions = calculateNodePositions(mindMapData.nodes, mindMapData.edges);
    
    return {
      nodes: nodesWithPositions,
      edges: mindMapData.edges || [],
      generatedAt: new Date(),
    };
  } catch (error) {
    console.error('Beyin haritası oluşturulurken hata:', error);
    throw error;
  }
};

// Node pozisyonlarını hesapla (radyal layout - daha geniş aralıklı)
const calculateNodePositions = (
  nodes: Array<{ id: string; label: string; type: string }>,
  edges: MindMapEdge[]
): MindMapNode[] => {
  const centerX = 500;
  const centerY = 400;
  
  // Parent-child ilişkilerini bul
  const childrenMap: { [key: string]: string[] } = {};
  edges.forEach(edge => {
    if (!childrenMap[edge.source]) {
      childrenMap[edge.source] = [];
    }
    childrenMap[edge.source].push(edge.target);
  });
  
  const positionedNodes: MindMapNode[] = [];
  
  // Root node'u ortaya yerleştir
  const rootNode = nodes.find(n => n.type === 'root');
  if (rootNode) {
    positionedNodes.push({
      ...rootNode,
      type: rootNode.type as 'root' | 'main' | 'sub' | 'detail',
      position: { x: centerX, y: centerY },
    });
  }
  
  // Ana dalları çevreye yerleştir - DAHA GENİŞ ARALIK
  const mainNodes = nodes.filter(n => n.type === 'main');
  const mainRadius = 280; // 180'den 280'e artırıldı
  mainNodes.forEach((node, index) => {
    const angle = (2 * Math.PI * index) / mainNodes.length - Math.PI / 2;
    positionedNodes.push({
      ...node,
      type: node.type as 'root' | 'main' | 'sub' | 'detail',
      position: {
        x: centerX + mainRadius * Math.cos(angle),
        y: centerY + mainRadius * Math.sin(angle),
      },
    });
  });
  
  // Alt dalları yerleştir - DAHA GENİŞ ARALIK
  const subNodes = nodes.filter(n => n.type === 'sub');
  subNodes.forEach(node => {
    const parentEdge = edges.find(e => e.target === node.id);
    const parentNode = positionedNodes.find(n => n.id === parentEdge?.source);
    
    if (parentNode) {
      const siblings = childrenMap[parentNode.id] || [];
      const siblingIndex = siblings.indexOf(node.id);
      const siblingCount = siblings.length;
      
      const dx = parentNode.position.x - centerX;
      const dy = parentNode.position.y - centerY;
      const parentAngle = Math.atan2(dy, dx);
      
      const spreadAngle = Math.PI / 3; // 45'den 60 dereceye artırıldı
      const subRadius = 180; // 120'den 180'e artırıldı
      const angleOffset = siblingCount > 1 
        ? spreadAngle * (siblingIndex - (siblingCount - 1) / 2) / Math.max(siblingCount - 1, 1)
        : 0;
      
      const angle = parentAngle + angleOffset;
      
      positionedNodes.push({
        ...node,
        type: node.type as 'root' | 'main' | 'sub' | 'detail',
        position: {
          x: parentNode.position.x + subRadius * Math.cos(angle),
          y: parentNode.position.y + subRadius * Math.sin(angle),
        },
      });
    }
  });
  
  // Detay node'larını yerleştir - DAHA GENİŞ ARALIK
  const detailNodes = nodes.filter(n => n.type === 'detail');
  detailNodes.forEach(node => {
    const parentEdge = edges.find(e => e.target === node.id);
    const parentNode = positionedNodes.find(n => n.id === parentEdge?.source);
    
    if (parentNode) {
      const siblings = childrenMap[parentNode.id] || [];
      const siblingIndex = siblings.indexOf(node.id);
      const siblingCount = siblings.length;
      
      const dx = parentNode.position.x - centerX;
      const dy = parentNode.position.y - centerY;
      const parentAngle = Math.atan2(dy, dx);
      
      const spreadAngle = Math.PI / 4; // 30'dan 45 dereceye artırıldı
      const detailRadius = 140; // 80'den 140'a artırıldı
      const angleOffset = siblingCount > 1 
        ? spreadAngle * (siblingIndex - (siblingCount - 1) / 2) / Math.max(siblingCount - 1, 1)
        : 0;
      
      const angle = parentAngle + angleOffset;
      
      positionedNodes.push({
        ...node,
        type: node.type as 'root' | 'main' | 'sub' | 'detail',
        position: {
          x: parentNode.position.x + detailRadius * Math.cos(angle),
          y: parentNode.position.y + detailRadius * Math.sin(angle),
        },
      });
    }
  });
  
  return positionedNodes;
};

// Ses dosyasından beyin haritası oluştur (özet yoksa önce özet oluştur)
export const generateMindMapFromNote = async (
  title: string,
  audioUri: string,
  summary?: NoteSummary,
  transcription?: string,
  locale: Locale = 'tr'
): Promise<MindMap> => {
  if (summary && summary.detailedSummary) {
    return generateMindMapFromSummary(title, summary, transcription, locale);
  }

  const newSummary = await generateSummaryFromAudio(audioUri, locale);
  return generateMindMapFromSummary(title, newSummary, transcription, locale);
};
