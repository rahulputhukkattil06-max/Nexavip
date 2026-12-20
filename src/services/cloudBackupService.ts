import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  Query,
  QueryDocumentSnapshot,
  QuerySnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { DEFAULT_APPEARANCE_SETTINGS, DEFAULT_GLOBAL_SETTINGS } from '../types';

export interface StoreSnapshotPayload {
  users?: Record<string, Record<string, unknown>>;
  phoneIndex?: Record<string, string>;
  referralCodeIndex?: Record<string, string>;
  transactions?: Record<string, Array<Record<string, unknown>>>;
  referrals?: Record<string, Array<Record<string, unknown>>>;
  beneficiaries?: Record<string, Array<Record<string, unknown>>>;
  deposits?: Record<string, Array<Record<string, unknown>>>;
  gameBets?: Record<string, Array<Record<string, unknown>>>;
  withdrawals?: Array<Record<string, unknown>>;
  authLogs?: Array<Record<string, unknown>>;
  paymentConfig?: Record<string, unknown>;
  giftCodes?: Array<Record<string, unknown>>;
  deletedUserUids?: string[];
  registeredIpHashes?: string[];
  sessionSecret?: string;
}

export interface CloudBackupSummary {
  exists: boolean;
  backupId: string;
  userCount: number;
  depositCount: number;
  withdrawalCount: number;
  totalBalance: number;
  note: string;
  updatedAtMs: number;
}

function sanitizeId(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 96);
  return cleaned || `id_${Date.now()}`;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export async function fetchCloudBackupMeta(backupId = 'maharaj_games_v2'): Promise<CloudBackupSummary> {
  const safeId = sanitizeId(backupId);
  const path = `adminBackups/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'adminBackups', safeId));
    if (!snap.exists()) {
      return {
        exists: false,
        backupId: safeId,
        userCount: 0,
        depositCount: 0,
        withdrawalCount: 0,
        totalBalance: 0,
        note: '',
        updatedAtMs: 0,
      };
    }
    const d = snap.data() as {
      userCount?: number;
      depositCount?: number;
      withdrawalCount?: number;
      totalBalance?: number;
      note?: string;
      updatedAt?: Timestamp;
    };
    return {
      exists: true,
      backupId: safeId,
      userCount: Number(d.userCount || 0),
      depositCount: Number(d.depositCount || 0),
      withdrawalCount: Number(d.withdrawalCount || 0),
      totalBalance: Number(d.totalBalance || 0),
      note: String(d.note || ''),
      updatedAtMs: d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncSnapshotToFirestore(
  snapshot: StoreSnapshotPayload,
  note = 'Auto Cloud Backup',
  backupId = 'maharaj_games_v2',
  options?: { pruneOrphans?: boolean; allowShrink?: boolean }
): Promise<CloudBackupSummary> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Sign in with your Owner Google account first to sync to Firestore.');
  }

  const safeBackupId = sanitizeId(backupId);
  const metaPath = `adminBackups/${safeBackupId}`;
  const usersObj = snapshot.users || {};
  const depositsObj = snapshot.deposits || {};
  const withdrawalsArr = snapshot.withdrawals || [];
  const beneficiariesObj = snapshot.beneficiaries || {};
  const transactionsObj = snapshot.transactions || {};
  const referralsObj = snapshot.referrals || {};
  const gameBetsObj = snapshot.gameBets || {};

  const usersList = Object.values(usersObj);
  const allDeposits: Array<{ uid: string; dep: Record<string, unknown> }> = [];
  for (const [uId, list] of Object.entries(depositsObj)) {
    if (!Array.isArray(list)) continue;
    for (const dep of list) {
      allDeposits.push({ uid: uId, dep });
    }
  }

  const totalBalance = Number(
    Math.max(0, usersList.reduce((acc, u) => acc + Math.max(0, Number(u.balance || 0)), 0)).toFixed(2)
  );

  let existingCreatedAt: unknown = null;
  try {
    const existingMeta = await getDoc(doc(db, 'adminBackups', safeBackupId));
    if (existingMeta.exists()) {
      const mData = existingMeta.data() as {
        createdAt?: unknown;
        userCount?: number;
        depositCount?: number;
        withdrawalCount?: number;
        note?: string;
      };
      existingCreatedAt = mData?.createdAt || null;

      // CRITICAL SAFETY GUARD: Never overwrite a fuller Firestore snapshot with a smaller/empty local container snapshot
      if (!options?.allowShrink && mData?.note !== 'Fresh Start') {
        const cloudUsers = Number(mData?.userCount || 0);
        const cloudDeps = Number(mData?.depositCount || 0);
        const cloudWds = Number(mData?.withdrawalCount || 0);
        if (
          usersList.length < cloudUsers ||
          allDeposits.length < cloudDeps ||
          withdrawalsArr.length < cloudWds
        ) {
          throw new Error(
            `CLOUD_SHRINK_BLOCKED: Cloud has ${cloudUsers} members / ${cloudDeps} deposits / ${cloudWds} withdrawals, but server currently has ${usersList.length} / ${allDeposits.length} / ${withdrawalsArr.length}. Auto-overwrite blocked to prevent data loss.`
          );
        }
      }
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('CLOUD_SHRINK_BLOCKED:')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, metaPath);
  }

  const records: Array<{
    recordId: string;
    kind: 'user' | 'deposit' | 'withdrawal' | 'beneficiary' | 'config';
    payload: Record<string, unknown>;
  }> = [];

  for (const u of usersList) {
    const uUid = String(u.uid || '');
    if (!uUid) continue;
    records.push({
      recordId: sanitizeId(`user_${uUid}`),
      kind: 'user',
      payload: stripUndefinedDeep(u),
    });
  }

  for (const { uid: uId, dep } of allDeposits) {
    const depId = String(dep.id || '');
    if (!depId) continue;
    records.push({
      recordId: sanitizeId(`dep_${depId}`),
      kind: 'deposit',
      payload: stripUndefinedDeep({ ...dep, userId: dep.userId || uId }),
    });
  }

  for (const wd of withdrawalsArr) {
    const wdId = String(wd.id || '');
    if (!wdId) continue;
    records.push({
      recordId: sanitizeId(`wd_${wdId}`),
      kind: 'withdrawal',
      payload: stripUndefinedDeep(wd),
    });
  }

  for (const [uId, list] of Object.entries(beneficiariesObj)) {
    if (!Array.isArray(list)) continue;
    for (const ben of list) {
      const benId = String(ben.id || '');
      if (!benId) continue;
      records.push({
        recordId: sanitizeId(`ben_${uId}_${benId}`),
        kind: 'beneficiary',
        payload: stripUndefinedDeep({ ...ben, userId: uId }),
      });
    }
  }

  for (const [uId, list] of Object.entries(transactionsObj)) {
    if (!Array.isArray(list) || list.length === 0) continue;
    for (let c = 0; c < list.length; c += 150) {
      records.push({
        recordId: sanitizeId(`cfg_tx_${uId}_${c / 150}`),
        kind: 'config',
        payload: stripUndefinedDeep({
          configType: 'transactions',
          userId: uId,
          items: list.slice(c, c + 150),
        }),
      });
    }
  }

  for (const [uId, list] of Object.entries(referralsObj)) {
    if (!Array.isArray(list) || list.length === 0) continue;
    for (let c = 0; c < list.length; c += 200) {
      records.push({
        recordId: sanitizeId(`cfg_ref_${uId}_${c / 200}`),
        kind: 'config',
        payload: stripUndefinedDeep({
          configType: 'referrals',
          userId: uId,
          items: list.slice(c, c + 200),
        }),
      });
    }
  }

  for (const [uId, list] of Object.entries(gameBetsObj)) {
    if (!Array.isArray(list) || list.length === 0) continue;
    for (let c = 0; c < list.length; c += 150) {
      records.push({
        recordId: sanitizeId(`cfg_bets_${uId}_${c / 150}`),
        kind: 'config',
        payload: stripUndefinedDeep({
          configType: 'gameBets',
          userId: uId,
          items: list.slice(c, c + 150),
        }),
      });
    }
  }

  const authLogsArr = Array.isArray(snapshot.authLogs) ? snapshot.authLogs : [];
  for (let c = 0; c < authLogsArr.length; c += 200) {
    records.push({
      recordId: sanitizeId(`cfg_auth_${c / 200}`),
      kind: 'config',
      payload: stripUndefinedDeep({
        configType: 'authLogs',
        items: authLogsArr.slice(c, c + 200),
      }),
    });
  }

  records.push({
    recordId: 'cfg_platform',
    kind: 'config',
    payload: stripUndefinedDeep({
      configType: 'platform',
      paymentConfig: snapshot.paymentConfig || {},
      giftCodes: (snapshot.giftCodes || []).slice(0, 400),
      deletedUserUids: (snapshot.deletedUserUids || []).slice(-2000),
      registeredIpHashes: (snapshot.registeredIpHashes || []).slice(0, 2000),
      ...(typeof snapshot.sessionSecret === 'string' && snapshot.sessionSecret
        ? { sessionSecret: snapshot.sessionSecret }
        : {}),
    }),
  });

  const metaDocData = {
    id: safeBackupId,
    ownerUid: uid,
    userCount: usersList.length,
    depositCount: allDeposits.length,
    withdrawalCount: withdrawalsArr.length,
    totalBalance,
    note: String(note || 'Cloud Backup').slice(0, 200),
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const CHUNK_SIZE = 320;
  try {
    for (let i = 0; i < Math.max(1, records.length); i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      if (i === 0) {
        batch.set(doc(db, 'adminBackups', safeBackupId), metaDocData);
      }
      const slice = records.slice(i, i + CHUNK_SIZE);
      for (const rec of slice) {
        batch.set(doc(db, 'adminBackups', safeBackupId, 'records', rec.recordId), {
          recordId: rec.recordId,
          backupId: safeBackupId,
          ownerUid: uid,
          kind: rec.kind,
          payload: rec.payload,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    // Only prune stale orphaned records when explicitly requested (e.g., manual delete or fresh reset).
    // Never delete existing cloud user/deposit records during automatic background syncs!
    if (options?.pruneOrphans) {
      const activeIds = new Set(records.map((r) => r.recordId));
      const staleRefs: QueryDocumentSnapshot[] = [];
      let lastScanDoc: QueryDocumentSnapshot | null = null;
      for (let page = 0; page < 40; page++) {
        const scanQ: Query = lastScanDoc
          ? query(
              collection(db, 'adminBackups', safeBackupId, 'records'),
              orderBy(documentId()),
              startAfter(lastScanDoc),
              limit(400)
            )
          : query(
              collection(db, 'adminBackups', safeBackupId, 'records'),
              orderBy(documentId()),
              limit(400)
            );
        const scanSnap: QuerySnapshot = await getDocs(scanQ);
        for (const d of scanSnap.docs) {
          if (!activeIds.has(d.id)) {
            staleRefs.push(d);
          }
        }
        if (scanSnap.docs.length < 400) break;
        lastScanDoc = scanSnap.docs[scanSnap.docs.length - 1];
      }
      for (let i = 0; i < staleRefs.length; i += CHUNK_SIZE) {
        const delBatch = writeBatch(db);
        for (const d of staleRefs.slice(i, i + CHUNK_SIZE)) {
          delBatch.delete(d.ref);
        }
        await delBatch.commit();
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${metaPath}/records`);
  }

  return {
    exists: true,
    backupId: safeBackupId,
    userCount: usersList.length,
    depositCount: allDeposits.length,
    withdrawalCount: withdrawalsArr.length,
    totalBalance,
    note: String(note || 'Cloud Backup').slice(0, 200),
    updatedAtMs: Date.now(),
  };
}

export async function deleteUserRecordFromCloudBackup(
  deletedUid: string,
  backupId = 'maharaj_games_v2'
): Promise<void> {
  if (!auth.currentUser || !deletedUid) return;
  const safeBackupId = sanitizeId(backupId);
  const recId = sanitizeId(`user_${deletedUid}`);
  await deleteDoc(doc(db, 'adminBackups', safeBackupId, 'records', recId)).catch(() => undefined);
}

export async function fetchSnapshotFromFirestore(
  backupId = 'maharaj_games_v2'
): Promise<{ summary: CloudBackupSummary; snapshot: StoreSnapshotPayload }> {
  const safeBackupId = sanitizeId(backupId);
  const summary = await fetchCloudBackupMeta(safeBackupId);
  if (!summary.exists) {
    return { summary, snapshot: {} };
  }

  const recordsPath = `adminBackups/${safeBackupId}/records`;
  try {
    const allDocs: QueryDocumentSnapshot[] = [];
    let lastDoc: QueryDocumentSnapshot | null = null;
    for (let page = 0; page < 60; page++) {
      const q: Query = lastDoc
        ? query(
            collection(db, 'adminBackups', safeBackupId, 'records'),
            orderBy(documentId()),
            startAfter(lastDoc),
            limit(400)
          )
        : query(
            collection(db, 'adminBackups', safeBackupId, 'records'),
            orderBy(documentId()),
            limit(400)
          );
      const snap: QuerySnapshot = await getDocs(q);
      allDocs.push(...snap.docs);
      if (snap.docs.length < 400) break;
      lastDoc = snap.docs[snap.docs.length - 1];
    }

    const snapshot: StoreSnapshotPayload = {
      users: {},
      transactions: {},
      referrals: {},
      beneficiaries: {},
      deposits: {},
      gameBets: {},
      withdrawals: [],
      authLogs: [],
      giftCodes: [],
      registeredIpHashes: [],
    };

    for (const d of allDocs) {
      const data = d.data() as {
        kind?: string;
        payload?: Record<string, unknown>;
      };
      const p = data.payload || {};
      if (data.kind === 'user' && typeof p.uid === 'string') {
        snapshot.users![p.uid] = p;
      } else if (data.kind === 'deposit' && typeof p.userId === 'string') {
        snapshot.deposits![p.userId] = snapshot.deposits![p.userId] || [];
        snapshot.deposits![p.userId].push(p);
      } else if (data.kind === 'withdrawal') {
        snapshot.withdrawals!.push(p);
      } else if (data.kind === 'beneficiary' && typeof p.userId === 'string') {
        snapshot.beneficiaries![p.userId] = snapshot.beneficiaries![p.userId] || [];
        snapshot.beneficiaries![p.userId].push(p);
      } else if (data.kind === 'config') {
        const cfgType = p.configType;
        if (cfgType === 'transactions' && typeof p.userId === 'string' && Array.isArray(p.items)) {
          snapshot.transactions![p.userId] = [
            ...(snapshot.transactions![p.userId] || []),
            ...(p.items as Array<Record<string, unknown>>),
          ];
        } else if (cfgType === 'referrals' && typeof p.userId === 'string' && Array.isArray(p.items)) {
          snapshot.referrals![p.userId] = [
            ...(snapshot.referrals![p.userId] || []),
            ...(p.items as Array<Record<string, unknown>>),
          ];
        } else if (cfgType === 'gameBets' && typeof p.userId === 'string' && Array.isArray(p.items)) {
          snapshot.gameBets![p.userId] = [
            ...(snapshot.gameBets![p.userId] || []),
            ...(p.items as Array<Record<string, unknown>>),
          ];
        } else if (cfgType === 'authLogs' && Array.isArray(p.items)) {
          snapshot.authLogs = [
            ...(snapshot.authLogs || []),
            ...(p.items as Array<Record<string, unknown>>),
          ];
        } else if (cfgType === 'platform') {
          if (p.paymentConfig && typeof p.paymentConfig === 'object') {
            snapshot.paymentConfig = p.paymentConfig as Record<string, unknown>;
          }
          if (Array.isArray(p.giftCodes)) {
            snapshot.giftCodes = p.giftCodes as Array<Record<string, unknown>>;
          }
          if (Array.isArray(p.deletedUserUids)) {
            snapshot.deletedUserUids = p.deletedUserUids as string[];
          }
          if (Array.isArray(p.registeredIpHashes)) {
            snapshot.registeredIpHashes = p.registeredIpHashes as string[];
          }
          if (typeof p.sessionSecret === 'string' && p.sessionSecret) {
            snapshot.sessionSecret = p.sessionSecret;
          }
        }
      }
    }

    return { summary, snapshot };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, recordsPath);
  }
}

export async function scanLegacyFirestoreCounts(): Promise<{
  usersCount: number;
  withdrawalsCount: number;
  paymentProofsCount: number;
  legacyBackupExists: boolean;
}> {
  if (!auth.currentUser) {
    return { usersCount: 0, withdrawalsCount: 0, paymentProofsCount: 0, legacyBackupExists: false };
  }
  try {
    const [uSnap, wSnap, pSnap, liveBackupSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(100))).catch(() => null),
      getDocs(query(collection(db, 'withdrawals'), limit(100))).catch(() => null),
      getDocs(query(collection(db, 'paymentProofs'), limit(100))).catch(() => null),
      getDoc(doc(db, 'adminBackups', 'live')).catch(() => null),
    ]);
    return {
      usersCount: uSnap ? uSnap.size : 0,
      withdrawalsCount: wSnap ? wSnap.size : 0,
      paymentProofsCount: pSnap ? pSnap.size : 0,
      legacyBackupExists: Boolean(liveBackupSnap && liveBackupSnap.exists()),
    };
  } catch {
    return { usersCount: 0, withdrawalsCount: 0, paymentProofsCount: 0, legacyBackupExists: false };
  }
}

async function deleteBackupWithRecords(backupId: string): Promise<number> {
  const safeId = sanitizeId(backupId);
  const metaRef = doc(db, 'adminBackups', safeId);
  const metaSnap = await getDoc(metaRef).catch(() => null);
  if (!metaSnap || !metaSnap.exists()) return 0;

  let removed = 0;
  for (let pass = 0; pass < 30; pass++) {
    const recSnap = await getDocs(
      query(collection(db, 'adminBackups', safeId, 'records'), limit(300))
    ).catch(() => null);
    if (!recSnap || recSnap.empty) break;
    const batch = writeBatch(db);
    for (const d of recSnap.docs) {
      batch.delete(d.ref);
    }
    await batch.commit();
    removed += recSnap.size;
    if (recSnap.size < 300) break;
  }

  await deleteDoc(metaRef).catch(() => undefined);
  return removed + 1;
}

export async function purgeLegacyAndOldFirestoreData(options?: {
  includeCurrentBackup?: boolean;
}): Promise<{ removedDocs: number }> {
  if (!auth.currentUser) {
    throw new Error('Sign in with your Owner Google account first to clean Firestore.');
  }

  let removedDocs = 0;

  // 1. Delete legacy Nexa VIP top-level collections (including user nested subcollections)
  const uSnap = await getDocs(query(collection(db, 'users'), limit(300))).catch(() => null);
  if (uSnap && !uSnap.empty) {
    for (const uDoc of uSnap.docs) {
      const [txSnap, refSnap] = await Promise.all([
        getDocs(query(collection(db, 'users', uDoc.id, 'transactions'), limit(300))).catch(() => null),
        getDocs(query(collection(db, 'users', uDoc.id, 'referrals'), limit(300))).catch(() => null),
      ]);
      const batch = writeBatch(db);
      if (txSnap) {
        txSnap.docs.forEach((d) => batch.delete(d.ref));
        removedDocs += txSnap.size;
      }
      if (refSnap) {
        refSnap.docs.forEach((d) => batch.delete(d.ref));
        removedDocs += refSnap.size;
      }
      batch.delete(uDoc.ref);
      removedDocs += 1;
      await batch.commit().catch(() => undefined);
    }
  }

  for (const collName of ['withdrawals', 'paymentProofs'] as const) {
    for (let pass = 0; pass < 10; pass++) {
      const snap = await getDocs(query(collection(db, collName), limit(300))).catch(() => null);
      if (!snap || snap.empty) break;
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit().catch(() => undefined);
      removedDocs += snap.size;
      if (snap.size < 300) break;
    }
  }

  // 2. Delete old Nexa VIP / Twix / prior cloud snapshots ('live' & 'maharaj_live') and optionally reset 'maharaj_games_v2'
  removedDocs += await deleteBackupWithRecords('live');
  removedDocs += await deleteBackupWithRecords('maharaj_live');
  if (options?.includeCurrentBackup) {
    removedDocs += await deleteBackupWithRecords('maharaj_games_v2');
  }

  // 3. Reset Firestore appearance & global settings to fresh Maharaj Games defaults
  await Promise.all([
    setDoc(doc(db, 'settings', 'appearance'), {
      siteName: DEFAULT_APPEARANCE_SETTINGS.siteName,
      tokenSymbol: DEFAULT_APPEARANCE_SETTINGS.tokenSymbol,
      footerText: DEFAULT_APPEARANCE_SETTINGS.footerText,
      logoUrl: DEFAULT_APPEARANCE_SETTINGS.logoUrl,
      bannerUrl: DEFAULT_APPEARANCE_SETTINGS.bannerUrl,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined),
    setDoc(doc(db, 'settings', 'global'), {
      baseMiningReward: DEFAULT_GLOBAL_SETTINGS.baseMiningReward,
      miningCycleHours: DEFAULT_GLOBAL_SETTINGS.miningCycleHours,
      referralBonus: DEFAULT_GLOBAL_SETTINGS.referralBonus,
      minWithdrawal: DEFAULT_GLOBAL_SETTINGS.minWithdrawal,
      boostMinReward: DEFAULT_GLOBAL_SETTINGS.boostMinReward,
      boostMaxReward: DEFAULT_GLOBAL_SETTINGS.boostMaxReward,
      dailyBoostLimit: DEFAULT_GLOBAL_SETTINGS.dailyBoostLimit,
      requireEmailVerification: DEFAULT_GLOBAL_SETTINGS.requireEmailVerification,
      ipRegistrationLimit: DEFAULT_GLOBAL_SETTINGS.ipRegistrationLimit,
      unityAdsEnabled: DEFAULT_GLOBAL_SETTINGS.unityAdsEnabled,
      unityAndroidGameId: DEFAULT_GLOBAL_SETTINGS.unityAndroidGameId,
      unityIosGameId: DEFAULT_GLOBAL_SETTINGS.unityIosGameId,
      unityRewardedPlacementId: DEFAULT_GLOBAL_SETTINGS.unityRewardedPlacementId,
      unityInterstitialPlacementId: DEFAULT_GLOBAL_SETTINGS.unityInterstitialPlacementId,
      unityTestMode: DEFAULT_GLOBAL_SETTINGS.unityTestMode,
      customWebAdCode: DEFAULT_GLOBAL_SETTINGS.customWebAdCode,
      adDurationSeconds: DEFAULT_GLOBAL_SETTINGS.adDurationSeconds,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined),
  ]);

  return { removedDocs };
}
