import AsyncStorage from '@react-native-async-storage/async-storage';

const PREMIUM_CACHE_PREFIX = 'premium_cache_';

export interface CachedPremium {
  isPremium: boolean;
  isStudyBuddyPremium: boolean;
  cachedAt: number;
}

export async function getCachedPremium(userId: string): Promise<CachedPremium | null> {
  try {
    const key = PREMIUM_CACHE_PREFIX + userId;
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw) as CachedPremium;
    if (typeof data.isPremium !== 'boolean' || typeof data.isStudyBuddyPremium !== 'boolean') return null;
    return data;
  } catch {
    return null;
  }
}

export async function setCachedPremium(
  userId: string,
  isPremium: boolean,
  isStudyBuddyPremium: boolean
): Promise<void> {
  try {
    const key = PREMIUM_CACHE_PREFIX + userId;
    const data: CachedPremium = {
      isPremium,
      isStudyBuddyPremium,
      cachedAt: Date.now(),
    };
    await AsyncStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.warn('[Premium] setCachedPremium failed', e);
  }
}
