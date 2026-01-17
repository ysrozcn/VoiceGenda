export interface VoiceNote {
  id: string;
  title: string;
  audioUri: string;
  duration: number; // saniye cinsinden
  createdAt: Date;
  topicId: string;
  summary?: NoteSummary;
  transcription?: string;
}

export interface NoteSummary {
  mainPoints: string[];
  detailedSummary: string;
  keywords: string[];
  generatedAt: Date;
}

export interface Topic {
  id: string;
  name: string;
  color: string;
  icon: string;
  createdAt: Date;
  noteCount: number;
}

export interface Quiz {
  id: string;
  noteId: string;
  questions: QuizQuestion[];
  createdAt: Date;
  title: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
}

export interface DayGroup {
  date: Date;
  notes: VoiceNote[];
}

export type RecordingStatus = 'idle' | 'recording' | 'paused' | 'stopped';

export interface AppState {
  notes: VoiceNote[];
  topics: Topic[];
  quizzes: Quiz[];
  isLoading: boolean;
  permissionsGranted: boolean;
}
