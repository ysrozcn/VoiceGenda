import React, { createContext, useContext, useReducer, useEffect, ReactNode } from 'react';
import { VoiceNote, Topic, Quiz, AppState } from '../types';
import {
  loadNotes,
  saveNotes,
  loadTopics,
  saveTopics,
  loadQuizzes,
  saveQuizzes,
} from '../utils/storage';

type AppAction =
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_PERMISSIONS'; payload: boolean }
  | { type: 'LOAD_DATA'; payload: { notes: VoiceNote[]; topics: Topic[]; quizzes: Quiz[] } }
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
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(appReducer, initialState);

  // Uygulama başladığında verileri yükle
  useEffect(() => {
    const loadData = async () => {
      try {
        const [notes, topics, quizzes] = await Promise.all([
          loadNotes(),
          loadTopics(),
          loadQuizzes(),
        ]);
        dispatch({ type: 'LOAD_DATA', payload: { notes, topics, quizzes } });
      } catch (error) {
        console.error('Veriler yüklenirken hata:', error);
        dispatch({ type: 'SET_LOADING', payload: false });
      }
    };
    loadData();
  }, []);

  // Note işlemleri
  const addNote = async (note: VoiceNote) => {
    try {
      // Önce yeni listeyi hesapla
      const newNotes = [note, ...state.notes];
      
      // State'i güncelle
      dispatch({ type: 'ADD_NOTE', payload: note });
      
      // Storage'a kaydet
      await saveNotes(newNotes);
      console.log('Not kaydedildi:', note.title);
      
      // Topic note count'u güncelle
      const topic = state.topics.find((t) => t.id === note.topicId);
      if (topic) {
        const updatedTopic = { ...topic, noteCount: topic.noteCount + 1 };
        const newTopics = state.topics.map((t) => (t.id === topic.id ? updatedTopic : t));
        dispatch({ type: 'UPDATE_TOPIC', payload: updatedTopic });
        await saveTopics(newTopics);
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
      await saveNotes(newNotes);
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
      
      dispatch({ type: 'DELETE_NOTE', payload: noteId });
      await saveNotes(newNotes);
      console.log('Not silindi:', noteId);
      
      // Topic note count'u güncelle
      if (note) {
        const topic = state.topics.find((t) => t.id === note.topicId);
        if (topic && topic.noteCount > 0) {
          const updatedTopic = { ...topic, noteCount: topic.noteCount - 1 };
          const newTopics = state.topics.map((t) => (t.id === topic.id ? updatedTopic : t));
          dispatch({ type: 'UPDATE_TOPIC', payload: updatedTopic });
          await saveTopics(newTopics);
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
    await saveTopics([...state.topics, topic]);
  };

  const updateTopic = async (topic: Topic) => {
    dispatch({ type: 'UPDATE_TOPIC', payload: topic });
    await saveTopics(state.topics.map((t) => (t.id === topic.id ? topic : t)));
  };

  const deleteTopic = async (topicId: string) => {
    dispatch({ type: 'DELETE_TOPIC', payload: topicId });
    await saveTopics(state.topics.filter((t) => t.id !== topicId));
    // Bu topic'e ait notları 'general'e taşı
    const updatedNotes = state.notes.map((note) =>
      note.topicId === topicId ? { ...note, topicId: 'general' } : note
    );
    await saveNotes(updatedNotes);
  };

  // Quiz işlemleri
  const addQuiz = async (quiz: Quiz) => {
    dispatch({ type: 'ADD_QUIZ', payload: quiz });
    await saveQuizzes([quiz, ...state.quizzes]);
  };

  const deleteQuiz = async (quizId: string) => {
    dispatch({ type: 'DELETE_QUIZ', payload: quizId });
    await saveQuizzes(state.quizzes.filter((q) => q.id !== quizId));
  };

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
