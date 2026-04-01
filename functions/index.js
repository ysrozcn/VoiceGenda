const functions = require('firebase-functions');
const admin = require('firebase-admin');
const crypto = require('crypto');
const {
  syncUserSubscriptionFromAppStore,
} = require('./appStoreServerSync');

admin.initializeApp();

const BUCKET = 'voicegenda.firebasestorage.app';
const bucket = admin.storage().bucket(BUCKET);

/**
 * Auth'u CallableRequest'ten alır. Gen2'de ilk argüman { data, auth, rawRequest } şeklinde gelir.
 * context.auth bazen boş olduğu için rawRequest'ten Authorization header ile token manuel doğrulanır.
 */
async function getAuthFromRequest(request) {
  console.log('[uploadBase64ToStorage] getAuthFromRequest: request.auth=', request.auth ? `uid=${request.auth.uid}` : 'null');
  if (request.auth) {
    console.log('[uploadBase64ToStorage] auth kaynağı: request.auth');
    return request.auth;
  }
  const req = request.rawRequest;
  console.log('[uploadBase64ToStorage] rawRequest=', req ? 'var' : 'yok', req && req.headers ? 'headers keys=' + Object.keys(req.headers).join(',') : '');
  if (!req || !req.headers) return null;
  const authHeader = req.headers.authorization || req.headers.Authorization;
  console.log('[uploadBase64ToStorage] Authorization header:', authHeader ? `Bearer ... (${authHeader.length} char)` : 'yok');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;
  try {
    const decoded = await admin.auth().verifyIdToken(idToken);
    console.log('[uploadBase64ToStorage] verifyIdToken başarılı uid=', decoded.uid);
    return { uid: decoded.uid, token: decoded };
  } catch (e) {
    console.warn('[uploadBase64ToStorage] verifyIdToken failed:', e.code || e.message, String(e));
    return null;
  }
}

/**
 * İstemciden base64 alıp Storage'a yükler; download URL döner.
 * Gen2 onCall: ilk argüman CallableRequest = { data, auth, rawRequest, acceptsStreaming }; payload request.data içinde.
 */
exports.uploadBase64ToStorage = functions.https.onCall(async (request) => {
  console.log('[uploadBase64ToStorage] çağrıldı, request keys=', request ? Object.keys(request) : 'null');
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    console.error('[uploadBase64ToStorage] auth yok – unauthenticated fırlatılıyor');
    throw new functions.https.HttpsError('unauthenticated', 'Oturum açmanız gerekiyor.');
  }
  console.log('[uploadBase64ToStorage] auth OK uid=', auth.uid);
  const { base64, path: storagePath, contentType } = request.data || {};
  if (!base64 || !storagePath || !contentType) {
    throw new functions.https.HttpsError('invalid-argument', 'base64, path ve contentType gerekli.');
  }
  const buf = Buffer.from(base64, 'base64');
  const file = bucket.file(storagePath);
  const downloadToken = crypto.randomUUID();
  await file.save(buf, {
    metadata: {
      contentType,
      metadata: { firebaseStorageDownloadTokens: downloadToken },
    },
  });
  const encodedPath = encodeURIComponent(storagePath);
  const downloadUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media&token=${downloadToken}`;
  return { downloadUrl };
});

/**
 * App Store Server API ile aboneliği Apple tarafında doğrular ve Firestore'u günceller.
 * İstemci: satın alma sonrası originalTransactionId ile çağırır (StoreKit).
 *
 * data: { originalTransactionId: string, sandbox?: boolean }
 */
exports.syncAppleSubscriptionFromAppStore = functions.https.onCall(
  async (request) => {
    const auth = await getAuthFromRequest(request);
    if (!auth) {
      throw new functions.https.HttpsError(
        'unauthenticated',
        'Oturum açmanız gerekiyor.'
      );
    }
    const { originalTransactionId, sandbox } = request.data || {};
    if (!originalTransactionId || typeof originalTransactionId !== 'string') {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'originalTransactionId gerekli.'
      );
    }
    try {
      return await syncUserSubscriptionFromAppStore(
        auth.uid,
        originalTransactionId.trim(),
        !!sandbox
      );
    } catch (e) {
      if (e.code === 'failed-precondition') {
        throw new functions.https.HttpsError('failed-precondition', e.message);
      }
      console.error('[syncAppleSubscriptionFromAppStore]', e);
      throw new functions.https.HttpsError(
        'internal',
        e.message || 'App Store Server API hatası'
      );
    }
  }
);
