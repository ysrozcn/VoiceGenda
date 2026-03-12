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

interface PremiumContextType {
  isPremium: boolean;
  isStudyBuddyPremium: boolean;
  usage: MonthlyUsage;
  loading: boolean;
  refreshPremium: () => Promise<void>;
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

  const refreshPremium = async () => {
    if (!user?.uid) {
      setIsPremium(false);
      setIsStudyBuddyPremium(false);
      setUsage({ summaries: 0, mindMaps: 0, quizzes: 0, studyBuddySessions: 0 });
      setLoading(false);
      return;
    }
    try {
      setLoading(true);

      const timeout = <T,>(promise: Promise<T>, ms: number, fallback: T): Promise<T> =>
        Promise.race([
          promise,
          new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
        ]);

      const [premium, studyBuddyPremium, monthlyUsage] = await Promise.all([
        timeout(getUserPremiumStatus(user.uid, user.email), 5000, false),
        timeout(getUserStudyBuddyStatus(user.uid, user.email), 5000, false),
        timeout(getMonthlyUsage(user.uid), 5000, { summaries: 0, mindMaps: 0, quizzes: 0, studyBuddySessions: 0 }),
      ]);
      setIsPremium(premium);
      setIsStudyBuddyPremium(studyBuddyPremium);
      setUsage(monthlyUsage);
    } catch (error) {
      console.error('[Premium] refreshPremium hatası:', error);
      setIsPremium(false);
      setIsStudyBuddyPremium(false);
      setUsage({ summaries: 0, mindMaps: 0, quizzes: 0, studyBuddySessions: 0 });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshPremium();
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
