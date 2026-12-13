import { isGiftId, isPrizeId, type GiftChoice, type GiftDraw, type GiftId } from './giftConfig';

export const giftStorageKey = 'christmas-wonderland:gift-choice:v1';
export const iceGiftStorageKey = `${giftStorageKey}:ice`;
const statuses = ['CONFIRMED', 'OPENING', 'REVEALED'] as const;
type GiftStatus = (typeof statuses)[number];
type BoxRecord = { giftId: GiftId; status: GiftStatus };
type LegacyGiftRecord = BoxRecord & { version: 1 };
export type GiftRecord = GiftChoice & { version: 2; status: GiftStatus };

export function readGift(storageKey = giftStorageKey): GiftRecord | LegacyGiftRecord | null {
  const raw = localStorage.getItem(storageKey);
  if (raw === null) return null;
  const value = JSON.parse(raw) as (Partial<BoxRecord> & { version?: unknown; prizeId?: unknown }) | null;
  if (!isGiftId(value?.giftId) || !value.status || !statuses.includes(value.status)) throw new Error('Invalid gift record');
  const { giftId, status, prizeId, version } = value;
  if (version === 1) return { version, giftId, status };
  if (version === 2 && isPrizeId(prizeId)) return { version, giftId, prizeId, status };
  throw new Error('Invalid gift record');
}

function writeGift(record: GiftRecord, storageKey: string) {
  localStorage.setItem(storageKey, JSON.stringify(record));
  return record;
}

/** A read-write transaction serializes same-origin tabs without Web Locks. */
function withIndexedLock<T>(lockName: string, action: () => T): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(lockName, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore('choice'); };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Gift storage is busy'));
    request.onsuccess = () => {
      const database = request.result;
      let transaction: IDBTransaction;
      try { transaction = database.transaction('choice', 'readwrite'); }
      catch (error) { database.close(); reject(error); return; }
      let result: T;
      let failure: unknown;
      transaction.oncomplete = () => { database.close(); resolve(result); };
      transaction.onabort = () => { database.close(); reject(failure ?? transaction.error); };
      transaction.objectStore('choice').get('gift').onsuccess = () => {
        try { result = action(); } catch (error) { failure = error; transaction.abort(); }
      };
    };
  });
}

function withGiftLock<T>(storageKey: string, action: () => T): Promise<T> {
  const lockName = `${storageKey}:lock`;
  return navigator.locks ? navigator.locks.request(lockName, action) : withIndexedLock(lockName, action);
}

export function confirmGift(giftId: GiftId, draw: GiftDraw, storageKey = giftStorageKey) {
  return withGiftLock(storageKey, () => {
    const existing = readGift(storageKey);
    if (existing?.version === 2) return { record: existing, fresh: false };
    const box = existing?.giftId ?? giftId;
    const record = writeGift({ version: 2, giftId: box, prizeId: draw[box], status: existing?.status ?? 'CONFIRMED' }, storageKey);
    return { record, fresh: !existing };
  });
}

export function resumeGift(draw: GiftDraw, storageKey = giftStorageKey) {
  return withGiftLock(storageKey, () => {
    const existing = readGift(storageKey);
    if (!existing || (existing.version === 2 && existing.status === 'REVEALED')) return existing;
    const { giftId } = existing;
    const prizeId = existing.version === 2 ? existing.prizeId : draw[giftId];
    return writeGift({ version: 2, giftId, prizeId, status: 'REVEALED' }, storageKey);
  });
}

export function advanceGift(giftId: GiftId, status: GiftStatus, storageKey = giftStorageKey) {
  return withGiftLock(storageKey, () => {
    const existing = readGift(storageKey);
    if (existing?.version === 2 && existing.giftId === giftId && statuses.indexOf(status) > statuses.indexOf(existing.status)) {
      return writeGift({ ...existing, status }, storageKey);
    }
    return existing;
  });
}
