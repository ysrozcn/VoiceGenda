import React, { createContext, useContext, useReducer, useEffect, useCallback, ReactNode } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import { VoiceNote, Topic, Quiz, AppState } from '../types';
import {
  loadNotes,
  saveNotes,
  loadTopics,
  saveTopics,
  loadQuizzes,
  saveQuizzes,
  refreshNotesFromFirestore,
  refreshQuizzesFromFirestore,
} from '../utils/storage';
import { useAuth } from './AuthContext';
import { syncUserNoteIds, deleteNoteFromFirestore, deleteQuizFromFirestore } from '../services/userService';
import { deleteStorageFile, isStorageUrl } from '../services/storageService';

type AppAction =
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_PERMISSIONS'; payload: boolean }
  | { type: 'LOAD_DATA'; payload: { notes: VoiceNote[]; topics: Topic[]; quizzes: Quiz[] } }
  | { type: 'SET_NOTES'; payload: VoiceNote[] }
  | { type: 'SET_QUIZZES'; payload: Quiz[] }
  | { type: 'ADD_NOTE'; payload: VoiceNote }
  | { type: 'UPDATE_NOTE'; payload: VoiceNote }
  | { type: 'DELETE_NOTE'; payload: string }
  | { type: 'ADD_TOPIC'; payload: Topic }
  | { type: 'UPDATE_TOPIC'; payload: Topic }
  | { type: 'DELETE_TOPIC'; payload: string }
  | { type: 'ADD_QUIZ'; payload: Quiz }
  | { type: 'DELETE_QUIZ'; payload: string };

const initialState: AppState = {
  notes: [],
  topics: [],
  quizzes: [],
  isLoading: true,
  permissionsGranted: false,
};

const appReducer = (state: AppState, action: AppAction): AppState => {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload };
    case 'SET_PERMISSIONS':
      return { ...state, permissionsGranted: action.payload };
    case 'LOAD_DATA':
      return {
        ...state,
        notes: action.payload.notes,
        topics: action.payload.topics,
        quizzes: action.payload.quizzes,
        isLoading: false,
      };
    case 'SET_NOTES':
      return { ...state, notes: action.payload };
    case 'SET_QUIZZES':
      return { ...state, quizzes: action.payload };
    case 'ADD_NOTE':
      return { ...state, notes: [action.payload, ...state.notes] };
    case 'UPDATE_NOTE':
      return {
        ...state,
        notes: state.notes.map((note) =>
          note.id === action.payload.id ? action.payload : note
        ),
      };
    case 'DELETE_NOTE':
      return {
        ...state,
        notes: state.notes.filter((note) => note.id !== action.payload),
      };
    case 'ADD_TOPIC':
      return { ...state, topics: [...state.topics, action.payload] };
    case 'UPDATE_TOPIC':
      return {
        ...state,
        topics: state.topics.map((topic) =>
          topic.id === action.payload.id ? action.payload : topic
        ),
      };
    case 'DELETE_TOPIC':
      return {
        ...state,
        topics: state.topics.filter((topic) => topic.id !== action.payload),
      };
    case 'ADD_QUIZ':
      return { ...state, quizzes: [action.payload, ...state.quizzes] };
    case 'DELETE_QUIZ':
      return {
        ...state,
        quizzes: state.quizzes.filter((quiz) => quiz.id !== action.payload),
      };
    default:
      return state;
  }
};

interface AppContextType {
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
  addNote: (note: VoiceNote) => Promise<void>;
  updateNote: (note: VoiceNote) => Promise<void>;
  deleteNote: (noteId: string) => Promise<void>;
  addTopic: (topic: Topic) => Promise<void>;
  updateTopic: (topic: Topic) => Promise<void>;
  deleteTopic: (topicId: string) => Promise<void>;
  addQuiz: (quiz: Quiz) => Promise<void>;
  deleteQuiz: (quizId: string) => Promise<void>;
  getNotesByTopic: (topicId: string) => VoiceNote[];
  getTopicById: (topicId: string) => Topic | undefined;
  getQuizzesByNote: (noteId: string) => Quiz[];
  refreshNotes: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [state, dispatch] = useReducer(appReducer, initialState);

  useEffect(() => {
    let cancelled = false;
    const loadData = async () => {
      try {
        if (!user) {
          dispatch({ type: 'LOAD_DATA', payload: { notes: [], topics: [], quizzes: [] } });
          return;
        }
        const userId = user.uid;

        const timeout = <T,>(promise: Promise<T>, ms: number, fallback: T): Promise<T> =>
          Promise.race([
            promise,
            new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
          ]);

        const [notes, topics, quizzes] = await Promise.all([
          timeout(loadNotes(userId), 5000, []),
          timeout(loadTopics(userId), 5000, []),
          timeout(loadQuizzes(userId), 5000, []),
        ]);

        if (!cancelled) {
          dispatch({ type: 'LOAD_DATA', payload: { notes, topics, quizzes } });
          if (notes.length > 0) {
            syncUserNoteIds(userId, notes.map((n) => n.id)).catch(() => {});
          }

          // Timeout nedeniyle boş geldiyse arka planda Firestore'dan tekrar dene.
          // SET_NOTES / SET_QUIZZES kullanıyoruz — diğer slice'ları etkilemez.
          if (notes.length === 0) {
            refreshNotesFromFirestore(userId)
              .then((bgNotes) => {
                if (!cancelled && bgNotes && bgNotes.length > 0) {
                  dispatch({ type: 'SET_NOTES', payload: bgNotes });
                  syncUserNoteIds(userId, bgNotes.map((n) => n.id)).catch(() => {});
                }
              })
              .catch(() => {});
          }
          if (quizzes.length === 0) {
            refreshQuizzesFromFirestore(userId)
              .then((bgQuizzes) => {
                if (!cancelled && bgQuizzes && bgQuizzes.length > 0) {
                  dispatch({ type: 'SET_QUIZZES', payload: bgQuizzes });
                }
              })
              .catch(() => {});
          }
        }
      } catch (error) {
        console.error('Veriler yüklenirken hata:', error);
        if (!cancelled) {
          dispatch({ type: 'LOAD_DATA', payload: { notes: [], topics: [], quizzes: [] } });
        }
      }
    };
    loadData();
    return () => { cancelled = true; };
  }, [user?.uid]);

  const userId = user?.uid;

  // Note işlemleri
  const addNote = async (note: VoiceNote) => {
    try {
      const newNotes = [note, ...state.notes];
      dispatch({ type: 'ADD_NOTE', payload: note });
      await saveNotes(newNotes, userId);
      if (userId) syncUserNoteIds(userId, newNotes.map((n) => n.id)).catch(() => {});
      console.log('Not kaydedildi:', note.title);

      const topic = state.topics.find((t) => t.id === note.topicId);
      if (topic) {
        const updatedTopic = { ...topic, noteCount: topic.noteCount + 1 };
        const newTopics = state.topics.map((t) => (t.id === topic.id ? updatedTopic : t));
        dispatch({ type: 'UPDATE_TOPIC', payload: updatedTopic });
        await saveTopics(newTopics, userId);
      }
    } catch (error) {
      console.error('Not eklenirken hata:', error);
      throw error;
    }
  };

  const updateNote = async (note: VoiceNote) => {
    try {
      const newNotes = state.notes.map((n) => (n.id === note.id ? note : n));
      dispatch({ type: 'UPDATE_NOTE', payload: note });
      await saveNotes(newNotes, userId);
      if (userId) syncUserNoteIds(userId, newNotes.map((n) => n.id)).catch(() => {});
      console.log('Not güncellendi:', note.title);
    } catch (error) {
      console.error('Not güncellenirken hata:', error);
      throw error;
    }
  };

  const deleteNote = async (noteId: string) => {
    try {
      const note = state.notes.find((n) => n.id === noteId);
      const newNotes = state.notes.filter((n) => n.id !== noteId);

      // Ses dosyasını sil: Storage URL ise Storage'dan, local ise cihazdan
      if (note?.audioUri) {
        if (isStorageUrl(note.audioUri)) {
          try {
            await deleteStorageFile(note.audioUri);
          } catch (deleteErr) {
            console.warn('Storage ses dosyası silinemedi:', deleteErr);
          }
        } else if (typeof (FileSystem as any).deleteAsync === 'function') {
          try {
            await (FileSystem as any).deleteAsync(note.audioUri);
          } catch (deleteErr) {
            console.warn('Ses dosyası silinemedi:', note.audioUri, deleteErr);
          }
        }
      }

      dispatch({ type: 'DELETE_NOTE', payload: noteId });
      await saveNotes(newNotes, userId);
      if (userId) {
        syncUserNoteIds(userId, newNotes.map((n) => n.id)).catch(() => {});
        deleteNoteFromFirestore(userId, noteId).catch(() => {});
      }
      console.log('Not silindi:', noteId);

      if (note) {
        const topic = state.topics.find((t) => t.id === note.topicId);
        if (topic && topic.noteCount > 0) {
          const updatedTopic = { ...topic, noteCount: topic.noteCount - 1 };
          const newTopics = state.topics.map((t) => (t.id === topic.id ? updatedTopic : t));
          dispatch({ type: 'UPDATE_TOPIC', payload: updatedTopic });
          await saveTopics(newTopics, userId);
        }
      }
    } catch (error) {
      console.error('Not silinirken hata:', error);
      throw error;
    }
  };

  // Topic işlemleri
  const addTopic = async (topic: Topic) => {
    dispatch({ type: 'ADD_TOPIC', payload: topic });
    await saveTopics([...state.topics, topic], userId);
  };

  const updateTopic = async (topic: Topic) => {
    dispatch({ type: 'UPDATE_TOPIC', payload: topic });
    await saveTopics(state.topics.map((t) => (t.id === topic.id ? topic : t)), userId);
  };

  const deleteTopic = async (topicId: string) => {
    dispatch({ type: 'DELETE_TOPIC', payload: topicId });
    await saveTopics(state.topics.filter((t) => t.id !== topicId), userId);
    const updatedNotes = state.notes.map((note) =>
      note.topicId === topicId ? { ...note, topicId: 'general' } : note
    );
    await saveNotes(updatedNotes, userId);
    if (userId) syncUserNoteIds(userId, updatedNotes.map((n) => n.id)).catch(() => {});
  };

  // Quiz işlemleri
  const addQuiz = async (quiz: Quiz) => {
    dispatch({ type: 'ADD_QUIZ', payload: quiz });
    await saveQuizzes([quiz, ...state.quizzes], userId);
  };

  const deleteQuiz = async (quizId: string) => {
    dispatch({ type: 'DELETE_QUIZ', payload: quizId });
    await saveQuizzes(state.quizzes.filter((q) => q.id !== quizId), userId);
    if (userId) deleteQuizFromFirestore(userId, quizId).catch(() => {});
  };

  // Firestore'dan notları yenile (useFocusEffect ile çağrılır).
  // useCallback + [userId] dep → fonksiyon referansı sadece userId değişince yenilenir,
  // stale closure veya sonsuz döngü riski yok.
  const refreshNotes = useCallback(async () => {
    if (!userId) return;
    const bgNotes = await refreshNotesFromFirestore(userId);
    if (bgNotes && bgNotes.length > 0) {
      dispatch({ type: 'SET_NOTES', payload: bgNotes });
      syncUserNoteIds(userId, bgNotes.map((n) => n.id)).catch(() => {});
    }
  }, [userId]);

  // Yardımcı fonksiyonlar
  const getNotesByTopic = (topicId: string) =>
    state.notes.filter((note) => note.topicId === topicId);

  const getTopicById = (topicId: string) =>
    state.topics.find((topic) => topic.id === topicId);

  const getQuizzesByNote = (noteId: string) =>
    state.quizzes.filter((quiz) => quiz.noteId === noteId);

  return (
    <AppContext.Provider
      value={{
        state,
        dispatch,
        addNote,
        updateNote,
        deleteNote,
        addTopic,
        updateTopic,
        deleteTopic,
        addQuiz,
        deleteQuiz,
        getNotesByTopic,
        getTopicById,
        getQuizzesByNote,
        refreshNotes,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = (): AppContextType => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
