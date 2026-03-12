export interface VoiceNote {
  id: string;
  title: string;
  audioUri: string;
  duration: number; // saniye cinsinden
  createdAt: Date;
  topicId: string;
  summary?: NoteSummary;
  transcription?: string;
  mindMap?: MindMap;
}

// Mind Map Types
export interface MindMapNode {
  id: string;
  label: string;
  type: 'root' | 'main' | 'sub' | 'detail' | 'note';
  notes?: string; // Kullanıcı notu
  color?: string;
  position: { x: number; y: number };
}

export interface MindMapEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  isCustom?: boolean; // Kullanıcı tarafından eklenen bağlantı
}

export interface MindMap {
  nodes: MindMapNode[];
  edges: MindMapEdge[];
  generatedAt: Date;
  lastEditedAt?: Date;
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

// StudyBuddy Types
export interface StudyDocument {
  id: string;
  title: string;
  fileUri: string;
  storageUrl?: string; // Firebase Storage URL - premium için kalıcı depolama
  extractedText: string;
  createdAt: Date;
}

export interface StudyBuddyAnalysis {
  correctParts: string[];
  wrongParts: Array<{ said: string; correct: string }>;
  missingParts: string[];
  suggestions: string[];
}

export interface StudySession {
  id: string;
  documentId: string;
  documentTitle: string;
  audioUri: string;
  duration: number;
  transcription: string;
  analysis: StudyBuddyAnalysis;
  createdAt: Date;
}
