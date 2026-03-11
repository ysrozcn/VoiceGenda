import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import {
  getUserPremiumStatus,
  getMonthlyUsage,
  canUseFeature,
  incrementUsage,
  MonthlyUsage,
} from '../services/premiumService';

interface PremiumContextType {
  isPremium: boolean;
  usage: MonthlyUsage;
  loading: boolean;
  refreshPremium: () => Promise<void>;
  checkFeature: (
    type: 'summaries' | 'mindMaps' | 'quizzes',
    requestedCount?: number
  ) => Promise<{ allowed: boolean; message?: string }>;
  recordUsage: (
    type: 'summaries' | 'mindMaps' | 'quizzes',
    count?: number
  ) => Promise<void>;
}

const PremiumContext = createContext<PremiumContextType | undefined>(undefined);

export const PremiumProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [isPremium, setIsPremium] = useState(false);
  const [usage, setUsage] = useState<MonthlyUsage>({
    summaries: 0,
    mindMaps: 0,
    quizzes: 0,
  });
  const [loading, setLoading] = useState(true);

  const refreshPremium = async () => {
    if (!user?.uid) {
      setIsPremium(false);
      setUsage({ summaries: 0, mindMaps: 0, quizzes: 0 });
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const [premium, monthlyUsage] = await Promise.all([
        getUserPremiumStatus(user.uid, user.email),
        getMonthlyUsage(user.uid),
      ]);
      setIsPremium(premium);
      setUsage(monthlyUsage);
    } catch (error) {
      console.error('[Premium] refreshPremium hatası:', error);
      setIsPremium(false);
      setUsage({ summaries: 0, mindMaps: 0, quizzes: 0 });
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

  const recordUsage = async (
    type: 'summaries' | 'mindMaps' | 'quizzes',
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
        usage,
        loading,
        refreshPremium,
        checkFeature,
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
