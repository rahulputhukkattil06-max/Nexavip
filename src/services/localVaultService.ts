import type { StoreSnapshotPayload } from './cloudBackupService';

const DB_NAME = 'maharaj_owner_vault_v1';
const DB_VERSION = 1;
const STORE_LATEST = 'latest';
const STORE_DAILY = 'dailySnapshots';
const LATEST_KEY = 'maharaj_live';
const MAX_DAILY_SNAPSHOTS = 365;

export interface LocalVaultSummary {
  exists: boolean;
  userCount: number;
  depositCount: number;
  withdrawalCount: number;
  authLogCount: number;
  beneficiaryCount: number;
  giftCodeCount: number;
  dailySnapshotCount: number;
  savedAtMs: number;
  note: string;
}

export interface LocalVaultDailyEntry {
  dayKey: string;
  savedAtMs: number;
  userCount: number;
  depositCount: number;
  withdrawalCount: number;
  authLogCount: number;
}

interface StoredVaultRecord {
  key: string;
  snapshot: StoreSnapshotPayload;
  userCount: number;
  depositCount: number;
  withdrawalCount: number;
  authLogCount: number;
  beneficiaryCount: number;
  giftCodeCount: number;
  savedAtMs: number;
  note: string;
}

function getIstDayKey(nowMs: number = Date.now()): string {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  return new Date(nowMs + istOffsetMs).toISOString().slice(0, 10);
}

function computeSnapshotCounts(snapshot: StoreSnapshotPayload) {
  const userCount = snapshot.users && typeof snapshot.users === 'object' ? Object.keys(snapshot.users).length : 0;
  const depositCount =
    snapshot.deposits && typeof snapshot.deposits === 'object'
      ? Object.values(snapshot.deposits).reduce((acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0), 0)
      : 0;
  const withdrawalCount = Array.isArray(snapshot.withdrawals) ? snapshot.withdrawals.length : 0;
  const authLogCount = Array.isArray(snapshot.authLogs) ? snapshot.authLogs.length : 0;
  const beneficiaryCount =
    snapshot.beneficiaries && typeof snapshot.beneficiaries === 'object'
      ? Object.values(snapshot.beneficiaries).reduce((acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0), 0)
      : 0;
  const giftCodeCount = Array.isArray(snapshot.giftCodes) ? snapshot.giftCodes.length : 0;
  return { userCount, depositCount, withdrawalCount, authLogCount, beneficiaryCount, giftCodeCount };
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_LATEST)) {
        db.createObjectStore(STORE_LATEST, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_DAILY)) {
        db.createObjectStore(STORE_DAILY, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open local vault database.'));
  });
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB operation failed.'));
  });
}

export async function saveSnapshotToLocalVault(
  snapshot: StoreSnapshotPayload,
  note = 'Auto No-Google Vault Save',
  options?: { allowShrink?: boolean }
): Promise<LocalVaultSummary> {
  const db = await openVaultDb();
  const counts = computeSnapshotCounts(snapshot);
  const nowMs = Date.now();
  const dayKey = getIstDayKey(nowMs);

  try {
    // Check existing latest record to enforce shrink protection
    const readTx = db.transaction([STORE_LATEST, STORE_DAILY], 'readonly');
    const existingLatest = (await reqToPromise(
      readTx.objectStore(STORE_LATEST).get(LATEST_KEY)
    )) as StoredVaultRecord | undefined;
    const allDailyKeys = (await reqToPromise(readTx.objectStore(STORE_DAILY).getAllKeys())) as string[];

    if (
      !options?.allowShrink &&
      existingLatest &&
      existingLatest.userCount > 0 &&
      (counts.userCount < existingLatest.userCount ||
        counts.depositCount < existingLatest.depositCount ||
        counts.withdrawalCount < existingLatest.withdrawalCount)
    ) {
      throw new Error(
        `VAULT_SHRINK_BLOCKED: Vault has ${existingLatest.userCount} members / ${existingLatest.depositCount} deposits / ${existingLatest.withdrawalCount} withdrawals, but server has ${counts.userCount} / ${counts.depositCount} / ${counts.withdrawalCount}.`
      );
    }

    const latestRec: StoredVaultRecord = {
      key: LATEST_KEY,
      snapshot,
      ...counts,
      savedAtMs: nowMs,
      note,
    };
    const dailyRec: StoredVaultRecord = {
      key: dayKey,
      snapshot,
      ...counts,
      savedAtMs: nowMs,
      note: `Daily Archive ${dayKey}`,
    };

    const writeTx = db.transaction([STORE_LATEST, STORE_DAILY], 'readwrite');
    writeTx.objectStore(STORE_LATEST).put(latestRec);
    writeTx.objectStore(STORE_DAILY).put(dailyRec);

    const sortedKeys = Array.from(new Set([...allDailyKeys, dayKey])).sort();
    let finalDailyCount = sortedKeys.length;
    if (sortedKeys.length > MAX_DAILY_SNAPSHOTS) {
      const toRemove = sortedKeys.slice(0, sortedKeys.length - MAX_DAILY_SNAPSHOTS);
      const dailyStore = writeTx.objectStore(STORE_DAILY);
      for (const oldKey of toRemove) {
        dailyStore.delete(oldKey);
      }
      finalDailyCount = MAX_DAILY_SNAPSHOTS;
    }

    await new Promise<void>((resolve, reject) => {
      writeTx.oncomplete = () => resolve();
      writeTx.onerror = () => reject(writeTx.error || new Error('Failed to write local vault.'));
    });

    return {
      exists: true,
      ...counts,
      dailySnapshotCount: finalDailyCount,
      savedAtMs: nowMs,
      note,
    };
  } finally {
    db.close();
  }
}

export async function getLocalVaultMeta(): Promise<LocalVaultSummary> {
  try {
    const db = await openVaultDb();
    try {
      const tx = db.transaction([STORE_LATEST, STORE_DAILY], 'readonly');
      const rec = (await reqToPromise(tx.objectStore(STORE_LATEST).get(LATEST_KEY))) as
        | StoredVaultRecord
        | undefined;
      const dailyCount = await reqToPromise(tx.objectStore(STORE_DAILY).count());
      if (!rec) {
        return {
          exists: false,
          userCount: 0,
          depositCount: 0,
          withdrawalCount: 0,
          authLogCount: 0,
          beneficiaryCount: 0,
          giftCodeCount: 0,
          dailySnapshotCount: dailyCount || 0,
          savedAtMs: 0,
          note: '',
        };
      }
      return {
        exists: true,
        userCount: rec.userCount || 0,
        depositCount: rec.depositCount || 0,
        withdrawalCount: rec.withdrawalCount || 0,
        authLogCount: rec.authLogCount || 0,
        beneficiaryCount: rec.beneficiaryCount || 0,
        giftCodeCount: rec.giftCodeCount || 0,
        dailySnapshotCount: dailyCount || 0,
        savedAtMs: rec.savedAtMs || 0,
        note: rec.note || '',
      };
    } finally {
      db.close();
    }
  } catch {
    return {
      exists: false,
      userCount: 0,
      depositCount: 0,
      withdrawalCount: 0,
      authLogCount: 0,
      beneficiaryCount: 0,
      giftCodeCount: 0,
      dailySnapshotCount: 0,
      savedAtMs: 0,
      note: '',
    };
  }
}

export async function loadSnapshotFromLocalVault(): Promise<{
  summary: LocalVaultSummary;
  snapshot: StoreSnapshotPayload | null;
}> {
  const db = await openVaultDb();
  try {
    const tx = db.transaction([STORE_LATEST, STORE_DAILY], 'readonly');
    const rec = (await reqToPromise(tx.objectStore(STORE_LATEST).get(LATEST_KEY))) as
      | StoredVaultRecord
      | undefined;
    const dailyCount = await reqToPromise(tx.objectStore(STORE_DAILY).count());
    if (!rec) {
      return {
        summary: {
          exists: false,
          userCount: 0,
          depositCount: 0,
          withdrawalCount: 0,
          authLogCount: 0,
          beneficiaryCount: 0,
          giftCodeCount: 0,
          dailySnapshotCount: dailyCount || 0,
          savedAtMs: 0,
          note: '',
        },
        snapshot: null,
      };
    }
    return {
      summary: {
        exists: true,
        userCount: rec.userCount || 0,
        depositCount: rec.depositCount || 0,
        withdrawalCount: rec.withdrawalCount || 0,
        authLogCount: rec.authLogCount || 0,
        beneficiaryCount: rec.beneficiaryCount || 0,
        giftCodeCount: rec.giftCodeCount || 0,
        dailySnapshotCount: dailyCount || 0,
        savedAtMs: rec.savedAtMs || 0,
        note: rec.note || '',
      },
      snapshot: rec.snapshot,
    };
  } finally {
    db.close();
  }
}

export async function listLocalVaultDailySnapshots(): Promise<LocalVaultDailyEntry[]> {
  try {
    const db = await openVaultDb();
    try {
      const tx = db.transaction([STORE_DAILY], 'readonly');
      const all = (await reqToPromise(tx.objectStore(STORE_DAILY).getAll())) as StoredVaultRecord[];
      return (all || [])
        .map((r) => ({
          dayKey: r.key,
          savedAtMs: r.savedAtMs || 0,
          userCount: r.userCount || 0,
          depositCount: r.depositCount || 0,
          withdrawalCount: r.withdrawalCount || 0,
          authLogCount: r.authLogCount || 0,
        }))
        .sort((a, b) => b.dayKey.localeCompare(a.dayKey));
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function loadDailySnapshotFromLocalVault(
  dayKey: string
): Promise<StoreSnapshotPayload | null> {
  const db = await openVaultDb();
  try {
    const tx = db.transaction([STORE_DAILY], 'readonly');
    const rec = (await reqToPromise(tx.objectStore(STORE_DAILY).get(dayKey))) as
      | StoredVaultRecord
      | undefined;
    return rec?.snapshot || null;
  } finally {
    db.close();
  }
}

export async function clearLocalVault(): Promise<void> {
  try {
    const db = await openVaultDb();
    try {
      const tx = db.transaction([STORE_LATEST, STORE_DAILY], 'readwrite');
      tx.objectStore(STORE_LATEST).clear();
      tx.objectStore(STORE_DAILY).clear();
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Failed to clear vault.'));
      });
    } finally {
      db.close();
    }
  } catch {
    // Ignore IndexedDB error during reset
  }
}
