import { Platform } from 'react-native';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from './firebaseConfig';

/**
 * App Store Server API (Firebase Callable) — Apple sunucusundaki abonelik durumunu doğrular,
 * Firestore'daki süreleri resmi veriyle hizalar. İstemci yazımından sonra arka planda çağrılabilir.
 * Yalnızca iOS; Android için Play Developer API ayrıdır.
 */
export async function requestAppStoreServerSync(params: {
  originalTransactionId?: string;
  environmentIOS?: string | null;
}): Promise<void> {
  if (Platform.OS !== 'ios') return;
  const { originalTransactionId, environmentIOS } = params;
  if (!originalTransactionId?.trim()) return;

  const sandbox =
    environmentIOS === 'Sandbox' ||
    environmentIOS === 'Xcode' ||
    environmentIOS === 'SANDBOX';

  try {
    const functions = getFunctions(app);
    const sync = httpsCallable(functions, 'syncAppleSubscriptionFromAppStore');
    await sync({ originalTransactionId: originalTransactionId.trim(), sandbox });
  } catch (e) {
    console.warn('[AppStore Server API] Callable:', e);
  }
}
