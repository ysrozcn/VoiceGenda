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
  studyBuddySessions: 1,
};

export const PREMIUM_LIMITS = {
  summaries: 100,
  mindMaps: 100,
  quizQuestions: 100,
  studyBuddySessions: 0, // Sınırsız (kontrol edilmeyecek)
};

const getYearMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

export interface MonthlyUsage {
  summaries: number;
  mindMaps: number;
  quizzes: number;
  studyBuddySessions: number;
}

/**
 * Kullanıcının premium durumunu Firestore'dan al.
 * Önce userId ile kontrol eder, bulunamazsa email ile fallback yapar.
 * StudyBuddy aboneliği normal premium içeriğini kapsar - StudyBuddy kullanıcıları da premium sayılır.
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

    // Normal premium kontrolü
    if (data?.isPremium) {
      if (data.premiumExpiresAt) {
        const expiresAt = data.premiumExpiresAt instanceof Timestamp
          ? data.premiumExpiresAt.toDate()
          : new Date(data.premiumExpiresAt);
        if (expiresAt < new Date()) return false;
      }
      return true;
    }

    // StudyBuddy aboneliği normal premium içeriğini kapsar
    if (data?.isStudyBuddyPremium) {
      if (data.studyBuddyPremiumExpiresAt) {
        const expiresAt =
          data.studyBuddyPremiumExpiresAt instanceof Timestamp
            ? data.studyBuddyPremiumExpiresAt.toDate()
            : new Date(data.studyBuddyPremiumExpiresAt);
        if (expiresAt < new Date()) return false;
      }
      return true;
    }

    // 2. userId'de premium yoksa, email ile fallback (profil güncellemesi sonrası kayıp önleme)
    // Not: Bu sorgu Firestore kuralları nedeniyle izin hatası verebilir; sessizce atlanır
    if (userEmail && userEmail.trim()) {
      try {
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
          if (d?.isStudyBuddyPremium) {
            if (d.studyBuddyPremiumExpiresAt) {
              const expiresAt =
                d.studyBuddyPremiumExpiresAt instanceof Timestamp
                  ? d.studyBuddyPremiumExpiresAt.toDate()
                  : new Date(d.studyBuddyPremiumExpiresAt);
              if (expiresAt < new Date()) continue;
            }
            return true;
          }
        }
      } catch {
        // Email sorgusu izin hatası verebilir; sessizce atla
      }
    }
    return false;
  } catch (error) {
    console.error('[Premium] getUserPremiumStatus hatası:', error);
    return false;
  }
}

/**
 * productId'den süre sonu tarihini hesapla
 * monthly -> +1 ay, yearly -> +1 yıl
 */
export function getExpiresAtFromProductId(productId: string): Date {
  const now = new Date();
  const isYearly =
    productId.toLowerCase().includes('yearly') ||
    productId.toLowerCase().includes('year');
  if (isYearly) {
    now.setFullYear(now.getFullYear() + 1);
  } else {
    now.setMonth(now.getMonth() + 1);
  }
  return now;
}

/**
 * StoreKit / cihaz purchase kaydından bitiş tarihi.
 * iOS: expirationDateIOS (otomatik yenileme sonrası güncel dönem bitişi) varsa onu kullanır — Firestore kesintisiz kalır.
 * PurchaseResult.expirationDateMs (listener) ile de beslenebilir.
 * Yoksa productId ile tahmin (Android veya eksik alan).
 */
export function getExpirationDateFromPurchase(purchase: any, productId: string): Date {
  if (typeof purchase?.expirationDateMs === 'number' && purchase.expirationDateMs > 0) {
    const d = new Date(purchase.expirationDateMs);
    if (d.getTime() > Date.now() - 120_000) return d;
  }
  const exp = purchase?.expirationDateIOS;
  if (typeof exp === 'number' && exp > 0) {
    const expMs = exp < 1e12 ? exp * 1000 : exp;
    if (expMs > Date.now() - 120_000) {
      return new Date(expMs);
    }
  }
  return getExpiresAtFromProductId(productId);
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
 * Kullanıcının StudyBuddy premium durumunu Firestore'dan al.
 */
export async function getUserStudyBuddyStatus(
  userId: string,
  userEmail?: string | null
): Promise<boolean> {
  try {
    if (!userId) return false;

    const userRef = doc(db, 'users', userId);
    const snapshot = await getDoc(userRef);
    const data = snapshot.data();
    if (data?.isStudyBuddyPremium) {
      if (data.studyBuddyPremiumExpiresAt) {
        const expiresAt =
          data.studyBuddyPremiumExpiresAt instanceof Timestamp
            ? data.studyBuddyPremiumExpiresAt.toDate()
            : new Date(data.studyBuddyPremiumExpiresAt);
        if (expiresAt < new Date()) return false;
      }
      return true;
    }

    if (userEmail && userEmail.trim()) {
      try {
        const usersRef = collection(db, 'users');
        const q = query(usersRef, where('email', '==', userEmail.trim()));
        const emailSnapshot = await getDocs(q);
        for (const docSnap of emailSnapshot.docs) {
          const d = docSnap.data();
          if (d?.isStudyBuddyPremium) {
            if (d.studyBuddyPremiumExpiresAt) {
              const expiresAt =
                d.studyBuddyPremiumExpiresAt instanceof Timestamp
                  ? d.studyBuddyPremiumExpiresAt.toDate()
                  : new Date(d.studyBuddyPremiumExpiresAt);
              if (expiresAt < new Date()) continue;
            }
            return true;
          }
        }
      } catch {
        // Email sorgusu izin hatası verebilir; sessizce atla
      }
    }
    return false;
  } catch (error) {
    console.error('[Premium] getUserStudyBuddyStatus hatası:', error);
    return false;
  }
}

/**
 * Kullanıcıyı StudyBuddy premium yap (satın alma sonrası)
 */
export async function setUserStudyBuddyPremium(
  userId: string,
  expiresAt?: Date
): Promise<void> {
  try {
    if (!userId) return;
    const userRef = doc(db, 'users', userId);
    await setDoc(
      userRef,
      {
        isStudyBuddyPremium: true,
        studyBuddyPremiumExpiresAt: expiresAt
          ? Timestamp.fromDate(expiresAt)
          : null,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    console.log('[Premium] Kullanıcı StudyBuddy premium yapıldı:', userId);
  } catch (error) {
    console.error('[Premium] setUserStudyBuddyPremium hatası:', error);
    throw error;
  }
}

/**
 * Bu ayki kullanımı al
 */
export async function getMonthlyUsage(userId: string): Promise<MonthlyUsage> {
  try {
    if (!userId) return { summaries: 0, mindMaps: 0, quizzes: 0, studyBuddySessions: 0 };
    const yearMonth = getYearMonth();
    const usageRef = doc(db, 'users', userId, 'usage', yearMonth);
    const snapshot = await getDoc(usageRef);
    const data = snapshot.data();
    return {
      summaries: data?.summaries ?? 0,
      mindMaps: data?.mindMaps ?? 0,
      quizzes: data?.quizzes ?? 0,
      studyBuddySessions: data?.studyBuddySessions ?? 0,
    };
  } catch (error) {
    console.error('[Premium] getMonthlyUsage hatası:', error);
    return { summaries: 0, mindMaps: 0, quizzes: 0, studyBuddySessions: 0 };
  }
}

/**
 * Kullanımı artır
 */
export async function incrementUsage(
  userId: string,
  type: 'summaries' | 'mindMaps' | 'quizzes' | 'studyBuddySessions',
  count: number = 1
): Promise<void> {
  try {
    if (!userId) return;
    const yearMonth = getYearMonth();
    const usageRef = doc(db, 'users', userId, 'usage', yearMonth);
    const snapshot = await getDoc(usageRef);
    const current = snapshot.data() || { summaries: 0, mindMaps: 0, quizzes: 0, studyBuddySessions: 0 };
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

/**
 * StudyBuddy özelliği kullanılabilir mi kontrol et
 * Free kullanıcılar: ayda 1 oturum
 * StudyBuddy Premium: sınırsız
 */
export async function canUseStudyBuddy(
  userId: string
): Promise<{ allowed: boolean; current: number; limit: number; message?: string }> {
  try {
    if (!userId) {
      return {
        allowed: false,
        current: 0,
        limit: 0,
        message: 'Giriş yapmanız gerekiyor.',
      };
    }

    const isStudyBuddyPremium = await getUserStudyBuddyStatus(userId);
    if (isStudyBuddyPremium) {
      return { allowed: true, current: 0, limit: -1 }; // Sınırsız
    }

    // Free kullanıcı için ay bazlı kontrol
    const usage = await getMonthlyUsage(userId);
    const studyBuddyUsage = usage.studyBuddySessions || 0;

    if (studyBuddyUsage >= FREE_LIMITS.studyBuddySessions) {
      return {
        allowed: false,
        current: studyBuddyUsage,
        limit: FREE_LIMITS.studyBuddySessions,
        message: 'Ücretsiz planda ayda 1 StudyBuddy oturumu kullanabilirsiniz. Premium\'a geçin!',
      };
    }

    return { 
      allowed: true, 
      current: studyBuddyUsage, 
      limit: FREE_LIMITS.studyBuddySessions 
    };
  } catch (error) {
    console.error('[Premium] canUseStudyBuddy hatası:', error);
    return {
      allowed: false,
      current: 0,
      limit: 0,
      message: 'Bir hata oluştu. Lütfen tekrar deneyin.',
    };
  }
}
