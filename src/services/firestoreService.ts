import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AdminCredentialsSettings,
  AppearanceSettings,
  DEFAULT_ADMIN_CREDENTIALS,
  DEFAULT_APPEARANCE_SETTINGS,
  DEFAULT_GLOBAL_SETTINGS,
  DEFAULT_PAYMENT_GATEWAYS,
  DEFAULT_PLANS,
  GlobalSettings,
  PaymentGatewaysSettings,
  PaymentProof,
  ReferralEntry,
  SubscriptionPlan,
  TransactionItem,
  UserProfile,
  WithdrawalRequest,
} from '../types';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function makeReferralCode(uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
  const suffix = Math.random().toString(36).replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase();
  return `MG${clean}${suffix}`;
}

export async function fetchAppearanceSettings(): Promise<AppearanceSettings> {
  const path = 'settings/appearance';
  try {
    const snap = await getDoc(doc(db, 'settings', 'appearance'));
    if (snap.exists()) {
      const data = snap.data() as Partial<AppearanceSettings>;
      const normalized: AppearanceSettings = { ...DEFAULT_APPEARANCE_SETTINGS, ...data };
      const siteLower = (normalized.siteName || '').toLowerCase();
      if (siteLower.includes('twix') || siteLower.includes('nexa')) {
        normalized.siteName = DEFAULT_APPEARANCE_SETTINGS.siteName;
      }
      const symUpper = (normalized.tokenSymbol || '').toUpperCase();
      if (symUpper === 'TWIX' || symUpper === 'NEXA') {
        normalized.tokenSymbol = DEFAULT_APPEARANCE_SETTINGS.tokenSymbol;
      }
      const footerLower = (normalized.footerText || '').toLowerCase();
      if (footerLower.includes('twix') || footerLower.includes('nexa')) {
        normalized.footerText = DEFAULT_APPEARANCE_SETTINGS.footerText;
      }
      return normalized;
    }
    return DEFAULT_APPEARANCE_SETTINGS;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchGlobalSettings(): Promise<GlobalSettings> {
  const path = 'settings/global';
  try {
    const snap = await getDoc(doc(db, 'settings', 'global'));
    if (snap.exists()) {
      return { ...DEFAULT_GLOBAL_SETTINGS, ...(snap.data() as Partial<GlobalSettings>) };
    }
    return DEFAULT_GLOBAL_SETTINGS;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchPaymentGatewaysSettings(): Promise<PaymentGatewaysSettings> {
  if (!auth.currentUser) {
    return DEFAULT_PAYMENT_GATEWAYS;
  }
  const path = 'settings/paymentGateways';
  try {
    const snap = await getDoc(doc(db, 'settings', 'paymentGateways'));
    if (snap.exists()) {
      return { ...DEFAULT_PAYMENT_GATEWAYS, ...(snap.data() as Partial<PaymentGatewaysSettings>) };
    }
    return DEFAULT_PAYMENT_GATEWAYS;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchAdminCredentialsSettings(): Promise<AdminCredentialsSettings> {
  const path = 'settings/adminCredentials';
  try {
    const snap = await getDoc(doc(db, 'settings', 'adminCredentials'));
    if (snap.exists()) {
      return { ...DEFAULT_ADMIN_CREDENTIALS, ...(snap.data() as Partial<AdminCredentialsSettings>) };
    }
    return DEFAULT_ADMIN_CREDENTIALS;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchActivePlans(includeInactive = false): Promise<SubscriptionPlan[]> {
  const path = 'plans';
  try {
    const q = includeInactive
      ? query(collection(db, 'plans'), limit(50))
      : query(collection(db, 'plans'), where('active', '==', true), limit(50));
    const snap = await getDocs(q);
    if (snap.empty) {
      return DEFAULT_PLANS.map((p) => ({ ...p }));
    }
    const items = snap.docs.map((d) => d.data() as SubscriptionPlan);
    return items.sort((a, b) => a.priceUsd - b.priceUsd);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createUserProfileWithReferral(params: {
  uid: string;
  fullName: string;
  email: string;
  country: string;
  mobile: string;
  emailVerified: boolean;
  registrationIpHash: string;
  referredByCode?: string;
  referralBonusAmount: number;
}): Promise<UserProfile> {
  const {
    uid,
    fullName,
    email,
    country,
    mobile,
    emailVerified,
    registrationIpHash,
    referredByCode,
    referralBonusAmount,
  } = params;

  let resolvedReferrerUid = '';
  if (referredByCode && /^[a-zA-Z0-9_-]{3,32}$/.test(referredByCode.trim())) {
    try {
      const codeSnap = await getDoc(doc(db, 'referralCodes', referredByCode.trim()));
      if (codeSnap.exists()) {
        const data = codeSnap.data() as { ownerUid?: string };
        if (data.ownerUid && data.ownerUid !== uid) {
          resolvedReferrerUid = data.ownerUid;
        }
      }
    } catch {
      // Ignore invalid referral lookup
    }
  }

  const refCode = makeReferralCode(uid);
  const cleanName = fullName.trim().slice(0, 100) || 'Maharaj Games Member';
  const uidNum = String(100000 + Math.floor(Math.random() * 899999));
  const nowMs = Date.now();
  const profile: UserProfile = {
    uid,
    uidNumber: uidNum,
    fullName: cleanName,
    email: email.trim().slice(0, 200),
    country: country.trim().slice(0, 80) || 'India',
    mobile: mobile.trim().slice(0, 32),
    balance: 30,
    wagerRequired: 0,
    totalWagered: 0,
    firstDepositBonusClaimed: false,
    miningSpeed: 1,
    planId: 'free',
    planName: 'VIP0',
    adFree: false,
    planExpiresAt: '',
    lastClaimAt: 0,
    nextClaimAt: 0,
    lastLoginAtMs: nowMs,
    depositClicksCount: 0,
    lastDepositClickMs: 0,
    vipExp: 0,
    vipLevel: 0,
    vipHistory: [],
    inviteSpins: 1,
    inviteWheelAmount: Number((197 + Math.random()).toFixed(2)),
    inviteWheelCycleStartMs: nowMs,
    inviteWheelSpinsInCycle: 0,
    dailyGiftLastDate: '',
    referralCode: refCode,
    referredBy: resolvedReferrerUid,
    referralCount: 0,
    referralEarnings: 0,
    boostCountToday: 0,
    boostLastDate: '',
    banned: false,
    emailVerified,
    registrationIpHash: registrationIpHash.slice(0, 128),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid), {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'referralCodes', refCode), {
      code: refCode,
      ownerUid: uid,
      ownerName: cleanName,
    });

    if (resolvedReferrerUid) {
      const safeBonus = Math.max(0, Math.min(1000, referralBonusAmount));
      batch.set(doc(db, 'users', resolvedReferrerUid, 'referrals', uid), {
        uid,
        fullName: cleanName,
        bonusEarned: safeBonus,
        joinedAt: serverTimestamp(),
      });
      if (safeBonus > 0) {
        const refTxId = `ref_${uid}`;
        batch.set(doc(db, 'users', resolvedReferrerUid, 'transactions', refTxId), {
          id: refTxId,
          userId: resolvedReferrerUid,
          type: 'Referral Bonus',
          amount: safeBonus,
          status: 'Completed',
          description: `Referral signup bonus from ${cleanName}`,
          walletAddress: '',
          txHash: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'users', resolvedReferrerUid), {
          balance: increment(safeBonus),
          referralCount: increment(1),
          referralEarnings: increment(safeBonus),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function syncEmailVerifiedFlag(uid: string, emailVerified: boolean): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      emailVerified,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserTransactions(uid: string, maxRows = 50): Promise<TransactionItem[]> {
  const path = `users/${uid}/transactions`;
  try {
    const q = query(
      collection(db, 'users', uid, 'transactions'),
      orderBy('createdAt', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TransactionItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserReferrals(uid: string): Promise<ReferralEntry[]> {
  const path = `users/${uid}/referrals`;
  try {
    const q = query(
      collection(db, 'users', uid, 'referrals'),
      orderBy('joinedAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ReferralEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function claimMiningCycle(
  user: UserProfile,
  global: GlobalSettings,
  tokenSymbol: string
): Promise<{ reward: number; claimedAt: number; nextClaimAt: number }> {
  const resp = await fetch('/api/actions/validate-claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nextClaimAt: user.nextClaimAt,
      baseMiningReward: global.baseMiningReward,
      miningSpeed: user.miningSpeed,
      miningCycleHours: global.miningCycleHours,
    }),
  });
  const payload = (await resp.json()) as {
    ok?: boolean;
    error?: string;
    reward?: number;
    claimedAt?: number;
    nextClaimAt?: number;
  };
  if (!resp.ok || !payload.ok || !payload.reward || !payload.claimedAt || !payload.nextClaimAt) {
    throw new Error(payload.error || 'Unable to verify mining cycle.');
  }

  const txId = makeId('mine');
  const path = `users/${user.uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', user.uid), {
      balance: Number((user.balance + payload.reward).toFixed(2)),
      lastClaimAt: payload.claimedAt,
      nextClaimAt: payload.nextClaimAt,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', user.uid, 'transactions', txId), {
      id: txId,
      userId: user.uid,
      type: 'VIP Reward',
      amount: payload.reward,
      status: 'Completed',
      description: `${global.miningCycleHours}h cycle claim at ${user.miningSpeed}x speed (+${payload.reward} ${tokenSymbol})`,
      walletAddress: '',
      txHash: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      reward: payload.reward,
      claimedAt: payload.claimedAt,
      nextClaimAt: payload.nextClaimAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function claimBoostAdReward(
  user: UserProfile,
  global: GlobalSettings,
  effectiveDailyLimit: number,
  tokenSymbol: string
): Promise<{ reward: number; newCount: number; todayStr: string }> {
  const todayStr = new Date().toISOString().slice(0, 10);
  const currentCount = user.boostLastDate === todayStr ? user.boostCountToday : 0;

  const resp = await fetch('/api/actions/validate-boost', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      boostCountToday: currentCount,
      dailyLimit: effectiveDailyLimit,
      minReward: global.boostMinReward,
      maxReward: global.boostMaxReward,
    }),
  });
  const payload = (await resp.json()) as {
    ok?: boolean;
    error?: string;
    reward?: number;
    newCount?: number;
  };
  if (!resp.ok || !payload.ok || !payload.reward || !payload.newCount) {
    throw new Error(payload.error || 'Boost validation failed.');
  }

  const txId = makeId('boost');
  const path = `users/${user.uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', user.uid), {
      balance: Number((user.balance + payload.reward).toFixed(2)),
      boostCountToday: payload.newCount,
      boostLastDate: todayStr,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', user.uid, 'transactions', txId), {
      id: txId,
      userId: user.uid,
      type: 'Daily Gift',
      amount: payload.reward,
      status: 'Completed',
      description: `Unity Ads Boost Reward (+${payload.reward} ${tokenSymbol})`,
      walletAddress: '',
      txHash: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { reward: payload.reward, newCount: payload.newCount, todayStr };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitWithdrawalRequest(params: {
  user: UserProfile;
  amount: number;
  walletAddress: string;
  minWithdrawal: number;
  tokenSymbol: string;
}): Promise<void> {
  const { user, amount, walletAddress, minWithdrawal, tokenSymbol } = params;
  const resp = await fetch('/api/actions/validate-withdrawal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount,
      walletAddress,
      balance: user.balance,
      minWithdrawal,
    }),
  });
  const payload = (await resp.json()) as {
    ok?: boolean;
    error?: string;
    normalizedAddress?: string;
    amount?: number;
  };
  if (!resp.ok || !payload.ok || !payload.normalizedAddress || !payload.amount) {
    throw new Error(payload.error || 'Withdrawal validation failed.');
  }

  const wId = makeId('wd');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', user.uid), {
      balance: Number((user.balance - payload.amount).toFixed(2)),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', user.uid, 'transactions', wId), {
      id: wId,
      userId: user.uid,
      type: 'Withdrawal',
      amount: -payload.amount,
      status: 'Pending',
      description: `Withdrawal request to ${payload.normalizedAddress.slice(0, 8)}...${payload.normalizedAddress.slice(-4)} (${tokenSymbol})`,
      walletAddress: payload.normalizedAddress,
      txHash: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'withdrawals', wId), {
      id: wId,
      userId: user.uid,
      userName: user.fullName,
      userEmail: user.email,
      amount: payload.amount,
      walletAddress: payload.normalizedAddress,
      status: 'Pending',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `withdrawals/${wId}`);
  }
}

export async function activateMetaMaskPlan(params: {
  user: UserProfile;
  plan: SubscriptionPlan;
  txHash: string;
}): Promise<string> {
  const { user, plan, txHash } = params;
  const proofId = makeId('mm');
  const expiresAt = new Date(Date.now() + plan.durationDays * 86400 * 1000).toISOString();

  try {
    // Ensure plan exists in Firestore first (if admin hasn't initialized plans yet, caller only shows existing plans)
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', user.uid), {
      planId: plan.id,
      planName: plan.name,
      miningSpeed: plan.miningSpeed,
      adFree: plan.adFree,
      planExpiresAt: expiresAt,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', user.uid, 'transactions', proofId), {
      id: proofId,
      userId: user.uid,
      type: 'Deposit',
      amount: 0,
      status: 'Completed',
      description: `Activated ${plan.name} via MetaMask BSC`,
      walletAddress: '',
      txHash: txHash.slice(0, 140),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'paymentProofs', proofId), {
      id: proofId,
      userId: user.uid,
      userName: user.fullName,
      userEmail: user.email,
      planId: plan.id,
      planName: plan.name,
      amountUsd: plan.priceUsd,
      gatewayName: 'MetaMask (BSC BNB)',
      txHash: txHash.slice(0, 140),
      status: 'Approved',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return expiresAt;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `paymentProofs/${proofId}`);
  }
}

export async function submitManualPaymentProof(params: {
  user: UserProfile;
  plan: SubscriptionPlan;
  gatewayName: string;
  txHash: string;
}): Promise<void> {
  const { user, plan, gatewayName, txHash } = params;
  const proofId = makeId('pay');
  const cleanHash = txHash.trim().slice(0, 140);
  if (cleanHash.length < 6) {
    throw new Error('Please enter a valid transaction ID or hash (at least 6 characters).');
  }
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'paymentProofs', proofId), {
      id: proofId,
      userId: user.uid,
      userName: user.fullName,
      userEmail: user.email,
      planId: plan.id,
      planName: plan.name,
      amountUsd: plan.priceUsd,
      gatewayName: gatewayName.slice(0, 80),
      txHash: cleanHash,
      status: 'Pending',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', user.uid, 'transactions', proofId), {
      id: proofId,
      userId: user.uid,
      type: 'Deposit',
      amount: 0,
      status: 'Pending',
      description: `Manual payment proof for ${plan.name} (${gatewayName})`,
      walletAddress: '',
      txHash: cleanHash,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `paymentProofs/${proofId}`);
  }
}

export async function fetchUserPaymentProofs(uid: string): Promise<PaymentProof[]> {
  const path = 'paymentProofs';
  try {
    const q = query(
      collection(db, 'paymentProofs'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PaymentProof);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ==========================================
// ADMIN OPERATIONS
// ==========================================

export async function adminSeedDefaultsIfEmpty(): Promise<void> {
  try {
    const plansSnap = await getDocs(query(collection(db, 'plans'), limit(1)));
    if (plansSnap.empty) {
      const batch = writeBatch(db);
      for (const plan of DEFAULT_PLANS) {
        batch.set(doc(db, 'plans', plan.id), {
          ...plan,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    const globalSnap = await getDoc(doc(db, 'settings', 'global'));
    if (!globalSnap.exists()) {
      await setDoc(doc(db, 'settings', 'global'), {
        ...DEFAULT_GLOBAL_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    }

    const appSnap = await getDoc(doc(db, 'settings', 'appearance'));
    if (!appSnap.exists()) {
      await setDoc(doc(db, 'settings', 'appearance'), {
        ...DEFAULT_APPEARANCE_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    }

    const gwSnap = await getDoc(doc(db, 'settings', 'paymentGateways'));
    if (!gwSnap.exists()) {
      await setDoc(doc(db, 'settings', 'paymentGateways'), {
        ...DEFAULT_PAYMENT_GATEWAYS,
        updatedAt: serverTimestamp(),
      });
    }

    const credSnap = await getDoc(doc(db, 'settings', 'adminCredentials'));
    if (!credSnap.exists()) {
      await setDoc(doc(db, 'settings', 'adminCredentials'), {
        ...DEFAULT_ADMIN_CREDENTIALS,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/bootstrap');
  }
}

export async function adminFetchAllUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(200)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function adminFetchAllWithdrawals(): Promise<WithdrawalRequest[]> {
  try {
    const snap = await getDocs(query(collection(db, 'withdrawals'), orderBy('createdAt', 'desc'), limit(150)));
    return snap.docs.map((d) => d.data() as WithdrawalRequest);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'withdrawals');
  }
}

export async function adminFetchAllPaymentProofs(): Promise<PaymentProof[]> {
  try {
    const snap = await getDocs(query(collection(db, 'paymentProofs'), orderBy('createdAt', 'desc'), limit(150)));
    return snap.docs.map((d) => d.data() as PaymentProof);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'paymentProofs');
  }
}

export async function adminUpdateUser(
  uid: string,
  updates: Partial<UserProfile>,
  balanceDeltaNote?: string,
  oldBalance?: number
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    if (
      typeof updates.balance === 'number' &&
      typeof oldBalance === 'number' &&
      updates.balance !== oldBalance
    ) {
      const txId = makeId('adj');
      const diff = Number((updates.balance - oldBalance).toFixed(2));
      batch.set(doc(db, 'users', uid, 'transactions', txId), {
        id: txId,
        userId: uid,
        type: 'Admin Adjustment',
        amount: diff,
        status: 'Completed',
        description: balanceDeltaNote || 'Manual balance update by administrator',
        walletAddress: '',
        txHash: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function adminDeleteUser(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

export async function adminUpsertPlan(
  plan: Omit<SubscriptionPlan, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  try {
    if (isNew) {
      await setDoc(doc(db, 'plans', plan.id), {
        ...plan,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'plans', plan.id), {
        ...plan,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `plans/${plan.id}`);
  }
}

export async function adminDeletePlan(planId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'plans', planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `plans/${planId}`);
  }
}

export async function sendTransactionalEmail(
  creds: AdminCredentialsSettings,
  to: string,
  subject: string,
  text: string
): Promise<{ sent: boolean; simulated?: boolean; message?: string; error?: string }> {
  try {
    const resp = await fetch('/api/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        smtpHost: creds.smtpHost,
        smtpPort: creds.smtpPort,
        smtpUser: creds.smtpUser,
        smtpPass: creds.smtpPass,
        smtpFrom: creds.smtpFrom,
        smtpSecure: creds.smtpSecure,
        to,
        subject,
        text,
      }),
    });
    return (await resp.json()) as { sent: boolean; simulated?: boolean; message?: string; error?: string };
  } catch {
    return { sent: false, error: 'Failed to invoke email endpoint.' };
  }
}

export async function adminResolveWithdrawal(params: {
  withdrawal: WithdrawalRequest;
  decision: 'Approved' | 'Rejected';
  adminNote: string;
  creds: AdminCredentialsSettings;
  siteName: string;
  tokenSymbol: string;
}): Promise<{ emailSent: boolean }> {
  const { withdrawal, decision, adminNote, creds, siteName, tokenSymbol } = params;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'withdrawals', withdrawal.id), {
      status: decision,
      adminNote: adminNote.slice(0, 240),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', withdrawal.userId, 'transactions', withdrawal.id), {
      status: decision,
      updatedAt: serverTimestamp(),
    });

    if (decision === 'Rejected') {
      const refundId = makeId('refund');
      batch.update(doc(db, 'users', withdrawal.userId), {
        balance: increment(withdrawal.amount),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', withdrawal.userId, 'transactions', refundId), {
        id: refundId,
        userId: withdrawal.userId,
        type: 'Withdrawal Refund',
        amount: withdrawal.amount,
        status: 'Completed',
        description: `Refunded rejected withdrawal (${adminNote || 'Rejected by admin'})`,
        walletAddress: withdrawal.walletAddress,
        txHash: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    const emailRes = await sendTransactionalEmail(
      creds,
      withdrawal.userEmail,
      `${siteName}: Withdrawal ${decision}`,
      decision === 'Approved'
        ? `Hello ${withdrawal.userName},\n\nYour withdrawal request for ${withdrawal.amount} ${tokenSymbol} to ${withdrawal.walletAddress} has been approved.\n${adminNote ? `Note: ${adminNote}\n` : ''}\nThank you,\n${siteName}`
        : `Hello ${withdrawal.userName},\n\nYour withdrawal request for ${withdrawal.amount} ${tokenSymbol} was rejected and the full amount has been refunded to your ${siteName} balance.\n${adminNote ? `Reason: ${adminNote}\n` : ''}\nThank you,\n${siteName}`
    );

    return { emailSent: emailRes.sent };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `withdrawals/${withdrawal.id}`);
  }
}

export async function adminResolvePaymentProof(params: {
  proof: PaymentProof;
  plan: SubscriptionPlan | undefined;
  decision: 'Approved' | 'Rejected';
  adminNote: string;
  creds: AdminCredentialsSettings;
  siteName: string;
}): Promise<{ emailSent: boolean }> {
  const { proof, plan, decision, adminNote, creds, siteName } = params;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'paymentProofs', proof.id), {
      status: decision,
      adminNote: adminNote.slice(0, 240),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', proof.userId, 'transactions', proof.id), {
      status: decision === 'Approved' ? 'Completed' : 'Rejected',
      updatedAt: serverTimestamp(),
    });

    if (decision === 'Approved' && plan) {
      const expiresAt = new Date(Date.now() + plan.durationDays * 86400 * 1000).toISOString();
      batch.update(doc(db, 'users', proof.userId), {
        planId: plan.id,
        planName: plan.name,
        miningSpeed: plan.miningSpeed,
        adFree: plan.adFree,
        planExpiresAt: expiresAt,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'settings', 'adminCredentials'), {
        totalRevenueUsd: increment(proof.amountUsd),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    const emailRes = await sendTransactionalEmail(
      creds,
      proof.userEmail,
      `${siteName}: Upgrade Payment ${decision}`,
      decision === 'Approved'
        ? `Hello ${proof.userName},\n\nYour payment proof (${proof.txHash}) for ${proof.planName} has been approved and your plan is now active!\n\nThank you,\n${siteName}`
        : `Hello ${proof.userName},\n\nYour payment proof (${proof.txHash}) for ${proof.planName} could not be verified.\n${adminNote ? `Reason: ${adminNote}\n` : ''}\nThank you,\n${siteName}`
    );

    return { emailSent: emailRes.sent };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `paymentProofs/${proof.id}`);
  }
}

export async function adminSaveSettingsDoc(
  docId: 'global' | 'appearance' | 'paymentGateways' | 'adminCredentials',
  data: Record<string, unknown>
): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', docId), {
      ...data,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `settings/${docId}`);
  }
}
