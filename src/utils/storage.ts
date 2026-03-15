import AsyncStorage from '@react-native-async-storage/async-storage';
import { VoiceNote, Topic, Quiz } from '../types';
import {
  saveNoteToFirestore,
  loadNotesFromFirestore,
  deleteNoteFromFirestore,
  saveQuizToFirestore,
  loadQuizzesFromFirestore,
  deleteQuizFromFirestore,
} from '../services/userService';

const STORAGE_KEYS = {
  NOTES: 'voicebook_notes',
  TOPICS: 'voicebook_topics',
  QUIZZES: 'voicebook_quizzes',
  ONBOARDING_COMPLETE: 'voicebook_onboarding_complete',
};

const getNotesKey = (userId?: string) =>
  userId ? `${STORAGE_KEYS.NOTES}_${userId}` : STORAGE_KEYS.NOTES;
const getTopicsKey = (userId?: string) =>
  userId ? `${STORAGE_KEYS.TOPICS}_${userId}` : STORAGE_KEYS.TOPICS;
const getQuizzesKey = (userId?: string) =>
  userId ? `${STORAGE_KEYS.QUIZZES}_${userId}` : STORAGE_KEYS.QUIZZES;

const isFirebasePermissionError = (error: any): boolean => {
  const msg = String(error?.message ?? error ?? '').toLowerCase();
  const code = String(error?.code ?? '').toLowerCase();
  return (
    msg.includes('permission') ||
    msg.includes('insufficient') ||
    code.includes('permission-denied') ||
    code.includes('permission_denied')
  );
};

const safeFirestoreOp = async <T>(op: () => Promise<T>, fallback: T): Promise<T> => {
  try {
    return await op();
  } catch (error) {
    if (!isFirebasePermissionError(error)) {
      console.warn('[Storage] Firestore op failed:', error);
    }
    return fallback;
  }
};

// ─── Notes ───────────────────────────────────────────────────────────────────

export const saveNotes = async (
  notes: VoiceNote[],
  userId?: string
): Promise<void> => {
  try {
    await AsyncStorage.setItem(getNotesKey(userId), JSON.stringify(notes));
  } catch (error) {
    console.error('Notlar AsyncStorage\'a kaydedilirken hata:', error);
  }

  if (!userId) return;

  // Firestore'a sync: yeni/güncellenen notları upsert et, silinen notları Firestore'dan kaldır
  const currentIds = new Set(notes.map((n) => n.id));
  const existingFirestore = await safeFirestoreOp(
    () => loadNotesFromFirestore(userId),
    [] as VoiceNote[]
  );
  for (const n of existingFirestore) {
    if (!currentIds.has(n.id)) {
      await safeFirestoreOp(() => deleteNoteFromFirestore(userId, n.id), undefined);
    }
  }
  for (const n of notes) {
    await safeFirestoreOp(() => saveNoteToFirestore(userId, n), undefined);
  }
};

const parseNote = (note: any): VoiceNote => ({
  ...note,
  createdAt: new Date(note.createdAt),
  summary: note.summary
    ? {
        ...note.summary,
        generatedAt: new Date(note.summary.generatedAt),
      }
    : undefined,
  mindMap: note.mindMap
    ? {
        ...note.mindMap,
        generatedAt: new Date(note.mindMap.generatedAt),
        lastEditedAt: note.mindMap.lastEditedAt
          ? new Date(note.mindMap.lastEditedAt)
          : undefined,
      }
    : undefined,
});

export const loadNotes = async (userId?: string): Promise<VoiceNote[]> => {
  if (userId) {
    // Önce Firestore'dan dene
    const firestoreNotes = await safeFirestoreOp(
      () => loadNotesFromFirestore(userId),
      null as VoiceNote[] | null
    );
    if (firestoreNotes && firestoreNotes.length > 0) {
      // AsyncStorage'ı da güncelle (cache)
      await AsyncStorage.setItem(getNotesKey(userId), JSON.stringify(firestoreNotes)).catch(() => {});
      return firestoreNotes;
    }
  }

  // Firestore boşsa ya da userId yoksa AsyncStorage'dan oku
  try {
    const key = getNotesKey(userId);
    let data = await AsyncStorage.getItem(key);

    // Geçiş: userId ile key yoksa eski key'den taşı
    if (!data && userId) {
      const legacyData = await AsyncStorage.getItem(STORAGE_KEYS.NOTES);
      if (legacyData) {
        await AsyncStorage.setItem(key, legacyData);
        data = legacyData;
      }
    }

    if (data) {
      const notes: VoiceNote[] = JSON.parse(data).map(parseNote);
      // Firestore'a migrate et
      if (userId && notes.length > 0) {
        for (const n of notes) {
          await safeFirestoreOp(() => saveNoteToFirestore(userId, n), undefined);
        }
      }
      return notes;
    }
  } catch (error) {
    console.error('Notlar yüklenirken hata:', error);
  }
  return [];
};

// ─── Topics ──────────────────────────────────────────────────────────────────

export const saveTopics = async (
  topics: Topic[],
  userId?: string
): Promise<void> => {
  try {
    await AsyncStorage.setItem(getTopicsKey(userId), JSON.stringify(topics));
  } catch (error) {
    console.error('Başlıklar kaydedilirken hata:', error);
    throw error;
  }
};

export const loadTopics = async (userId?: string): Promise<Topic[]> => {
  try {
    const key = getTopicsKey(userId);
    let data = await AsyncStorage.getItem(key);

    if (!data && userId) {
      const legacyData = await AsyncStorage.getItem(STORAGE_KEYS.TOPICS);
      if (legacyData) {
        await AsyncStorage.setItem(key, legacyData);
        data = legacyData;
      }
    }

    if (data) {
      const topics = JSON.parse(data);
      return topics.map((topic: any) => ({
        ...topic,
        createdAt: new Date(topic.createdAt),
      }));
    }
    return getDefaultTopics();
  } catch (error) {
    console.error('Başlıklar yüklenirken hata:', error);
    return getDefaultTopics();
  }
};

export const getDefaultTopics = (): Topic[] => [
  {
    id: 'general',
    name: 'Genel',
    color: '#6366f1',
    icon: 'document-text',
    createdAt: new Date(),
    noteCount: 0,
  },
  {
    id: 'study',
    name: 'Ders Notları',
    color: '#22d3ee',
    icon: 'book',
    createdAt: new Date(),
    noteCount: 0,
  },
  {
    id: 'work',
    name: 'İş',
    color: '#f472b6',
    icon: 'briefcase',
    createdAt: new Date(),
    noteCount: 0,
  },
  {
    id: 'ideas',
    name: 'Fikirler',
    color: '#fbbf24',
    icon: 'bulb',
    createdAt: new Date(),
    noteCount: 0,
  },
];

// ─── Quizzes ─────────────────────────────────────────────────────────────────

export const saveQuizzes = async (
  quizzes: Quiz[],
  userId?: string
): Promise<void> => {
  try {
    await AsyncStorage.setItem(getQuizzesKey(userId), JSON.stringify(quizzes));
  } catch (error) {
    console.error('Quizler AsyncStorage\'a kaydedilirken hata:', error);
  }

  if (!userId) return;

  const currentIds = new Set(quizzes.map((q) => q.id));
  const existingFirestore = await safeFirestoreOp(
    () => loadQuizzesFromFirestore(userId),
    [] as Quiz[]
  );
  for (const q of existingFirestore) {
    if (!currentIds.has(q.id)) {
      await safeFirestoreOp(() => deleteQuizFromFirestore(userId, q.id), undefined);
    }
  }
  for (const q of quizzes) {
    await safeFirestoreOp(() => saveQuizToFirestore(userId, q), undefined);
  }
};

const parseQuiz = (quiz: any): Quiz => ({
  ...quiz,
  createdAt: new Date(quiz.createdAt),
});

export const loadQuizzes = async (userId?: string): Promise<Quiz[]> => {
  if (userId) {
    const firestoreQuizzes = await safeFirestoreOp(
      () => loadQuizzesFromFirestore(userId),
      null as Quiz[] | null
    );
    if (firestoreQuizzes && firestoreQuizzes.length > 0) {
      await AsyncStorage.setItem(getQuizzesKey(userId), JSON.stringify(firestoreQuizzes)).catch(() => {});
      return firestoreQuizzes;
    }
  }

  try {
    const key = getQuizzesKey(userId);
    let data = await AsyncStorage.getItem(key);

    if (!data && userId) {
      const legacyData = await AsyncStorage.getItem(STORAGE_KEYS.QUIZZES);
      if (legacyData) {
        await AsyncStorage.setItem(key, legacyData);
        data = legacyData;
      }
    }

    if (data) {
      const quizzes: Quiz[] = JSON.parse(data).map(parseQuiz);
      if (userId && quizzes.length > 0) {
        for (const q of quizzes) {
          await safeFirestoreOp(() => saveQuizToFirestore(userId, q), undefined);
        }
      }
      return quizzes;
    }
  } catch (error) {
    console.error('Quizler yüklenirken hata:', error);
  }
  return [];
};

// Onboarding
export const isOnboardingComplete = async (): Promise<boolean> => {
  try {
    const value = await AsyncStorage.getItem(STORAGE_KEYS.ONBOARDING_COMPLETE);
    return value === 'true';
  } catch {
    return false;
  }
};

export const setOnboardingComplete = async (): Promise<void> => {
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.ONBOARDING_COMPLETE, 'true');
  } catch (error) {
    console.error('Onboarding durumu kaydedilirken hata:', error);
  }
};
