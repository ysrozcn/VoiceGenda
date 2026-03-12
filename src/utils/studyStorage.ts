import AsyncStorage from '@react-native-async-storage/async-storage';
import { StudyDocument, StudySession } from '../types';
import {
  loadStudyDocumentsFromFirestore,
  loadStudySessionsFromFirestore,
  saveStudyDocumentToFirestore,
  saveAllStudySessionsToFirestore,
  saveStudySessionToFirestore,
  deleteStudyDocumentFromFirestore,
} from '../services/studyBuddyService';

const STORAGE_KEYS = {
  STUDY_DOCUMENTS: 'voicebook_studyDocuments',
  STUDY_SESSIONS: 'voicebook_studySessions',
};

const getStudyDocumentsKey = (userId: string) =>
  `${STORAGE_KEYS.STUDY_DOCUMENTS}_${userId}`;
const getStudySessionsKey = (userId: string) =>
  `${STORAGE_KEYS.STUDY_SESSIONS}_${userId}`;

const parseDoc = (d: any): StudyDocument => ({
  ...d,
  createdAt: new Date(d.createdAt),
});

const parseSession = (s: any): StudySession => ({
  ...s,
  createdAt: new Date(s.createdAt),
});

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
      console.warn('Firestore op failed:', error);
    }
    return fallback;
  }
};

// Study Documents - Firestore primary, AsyncStorage fallback
export const saveStudyDocuments = async (
  documents: StudyDocument[],
  userId: string
): Promise<void> => {
  await AsyncStorage.setItem(
    getStudyDocumentsKey(userId),
    JSON.stringify(documents)
  );

  const currentIds = new Set(documents.map((d) => d.id));
  const existing = await safeFirestoreOp(
    () => loadStudyDocumentsFromFirestore(userId),
    []
  );
  for (const d of existing) {
    if (!currentIds.has(d.id)) {
      await safeFirestoreOp(() => deleteStudyDocumentFromFirestore(userId, d.id), undefined);
    }
  }
  for (const d of documents) {
    await safeFirestoreOp(() => saveStudyDocumentToFirestore(userId, d), undefined);
  }
};

export const loadStudyDocuments = async (
  userId: string
): Promise<StudyDocument[]> => {
  const firestoreDocs = await safeFirestoreOp(
    () => loadStudyDocumentsFromFirestore(userId),
    null
  );
  if (firestoreDocs && firestoreDocs.length > 0) return firestoreDocs;

  try {
    const data = await AsyncStorage.getItem(getStudyDocumentsKey(userId));
    if (data) {
      const documents = JSON.parse(data).map(parseDoc);
      for (const d of documents) {
        await safeFirestoreOp(() => saveStudyDocumentToFirestore(userId, d), undefined);
      }
      return documents;
    }
  } catch {}
  return [];
};

// Study Sessions - Firestore primary, AsyncStorage fallback
export const saveStudySessions = async (
  sessions: StudySession[],
  userId: string
): Promise<void> => {
  await AsyncStorage.setItem(
    getStudySessionsKey(userId),
    JSON.stringify(sessions)
  );

  for (const s of sessions) {
    await safeFirestoreOp(() => saveStudySessionToFirestore(userId, s), undefined);
  }
};

export const loadStudySessions = async (
  userId: string
): Promise<StudySession[]> => {
  const firestoreSessions = await safeFirestoreOp(
    () => loadStudySessionsFromFirestore(userId),
    null
  );
  if (firestoreSessions && firestoreSessions.length > 0) return firestoreSessions;

  try {
    const data = await AsyncStorage.getItem(getStudySessionsKey(userId));
    if (data) {
      const parsed = JSON.parse(data).map(parseSession);
      await safeFirestoreOp(() => saveAllStudySessionsToFirestore(userId, parsed), undefined);
      return parsed;
    }
  } catch {}
  return [];
};

export const getStudySessionsByDocumentId = async (
  userId: string,
  documentId: string
): Promise<StudySession[]> => {
  const sessions = await loadStudySessions(userId);
  return sessions
    .filter((s) => s.documentId === documentId)
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
};
