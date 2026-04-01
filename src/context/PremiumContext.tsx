import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import {
  getUserPremiumStatus,
  getUserStudyBuddyStatus,
  getMonthlyUsage,
  canUseFeature,
  canUseStudyBuddy,
  incrementUsage,
  MonthlyUsage,
} from '../services/premiumService';
import { getCachedPremium, setCachedPremium } from '../utils/premiumStorage';

export type RefreshPremiumOptions = {
  /** Firestore okuması gecikse bile satın alma sonrası UI anında premium göstersin */
  optimistic?: { isPremium?: boolean; isStudyBuddyPremium?: boolean };
};

interface PremiumContextType {
  isPremium: boolean;
  isStudyBuddyPremium: boolean;
  usage: MonthlyUsage;
  loading: boolean;
  refreshPremium: (opts?: RefreshPremiumOptions) => Promise<void>;
  checkFeature: (
    type: 'summaries' | 'mindMaps' | 'quizzes',
    requestedCount?: number
  ) => Promise<{ allowed: boolean; message?: string }>;
  checkStudyBuddyAccess: () => Promise<{ allowed: boolean; message?: string; current?: number; limit?: number }>;
  recordUsage: (
    type: 'summaries' | 'mindMaps' | 'quizzes' | 'studyBuddySessions',
    count?: number
  ) => Promise<void>;
}

const PremiumContext = createContext<PremiumContextType | undefined>(undefined);

export const PremiumProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [isPremium, setIsPremium] = useState(false);
  const [isStudyBuddyPremium, setIsStudyBuddyPremium] = useState(false);
  const [usage, setUsage] = useState<MonthlyUsage>({
    summaries: 0,
    mindMaps: 0,
    quizzes: 0,
    studyBuddySessions: 0,
  });
  const [loading, setLoading] = useState(true);

  const refreshPremium = async (opts?: RefreshPremiumOptions) => {
    if (!user?.uid) {
      setIsPremium(false);
      setIsStudyBuddyPremium(false);
      setUsage({ summaries: 0, mindMaps: 0, quizzes: 0, studyBuddySessions: 0 });
      setLoading(false);
      return;
    }
    const uid = user.uid;
    const email = user.email ?? null;
    try {
      setLoading(true);

      if (opts?.optimistic) {
        if (opts.optimistic.isPremium === true) setIsPremium(true);
        if (opts.optimistic.isStudyBuddyPremium === true) setIsStudyBuddyPremium(true);
      }

      const timeoutReject = <T,>(promise: Promise<T>, ms: number): Promise<T> =>
        Promise.race([
          promise,
          new Promise<T>((_, reject) =>
            setTimeout(() => reject(new Error('timeout')), ms)
          ),
        ]);
      const timeoutFallback = <T,>(promise: Promise<T>, ms: number, fallback: T): Promise<T> =>
        Promise.race([
          promise,
          new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
        ]);

      const usageResult = await timeoutFallback(
        getMonthlyUsage(uid),
        5000,
        { summaries: 0, mindMaps: 0, quizzes: 0, studyBuddySessions: 0 }
      );
      setUsage(usageResult);

      try {
        const [premium, studyBuddyPremium] = await Promise.all([
          timeoutReject(getUserPremiumStatus(uid, email), 8000),
          timeoutReject(getUserStudyBuddyStatus(uid, email), 8000),
        ]);
        const mergedPremium =
          premium || opts?.optimistic?.isPremium === true;
        const mergedStudyBuddy =
          studyBuddyPremium || opts?.optimistic?.isStudyBuddyPremium === true;
        setIsPremium(mergedPremium);
        setIsStudyBuddyPremium(mergedStudyBuddy);
        await setCachedPremium(uid, mergedPremium, mergedStudyBuddy);
      } catch (premiumError) {
        console.warn('[Premium] Firestore premium check failed or timed out, keeping current state', premiumError);
        // Do not overwrite isPremium / isStudyBuddyPremium; keep cache/current state
      }
    } catch (error) {
      console.error('[Premium] refreshPremium hatası:', error);
      // Do not overwrite premium state on generic error; only clear if no user
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.uid) {
      setIsPremium(false);
      setIsStudyBuddyPremium(false);
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const cached = await getCachedPremium(user.uid);
      if (cancelled) return;
      if (cached) {
        setIsPremium(cached.isPremium);
        setIsStudyBuddyPremium(cached.isStudyBuddyPremium);
      }
      await refreshPremium();
    })();
    return () => { cancelled = true; };
  }, [user?.uid]);

  const checkFeature = async (
    type: 'summaries' | 'mindMaps' | 'quizzes',
    requestedCount?: number
  ) => {
    if (!user?.uid) {
      return { allowed: false, message: 'Giriş yapmanız gerekiyor.' };
    }
    const result = await canUseFeature(user.uid, type, requestedCount);
    return {
      allowed: result.allowed,
      message: result.message,
    };
  };

  const checkStudyBuddyAccess = async () => {
    if (!user?.uid) {
      return { allowed: false, message: 'Giriş yapmanız gerekiyor.' };
    }
    const result = await canUseStudyBuddy(user.uid);
    return {
      allowed: result.allowed,
      message: result.message,
      current: result.current,
      limit: result.limit,
    };
  };

  const recordUsage = async (
    type: 'summaries' | 'mindMaps' | 'quizzes' | 'studyBuddySessions',
    count: number = 1
  ) => {
    if (!user?.uid) return;
    try {
      await incrementUsage(user.uid, type, count);
      await refreshPremium();
    } catch (error) {
      console.error('[Premium] recordUsage hatası:', error);
    }
  };

  return (
    <PremiumContext.Provider
      value={{
        isPremium,
        isStudyBuddyPremium,
        usage,
        loading,
        refreshPremium,
        checkFeature,
        checkStudyBuddyAccess,
        recordUsage,
      }}
    >
      {children}
    </PremiumContext.Provider>
  );
};

export const usePremium = (): PremiumContextType => {
  const context = useContext(PremiumContext);
  if (!context) {
    throw new Error('usePremium must be used within a PremiumProvider');
  }
  return context;
};
