/**
 * StudyBuddy Firestore servisi - Premium kullanıcılar için doküman ve oturum verileri
 * Path: users/{userId}/studyDocuments/{docId}, users/{userId}/studySessions/{sessionId}
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp,
  query,
  orderBy,
} from 'firebase/firestore';
import { db } from './firebaseConfig';
import { StudyDocument, StudySession } from '../types';

const toDate = (v: any): Date =>
  v instanceof Timestamp ? v.toDate() : v ? new Date(v) : new Date();

// StudyDocument Firestore'a kaydet
export const saveStudyDocumentToFirestore = async (
  userId: string,
  document: StudyDocument
): Promise<void> => {
  const ref = doc(db, 'users', userId, 'studyDocuments', document.id);
  await setDoc(ref, {
    id: document.id,
    title: document.title,
    fileUri: document.fileUri,
    storageUrl: document.storageUrl ?? null,
    extractedText: document.extractedText,
    createdAt: document.createdAt instanceof Date
      ? Timestamp.fromDate(document.createdAt)
      : serverTimestamp(),
  });
};

// StudyDocuments Firestore'dan yükle
export const loadStudyDocumentsFromFirestore = async (
  userId: string
): Promise<StudyDocument[]> => {
  const ref = collection(db, 'users', userId, 'studyDocuments');
  const q = query(ref, orderBy('createdAt', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => {
    const data = d.data();
    return {
      id: data.id ?? d.id,
      title: data.title ?? '',
      fileUri: data.fileUri ?? '',
      storageUrl: data.storageUrl ?? undefined,
      extractedText: data.extractedText ?? '',
      createdAt: toDate(data.createdAt),
    } as StudyDocument;
  });
};

// StudyDocument Firestore'dan sil
export const deleteStudyDocumentFromFirestore = async (
  userId: string,
  docId: string
): Promise<void> => {
  await deleteDoc(doc(db, 'users', userId, 'studyDocuments', docId));
};

// StudySession Firestore'a kaydet
export const saveStudySessionToFirestore = async (
  userId: string,
  session: StudySession
): Promise<void> => {
  const ref = doc(db, 'users', userId, 'studySessions', session.id);
  await setDoc(ref, {
    id: session.id,
    documentId: session.documentId,
    documentTitle: session.documentTitle,
    audioUri: session.audioUri,
    duration: session.duration,
    transcription: session.transcription,
    analysis: session.analysis,
    createdAt: session.createdAt instanceof Date
      ? Timestamp.fromDate(session.createdAt)
      : serverTimestamp(),
  });
};

// StudySessions Firestore'dan yükle
export const loadStudySessionsFromFirestore = async (
  userId: string
): Promise<StudySession[]> => {
  const ref = collection(db, 'users', userId, 'studySessions');
  const q = query(ref, orderBy('createdAt', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => {
    const data = d.data();
    return {
      id: data.id ?? d.id,
      documentId: data.documentId ?? '',
      documentTitle: data.documentTitle ?? '',
      audioUri: data.audioUri ?? '',
      duration: data.duration ?? 0,
      transcription: data.transcription ?? '',
      analysis: data.analysis ?? {
        correctParts: [],
        wrongParts: [],
        missingParts: [],
        suggestions: [],
      },
      createdAt: toDate(data.createdAt),
    } as StudySession;
  });
};

// Tek session getir
export const getStudySessionFromFirestore = async (
  userId: string,
  sessionId: string
): Promise<StudySession | null> => {
  const ref = doc(db, 'users', userId, 'studySessions', sessionId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    id: data.id ?? snap.id,
    documentId: data.documentId ?? '',
    documentTitle: data.documentTitle ?? '',
    audioUri: data.audioUri ?? '',
    duration: data.duration ?? 0,
    transcription: data.transcription ?? '',
    analysis: data.analysis ?? {
      correctParts: [],
      wrongParts: [],
      missingParts: [],
      suggestions: [],
    },
    createdAt: toDate(data.createdAt),
  } as StudySession;
};

// Tüm sessions'ı Firestore'a kaydet (migration için)
export const saveAllStudySessionsToFirestore = async (
  userId: string,
  sessions: StudySession[]
): Promise<void> => {
  for (const s of sessions) {
    await saveStudySessionToFirestore(userId, s);
  }
};
