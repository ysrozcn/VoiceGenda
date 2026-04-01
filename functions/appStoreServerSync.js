/**
 * App Store Server API — Apple'ın resmi sunucu API'si ile abonelik durumunu doğrular,
 * Firestore'daki premium bitiş tarihlerini Apple ile hizalar.
 *
 * Gerekli ortam değişkenleri (Firebase: functions.config veya Secret / .env):
 *   APPLE_ISSUER_ID      — App Store Connect > Integrations > In-App Purchase > Issuer ID
 *   APPLE_KEY_ID         — .p8 anahtarının Key ID'si
 *   APPLE_PRIVATE_KEY    — .p8 dosyasının tam içeriği (\n kaçışlı tek satır veya çok satır)
 *   APPLE_BUNDLE_ID      — örn. com.voicebook.app
 *
 * Üretimde: firebase functions:config:set apple.issuer_id="..." ... veya Secret Manager.
 */

const admin = require('firebase-admin');
const {
  AppStoreServerAPIClient,
  Environment,
  Status,
} = require('@apple/app-store-server-library');

const PREMIUM_IDS = new Set([
  'com.voicebook.app.premium.monthly',
  'com.voicebook.app.premium.yearly',
]);
const STUDY_BUDDY_IDS = new Set([
  'com.voicebook.app.premium.studybudyMonthly',
  'com.voicebook.app.premium.studybudyYearly',
]);

function getAppleConfig() {
  const issuerId = process.env.APPLE_ISSUER_ID;
  const keyId = process.env.APPLE_KEY_ID;
  let privateKey = process.env.APPLE_PRIVATE_KEY;
  const bundleId = process.env.APPLE_BUNDLE_ID || 'com.voicebook.app';

  if (privateKey && privateKey.includes('\\n')) {
    privateKey = privateKey.replace(/\\n/g, '\n');
  }

  if (!issuerId || !keyId || !privateKey) {
    return null;
  }
  return { issuerId, keyId, privateKey, bundleId };
}

/**
 * Apple'dan gelen JWS orta segmentini çözümler (sunucu zaten Apple API ile konuştuğu için;
 * imza doğrulaması için SignedDataVerifier + kök sertifikalar ileride eklenebilir).
 */
function decodeJwsPayloadUnsafe(jws) {
  if (!jws || typeof jws !== 'string') return null;
  const parts = jws.split('.');
  if (parts.length < 2) return null;
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch (e) {
    return null;
  }
}

function createClient(sandbox) {
  const cfg = getAppleConfig();
  if (!cfg) return null;
  const env = sandbox ? Environment.SANDBOX : Environment.PRODUCTION;
  return new AppStoreServerAPIClient(
    Buffer.from(cfg.privateKey, 'utf8'),
    cfg.keyId,
    cfg.issuerId,
    cfg.bundleId,
    env
  );
}

/**
 * @param {import('@apple/app-store-server-library').StatusResponse} statusResponse
 */
function extractEntitlementsFromStatusResponse(statusResponse) {
  /** @type {{ productId: string; expiresDate: number; status: number }[]} */
  const rows = [];
  const groups = statusResponse.data || [];
  for (const g of groups) {
    const last = g.lastTransactions || [];
    for (const item of last) {
      const payload = decodeJwsPayloadUnsafe(item.signedTransactionInfo);
      if (!payload || !payload.productId || !payload.expiresDate) continue;
      rows.push({
        productId: payload.productId,
        expiresDate: payload.expiresDate,
        status: item.status,
      });
    }
  }
  return rows;
}

/**
 * App Store yanıtına göre Firestore kullanıcı dokümanını günceller.
 */
async function applySubscriptionRowsToUser(uid, rows) {
  const now = Date.now();
  let premiumUntil = null;
  let studyBuddyUntil = null;

  for (const row of rows) {
    if (row.status === Status.REVOKED) continue;
    if (!row.expiresDate || row.expiresDate <= now) continue;

    if (STUDY_BUDDY_IDS.has(row.productId)) {
      studyBuddyUntil = Math.max(studyBuddyUntil || 0, row.expiresDate);
    } else if (PREMIUM_IDS.has(row.productId)) {
      premiumUntil = Math.max(premiumUntil || 0, row.expiresDate);
    }
  }

  const userRef = admin.firestore().doc(`users/${uid}`);
  const patch = { updatedAt: admin.firestore.FieldValue.serverTimestamp() };

  if (premiumUntil) {
    patch.isPremium = true;
    patch.premiumExpiresAt = admin.firestore.Timestamp.fromMillis(premiumUntil);
  }
  if (studyBuddyUntil) {
    patch.isStudyBuddyPremium = true;
    patch.studyBuddyPremiumExpiresAt =
      admin.firestore.Timestamp.fromMillis(studyBuddyUntil);
  }

  if (Object.keys(patch).length <= 1) {
    return { updated: false, reason: 'no_active_entitlement' };
  }

  await userRef.set(patch, { merge: true });
  return { updated: true, premiumUntil, studyBuddyUntil };
}

/**
 * @param {string} originalTransactionId StoreKit original transaction id
 * @param {boolean} [sandbox]
 * @param {string} uid Firebase Auth uid
 */
async function syncUserSubscriptionFromAppStore(
  uid,
  originalTransactionId,
  sandbox
) {
  const client = createClient(!!sandbox);
  if (!client) {
    const err = new Error(
      'App Store Server API yapılandırılmadı. APPLE_ISSUER_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY ortam değişkenlerini ayarlayın.'
    );
    err.code = 'failed-precondition';
    throw err;
  }

  const statusResponse = await client.getAllSubscriptionStatuses(
    originalTransactionId
  );
  const rows = extractEntitlementsFromStatusResponse(statusResponse);
  const result = await applySubscriptionRowsToUser(uid, rows);
  return { ...result, environment: statusResponse.environment };
}

module.exports = {
  getAppleConfig,
  syncUserSubscriptionFromAppStore,
  decodeJwsPayloadUnsafe,
};
