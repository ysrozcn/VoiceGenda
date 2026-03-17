/**
 * Kullanıcı Firestore servisi - email, noteIds senkronizasyonu ve not/quiz verileri
 * Hesap bazlı veri izolasyonu için
 */
import {
  doc,
  setDoc,
  updateDoc,
  serverTimestamp,
  getDoc,
  collection,
  getDocs,
  deleteDoc,
  Timestamp,
  query,
  orderBy,
} from 'firebase/firestore';
import { db } from './firebaseConfig';
import { VoiceNote, Quiz } from '../types';

const toDate = (v: any): Date =>
  v instanceof Timestamp ? v.toDate() : v ? new Date(v) : new Date();

/**
 * Kullanıcı profilini Firestore'a senkronize et (email dahil).
 * updateDoc kullanır - mevcut alanları (isPremium vb.) asla silmez.
 */
export async function syncUserProfile(
  userId: string,
  email: string | null | undefined
): Promise<void> {
  try {
    if (!userId) return;
    const userRef = doc(db, 'users', userId);
    const snapshot = await getDoc(userRef);
    const updates: Record<string, unknown> = {
      email: email || null,
      updatedAt: serverTimestamp(),
    };
    if (snapshot.exists()) {
      await updateDoc(userRef, updates);
    } else {
      await setDoc(userRef, updates, { merge: true });
    }
  } catch (error) {
    console.error('[User] syncUserProfile hatası:', error);
  }
}

/**
 * Kullanıcının ses kaydı ID'lerini Firestore'a senkronize et
 */
export async function syncUserNoteIds(
  userId: string,
  noteIds: string[]
): Promise<void> {
  try {
    if (!userId) return;
    const userRef = doc(db, 'users', userId);
    await setDoc(
      userRef,
      {
        noteIds,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    console.error('[User] syncUserNoteIds hatası:', error);
  }
}

// ─── Notes Firestore CRUD ────────────────────────────────────────────────────

export async function saveNoteToFirestore(
  userId: string,
  note: VoiceNote
): Promise<void> {
  const ref = doc(db, 'users', userId, 'notes', note.id);
  await setDoc(ref, {
    id: note.id,
    title: note.title,
    audioUri: note.audioUri,
    duration: note.duration,
    topicId: note.topicId,
    transcription: note.transcription ?? null,
    createdAt: note.createdAt instanceof Date
      ? Timestamp.fromDate(note.createdAt)
      : serverTimestamp(),
    summary: note.summary
      ? {
          mainPoints: note.summary.mainPoints,
          detailedSummary: note.summary.detailedSummary,
          keywords: note.summary.keywords,
          generatedAt: note.summary.generatedAt instanceof Date
            ? Timestamp.fromDate(note.summary.generatedAt)
            : serverTimestamp(),
        }
      : null,
    mindMap: note.mindMap
      ? {
          nodes: note.mindMap.nodes,
          edges: note.mindMap.edges,
          generatedAt: note.mindMap.generatedAt instanceof Date
            ? Timestamp.fromDate(note.mindMap.generatedAt)
            : serverTimestamp(),
          lastEditedAt: note.mindMap.lastEditedAt instanceof Date
            ? Timestamp.fromDate(note.mindMap.lastEditedAt)
            : null,
        }
      : null,
  });
}

export async function loadNotesFromFirestore(userId: string): Promise<VoiceNote[]> {
  const ref = collection(db, 'users', userId, 'notes');
  const q = query(ref, orderBy('createdAt', 'desc'));
  const snapshot = await getDocs(q);
  if (__DEV__) {
    console.log(`[Firestore] loadNotesFromFirestore(${userId}): ${snapshot.docs.length} not bulundu`);
  }
  return snapshot.docs.map((d) => {
    const data = d.data();
    return {
      id: data.id ?? d.id,
      title: data.title ?? '',
      audioUri: data.audioUri ?? '',
      duration: data.duration ?? 0,
      topicId: data.topicId ?? 'general',
      transcription: data.transcription ?? undefined,
      createdAt: toDate(data.createdAt),
      summary: data.summary
        ? {
            mainPoints: data.summary.mainPoints ?? [],
            detailedSummary: data.summary.detailedSummary ?? '',
            keywords: data.summary.keywords ?? [],
            generatedAt: toDate(data.summary.generatedAt),
          }
        : undefined,
      mindMap: data.mindMap
        ? {
            nodes: data.mindMap.nodes ?? [],
            edges: data.mindMap.edges ?? [],
            generatedAt: toDate(data.mindMap.generatedAt),
            lastEditedAt: data.mindMap.lastEditedAt
              ? toDate(data.mindMap.lastEditedAt)
              : undefined,
          }
        : undefined,
    } as VoiceNote;
  });
}

export async function deleteNoteFromFirestore(
  userId: string,
  noteId: string
): Promise<void> {
  const ref = doc(db, 'users', userId, 'notes', noteId);
  await deleteDoc(ref);
}

// ─── Quizzes Firestore CRUD ──────────────────────────────────────────────────

export async function saveQuizToFirestore(
  userId: string,
  quiz: Quiz
): Promise<void> {
  const ref = doc(db, 'users', userId, 'quizzes', quiz.id);
  await setDoc(ref, {
    id: quiz.id,
    noteId: quiz.noteId,
    title: quiz.title,
    questions: quiz.questions,
    createdAt: quiz.createdAt instanceof Date
      ? Timestamp.fromDate(quiz.createdAt)
      : serverTimestamp(),
  });
}

export async function loadQuizzesFromFirestore(userId: string): Promise<Quiz[]> {
  const ref = collection(db, 'users', userId, 'quizzes');
  const q = query(ref, orderBy('createdAt', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => {
    const data = d.data();
    return {
      id: data.id ?? d.id,
      noteId: data.noteId ?? '',
      title: data.title ?? '',
      questions: data.questions ?? [],
      createdAt: toDate(data.createdAt),
    } as Quiz;
  });
}

export async function deleteQuizFromFirestore(
  userId: string,
  quizId: string
): Promise<void> {
  const ref = doc(db, 'users', userId, 'quizzes', quizId);
  await deleteDoc(ref);
}
