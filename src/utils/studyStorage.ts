import AsyncStorage from '@react-native-async-storage/async-storage';
import { StudyDocument, StudySession } from '../types';

const STORAGE_KEYS = {
  STUDY_DOCUMENTS: 'voicebook_studyDocuments',
  STUDY_SESSIONS: 'voicebook_studySessions',
};

const getStudyDocumentsKey = (userId: string) =>
  `${STORAGE_KEYS.STUDY_DOCUMENTS}_${userId}`;
const getStudySessionsKey = (userId: string) =>
  `${STORAGE_KEYS.STUDY_SESSIONS}_${userId}`;

// Study Documents
export const saveStudyDocuments = async (
  documents: StudyDocument[],
  userId: string
): Promise<void> => {
  try {
    await AsyncStorage.setItem(
      getStudyDocumentsKey(userId),
      JSON.stringify(documents)
    );
  } catch (error) {
    console.error('Study documents kaydedilirken hata:', error);
    throw error;
  }
};

export const loadStudyDocuments = async (
  userId: string
): Promise<StudyDocument[]> => {
  try {
    const data = await AsyncStorage.getItem(getStudyDocumentsKey(userId));
    if (data) {
      const documents = JSON.parse(data);
      return documents.map((doc: any) => ({
        ...doc,
        createdAt: new Date(doc.createdAt),
      }));
    }
    return [];
  } catch (error) {
    console.error('Study documents yüklenirken hata:', error);
    return [];
  }
};

// Study Sessions
export const saveStudySessions = async (
  sessions: StudySession[],
  userId: string
): Promise<void> => {
  try {
    await AsyncStorage.setItem(
      getStudySessionsKey(userId),
      JSON.stringify(sessions)
    );
  } catch (error) {
    console.error('Study sessions kaydedilirken hata:', error);
    throw error;
  }
};

export const loadStudySessions = async (
  userId: string
): Promise<StudySession[]> => {
  try {
    const data = await AsyncStorage.getItem(getStudySessionsKey(userId));
    if (data) {
      const sessions = JSON.parse(data);
      return sessions.map((session: any) => ({
        ...session,
        createdAt: new Date(session.createdAt),
      }));
    }
    return [];
  } catch (error) {
    console.error('Study sessions yüklenirken hata:', error);
    return [];
  }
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
