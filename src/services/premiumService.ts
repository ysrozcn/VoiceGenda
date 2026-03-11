/**
 * Premium servisi - Hesap bazlı premium ve aylık kullanım limitleri
 * Firebase Firestore ile kullanıcıya bağlı veri saklar
 */
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
  Timestamp,
  collection,
  query,
  where,
  getDocs,
} from 'firebase/firestore';
import { db } from './firebaseConfig';

// Aylık limitler
export const FREE_LIMITS = {
  summaries: 1,
  mindMaps: 1,
  quizQuestions: 5,
};

export const PREMIUM_LIMITS = {
  summaries: 100,
  mindMaps: 100,
  quizQuestions: 100,
};

const getYearMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

export interface MonthlyUsage {
  summaries: number;
  mindMaps: number;
  quizzes: number;
}

/**
 * Kullanıcının premium durumunu Firestore'dan al.
 * Önce userId ile kontrol eder, bulunamazsa email ile fallback yapar.
 */
export async function getUserPremiumStatus(
  userId: string,
  userEmail?: string | null
): Promise<boolean> {
  try {
    if (!userId) return false;

    // 1. Önce userId ile kontrol et
    const userRef = doc(db, 'users', userId);
    const snapshot = await getDoc(userRef);
    const data = snapshot.data();
    if (data?.isPremium) {
      if (data.premiumExpiresAt) {
        const expiresAt = data.premiumExpiresAt instanceof Timestamp
          ? data.premiumExpiresAt.toDate()
          : new Date(data.premiumExpiresAt);
        if (expiresAt < new Date()) return false;
      }
      return true;
    }

    // 2. userId'de premium yoksa, email ile fallback (profil güncellemesi sonrası kayıp önleme)
    if (userEmail && userEmail.trim()) {
      const usersRef = collection(db, 'users');
      const q = query(
        usersRef,
        where('email', '==', userEmail.trim())
      );
      const emailSnapshot = await getDocs(q);
      for (const docSnap of emailSnapshot.docs) {
        const d = docSnap.data();
        if (d?.isPremium) {
          if (d.premiumExpiresAt) {
            const expiresAt = d.premiumExpiresAt instanceof Timestamp
              ? d.premiumExpiresAt.toDate()
              : new Date(d.premiumExpiresAt);
            if (expiresAt < new Date()) continue;
          }
          return true;
        }
      }
    }
    return false;
  } catch (error) {
    console.error('[Premium] getUserPremiumStatus hatası:', error);
    return false;
  }
}

/**
 * Kullanıcıyı premium yap (satın alma sonrası)
 */
export async function setUserPremium(
  userId: string,
  expiresAt?: Date
): Promise<void> {
  try {
    if (!userId) return;
    const userRef = doc(db, 'users', userId);
    await setDoc(
      userRef,
      {
        isPremium: true,
        premiumExpiresAt: expiresAt ? Timestamp.fromDate(expiresAt) : null,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    console.log('[Premium] Kullanıcı premium yapıldı:', userId);
  } catch (error) {
    console.error('[Premium] setUserPremium hatası:', error);
    throw error;
  }
}

/**
 * Bu ayki kullanımı al
 */
export async function getMonthlyUsage(userId: string): Promise<MonthlyUsage> {
  try {
    if (!userId) return { summaries: 0, mindMaps: 0, quizzes: 0 };
    const yearMonth = getYearMonth();
    const usageRef = doc(db, 'users', userId, 'usage', yearMonth);
    const snapshot = await getDoc(usageRef);
    const data = snapshot.data();
    return {
      summaries: data?.summaries ?? 0,
      mindMaps: data?.mindMaps ?? 0,
      quizzes: data?.quizzes ?? 0,
    };
  } catch (error) {
    console.error('[Premium] getMonthlyUsage hatası:', error);
    return { summaries: 0, mindMaps: 0, quizzes: 0 };
  }
}

/**
 * Kullanımı artır
 */
export async function incrementUsage(
  userId: string,
  type: 'summaries' | 'mindMaps' | 'quizzes',
  count: number = 1
): Promise<void> {
  try {
    if (!userId) return;
    const yearMonth = getYearMonth();
    const usageRef = doc(db, 'users', userId, 'usage', yearMonth);
    const snapshot = await getDoc(usageRef);
    const current = snapshot.data() || { summaries: 0, mindMaps: 0, quizzes: 0 };
    const newValue = (current[type] ?? 0) + count;
    await setDoc(usageRef, {
      ...current,
      [type]: newValue,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.error('[Premium] incrementUsage hatası:', error);
    throw error;
  }
}

/**
 * Özellik kullanılabilir mi ve limit kontrolü
 */
export async function canUseFeature(
  userId: string,
  type: 'summaries' | 'mindMaps' | 'quizzes',
  requestedCount?: number
): Promise<{ allowed: boolean; current: number; limit: number; message?: string }> {
  const isPremium = await getUserPremiumStatus(userId);
  const usage = await getMonthlyUsage(userId);
  const limits = isPremium ? PREMIUM_LIMITS : FREE_LIMITS;

  const limitKey = type === 'quizzes' ? 'quizQuestions' : type === 'summaries' ? 'summaries' : 'mindMaps';
  const limit = limits[limitKey];
  const current = type === 'quizzes' ? usage.quizzes : type === 'summaries' ? usage.summaries : usage.mindMaps;

  // Quiz için: quizzes sayısı değil, soru sayısı limiti. Her quiz'teki soru sayısı toplamı mı?
  // Kullanıcı "5 soruluk quiz" dedi - yani free'de 1 quiz, max 5 soru. Yani quiz başına 5 soru limiti.
  // Daha iyi anlama: Free'de ayda 1 quiz oluşturulabilir, o quiz max 5 soruluk olabilir.
  // Veya: Free'de ayda toplam 5 soru oluşturulabilir (1 quiz x 5 soru veya 5 quiz x 1 soru)

  if (type === 'quizzes') {
    // Free: 1 quiz/ay, max 5 soru. Premium: 100 quiz/ay, 100 soru/quiz
    const quizLimit = isPremium ? 100 : 1;
    if (current >= quizLimit) {
      return {
        allowed: false,
        current,
        limit: quizLimit,
        message: isPremium
          ? 'Aylık quiz limitinize ulaştınız (100).'
          : 'Ücretsiz planda ayda 1 quiz oluşturabilirsiniz. Premium\'a geçin!',
      };
    }
    const questionCount = requestedCount ?? 5;
    if (!isPremium && questionCount > 5) {
      return {
        allowed: false,
        current: questionCount,
        limit: 5,
        message: 'Ücretsiz planda en fazla 5 soruluk quiz oluşturabilirsiniz. Premium\'a geçin!',
      };
    }
    return { allowed: true, current, limit: quizLimit };
  }

  if (current >= limit) {
    return {
      allowed: false,
      current,
      limit,
      message: isPremium
        ? `Aylık ${type === 'summaries' ? 'özet' : 'mind map'} limitinize ulaştınız (${limit}).`
        : `Ücretsiz planda ayda ${limit} ${type === 'summaries' ? 'özet' : 'mind map'} oluşturabilirsiniz. Premium'a geçin!`,
    };
  }
  return { allowed: true, current, limit };
}
