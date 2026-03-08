/**
 * Kullanıcı Firestore servisi - email, noteIds senkronizasyonu
 * Hesap bazlı veri izolasyonu için
 */
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebaseConfig';

/**
 * Kullanıcı profilini Firestore'a senkronize et (email dahil)
 */
export async function syncUserProfile(
  userId: string,
  email: string | null | undefined
): Promise<void> {
  try {
    if (!userId) return;
    const userRef = doc(db, 'users', userId);
    await setDoc(
      userRef,
      {
        email: email || null,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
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
