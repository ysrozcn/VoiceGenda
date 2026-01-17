import AsyncStorage from '@react-native-async-storage/async-storage';
import { VoiceNote, Topic, Quiz } from '../types';

const STORAGE_KEYS = {
  NOTES: 'voicebook_notes',
  TOPICS: 'voicebook_topics',
  QUIZZES: 'voicebook_quizzes',
  ONBOARDING_COMPLETE: 'voicebook_onboarding_complete',
};

// Notes
export const saveNotes = async (notes: VoiceNote[]): Promise<void> => {
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify(notes));
  } catch (error) {
    console.error('Notlar kaydedilirken hata:', error);
    throw error;
  }
};

export const loadNotes = async (): Promise<VoiceNote[]> => {
  try {
    const data = await AsyncStorage.getItem(STORAGE_KEYS.NOTES);
    if (data) {
      const notes = JSON.parse(data);
      return notes.map((note: any) => ({
        ...note,
        createdAt: new Date(note.createdAt),
        summary: note.summary ? {
          ...note.summary,
          generatedAt: new Date(note.summary.generatedAt),
        } : undefined,
      }));
    }
    return [];
  } catch (error) {
    console.error('Notlar yüklenirken hata:', error);
    return [];
  }
};

// Topics
export const saveTopics = async (topics: Topic[]): Promise<void> => {
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.TOPICS, JSON.stringify(topics));
  } catch (error) {
    console.error('Başlıklar kaydedilirken hata:', error);
    throw error;
  }
};

export const loadTopics = async (): Promise<Topic[]> => {
  try {
    const data = await AsyncStorage.getItem(STORAGE_KEYS.TOPICS);
    if (data) {
      const topics = JSON.parse(data);
      return topics.map((topic: any) => ({
        ...topic,
        createdAt: new Date(topic.createdAt),
      }));
    }
    // Varsayılan başlıklar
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
    icon: '📝',
    createdAt: new Date(),
    noteCount: 0,
  },
  {
    id: 'study',
    name: 'Ders Notları',
    color: '#22d3ee',
    icon: '📚',
    createdAt: new Date(),
    noteCount: 0,
  },
  {
    id: 'work',
    name: 'İş',
    color: '#f472b6',
    icon: '💼',
    createdAt: new Date(),
    noteCount: 0,
  },
  {
    id: 'ideas',
    name: 'Fikirler',
    color: '#fbbf24',
    icon: '💡',
    createdAt: new Date(),
    noteCount: 0,
  },
];

// Quizzes
export const saveQuizzes = async (quizzes: Quiz[]): Promise<void> => {
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.QUIZZES, JSON.stringify(quizzes));
  } catch (error) {
    console.error('Quizler kaydedilirken hata:', error);
    throw error;
  }
};

export const loadQuizzes = async (): Promise<Quiz[]> => {
  try {
    const data = await AsyncStorage.getItem(STORAGE_KEYS.QUIZZES);
    if (data) {
      const quizzes = JSON.parse(data);
      return quizzes.map((quiz: any) => ({
        ...quiz,
        createdAt: new Date(quiz.createdAt),
      }));
    }
    return [];
  } catch (error) {
    console.error('Quizler yüklenirken hata:', error);
    return [];
  }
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
