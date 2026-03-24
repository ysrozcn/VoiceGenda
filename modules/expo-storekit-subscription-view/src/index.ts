import { Platform } from 'react-native';
import { requireNativeModule } from 'expo-modules-core';

type NativeModule = {
  isSubscriptionStoreAvailable: boolean;
  presentSubscriptionStoreAsync: (
    productIds: string[],
    privacyUrl: string | null,
    termsUrl: string | null
  ) => Promise<void>;
};

let cached: NativeModule | null | undefined;

function getModule(): NativeModule | null {
  if (Platform.OS !== 'ios') {
    return null;
  }
  if (cached !== undefined) {
    return cached;
  }
  try {
    cached = requireNativeModule<NativeModule>('ExpoStorekitSubscriptionView');
  } catch {
    cached = null;
  }
  return cached;
}

/** iOS 17+ StoreKit SubscriptionStoreView kullanılabilir mi (native modül yüklü ve sürüm uygun). */
export function isSubscriptionStoreUISupported(): boolean {
  const mod = getModule();
  return !!(mod?.isSubscriptionStoreAvailable);
}

/**
 * Apple’ın SubscriptionStoreView paywall’ını tam ekran / sheet olarak açar.
 * Gizlilik ve EULA URL’leri App Store 3.1.2 ile uyum için `subscriptionStorePolicyDestination` ile bağlanır.
 */
export async function presentSubscriptionStoreUI(
  productIds: string[],
  options?: { privacyPolicyUrl?: string; termsOfUseUrl?: string }
): Promise<void> {
  const mod = getModule();
  if (!mod?.isSubscriptionStoreAvailable) {
    throw new Error('SubscriptionStoreView is not available on this device or build.');
  }
  const privacy = options?.privacyPolicyUrl?.trim() || null;
  const terms = options?.termsOfUseUrl?.trim() || null;
  await mod.presentSubscriptionStoreAsync(productIds, privacy, terms);
}
