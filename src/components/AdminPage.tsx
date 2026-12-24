import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Ban,
  Bell,
  BellRing,
  Calendar,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Database,
  Download,
  Edit3,
  Eye,
  Gamepad2,
  Gift,
  Globe,
  KeyRound,
  Link2,
  Lock,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Target,
  Trash2,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  AdminLiveBetEntry,
  AdminLiveSummary,
  AdminReferralActivityEntry,
  Archive365Payload,
  AuthLogEntry,
  DEFAULT_PLATFORM_PAYMENT_CONFIG,
  DepositRecord,
  GiftCodeRecord,
  Member365DetailPayload,
  PlatformPaymentConfig,
  UserProfile,
  WithdrawalRequest,
} from '../types';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, googleProvider } from '../firebase';
import {
  CloudBackupSummary,
  deleteUserRecordFromCloudBackup,
  fetchCloudBackupMeta,
  fetchSnapshotFromFirestore,
  purgeLegacyAndOldFirestoreData,
  scanLegacyFirestoreCounts,
  StoreSnapshotPayload,
  syncSnapshotToFirestore,
} from '../services/cloudBackupService';
import {
  clearLocalVault,
  getLocalVaultMeta,
  loadSnapshotFromLocalVault,
  LocalVaultSummary,
  saveSnapshotToLocalVault,
} from '../services/localVaultService';
import {
  buildCloudflareWorkerProxyCode,
  buildReferralUrl,
  copyToClipboard,
  resolveGamePublicUrl,
  resolveOwnerDashboardUrl,
  resolvePublicAppOrigin,
} from '../utils/appDomain';
import { WinGoTrackerTab } from './WinGoTrackerTab';
import { SupportInboxTab } from './SupportInboxTab';

interface AdminPageProps {
  onReloadPublicData: () => Promise<void>;
}

type AdminTab = 'overview' | 'wingo' | 'history365' | 'members' | 'auth' | 'deposits' | 'withdrawals' | 'gifts' | 'receivers' | 'support';

const ADMIN_TOKEN_STORAGE_KEY = 'maharaj_admin_token';

function playAlertChime() {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const playTone = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur);
    };
    playTone(784, now, 0.16);
    playTone(1046.5, now + 0.17, 0.24);
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 600);
  } catch {
    // Ignore audio context restriction before gesture
  }
}

export function AdminPage({ onReloadPublicData }: AdminPageProps) {
  const [adminToken, setAdminToken] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [authStatus, setAuthStatus] = useState<{
    loading: boolean;
    needsSetup: boolean;
    envControlled: boolean;
    databaseConfigured?: boolean;
    databaseConnected?: boolean;
  }>({ loading: true, needsSetup: false, envControlled: false });
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loadingData, setLoadingData] = useState(false);
  const [autoTrack, setAutoTrack] = useState(true);
  const [soundAlerts, setSoundAlerts] = useState(true);
  const [lastSyncedAtMs, setLastSyncedAtMs] = useState<number | null>(null);
  const [liveAlertQueue, setLiveAlertQueue] = useState<
    Array<{ id: string; kind: 'withdrawal' | 'deposit'; message: string; timeMs: number }>
  >([]);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [deposits, setDeposits] = useState<DepositRecord[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [giftCodes, setGiftCodes] = useState<GiftCodeRecord[]>([]);
  const [authLogs, setAuthLogs] = useState<AuthLogEntry[]>([]);
  const [recentGameBets, setRecentGameBets] = useState<AdminLiveBetEntry[]>([]);
  const [recentReferrals, setRecentReferrals] = useState<AdminReferralActivityEntry[]>([]);
  const [liveSummary, setLiveSummary] = useState<AdminLiveSummary | null>(null);
  const [archive365, setArchive365] = useState<Archive365Payload | null>(null);
  const [archiveRange, setArchiveRange] = useState<
    '365d' | '90d' | '30d' | '7d' | 'today' | 'yesterday' | 'custom'
  >('365d');
  const [archiveFromDate, setArchiveFromDate] = useState('');
  const [archiveToDate, setArchiveToDate] = useState('');
  const [authFilter, setAuthFilter] = useState<'all' | 'register' | 'login' | 'remember-login' | 'logout'>('all');
  const [giftFilter, setGiftFilter] = useState<'all' | 'available' | 'claimed'>('available');
  const [paymentConfig, setPaymentConfig] = useState<PlatformPaymentConfig>(DEFAULT_PLATFORM_PAYMENT_CONFIG);
  const [appBaseUrl, setAppBaseUrl] = useState('');
  const [rzpKeySecretInput, setRzpKeySecretInput] = useState('');
  const [rzpWebhookSecretInput, setRzpWebhookSecretInput] = useState('');
  const [shorteningLinks, setShorteningLinks] = useState(false);
  const [shortAliasInput, setShortAliasInput] = useState('');
  const [shortProvider, setShortProvider] = useState<'isgd' | 'tinyurl'>('tinyurl');

  const [bannerNotice, setBannerNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Edit user modal
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editBalance, setEditBalance] = useState('');
  const [editDeltaAmount, setEditDeltaAmount] = useState('');
  const [editVipExp, setEditVipExp] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);

  // 365-day per-member tracking & full record modal
  const [member365Search, setMember365Search] = useState('');
  const [detailModalUid, setDetailModalUid] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<Member365DetailPayload | null>(null);
  const [detailTab, setDetailTab] = useState<
    'summary' | 'logins' | 'deposits' | 'withdrawals' | 'bets' | 'transactions' | 'referrals'
  >('summary');

  // Admin passcode change
  const [curAdminPwd, setCurAdminPwd] = useState('');
  const [newAdminPwd, setNewAdminPwd] = useState('');

  // Permanent Firestore Cloud Storage & Fresh Start state
  const [googleUser, setGoogleUser] = useState<User | null>(() => auth.currentUser);
  const [cloudBackupMeta, setCloudBackupMeta] = useState<CloudBackupSummary | null>(null);
  const [legacyCounts, setLegacyCounts] = useState<{
    usersCount: number;
    withdrawalsCount: number;
    paymentProofsCount: number;
    legacyBackupExists: boolean;
  } | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [autoCloudSync, setAutoCloudSync] = useState(true);
  const [confirmFreshReset, setConfirmFreshReset] = useState(false);
  const [resettingStore, setResettingStore] = useState(false);

  const [initialServerLoaded, setInitialServerLoaded] = useState(false);
  const [cloudRecoveryDone, setCloudRecoveryDone] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);

  // Zero-Google 365-Day Storage (Server PostgreSQL + Browser IndexedDB Vault)
  const [storageStatus, setStorageStatus] = useState<{
    postgresConfigured: boolean;
    postgresConnected: boolean;
    postgresLastSyncAtMs: number | null;
    postgresLastError: string | null;
    postgresDailyCount: number;
    postgresUserCount: number;
    customDataDir: boolean;
    retentionDays: number;
  } | null>(null);
  const [vaultMeta, setVaultMeta] = useState<LocalVaultSummary | null>(null);
  const [vaultBusy, setVaultBusy] = useState(false);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [vaultRecoveryDone, setVaultRecoveryDone] = useState(false);

  const initialSnapshotLoadedRef = useRef(false);
  const isSyncingRef = useRef(false);
  const pendingResyncRef = useRef(false);
  const cloudBusyRef = useRef(false);
  const vaultBusyRef = useRef(false);
  const vaultRecoveredOnceRef = useRef(false);
  const lastVaultSyncedSigRef = useRef('');
  const lastSyncedSignatureRef = useRef('');
  const autoRecoveredOnceRef = useRef(false);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const seenPendingWdIdsRef = useRef<Set<string>>(new Set());
  const seenPendingDepIdsRef = useRef<Set<string>>(new Set());
  const seenUserUidsRef = useRef<Set<string>>(new Set());
  const rateLimitUntilRef = useRef(0);
  const rateLimitStrikeRef = useRef(0);
  const lastAdminFetchMsRef = useRef(0);
  const lastAutoRestoreMsRef = useRef(0);
  const soundAlertsRef = useRef(soundAlerts);
  soundAlertsRef.current = soundAlerts;

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setGoogleUser(u);
      if (!u) {
        setCloudBackupMeta(null);
        setLegacyCounts(null);
        setCloudSyncError(null);
        autoRecoveredOnceRef.current = false;
        setCloudRecoveryDone(false);
      }
    });
    return unsub;
  }, []);

  const saveAdminToken = useCallback((token: string | null) => {
    setAdminToken(token);
    try {
      if (token) {
        window.localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
      } else {
        window.localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage error
    }
  }, []);

  const refreshAdminAuthStatus = useCallback(() => {
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then(
        (d: {
          needsSetup?: boolean;
          envControlled?: boolean;
          databaseConfigured?: boolean;
          databaseConnected?: boolean;
        }) => {
          setAuthStatus({
            loading: false,
            needsSetup: Boolean(d.needsSetup),
            envControlled: Boolean(d.envControlled),
            databaseConfigured: Boolean(d.databaseConfigured),
            databaseConnected: Boolean(d.databaseConnected),
          });
        }
      )
      .catch(() => setAuthStatus({ loading: false, needsSetup: false, envControlled: false }));
  }, []);

  useEffect(() => {
    refreshAdminAuthStatus();
  }, [refreshAdminAuthStatus]);

  const loadAdminData = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!adminToken) return;
      const silent = Boolean(opts?.silent);
      if (silent && Date.now() < rateLimitUntilRef.current) {
        return;
      }
      if (isSyncingRef.current) {
        pendingResyncRef.current = true;
        return;
      }
      isSyncingRef.current = true;
      lastAdminFetchMsRef.current = Date.now();
      if (!silent) setLoadingData(true);
      try {
        const resp = await fetch('/api/admin/phone-data', {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (resp.status === 429) {
          rateLimitStrikeRef.current = Math.min(rateLimitStrikeRef.current + 1, 4);
          const delayMs = 20000 * Math.pow(2, rateLimitStrikeRef.current - 1);
          rateLimitUntilRef.current = Date.now() + delayMs;
          if (!silent) {
            setBannerNotice({
              type: 'error',
              text: `Server temporarily rate-limited (HTTP 429). Auto-refresh paused for ${Math.round(delayMs / 1000)}s.`,
            });
          }
          return;
        }
        if (resp.status === 401) {
          saveAdminToken(null);
          initialSnapshotLoadedRef.current = false;
          setInitialServerLoaded(false);
          setCloudRecoveryDone(false);
          refreshAdminAuthStatus();
          setBannerNotice({ type: 'error', text: 'Admin session expired or reset. Please unlock below.' });
          return;
        }
        if (!resp.ok) {
          if (!silent) setBannerNotice({ type: 'error', text: 'Failed to load admin records.' });
          return;
        }
        rateLimitStrikeRef.current = 0;
        rateLimitUntilRef.current = 0;
        const data = (await resp.json()) as {
          users?: UserProfile[];
          deposits?: DepositRecord[];
          withdrawals?: WithdrawalRequest[];
          giftCodes?: GiftCodeRecord[];
          authLogs?: AuthLogEntry[];
          recentGameBets?: AdminLiveBetEntry[];
          recentReferrals?: AdminReferralActivityEntry[];
          liveSummary?: AdminLiveSummary;
          paymentConfig?: PlatformPaymentConfig;
          appBaseUrl?: string;
          archive365?: Archive365Payload;
          storageStatus?: {
            postgresConfigured: boolean;
            postgresConnected: boolean;
            postgresLastSyncAtMs: number | null;
            postgresLastError: string | null;
            postgresDailyCount: number;
            postgresUserCount: number;
            customDataDir: boolean;
            retentionDays: number;
          };
        };
        if (data.storageStatus) {
          setStorageStatus(data.storageStatus);
        }
        const nextWithdrawals = data.withdrawals || [];
        const nextDeposits = data.deposits || [];

        const activeWdList = nextWithdrawals.filter(
          (w) => w.status === 'Pending' || w.status === 'Processing'
        );
        const activeDepList = nextDeposits.filter((d) => d.status === 'Pending');

        const nextUsers = data.users || [];

        if (!initialSnapshotLoadedRef.current) {
          seenPendingWdIdsRef.current = new Set(activeWdList.map((w) => w.id));
          seenPendingDepIdsRef.current = new Set(activeDepList.map((d) => d.id));
          seenUserUidsRef.current = new Set(nextUsers.map((u) => u.uid));
          initialSnapshotLoadedRef.current = true;
          setInitialServerLoaded(true);
        } else {
          const newWds = activeWdList.filter((w) => !seenPendingWdIdsRef.current.has(w.id));
          const newDeps = activeDepList.filter((d) => !seenPendingDepIdsRef.current.has(d.id));
          const newUsers = nextUsers.filter((u) => !seenUserUidsRef.current.has(u.uid));

          if (newWds.length > 0 || newDeps.length > 0 || newUsers.length > 0) {
            if (soundAlertsRef.current) playAlertChime();
            const nowMs = Date.now();
            const freshAlerts = [
              ...newUsers.map((u) => ({
                id: `al_usr_${u.uid}_${nowMs}`,
                kind: 'deposit' as const,
                message: `NEW MEMBER REGISTERED: ${u.fullName} (UID ${u.uidNumber} · ${u.mobile})${u.referredByName ? ` invited by ${u.referredByName}` : ''}`,
                timeMs: nowMs,
              })),
              ...newWds.map((w) => ({
                id: `al_${w.id}`,
                kind: 'withdrawal' as const,
                message: `NEW WITHDRAWAL REQUEST: ₹${w.amount.toLocaleString()} from ${w.userName} (${w.bankName || w.methodType || 'BANK'}${w.accountOrAddress ? ` · ${w.accountOrAddress}` : ''}) — Ready to Approve or Reject!`,
                timeMs: nowMs,
              })),
              ...newDeps.map((d) => ({
                id: `al_${d.id}`,
                kind: 'deposit' as const,
                message: `NEW DEPOSIT REQUEST: ₹${d.amount.toLocaleString()} (${d.method}) UTR ${d.referenceId} from ${d.userName || d.userUidNumber}`,
                timeMs: nowMs,
              })),
            ];
            setLiveAlertQueue((prev) => [...freshAlerts, ...prev].slice(0, 12));

            if (
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'granted'
            ) {
              for (const item of freshAlerts) {
                try {
                  new Notification(
                    item.kind === 'withdrawal'
                      ? 'Maharaj Games · New Withdrawal Approval Needed'
                      : 'Maharaj Games · Live Tracking Alert',
                    { body: item.message }
                  );
                } catch {
                  // Ignore browser notification error
                }
              }
            }
          }

          seenPendingWdIdsRef.current = new Set(activeWdList.map((w) => w.id));
          seenPendingDepIdsRef.current = new Set(activeDepList.map((d) => d.id));
          seenUserUidsRef.current = new Set(nextUsers.map((u) => u.uid));
        }

        setUsers(nextUsers);
        setDeposits(nextDeposits);
        setWithdrawals(nextWithdrawals);
        setGiftCodes(data.giftCodes || []);
        setAuthLogs(data.authLogs || []);
        setRecentGameBets(data.recentGameBets || []);
        setRecentReferrals(data.recentReferrals || []);
        if (data.liveSummary) setLiveSummary(data.liveSummary);
        if (data.archive365) setArchive365(data.archive365);
        if (data.paymentConfig) setPaymentConfig(data.paymentConfig);
        if (typeof data.appBaseUrl === 'string') setAppBaseUrl(data.appBaseUrl);
        if (nextUsers.length > 0 || nextDeposits.length > 0) {
          try {
            window.localStorage.removeItem('maharaj_wiped_fresh');
          } catch {
            // Ignore storage error
          }
        }
        setLastSyncedAtMs(Date.now());
        if (!silent) {
          await onReloadPublicData();
        }
      } catch {
        if (!silent) setBannerNotice({ type: 'error', text: 'Network error syncing admin data.' });
      } finally {
        isSyncingRef.current = false;
        if (!silent) setLoadingData(false);
        if (pendingResyncRef.current) {
          pendingResyncRef.current = false;
          if (Date.now() >= rateLimitUntilRef.current) {
            window.setTimeout(() => {
              if (document.visibilityState === 'visible') {
                void loadAdminData({ silent: true });
              }
            }, 1500);
          }
        }
      }
    },
    [adminToken, onReloadPublicData, refreshAdminAuthStatus, saveAdminToken]
  );

  useEffect(() => {
    if (!adminToken) return;
    void loadAdminData();
  }, [adminToken, loadAdminData]);

  // Real-time SSE Push Stream + calm visible-only fallback polling (prevents HTTP 429)
  useEffect(() => {
    if (!adminToken || !autoTrack) {
      setSseConnected(false);
      return;
    }

    let es: EventSource | null = null;
    let liveSseUp = false;
    let sseThrottleTimer: number | null = null;

    const triggerThrottledSync = (minGapMs = 2000) => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() < rateLimitUntilRef.current) return;
      const elapsed = Date.now() - lastAdminFetchMsRef.current;
      if (elapsed >= minGapMs) {
        void loadAdminData({ silent: true });
      } else if (sseThrottleTimer === null) {
        sseThrottleTimer = window.setTimeout(() => {
          sseThrottleTimer = null;
          if (document.visibilityState === 'visible' && Date.now() >= rateLimitUntilRef.current) {
            void loadAdminData({ silent: true });
          }
        }, minGapMs - elapsed);
      }
    };

    try {
      es = new EventSource(`/api/admin/stream?token=${encodeURIComponent(adminToken)}`);
      es.addEventListener('connected', () => {
        liveSseUp = true;
        setSseConnected(true);
      });
      es.addEventListener('update', () => {
        liveSseUp = true;
        setSseConnected(true);
        triggerThrottledSync(2000);
      });
      es.onerror = () => {
        liveSseUp = false;
        setSseConnected(false);
      };
    } catch {
      liveSseUp = false;
      setSseConnected(false);
    }

    // Fallback poll only: 60s when SSE is live, 20s when SSE is down; completely paused in hidden tabs
    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const minInterval = liveSseUp ? 60000 : 20000;
      if (Date.now() - lastAdminFetchMsRef.current >= minInterval - 500) {
        triggerThrottledSync(2000);
      }
    }, 20000);

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        triggerThrottledSync(5000);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      if (sseThrottleTimer !== null) window.clearTimeout(sseThrottleTimer);
      es?.close();
      setSseConnected(false);
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [adminToken, autoTrack, loadAdminData]);

  const isGoogleOwnerReady = Boolean(
    googleUser &&
      googleUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
      googleUser.emailVerified
  );

  const fetchServerBackupSnapshot = useCallback(async (): Promise<StoreSnapshotPayload | null> => {
    if (!adminToken) return null;
    const resp = await fetch('/api/admin/backup-export', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { ok?: boolean; snapshot?: StoreSnapshotPayload };
    return data.ok && data.snapshot ? data.snapshot : null;
  }, [adminToken]);

  const statsSig = useMemo(() => {
    const totalBal = Number(users.reduce((acc, u) => acc + Number(u.balance || 0), 0).toFixed(2));
    const giftSig = giftCodes
      .map((g) => {
        const count = Array.isArray(g.claims) ? g.claims.length : g.claimedByUid ? 1 : 0;
        return `${g.code}:${count}:${g.maxClaims || 1}:${g.minDepositRequired || 0}`;
      })
      .sort()
      .join(',');
    const depSig = deposits
      .map((d) => `${d.id}:${d.status}:${d.amount}`)
      .sort()
      .join(',');
    const wdSig = withdrawals
      .map((w) => `${w.id}:${w.status}:${w.amount}`)
      .sort()
      .join(',');
    const userIdsSig = users
      .map((u) => {
        const benSig = (u.beneficiaries || [])
          .map(
            (b) =>
              `${b.type}:${b.accountOrAddress}:${b.holderName || ''}:${b.bankName || ''}:${b.ifscCode || ''}:${
                b.label || ''
              }`
          )
          .sort()
          .join('|');
        return `${u.uid}:${u.uidNumber || ''}:${u.fullName}:${u.mobile || ''}:${u.email || ''}:${u.country || ''}:${
          u.referralCode || ''
        }:${u.referredBy || ''}:${u.balance}:${u.banned ? 1 : 0}:${u.totalWagered || 0}:${
          u.totalApprovedDeposits || 0
        }:${u.depositClicksCount || 0}:${u.lastLoginAtMs || 0}:${u.lastLogoutAtMs || 0}:${u.vipExp || 0}:${benSig}`;
      })
      .sort()
      .join(',');
    const cfgSig = `${paymentConfig.upiId}:${paymentConfig.usdtTrc20Address}:${paymentConfig.supportChannelUrl || ''}:${
      paymentConfig.officialChannelUrl || ''
    }:${paymentConfig.shortGameUrl || ''}:${paymentConfig.shortDashboardUrl || ''}:${paymentConfig.customDomainUrl || ''}`;
    return `${users.length}:${deposits.length}:${withdrawals.length}:${authLogs.length}:${recentGameBets.length}:${recentReferrals.length}:${giftCodes.length}:${totalBal}:${cfgSig}:${giftSig}:${depSig}:${wdSig}:${userIdsSig}`;
  }, [
    authLogs.length,
    deposits,
    giftCodes,
    paymentConfig.customDomainUrl,
    paymentConfig.officialChannelUrl,
    paymentConfig.shortDashboardUrl,
    paymentConfig.shortGameUrl,
    paymentConfig.supportChannelUrl,
    paymentConfig.upiId,
    paymentConfig.usdtTrc20Address,
    recentGameBets.length,
    recentReferrals.length,
    users,
    withdrawals,
  ]);

  const statsSigRef = useRef(statsSig);
  statsSigRef.current = statsSig;

  const restoreFromFirestoreRef = useRef<
    ((mode?: 'merge' | 'replace', silent?: boolean) => Promise<void>) | null
  >(null);

  const handleSyncToFirestore = useCallback(
    async (
      silent = false,
      syncOptions?: { pruneOrphans?: boolean; allowShrink?: boolean }
    ) => {
      if (!adminToken || !isGoogleOwnerReady || cloudBusyRef.current) return;
      cloudBusyRef.current = true;
      setCloudBusy(true);
      try {
        const snapshot = await fetchServerBackupSnapshot();
        if (!snapshot) {
          const msg = 'Failed to export server data for cloud backup.';
          setCloudSyncError(msg);
          if (!silent) setBannerNotice({ type: 'error', text: msg });
          return;
        }
        const summary = await syncSnapshotToFirestore(
          snapshot,
          silent ? 'Auto Cloud Sync' : 'Manual Owner Cloud Backup',
          'maharaj_games_v2',
          {
            pruneOrphans: Boolean(syncOptions?.pruneOrphans),
            allowShrink: Boolean(syncOptions?.allowShrink),
          }
        );
        setCloudBackupMeta(summary);
        setCloudSyncError(null);
        lastSyncedSignatureRef.current = statsSigRef.current;
        if (!silent) {
          setBannerNotice({
            type: 'success',
            text: `Backed up ${summary.userCount} members, ${summary.depositCount} deposits & ${summary.withdrawalCount} withdrawals to Firestore permanently (365-day retention).`,
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to sync backup to Firestore.';
        if (msg.startsWith('CLOUD_SHRINK_BLOCKED:')) {
          setCloudSyncError(
            'Protected cloud backup: server had fewer records than Firestore, so auto-overwrite was stopped and cloud merge was triggered.'
          );
          cloudBusyRef.current = false;
          setCloudBusy(false);
          const nowMs = Date.now();
          if (restoreFromFirestoreRef.current && nowMs - lastAutoRestoreMsRef.current > 30000) {
            lastAutoRestoreMsRef.current = nowMs;
            void restoreFromFirestoreRef.current('merge', true);
          }
          return;
        }
        setCloudSyncError(msg);
        if (!silent) {
          setBannerNotice({ type: 'error', text: msg });
        }
      } finally {
        cloudBusyRef.current = false;
        setCloudBusy(false);
      }
    },
    [adminToken, fetchServerBackupSnapshot, isGoogleOwnerReady]
  );

  const syncToFirestoreRef = useRef(handleSyncToFirestore);
  syncToFirestoreRef.current = handleSyncToFirestore;

  const handleRestoreFromFirestore = useCallback(
    async (mode: 'merge' | 'replace' = 'merge', silent = false) => {
      if (!adminToken || !isGoogleOwnerReady || cloudBusyRef.current) return;
      cloudBusyRef.current = true;
      setCloudBusy(true);
      try {
        const { summary, snapshot } = await fetchSnapshotFromFirestore('maharaj_games_v2');
        setCloudBackupMeta(summary);
        if (!summary.exists || !snapshot.users || Object.keys(snapshot.users).length === 0) {
          if (!silent) {
            setBannerNotice({ type: 'error', text: 'No saved Firestore backup found yet.' });
          }
          return;
        }
        const resp = await fetch('/api/admin/backup-restore', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ snapshot, mode }),
        });
        const resData = (await resp.json()) as {
          ok?: boolean;
          restoredUsers?: number;
          restoredDeposits?: number;
          restoredWithdrawals?: number;
          error?: string;
        };
        if (!resp.ok || !resData.ok) {
          const msg = resData.error || 'Restore failed.';
          setCloudSyncError(msg);
          if (!silent) setBannerNotice({ type: 'error', text: msg });
          return;
        }
        setCloudSyncError(null);
        await loadAdminData();
        setBannerNotice({
          type: 'success',
          text: `Restored from Firestore: ${resData.restoredUsers || 0} members, ${resData.restoredDeposits || 0} deposits, ${resData.restoredWithdrawals || 0} withdrawals.`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to restore backup from Firestore.';
        setCloudSyncError(msg);
        if (!silent) {
          setBannerNotice({ type: 'error', text: msg });
        }
      } finally {
        cloudBusyRef.current = false;
        setCloudBusy(false);
      }
    },
    [adminToken, isGoogleOwnerReady, loadAdminData]
  );

  restoreFromFirestoreRef.current = handleRestoreFromFirestore;

  const handleGoogleConnect = async () => {
    try {
      const res = await signInWithPopup(auth, googleProvider);
      if (res.user.email?.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
        setBannerNotice({
          type: 'error',
          text: `Signed in as ${res.user.email || 'unknown'}. Please sign in with ${BOOTSTRAPPED_ADMIN_EMAIL} to access Firestore cloud backups.`,
        });
      } else {
        setBannerNotice({
          type: 'success',
          text: `Connected ${res.user.email} to Firestore permanent storage.`,
        });
      }
    } catch (err) {
      setBannerNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Google sign-in cancelled or blocked.',
      });
    }
  };

  const handleDownloadJsonBackup = async () => {
    try {
      const snapshot = await fetchServerBackupSnapshot();
      if (!snapshot) {
        setBannerNotice({ type: 'error', text: 'Failed to export backup file.' });
        return;
      }
      const blob = new Blob([JSON.stringify({ exportedAtMs: Date.now(), snapshot }, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `maharaj-games-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBannerNotice({ type: 'success', text: 'Downloaded full 365-day JSON backup file.' });
    } catch {
      setBannerNotice({ type: 'error', text: 'Unable to download JSON backup.' });
    }
  };

  const handleUploadJsonFile = async (file: File) => {
    if (!adminToken) return;
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as { snapshot?: StoreSnapshotPayload } | StoreSnapshotPayload;
      const snapshot = ('snapshot' in parsed && parsed.snapshot ? parsed.snapshot : parsed) as StoreSnapshotPayload;
      const resp = await fetch('/api/admin/backup-restore', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ snapshot, mode: 'merge' }),
      });
      const resData = (await resp.json()) as {
        ok?: boolean;
        restoredUsers?: number;
        restoredDeposits?: number;
        restoredWithdrawals?: number;
        error?: string;
      };
      if (!resp.ok || !resData.ok) {
        setBannerNotice({ type: 'error', text: resData.error || 'Invalid backup JSON file.' });
        return;
      }
      await loadAdminData();
      setBannerNotice({
        type: 'success',
        text: `JSON Backup restored (${resData.restoredUsers || 0} members, ${resData.restoredDeposits || 0} deposits, ${resData.restoredWithdrawals || 0} withdrawals).`,
      });
    } catch {
      setBannerNotice({ type: 'error', text: 'Could not read backup JSON file.' });
    }
  };

  const handleCleanLegacyCloudOnly = async () => {
    if (!isGoogleOwnerReady || cloudBusy) return;
    setCloudBusy(true);
    try {
      const { removedDocs } = await purgeLegacyAndOldFirestoreData({ includeCurrentBackup: false });
      const counts = await scanLegacyFirestoreCounts();
      setLegacyCounts(counts);
      await onReloadPublicData();
      setBannerNotice({
        type: 'success',
        text: `Cleaned ${removedDocs} old Nexa VIP / legacy Firestore records and reset cloud branding to Maharaj Games.`,
      });
    } catch (err) {
      setBannerNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to purge legacy Firestore records.',
      });
    } finally {
      setCloudBusy(false);
    }
  };

  const handleFreshResetAll = async () => {
    if (!adminToken || resettingStore) return;
    setResettingStore(true);
    try {
      const resp = await fetch('/api/admin/reset-store', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const d = (await resp.json()) as { ok?: boolean; error?: string; message?: string };
      if (!resp.ok || !d.ok) {
        setBannerNotice({ type: 'error', text: d.error || 'Failed to reset server records.' });
        return;
      }

      let cloudNote = '';
      if (isGoogleOwnerReady) {
        try {
          const { removedDocs } = await purgeLegacyAndOldFirestoreData({ includeCurrentBackup: true });
          const counts = await scanLegacyFirestoreCounts();
          setLegacyCounts(counts);
          setCloudBackupMeta({
            exists: false,
            backupId: 'maharaj_games_v2',
            userCount: 0,
            depositCount: 0,
            withdrawalCount: 0,
            totalBalance: 0,
            note: 'Fresh Start',
            updatedAtMs: Date.now(),
          });
          cloudNote = ` Also purged ${removedDocs} old cloud records from Firestore.`;
        } catch {
          cloudNote = ' Local data cleared; click Connect Google to purge cloud records if any.';
        }
      }

      try {
        window.localStorage.setItem('maharaj_wiped_fresh', '1');
      } catch {
        // Ignore storage error
      }
      await clearLocalVault();
      setVaultMeta(null);
      lastVaultSyncedSigRef.current = '0:0:0:0:0:';
      lastSyncedSignatureRef.current = '0:0:0:0:0:';
      setConfirmFreshReset(false);
      await loadAdminData();
      setBannerNotice({
        type: 'success',
        text: `${d.message || 'Maharaj Games started fresh with 0 old players.'}${cloudNote}`,
      });
    } finally {
      setResettingStore(false);
    }
  };

  const liveCountsSnapshotRef = useRef<{
    users: UserProfile[];
    depositsCount: number;
    withdrawalsCount: number;
  }>({ users: [], depositsCount: 0, withdrawalsCount: 0 });
  liveCountsSnapshotRef.current = {
    users,
    depositsCount: deposits.length,
    withdrawalsCount: withdrawals.length,
  };

  useEffect(() => {
    if (!adminToken || !isGoogleOwnerReady || !initialServerLoaded) return;
    if (autoRecoveredOnceRef.current) return;
    autoRecoveredOnceRef.current = true;

    let cancelled = false;
    (async () => {
      let recoverySucceeded = false;
      try {
        const [meta, legacy] = await Promise.all([
          fetchCloudBackupMeta('maharaj_games_v2'),
          scanLegacyFirestoreCounts(),
        ]);
        if (cancelled) return;
        setCloudBackupMeta(meta);
        setLegacyCounts(legacy);

        let wipedFresh = false;
        try {
          wipedFresh = window.localStorage.getItem('maharaj_wiped_fresh') === '1';
        } catch {
          wipedFresh = false;
        }

        // Always inspect and merge any missing accounts/records from Firestore BEFORE auto-sync starts
        // so partial container data never hides or overwrites valid members in Firestore.
        if (meta.exists && meta.note !== 'Fresh Start' && !wipedFresh) {
          const { snapshot } = await fetchSnapshotFromFirestore('maharaj_games_v2');
          if (cancelled) return;
          const current = liveCountsSnapshotRef.current;
          const cloudUsers = snapshot.users || {};
          const cloudDepCount = Object.values(snapshot.deposits || {}).reduce(
            (acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0),
            0
          );
          const cloudWdCount = (snapshot.withdrawals || []).length;
          const serverUids = new Set(current.users.map((u) => u.uid));
          const hasMissingUsers = Object.keys(cloudUsers).some((uid) => !serverUids.has(uid));
          const cloudHasMoreData =
            meta.userCount > current.users.length ||
            meta.depositCount > current.depositsCount ||
            meta.withdrawalCount > current.withdrawalsCount ||
            cloudDepCount > current.depositsCount ||
            cloudWdCount > current.withdrawalsCount;

          if (
            hasMissingUsers ||
            cloudHasMoreData ||
            (current.users.length === 0 && Object.keys(cloudUsers).length > 0)
          ) {
            const resp = await fetch('/api/admin/backup-restore', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${adminToken}`,
              },
              body: JSON.stringify({ snapshot, mode: 'merge' }),
            });
            if (!resp.ok) {
              throw new Error('Server refused cloud merge-restore during startup.');
            }
            if (!cancelled) {
              await loadAdminData({ silent: true });
            }
          }
        }
        setCloudSyncError(null);
        recoverySucceeded = true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Cloud recovery check failed. Auto-sync paused to protect Firestore backup.';
        if (!cancelled) {
          setCloudSyncError(msg);
          autoRecoveredOnceRef.current = false;
        }
      } finally {
        if (!cancelled && recoverySucceeded) {
          setCloudRecoveryDone(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [adminToken, initialServerLoaded, isGoogleOwnerReady, loadAdminData]);

  useEffect(() => {
    if (
      !adminToken ||
      !isGoogleOwnerReady ||
      !autoCloudSync ||
      !initialServerLoaded ||
      !cloudRecoveryDone
    ) {
      return;
    }
    if (statsSig === lastSyncedSignatureRef.current) return;

    const timer = window.setTimeout(() => {
      if (Date.now() < rateLimitUntilRef.current) return;
      void syncToFirestoreRef.current(true, { pruneOrphans: false });
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [adminToken, autoCloudSync, cloudRecoveryDone, initialServerLoaded, isGoogleOwnerReady, statsSig]);

  // ==========================================
  // ZERO-GOOGLE 365-DAY BROWSER VAULT (IndexedDB)
  // Auto-restores missing data after Render restarts & auto-saves daily 365d snapshots — NO Google needed!
  // ==========================================
  const handleVaultSave = useCallback(
    async (silent = false, allowShrink = false) => {
      if (!adminToken || vaultBusyRef.current) return;
      vaultBusyRef.current = true;
      setVaultBusy(true);
      try {
        const snapshot = await fetchServerBackupSnapshot();
        if (!snapshot) {
          const msg = 'Could not export server snapshot for local vault.';
          setVaultError(msg);
          if (!silent) setBannerNotice({ type: 'error', text: msg });
          return;
        }
        const summary = await saveSnapshotToLocalVault(
          snapshot,
          silent ? 'Auto No-Google 365d Vault Save' : 'Manual No-Google Vault Save',
          { allowShrink }
        );
        setVaultMeta(summary);
        setVaultError(null);
        lastVaultSyncedSigRef.current = statsSigRef.current;
        if (!silent) {
          setBannerNotice({
            type: 'success',
            text: `Saved ${summary.userCount} members, ${summary.depositCount} deposits & ${summary.withdrawalCount} withdrawals to No-Google Vault (${summary.dailySnapshotCount} daily backups kept up to 365d).`,
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to save to browser vault.';
        if (msg.startsWith('VAULT_SHRINK_BLOCKED:')) {
          setVaultError('Protected vault: your browser vault has MORE records than the server (server may have restarted). Tap Restore Vault to recover everything.');
        } else {
          setVaultError(msg);
        }
        if (!silent) setBannerNotice({ type: 'error', text: msg });
      } finally {
        vaultBusyRef.current = false;
        setVaultBusy(false);
      }
    },
    [adminToken, fetchServerBackupSnapshot]
  );

  const handleVaultRestore = useCallback(
    async (silent = false) => {
      if (!adminToken || vaultBusyRef.current) return;
      vaultBusyRef.current = true;
      setVaultBusy(true);
      try {
        const { summary, snapshot } = await loadSnapshotFromLocalVault();
        setVaultMeta(summary);
        if (!summary.exists || !snapshot || !snapshot.users || Object.keys(snapshot.users).length === 0) {
          if (!silent) {
            setBannerNotice({ type: 'error', text: 'No saved browser vault backup found on this device yet.' });
          }
          return;
        }
        const resp = await fetch('/api/admin/backup-restore', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ snapshot, mode: 'merge' }),
        });
        const resData = (await resp.json()) as {
          ok?: boolean;
          restoredUsers?: number;
          restoredDeposits?: number;
          restoredWithdrawals?: number;
          storageStatus?: typeof storageStatus;
          error?: string;
        };
        if (!resp.ok || !resData.ok) {
          const msg = resData.error || 'Vault restore failed.';
          setVaultError(msg);
          if (!silent) setBannerNotice({ type: 'error', text: msg });
          return;
        }
        if (resData.storageStatus) setStorageStatus(resData.storageStatus);
        setVaultError(null);
        await loadAdminData({ silent: true });
        setBannerNotice({
          type: 'success',
          text: `Auto-restored from No-Google Vault: ${resData.restoredUsers || 0} members, ${resData.restoredDeposits || 0} deposits, ${resData.restoredWithdrawals || 0} withdrawals.`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to restore browser vault.';
        setVaultError(msg);
        if (!silent) setBannerNotice({ type: 'error', text: msg });
      } finally {
        vaultBusyRef.current = false;
        setVaultBusy(false);
      }
    },
    [adminToken, loadAdminData]
  );

  const handlePostgresSyncNow = useCallback(async () => {
    if (!adminToken) return;
    setVaultBusy(true);
    try {
      const resp = await fetch('/api/admin/postgres-sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const d = (await resp.json()) as { ok?: boolean; error?: string; storageStatus?: typeof storageStatus };
      if (!resp.ok || !d.ok) {
        setBannerNotice({ type: 'error', text: d.error || 'Database sync failed.' });
        return;
      }
      if (d.storageStatus) setStorageStatus(d.storageStatus);
      setBannerNotice({ type: 'success', text: 'All data saved to permanent 365-day server PostgreSQL database.' });
    } catch {
      setBannerNotice({ type: 'error', text: 'Network error syncing server database.' });
    } finally {
      setVaultBusy(false);
    }
  }, [adminToken]);

  const handlePostgresRestoreNow = useCallback(async () => {
    if (!adminToken) return;
    setVaultBusy(true);
    try {
      const resp = await fetch('/api/admin/postgres-restore', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({}),
      });
      const d = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        restoredUsers?: number;
        restoredDeposits?: number;
        restoredWithdrawals?: number;
        storageStatus?: typeof storageStatus;
      };
      if (!resp.ok || !d.ok) {
        setBannerNotice({ type: 'error', text: d.error || 'Database restore failed.' });
        return;
      }
      if (d.storageStatus) setStorageStatus(d.storageStatus);
      await loadAdminData({ silent: true });
      setBannerNotice({
        type: 'success',
        text: `Restored from server PostgreSQL: ${d.restoredUsers || 0} members, ${d.restoredDeposits || 0} deposits, ${d.restoredWithdrawals || 0} withdrawals.`,
      });
    } catch {
      setBannerNotice({ type: 'error', text: 'Network error restoring server database.' });
    } finally {
      setVaultBusy(false);
    }
  }, [adminToken, loadAdminData]);

  useEffect(() => {
    if (!adminToken || !initialServerLoaded || vaultRecoveredOnceRef.current) return;
    vaultRecoveredOnceRef.current = true;

    let cancelled = false;
    (async () => {
      try {
        const meta = await getLocalVaultMeta();
        if (cancelled) return;
        setVaultMeta(meta);

        let wipedFresh = false;
        try {
          wipedFresh = window.localStorage.getItem('maharaj_wiped_fresh') === '1';
        } catch {
          wipedFresh = false;
        }

        const current = liveCountsSnapshotRef.current;
        if (
          meta.exists &&
          !wipedFresh &&
          (meta.userCount > current.users.length ||
            meta.depositCount > current.depositsCount ||
            meta.withdrawalCount > current.withdrawalsCount)
        ) {
          await handleVaultRestore(true);
        }
      } finally {
        if (!cancelled) {
          setVaultRecoveryDone(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [adminToken, handleVaultRestore, initialServerLoaded]);

  useEffect(() => {
    if (!adminToken || !initialServerLoaded || !vaultRecoveryDone) return;
    if (statsSig === lastVaultSyncedSigRef.current) return;
    const timer = window.setTimeout(() => {
      if (Date.now() < rateLimitUntilRef.current) return;
      void handleVaultSave(true, false);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [adminToken, handleVaultSave, initialServerLoaded, statsSig, vaultRecoveryDone]);

  const handleClaimOrLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (authStatus.needsSetup) {
      if (passcodeInput.trim().length < 6) {
        setAuthError('Passcode must be at least 6 characters.');
        return;
      }
      if (passcodeInput !== confirmPasscodeInput) {
        setAuthError('Passcodes do not match.');
        return;
      }
      const resp = await fetch('/api/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput.trim() }),
      });
      const data = (await resp.json()) as { ok?: boolean; token?: string; error?: string };
      if (!resp.ok || !data.token) {
        setAuthError(data.error || 'Unable to set passcode.');
        return;
      }
      saveAdminToken(data.token);
      setAuthStatus((prev) => ({ ...prev, needsSetup: false }));
    } else {
      const resp = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      const data = (await resp.json()) as { ok?: boolean; token?: string; error?: string };
      if (!resp.ok || !data.token) {
        setAuthError(data.error || 'Invalid admin passcode.');
        return;
      }
      saveAdminToken(data.token);
    }
    setPasscodeInput('');
    setConfirmPasscodeInput('');
  };

  const pendingDeposits = useMemo(() => deposits.filter((d) => d.status === 'Pending'), [deposits]);
  const pendingWithdrawals = useMemo(
    () => withdrawals.filter((w) => w.status === 'Pending' || w.status === 'Processing'),
    [withdrawals]
  );
  const getGiftUsedCount = (g: GiftCodeRecord) =>
    Array.isArray(g.claims) ? g.claims.length : g.claimedByUid ? 1 : 0;
  const getGiftMax = (g: GiftCodeRecord) =>
    typeof g.maxClaims === 'number' && g.maxClaims >= 1 ? g.maxClaims : 1;
  const isGiftExhausted = (g: GiftCodeRecord) => getGiftUsedCount(g) >= getGiftMax(g);

  const vipGiftCodes = useMemo(
    () => giftCodes.filter((g) => (g.maxClaims || 1) > 1 || (g.minDepositRequired || 0) > 0),
    [giftCodes]
  );
  const availableGifts = useMemo(
    () => giftCodes.filter((g) => !isGiftExhausted(g)),
    [giftCodes]
  );
  const filteredGiftCodes = useMemo(() => {
    if (giftFilter === 'available') return giftCodes.filter((g) => !isGiftExhausted(g));
    if (giftFilter === 'claimed') return giftCodes.filter((g) => getGiftUsedCount(g) > 0);
    return giftCodes;
  }, [giftCodes, giftFilter]);
  const membersWithClicks = useMemo(() => users.filter((u) => (u.depositClicksCount || 0) > 0), [users]);
  const onlineMembersCount = useMemo(() => users.filter((u) => Boolean(u.isOnline)).length, [users]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.uidNumber.toLowerCase().includes(q) ||
        u.mobile.toLowerCase().includes(q) ||
        u.referralCode.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const filteredAuthLogs = useMemo(() => {
    if (authFilter === 'all') return authLogs;
    return authLogs.filter((l) => l.event === authFilter);
  }, [authLogs, authFilter]);

  const filteredArchiveDays = useMemo(() => {
    const rows = archive365?.dailyRecords || [];
    const istNow = Date.now() + 19800000;
    const toIst = (ms: number) => new Date(ms).toISOString().slice(0, 10);
    const todayIst = toIst(istNow);
    const yesterdayIst = toIst(istNow - 86400000);

    if (archiveRange === 'today') return rows.filter((r) => r.dateStr === todayIst);
    if (archiveRange === 'yesterday') return rows.filter((r) => r.dateStr === yesterdayIst);
    if (archiveRange === '7d') {
      const cut = toIst(istNow - 6 * 86400000);
      return rows.filter((r) => r.dateStr >= cut);
    }
    if (archiveRange === '30d') {
      const cut = toIst(istNow - 29 * 86400000);
      return rows.filter((r) => r.dateStr >= cut);
    }
    if (archiveRange === '90d') {
      const cut = toIst(istNow - 89 * 86400000);
      return rows.filter((r) => r.dateStr >= cut);
    }
    if (archiveRange === 'custom') {
      return rows.filter((r) => {
        if (archiveFromDate && r.dateStr < archiveFromDate) return false;
        if (archiveToDate && r.dateStr > archiveToDate) return false;
        return true;
      });
    }
    return rows;
  }, [archive365, archiveRange, archiveFromDate, archiveToDate]);

  const filteredArchiveTotals = useMemo(() => {
    return filteredArchiveDays.reduce(
      (acc, r) => ({
        registrations: acc.registrations + r.registrations,
        logins: acc.logins + r.logins,
        depositsCount: acc.depositsCount + r.depositsCount,
        approvedDepositsCount: acc.approvedDepositsCount + r.approvedDepositsCount,
        approvedDepositsAmount: Number((acc.approvedDepositsAmount + r.approvedDepositsAmount).toFixed(2)),
        withdrawalsCount: acc.withdrawalsCount + r.withdrawalsCount,
        approvedWithdrawalsCount: acc.approvedWithdrawalsCount + r.approvedWithdrawalsCount,
        approvedWithdrawalsAmount: Number((acc.approvedWithdrawalsAmount + r.approvedWithdrawalsAmount).toFixed(2)),
        betsCount: acc.betsCount + r.betsCount,
        wageredAmount: Number((acc.wageredAmount + r.wageredAmount).toFixed(2)),
        payoutAmount: Number((acc.payoutAmount + r.payoutAmount).toFixed(2)),
      }),
      {
        registrations: 0,
        logins: 0,
        depositsCount: 0,
        approvedDepositsCount: 0,
        approvedDepositsAmount: 0,
        withdrawalsCount: 0,
        approvedWithdrawalsCount: 0,
        approvedWithdrawalsAmount: 0,
        betsCount: 0,
        wageredAmount: 0,
        payoutAmount: 0,
      }
    );
  }, [filteredArchiveDays]);

  const handleExport365Csv = () => {
    const header = [
      'Date (IST)',
      'New Members',
      'Logins',
      'Total Deposits',
      'Approved Deposits',
      'Approved Deposits INR',
      'Total Withdrawals',
      'Approved Withdrawals',
      'Approved Withdrawals INR',
      'Game Bets',
      'Wagered INR',
      'Payout INR',
    ].join(',');
    const lines = filteredArchiveDays.map((r) =>
      [
        r.dateStr,
        r.registrations,
        r.logins,
        r.depositsCount,
        r.approvedDepositsCount,
        r.approvedDepositsAmount.toFixed(2),
        r.withdrawalsCount,
        r.approvedWithdrawalsCount,
        r.approvedWithdrawalsAmount.toFixed(2),
        r.betsCount,
        r.wageredAmount.toFixed(2),
        r.payoutAmount.toFixed(2),
      ].join(',')
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `maharaj-games-365d-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const csvCell = (val: unknown) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const filteredMember365Records = useMemo(() => {
    const list = archive365?.memberRecords || [];
    const q = member365Search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        m.uidNumber.toLowerCase().includes(q) ||
        m.mobile.toLowerCase().includes(q) ||
        m.referralCode.toLowerCase().includes(q) ||
        m.beneficiariesSummary.toLowerCase().includes(q)
    );
  }, [archive365?.memberRecords, member365Search]);

  // Keep Android/browser Back button inside the dashboard: close modals first, then return to Monitor tab
  useEffect(() => {
    const onPopState = (ev: PopStateEvent) => {
      const st = ev.state as {
        maharajAdminInternal?: boolean;
        adminTab?: AdminTab;
        detailUid?: string | null;
        editingUid?: string | null;
      } | null;
      if (st?.maharajAdminInternal) {
        if (st.adminTab) setTab(st.adminTab);
        if (!st.detailUid) {
          setDetailModalUid(null);
          setDetailData(null);
          setDetailError(null);
        }
        if (!st.editingUid) {
          setEditingUser(null);
        }
        return;
      }
      if (window.location.pathname.toLowerCase().startsWith('/maharaj-dashboard')) {
        if (detailModalUid) {
          setDetailModalUid(null);
          setDetailData(null);
          setDetailError(null);
        } else if (editingUser) {
          setEditingUser(null);
        } else if (tab !== 'overview') {
          setTab('overview');
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [detailModalUid, editingUser, tab]);

  const navigateAdminTab = useCallback(
    (nextTab: AdminTab) => {
      setTab(nextTab);
      if (nextTab !== tab) {
        try {
          window.history.pushState(
            {
              maharajPage: 'admin',
              maharajGame: null,
              maharajAdminInternal: true,
              adminTab: nextTab,
              detailUid: null,
              editingUid: null,
            },
            '',
            window.location.pathname + window.location.search
          );
        } catch {
          // Ignore history error
        }
      }
    },
    [tab]
  );

  const closeMemberDetailModal = useCallback(() => {
    setDetailModalUid(null);
    setDetailData(null);
    setDetailError(null);
    const st = window.history.state as { maharajAdminInternal?: boolean; detailUid?: string | null } | null;
    if (st?.maharajAdminInternal && st.detailUid) {
      try {
        window.history.replaceState(
          { ...st, detailUid: null },
          '',
          window.location.pathname + window.location.search
        );
      } catch {
        // Ignore history error
      }
    }
  }, []);

  const openMember365Detail = useCallback(
    async (uid: string) => {
      if (!adminToken || !uid) return;
      try {
        window.history.pushState(
          {
            maharajPage: 'admin',
            maharajGame: null,
            maharajAdminInternal: true,
            adminTab: tab,
            detailUid: uid,
            editingUid: null,
          },
          '',
          window.location.pathname + window.location.search
        );
      } catch {
        // Ignore history error
      }
      setDetailModalUid(uid);
      setDetailTab('summary');
      setDetailLoading(true);
      setDetailError(null);
      setDetailData(null);
      try {
        const resp = await fetch(`/api/admin/member-detail/${encodeURIComponent(uid)}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        const data = (await resp.json().catch(() => ({}))) as Partial<Member365DetailPayload> & {
          ok?: boolean;
          error?: string;
        };
        if (!resp.ok || !data.ok || !data.member || !data.stats365) {
          setDetailError(data.error || 'Could not load 365-day record for this member.');
          return;
        }
        setDetailData({
          member: data.member,
          stats365: data.stats365,
          beneficiaries: data.beneficiaries || [],
          deposits: data.deposits || [],
          withdrawals: data.withdrawals || [],
          gameBets: data.gameBets || [],
          transactions: data.transactions || [],
          authLogs: data.authLogs || [],
          referrals: data.referrals || [],
        });
      } catch {
        setDetailError('Network error loading member 365-day details.');
      } finally {
        setDetailLoading(false);
      }
    },
    [adminToken, tab]
  );

  const handleExportMembers365Csv = () => {
    const rows = filteredMember365Records;
    const header = [
      'UID',
      'Name',
      'Mobile',
      'Status',
      'VIP Level',
      'VIP EXP',
      'Balance INR',
      'Registered At',
      'Last Login',
      'Last Logout',
      'Logins (365d)',
      'Deposit Clicks',
      'Deposits Req (365d)',
      'Approved Dep Count (365d)',
      'Approved Dep INR (365d)',
      'Pending Dep INR (365d)',
      'Withdrawals Req (365d)',
      'Approved Wd Count (365d)',
      'Approved Wd INR (365d)',
      'Pending Wd INR (365d)',
      'Bets (365d)',
      'Wagered INR (365d)',
      'Payout INR (365d)',
      'Net P/L INR (365d)',
      'Referrals (365d)',
      'Ref Code',
      'Referred By',
      'UTRs Count',
      'Bound Bank/UPI/USDT',
    ].join(',');
    const lines = rows.map((m) =>
      [
        m.uidNumber,
        m.fullName,
        m.mobile,
        m.banned ? 'Banned' : m.isOnline ? 'Online' : 'Offline',
        m.vipLevel,
        m.vipExp,
        m.balance.toFixed(2),
        m.createdAtMs ? new Date(m.createdAtMs).toISOString() : '',
        m.lastLoginAtMs ? new Date(m.lastLoginAtMs).toISOString() : '',
        m.lastLogoutAtMs ? new Date(m.lastLogoutAtMs).toISOString() : '',
        m.logins365,
        m.depositClicksCount,
        m.depositsCount365,
        m.approvedDepositsCount365,
        m.approvedDepositsAmount365.toFixed(2),
        m.pendingDepositsAmount365.toFixed(2),
        m.withdrawalsCount365,
        m.approvedWithdrawalsCount365,
        m.approvedWithdrawalsAmount365.toFixed(2),
        m.pendingWithdrawalsAmount365.toFixed(2),
        m.betsCount365,
        m.wageredAmount365.toFixed(2),
        m.payoutAmount365.toFixed(2),
        m.netProfitLoss365.toFixed(2),
        m.referralsCount365,
        m.referralCode,
        m.referredByName || m.referredBy || '',
        m.utrsCount365,
        m.beneficiariesSummary,
      ]
        .map(csvCell)
        .join(',')
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `maharaj-all-members-365d-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportSingleMemberCsv = (d: Member365DetailPayload) => {
    const lines: string[] = [
      ['Section', 'Timestamp', 'Type / Game / Method', 'Amount INR', 'Status', 'Reference / Details']
        .map(csvCell)
        .join(','),
    ];
    for (const l of d.authLogs) {
      lines.push(
        ['AUTH', new Date(l.timestampMs).toISOString(), l.event, '', 'OK', l.phoneNumber]
          .map(csvCell)
          .join(',')
      );
    }
    for (const dep of d.deposits) {
      lines.push(
        [
          'DEPOSIT',
          new Date(dep.createdAtMs).toISOString(),
          dep.method,
          dep.amount.toFixed(2),
          dep.status,
          dep.referenceId,
        ]
          .map(csvCell)
          .join(',')
      );
    }
    for (const wd of d.withdrawals) {
      lines.push(
        [
          'WITHDRAWAL',
          wd.createdAtMs ? new Date(wd.createdAtMs).toISOString() : '',
          wd.methodType || 'BANK',
          wd.amount.toFixed(2),
          wd.status,
          `${wd.accountOrAddress || wd.walletAddress || ''} ${wd.ifscCode || ''}`.trim(),
        ]
          .map(csvCell)
          .join(',')
      );
    }
    for (const b of d.gameBets) {
      lines.push(
        [
          'BET',
          new Date(b.createdAtMs).toISOString(),
          b.gameId,
          `${b.amount.toFixed(2)} -> ${b.payout.toFixed(2)}`,
          b.status,
          `${b.selection} ${b.resultSummary || ''}`.trim(),
        ]
          .map(csvCell)
          .join(',')
      );
    }
    for (const tx of d.transactions) {
      lines.push(
        [
          'TRANSACTION',
          new Date(tx.createdAtMs).toISOString(),
          tx.type,
          tx.amount.toFixed(2),
          tx.status,
          tx.notes || '',
        ]
          .map(csvCell)
          .join(',')
      );
    }
    for (const r of d.referrals) {
      lines.push(
        ['REFERRAL', new Date(r.joinedAtMs).toISOString(), 'Joined', r.bonusEarned.toFixed(2), 'OK', r.fullName]
          .map(csvCell)
          .join(',')
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `maharaj-member-${d.member.uidNumber}-365d.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const copyText = async (id: string, val: string) => {
    const ok = await copyToClipboard(val);
    if (!ok) return;
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  const resolveDeposit = async (dep: DepositRecord, decision: 'Approved' | 'Rejected') => {
    if (!adminToken || resolvingId) return;
    setResolvingId(dep.id);
    try {
      const resp = await fetch('/api/admin/phone-deposit-resolve', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          depositId: dep.id,
          userId: dep.userId,
          decision,
          adminNote: decision === 'Approved' ? 'Verified UTR/TxHash & credited' : 'Invalid payment proof',
        }),
      });
      const d = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        deposit?: DepositRecord;
      };
      if (!resp.ok || !d.ok) {
        setBannerNotice({ type: 'error', text: d.error || 'Failed to resolve deposit.' });
        return;
      }
      const creditedVal = d.deposit?.totalCredited ?? dep.totalCredited;
      setLiveAlertQueue((prev) => prev.filter((item) => item.id !== `al_${dep.id}`));
      setBannerNotice({
        type: 'success',
        text:
          decision === 'Approved'
            ? `Success: credited ₹${creditedVal.toLocaleString()} for ${dep.userName || dep.userUidNumber}.`
            : `Rejected deposit ${dep.referenceId}.`,
      });
      await loadAdminData();
      if (isGoogleOwnerReady) {
        void syncToFirestoreRef.current(true);
      }
    } finally {
      setResolvingId(null);
    }
  };

  const resolveWithdrawal = async (w: WithdrawalRequest, decision: 'Approved' | 'Rejected') => {
    if (!adminToken || resolvingId) return;
    setResolvingId(w.id);
    try {
      const resp = await fetch('/api/admin/phone-withdrawal-resolve', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          withdrawalId: w.id,
          decision,
          adminNote: decision === 'Approved' ? 'Success · Paid by Owner' : 'Rejected & refunded',
        }),
      });
      const d = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !d.ok) {
        setBannerNotice({ type: 'error', text: d.error || 'Failed to resolve withdrawal.' });
        return;
      }
      setLiveAlertQueue((prev) => prev.filter((item) => item.id !== `al_${w.id}`));
      setBannerNotice({
        type: 'success',
        text:
          decision === 'Approved'
            ? `Approved: marked withdrawal ₹${w.amount.toLocaleString()} paid for ${w.userName} (already deducted on request — no double deduction).`
            : `Rejected & refunded +₹${w.amount.toLocaleString()} back to ${w.userName}'s wallet.`,
      });
      await loadAdminData();
      if (isGoogleOwnerReady) {
        void syncToFirestoreRef.current(true);
      }
    } finally {
      setResolvingId(null);
    }
  };

  const handleGenerateShortLinks = async () => {
    if (!adminToken || shorteningLinks) return;
    setShorteningLinks(true);
    try {
      const origin = resolvePublicAppOrigin(paymentConfig.customDomainUrl, appBaseUrl);
      const targetGameUrl = resolveGamePublicUrl(paymentConfig.customDomainUrl, origin);
      const targetOwnerUrl = resolveOwnerDashboardUrl(paymentConfig.customDomainUrl, origin);
      const resp = await fetch('/api/admin/shorten-urls', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          gameUrl: targetGameUrl,
          dashboardUrl: targetOwnerUrl,
          customAlias: shortAliasInput.trim(),
          provider: shortProvider,
        }),
      });
      const d = (await resp.json()) as {
        ok?: boolean;
        shortGameUrl?: string;
        shortDashboardUrl?: string;
        paymentConfig?: PlatformPaymentConfig;
        error?: string;
      };
      if (!resp.ok || !d.ok) {
        setBannerNotice({ type: 'error', text: d.error || 'Could not generate short links.' });
        return;
      }
      if (d.paymentConfig) {
        setPaymentConfig(d.paymentConfig);
      } else {
        setPaymentConfig((prev) => ({
          ...prev,
          shortGameUrl: d.shortGameUrl || prev.shortGameUrl,
          shortDashboardUrl: d.shortDashboardUrl || prev.shortDashboardUrl,
        }));
      }
      setBannerNotice({
        type: 'success',
        text: `Short links ready! Game: ${d.shortGameUrl || ''} · Dashboard: ${d.shortDashboardUrl || ''}`,
      });
      await onReloadPublicData();
    } catch {
      setBannerNotice({ type: 'error', text: 'Network error while generating short links.' });
    } finally {
      setShorteningLinks(false);
    }
  };

  if (authStatus.loading) {
    return <div className="py-16 text-center text-sm text-slate-600">Checking admin session...</div>;
  }

  if (!adminToken) {
    return (
      <div className="max-w-md mx-auto my-8 bg-white border border-slate-200 rounded-2xl p-7 space-y-5 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {authStatus.needsSetup ? 'Initialize Maharaj Games Admin' : 'Maharaj Games Admin Login'}
            </h1>
            <p className="text-xs text-slate-500">
              {authStatus.needsSetup
                ? 'Set your administrator passcode to approve deposits, withdrawals, and UPI/Crypto QR receivers.'
                : 'Enter your administrator passcode.'}
            </p>
          </div>
        </div>

        {authStatus.databaseConnected === false && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 space-y-1">
            <div className="font-bold">Permanent Database Not Connected Yet</div>
            <p className="leading-relaxed">
              This server is using temporary disk storage, which resets on restarts. To stop all member and
              dashboard data loss for 365 days, add your free{' '}
              <span className="font-mono font-semibold">neon.tech</span> PostgreSQL link as{' '}
              <span className="font-mono font-semibold">DATABASE_URL</span> in Render → Environment.
            </p>
          </div>
        )}

        {authError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {authError}
          </div>
        )}

        <form onSubmit={handleClaimOrLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {authStatus.needsSetup ? 'New Admin Passcode' : 'Admin Passcode'}
            </label>
            <input
              type="password"
              required
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>

          {authStatus.needsSetup && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Confirm Passcode</label>
              <input
                type="password"
                required
                value={confirmPasscodeInput}
                onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                placeholder="Re-enter passcode"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
          )}

          <button
            type="submit"
            className="w-full py-3 px-4 rounded-xl royal-blue-gradient text-white font-bold text-sm hover:opacity-95 cursor-pointer shadow"
          >
            {authStatus.needsSetup ? 'Claim & Enter Admin' : 'Unlock Admin Console'}
          </button>
        </form>
      </div>
    );
  }

  const activeDomainOrigin = resolvePublicAppOrigin(paymentConfig.customDomainUrl, appBaseUrl);
  const gamePublicUrl = resolveGamePublicUrl(paymentConfig.customDomainUrl, appBaseUrl);
  const ownerUrl = resolveOwnerDashboardUrl(paymentConfig.customDomainUrl, appBaseUrl);
  const razorpayWebhookUrl = `${activeDomainOrigin}/api/razorpay/webhook`;
  const isDevHost = activeDomainOrigin.includes('ais-dev-');

  return (
    <div className="space-y-6">
      {/* Owner Direct Link & New Domain Dashboard Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-extrabold text-slate-900">Maharaj Games · New Domain Dashboard</span>
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                New IDs Only · {isDevHost ? 'Live Active Domain' : 'Live Domain'}
              </span>
            </div>
            <div>
              New Game URL:{' '}
              <span className="font-mono text-slate-900 font-semibold">{gamePublicUrl}</span>
            </div>
            <div>
              New Dashboard URL:{' '}
              <span className="font-mono text-blue-700 font-semibold">{ownerUrl}</span>
            </div>
            {(paymentConfig.shortGameUrl || paymentConfig.shortDashboardUrl) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {paymentConfig.shortGameUrl && (
                  <button
                    type="button"
                    onClick={() => void copyText('short_game_top', paymentConfig.shortGameUrl!)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-mono font-bold cursor-pointer hover:bg-emerald-100"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>Short Game: {paymentConfig.shortGameUrl}</span>
                    {copiedId === 'short_game_top' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  </button>
                )}
                {paymentConfig.shortDashboardUrl && (
                  <button
                    type="button"
                    onClick={() => void copyText('short_dash_top', paymentConfig.shortDashboardUrl!)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[#1D4ED8] text-[11px] font-mono font-bold cursor-pointer hover:bg-blue-100"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>Short Dashboard: {paymentConfig.shortDashboardUrl}</span>
                    {copiedId === 'short_dash_top' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  </button>
                )}
              </div>
            )}
            {isDevHost && (
              <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 mt-1">
                You are on the preview server (<span className="font-mono">ais-dev</span>). Use your Short Link or live <span className="font-mono">ais-pre</span> / Custom Free Domain when sharing — never share an <span className="font-mono">ai.studio</span> link.
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={shorteningLinks}
              onClick={() => void handleGenerateShortLinks()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold cursor-pointer shadow-sm"
            >
              <Link2 className="w-3.5 h-3.5" />
              {shorteningLinks
                ? 'Creating...'
                : paymentConfig.shortGameUrl
                ? 'Refresh Short Links'
                : 'Get Short Links (No ai.studio)'}
            </button>
            <button
              type="button"
              onClick={() => void copyText('game_url', gamePublicUrl)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-slate-700 hover:text-blue-700 text-xs font-bold cursor-pointer"
            >
              {copiedId === 'game_url' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedId === 'game_url' ? 'Copied Game URL' : 'Copy Game URL'}
            </button>
            <button
              type="button"
              onClick={() => void copyText('owner_url', ownerUrl)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg royal-blue-gradient text-white text-xs font-bold cursor-pointer shadow-sm"
            >
              {copiedId === 'owner_url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedId === 'owner_url' ? 'Copied New Dashboard URL!' : 'Copy New Dashboard URL'}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
          <div className="text-xs text-slate-600 truncate">
            Razorpay Webhook URL:{' '}
            <span className="font-mono text-emerald-700 font-semibold">{razorpayWebhookUrl}</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                paymentConfig.razorpayEnabled && paymentConfig.hasRazorpayWebhookSecret
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {paymentConfig.razorpayEnabled ? 'Razorpay Active' : 'Razorpay Setup Needed'}
            </span>
            <button
              type="button"
              onClick={() => void copyText('rzp_wh', razorpayWebhookUrl)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-300 text-emerald-700 hover:bg-slate-100 text-[11px] font-bold cursor-pointer"
            >
              {copiedId === 'rzp_wh' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copiedId === 'rzp_wh' ? 'Copied!' : 'Copy Webhook'}
            </button>
          </div>
        </div>
      </div>

      {/* Admin Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white border border-slate-200 rounded-xl shadow-sm">
          {(
            [
              { id: 'overview', label: 'Monitor', icon: ShieldAlert },
              { id: 'wingo', label: 'WinGo 1m Tracker', icon: Target },
              {
                id: 'history365',
                label: `365-Day Data (${archive365?.summary.activeDaysCount || 0}d)`,
                icon: Calendar,
              },
              { id: 'members', label: `Members (${users.length})`, icon: Users },
              { id: 'auth', label: `Login/Logout (${authLogs.length})`, icon: Activity },
              { id: 'support', label: 'Support Inbox', icon: MessageSquare },
              { id: 'deposits', label: `Deposits (${pendingDeposits.length})`, icon: ArrowDownToLine },
              { id: 'withdrawals', label: `Withdrawals (${pendingWithdrawals.length})`, icon: ArrowUpFromLine },
              { id: 'gifts', label: `Gift Codes (${availableGifts.length})`, icon: Gift },
              { id: 'receivers', label: 'Channels & Razorpay', icon: Zap },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateAdminTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  tab === item.id ? 'royal-blue-gradient text-white shadow' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab !== 'overview' && (
            <button
              type="button"
              onClick={() => navigateAdminTab('overview')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[11px] font-bold text-slate-800 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px] font-mono text-emerald-700 font-semibold">
            <span className={`w-2 h-2 rounded-full ${autoTrack ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
            {autoTrack ? (sseConnected ? 'INSTANT LIVE' : 'LIVE') : 'PAUSED'}
            {lastSyncedAtMs ? ` · ${new Date(lastSyncedAtMs).toLocaleTimeString()}` : ''}
          </span>
          <button
            type="button"
            onClick={() => setAutoTrack((prev) => !prev)}
            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer ${
              autoTrack
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-white border-slate-200 text-slate-600'
            }`}
          >
            {autoTrack ? 'Auto-Track ON' : 'Auto-Track OFF'}
          </button>
          <button
            type="button"
            onClick={() => setSoundAlerts((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px] text-slate-700 hover:text-blue-700 cursor-pointer"
            title="Toggle sound notification"
          >
            {soundAlerts ? <Volume2 className="w-3.5 h-3.5 text-emerald-600" /> : <VolumeX className="w-3.5 h-3.5 text-red-500" />}
            {soundAlerts ? 'Sound ON' : 'Muted'}
          </button>
          {typeof window !== 'undefined' && 'Notification' in window && Notification.permission !== 'granted' && (
            <button
              type="button"
              onClick={() => void Notification.requestPermission()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              Enable Alerts
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadAdminData()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            Sync
          </button>
          <button
            type="button"
            onClick={() => {
              initialSnapshotLoadedRef.current = false;
              setInitialServerLoaded(false);
              setCloudRecoveryDone(false);
              saveAdminToken(null);
            }}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Lock
          </button>
        </div>
      </div>

      {/* INSTANT APPROVAL ALERT MESSAGES */}
      {(pendingWithdrawals.length > 0 || pendingDeposits.length > 0 || liveAlertQueue.length > 0) && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-900 text-xs font-extrabold uppercase tracking-wide">
              <BellRing className="w-4 h-4 text-amber-600 animate-bounce" />
              <span>
                Action Needed: {pendingWithdrawals.length} Pending Withdrawal{pendingWithdrawals.length === 1 ? '' : 's'} ·{' '}
                {pendingDeposits.length} Pending Deposit{pendingDeposits.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {pendingWithdrawals.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTab('withdrawals')}
                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                >
                  Open Withdrawals ({pendingWithdrawals.length})
                </button>
              )}
              {pendingDeposits.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTab('deposits')}
                  className="px-3 py-1 rounded-lg royal-blue-gradient text-white text-[11px] font-bold cursor-pointer"
                >
                  Open Deposits ({pendingDeposits.length})
                </button>
              )}
            </div>
          </div>
          {liveAlertQueue.slice(0, 3).map((al) => (
            <div
              key={al.id}
              className="flex items-center justify-between gap-3 bg-white border border-amber-200 rounded-xl px-3 py-2 text-xs text-slate-900"
            >
              <span>
                <span className="font-mono text-amber-700 font-bold mr-2">
                  [{new Date(al.timeMs).toLocaleTimeString()}]
                </span>
                {al.message}
              </span>
              <button
                type="button"
                onClick={() => setLiveAlertQueue((prev) => prev.filter((x) => x.id !== al.id))}
                className="text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {bannerNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-4 ${
            bannerNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span>{bannerNotice.text}</span>
          <button type="button" onClick={() => setBannerNotice(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* OVERVIEW & LIVE LOGIN / LOGOUT / DEPOSIT DETECTOR */}
      {tab === 'overview' && (
        <div className="space-y-6">
          {/* Zero-Google 365-Day Permanent Storage Shield (Server DB + Browser Vault + Optional Google Backup) */}
          <div
            className={`border rounded-2xl p-5 space-y-4 shadow-sm ${
              storageStatus?.postgresConnected || vaultMeta?.exists || isGoogleOwnerReady
                ? 'bg-gradient-to-br from-emerald-50 via-white to-blue-50 border-emerald-200'
                : 'bg-gradient-to-br from-amber-50 via-white to-orange-50 border-amber-300'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0 shadow ${
                    storageStatus?.postgresConnected ? 'bg-emerald-600' : 'bg-blue-600'
                  }`}
                >
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900 flex flex-wrap items-center gap-2">
                    <span>365-Day Data Shield (No Google Required)</span>
                    {storageStatus?.postgresConnected ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        24/7 Server Database: ACTIVE ({storageStatus.postgresDailyCount} daily backups)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">
                        No-Google Vault: {vaultMeta?.exists ? `ACTIVE (${vaultMeta.userCount} users · ${vaultMeta.dailySnapshotCount}d)` : 'Initializing...'}
                      </span>
                    )}
                  </h2>
                  <p className="text-[11px] text-slate-700 mt-1 leading-relaxed max-w-2xl">
                    Every member, phone number, bank/UPI/USDT detail, deposit, withdrawal, bet, referral, login/logout,
                    and gift code is retained for <strong className="text-slate-900">365 full days</strong> and
                    auto-saved to your <strong>No-Google Browser Vault</strong> (auto-restores automatically if Render
                    restarts).{' '}
                    {storageStatus?.postgresConnected ? (
                      <span className="text-emerald-800 font-semibold">
                        Permanent PostgreSQL server storage is also active 24/7 — even when your browser is closed.
                      </span>
                    ) : (
                      <span>
                        For 24/7 server-side storage across <strong>all devices</strong> (even if browser data is
                        cleared), create a free database at <span className="font-mono font-semibold">neon.tech</span>{' '}
                        and paste <span className="font-mono font-semibold">DATABASE_URL</span> in Render → Environment.
                      </span>
                    )}
                  </p>
                  {vaultError && (
                    <div className="mt-2 p-2 rounded-lg bg-amber-100 border border-amber-300 text-[11px] text-amber-900 font-semibold flex flex-wrap items-center justify-between gap-2">
                      <span>{vaultError}</span>
                      <button
                        type="button"
                        disabled={vaultBusy}
                        onClick={() => void handleVaultRestore(false)}
                        className="px-2.5 py-1 rounded bg-amber-700 text-white text-[10px] font-bold cursor-pointer"
                      >
                        Restore Vault Now
                      </button>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5 mt-2 text-[10px] font-mono">
                    <span className="px-2 py-0.5 rounded bg-white border border-emerald-200 text-slate-800">
                      Vault Saved: <strong>{vaultMeta?.exists ? `${vaultMeta.userCount} users` : 'Pending'}</strong>
                      {vaultMeta?.savedAtMs ? ` · ${new Date(vaultMeta.savedAtMs).toLocaleTimeString()}` : ''}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-blue-200 text-slate-800">
                      Members/Phones: <strong>{users.length}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-blue-200 text-slate-800">
                      Bank/UPI Bound:{' '}
                      <strong>{users.reduce((a, u) => a + (u.beneficiaries?.length || 0), 0)}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-blue-200 text-slate-800">
                      Logins: <strong>{authLogs.length}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-blue-200 text-slate-800">
                      Deposits: <strong>{deposits.length}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-blue-200 text-slate-800">
                      Withdrawals: <strong>{withdrawals.length}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-blue-200 text-slate-800">
                      Bets: <strong>{recentGameBets.length}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-blue-200 text-slate-800">
                      Referrals: <strong>{recentReferrals.length}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-blue-200 text-slate-800">
                      Gift Codes: <strong>{giftCodes.length}</strong>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={vaultBusy}
                  onClick={() => void handleVaultSave(false, false)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs disabled:opacity-50 cursor-pointer shadow-sm"
                >
                  <Database className="w-3.5 h-3.5" />
                  {vaultBusy ? 'Saving...' : 'Save Vault'}
                </button>
                <button
                  type="button"
                  disabled={vaultBusy}
                  onClick={() => void handleVaultRestore(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs disabled:opacity-50 cursor-pointer shadow-sm"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Restore Vault
                </button>
                {storageStatus?.postgresConnected && (
                  <>
                    <button
                      type="button"
                      disabled={vaultBusy}
                      onClick={() => void handlePostgresSyncNow()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white font-bold text-xs disabled:opacity-50 cursor-pointer shadow-sm"
                    >
                      <Database className="w-3.5 h-3.5" />
                      Save DB
                    </button>
                    <button
                      type="button"
                      disabled={vaultBusy}
                      onClick={() => void handlePostgresRestoreNow()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-teal-300 text-teal-800 hover:bg-teal-50 font-bold text-xs disabled:opacity-50 cursor-pointer"
                    >
                      Restore DB
                    </button>
                  </>
                )}
                {!isGoogleOwnerReady ? (
                  <button
                    type="button"
                    onClick={() => void handleGoogleConnect()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    Optional: Google Cloud Backup
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setAutoCloudSync((v) => !v)}
                      className={`px-3 py-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                        autoCloudSync
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                          : 'bg-white border-slate-300 text-slate-600'
                      }`}
                    >
                      {autoCloudSync ? 'Auto-Sync ON' : 'Auto-Sync OFF'}
                    </button>
                    <button
                      type="button"
                      disabled={cloudBusy}
                      onClick={() => void handleSyncToFirestore(false)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl royal-blue-gradient text-white font-bold text-xs disabled:opacity-50 cursor-pointer shadow-sm"
                    >
                      <Cloud className="w-3.5 h-3.5" />
                      {cloudBusy ? 'Syncing...' : 'Save to Firestore'}
                    </button>
                    <button
                      type="button"
                      disabled={cloudBusy}
                      onClick={() => void handleRestoreFromFirestore('merge', false)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs disabled:opacity-50 cursor-pointer shadow-sm"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Restore from Firestore
                    </button>
                    <button
                      type="button"
                      onClick={() => void signOut(auth)}
                      className="px-2.5 py-2 rounded-xl bg-white border border-slate-300 text-[11px] text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Disconnect
                    </button>
                  </>
                )}
              </div>
            </div>

            {cloudSyncError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold flex flex-wrap items-center justify-between gap-2">
                <span>Cloud Sync Warning: {cloudSyncError}</span>
                {isGoogleOwnerReady && (
                  <button
                    type="button"
                    disabled={cloudBusy}
                    onClick={() => void handleRestoreFromFirestore('merge', false)}
                    className="px-3 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    Retry Merge Restore
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-blue-200">
              <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-slate-700">
                <span>
                  Live Server:{' '}
                  <strong className="text-slate-900">
                    {users.length} users · {deposits.length} deposits · {withdrawals.length} withdrawals
                  </strong>
                </span>
                <span>
                  Cloud Snapshot:{' '}
                  {cloudBackupMeta?.exists
                    ? `${cloudBackupMeta.userCount} users · ${cloudBackupMeta.depositCount} deposits · ${cloudBackupMeta.withdrawalCount} withdrawals · ₹${cloudBackupMeta.totalBalance.toLocaleString()}`
                    : isGoogleOwnerReady
                    ? 'No cloud snapshot yet (click Save to Firestore)'
                    : 'Sign in with Google to view'}
                </span>
                {cloudBackupMeta?.updatedAtMs ? (
                  <span className="text-blue-700 font-semibold">
                    Last Saved: {new Date(cloudBackupMeta.updatedAtMs).toLocaleString()}
                  </span>
                ) : null}
                {legacyCounts &&
                  (legacyCounts.usersCount > 0 ||
                    legacyCounts.withdrawalsCount > 0 ||
                    legacyCounts.paymentProofsCount > 0 ||
                    legacyCounts.legacyBackupExists) && (
                    <span className="inline-flex items-center gap-2 text-amber-700 font-semibold">
                      <span>
                        Old Nexa VIP Docs Found ({legacyCounts.usersCount} users / {legacyCounts.withdrawalsCount} wd
                        {legacyCounts.legacyBackupExists ? ' + old snapshot' : ''})
                      </span>
                      <button
                        type="button"
                        disabled={cloudBusy}
                        onClick={() => void handleCleanLegacyCloudOnly()}
                        className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-sans font-bold cursor-pointer disabled:opacity-50"
                      >
                        Clean Old Nexa VIP Cloud Docs
                      </button>
                    </span>
                  )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={backupFileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadJsonFile(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleDownloadJsonBackup()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-blue-700 hover:bg-blue-50 text-[11px] font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download JSON Backup
                </button>
                <button
                  type="button"
                  onClick={() => backupFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-emerald-700 hover:bg-emerald-50 text-[11px] font-bold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Restore JSON File
                </button>
                {confirmFreshReset ? (
                  <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2 py-1">
                    <span className="text-[10px] font-bold text-red-700">Wipe ALL players &amp; start fresh?</span>
                    <button
                      type="button"
                      disabled={resettingStore}
                      onClick={() => void handleFreshResetAll()}
                      className="px-2 py-1 rounded bg-red-600 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {resettingStore ? 'Clearing...' : 'Confirm Wipe'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmFreshReset(false)}
                      className="px-2 py-1 rounded bg-white border border-slate-300 text-slate-700 text-[10px] font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmFreshReset(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-[11px] font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Start Fresh (Wipe Old Data)
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <div className="text-xs text-slate-500 font-semibold">Registered / Online</div>
              <div className="text-3xl font-mono font-bold text-slate-900 tabular-nums mt-2">
                {users.length}{' '}
                <span className="text-sm text-emerald-600 font-sans font-bold">
                  ({onlineMembersCount} online)
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Today: +{liveSummary?.registeredToday ?? 0} new
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <div className="text-xs text-slate-500 font-semibold">Live Bets / Wager Today</div>
              <div className="text-2xl font-mono font-bold text-blue-700 tabular-nums mt-2">
                ₹{(liveSummary?.wageredToday ?? 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 font-mono">
                {liveSummary?.betsToday ?? 0} bets today · {liveSummary?.totalBetsCount ?? recentGameBets.length} total
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <div className="text-xs text-slate-500 font-semibold">Referral Invites &amp; Clicks</div>
              <div className="text-3xl font-mono font-bold text-violet-700 tabular-nums mt-2">
                {liveSummary?.totalReferrals ?? recentReferrals.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Deposit clicks: {membersWithClicks.length} members
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTab('deposits')}
              className="bg-white border border-slate-200 hover:border-blue-500 rounded-2xl p-5 text-left cursor-pointer transition-colors shadow-sm"
            >
              <div className="text-xs text-slate-500 font-semibold">Pending Deposits</div>
              <div className="text-3xl font-mono font-bold text-amber-600 tabular-nums mt-2">
                {pendingDeposits.length}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setTab('withdrawals')}
              className="bg-white border border-slate-200 hover:border-emerald-500 rounded-2xl p-5 text-left cursor-pointer transition-colors shadow-sm"
            >
              <div className="text-xs text-slate-500 font-semibold">Pending Withdrawals</div>
              <div className="text-3xl font-mono font-bold text-emerald-600 tabular-nums mt-2">
                {pendingWithdrawals.length}
              </div>
            </button>
          </div>

          {/* LIVE PENDING WITHDRAWAL REQUESTS */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArrowUpFromLine className="w-4 h-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Instant Withdrawal Approval Queue ({pendingWithdrawals.length} Waiting)
                </h2>
              </div>
              <span className="text-xs text-slate-500">
                Full Bank Name, A/C No, Holder Name, IFSC, UPI &amp; USDT shown live
              </span>
            </div>

            {pendingWithdrawals.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500">
                No pending withdrawals right now. New requests appear automatically within 2 seconds.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {pendingWithdrawals.map((w) => {
                  const copySummary = [
                    `Member: ${w.userName} (${w.userMobile || w.userEmail})`,
                    `Amount: ₹${w.amount}`,
                    `Method: ${w.methodType || 'BANK CARD'}`,
                    w.bankName ? `Bank Name: ${w.bankName}` : '',
                    w.holderName ? `Account Holder: ${w.holderName}` : '',
                    `Account/Address: ${w.accountOrAddress || w.walletAddress}`,
                    w.ifscCode ? `IFSC: ${w.ifscCode}` : '',
                  ]
                    .filter(Boolean)
                    .join('\n');

                  return (
                    <div key={w.id} className="p-4 sm:p-5 space-y-3 bg-slate-50/70">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-slate-900">{w.userName}</span>
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold uppercase">
                              {w.status}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                              {w.methodType || 'BANK CARD'}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                (w.totalApprovedDeposits ?? 0) >= 100
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-red-100 text-red-700'
                              }`}
                            >
                              Dep: ₹{(w.totalApprovedDeposits ?? 0).toLocaleString()}
                            </span>
                          </div>
                          <div className="text-xs font-mono text-slate-600">
                            Phone: <span className="text-slate-900 font-semibold">{w.userMobile || w.userEmail}</span> · UID:{' '}
                            <span className="text-blue-700 font-semibold">{w.userUidNumber || '—'}</span> · Balance:{' '}
                            <span className="text-slate-900 font-semibold">₹{(w.userBalance ?? 0).toLocaleString()}</span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            Requested: {w.createdAtMs ? new Date(w.createdAtMs).toLocaleString() : 'Just now'}
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-2xl font-mono font-black text-emerald-600 tabular-nums">
                            ₹{w.amount.toLocaleString()}
                          </div>
                          <button
                            type="button"
                            onClick={() => void copyText(`wd_all_${w.id}`, copySummary)}
                            className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-slate-300 text-[11px] font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer"
                          >
                            {copiedId === `wd_all_${w.id}` ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            {copiedId === `wd_all_${w.id}` ? 'Copied All Details' : 'Copy All Payout Info'}
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-white border border-slate-200 rounded-xl p-3 text-xs">
                        <div>
                          <div className="text-[10px] uppercase text-slate-500 font-semibold">Bank Name</div>
                          <div className="font-semibold text-slate-900 mt-0.5">{w.bankName || '—'}</div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase text-slate-500 font-semibold">Account Holder Name</div>
                          <div className="font-semibold text-slate-900 mt-0.5">{w.holderName || '—'}</div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase text-slate-500 font-semibold">
                            {w.methodType === 'UPI'
                              ? 'UPI ID'
                              : w.methodType === 'USDT'
                              ? 'USDT TRC20 Address'
                              : 'Bank Account Number'}
                          </div>
                          <div className="flex items-center gap-1.5 font-mono font-bold text-blue-700 mt-0.5">
                            <span className="truncate">{w.accountOrAddress || w.walletAddress}</span>
                            <button
                              type="button"
                              onClick={() =>
                                void copyText(`ov_acc_${w.id}`, w.accountOrAddress || w.walletAddress)
                              }
                              className="text-slate-400 hover:text-blue-700 cursor-pointer shrink-0"
                            >
                              {copiedId === `ov_acc_${w.id}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase text-slate-500 font-semibold">IFSC Code</div>
                          <div className="flex items-center gap-1.5 font-mono font-bold text-slate-900 mt-0.5">
                            <span>{w.ifscCode || '—'}</span>
                            {w.ifscCode && (
                              <button
                                type="button"
                                onClick={() => void copyText(`ov_ifsc_${w.id}`, w.ifscCode || '')}
                                className="text-slate-400 hover:text-blue-700 cursor-pointer"
                              >
                                {copiedId === `ov_ifsc_${w.id}` ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2.5">
                        <button
                          type="button"
                          disabled={resolvingId === w.id}
                          onClick={() => void resolveWithdrawal(w, 'Rejected')}
                          className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          Reject &amp; Refund ₹{w.amount.toLocaleString()}
                        </button>
                        <button
                          type="button"
                          disabled={resolvingId === w.id}
                          onClick={() => void resolveWithdrawal(w, 'Approved')}
                          className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          Approve / Mark Success (₹{w.amount.toLocaleString()})
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* LIVE GAME BETS FEED (TRACK NOW) */}
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Gamepad2 className="w-4 h-4 text-blue-700" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Track Now · Live Game Bets ({recentGameBets.length})
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-emerald-700 font-semibold">
                  INSTANT LIVE
                </span>
              </div>
              <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 sticky top-0">
                      <th className="py-2.5 px-4">Player</th>
                      <th className="py-2.5 px-4">Game / Pick</th>
                      <th className="py-2.5 px-4 text-right">Stake / Payout</th>
                      <th className="py-2.5 px-4 text-right">Status &amp; Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {recentGameBets.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-500">
                          No bets placed yet. Live bets across WinGo, Aviator, Mines, and Kerala appear here instantly.
                        </td>
                      </tr>
                    ) : (
                      recentGameBets.slice(0, 100).map((b) => (
                        <tr key={b.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-slate-900">{b.userName}</div>
                            <div className="font-mono text-[10px] text-blue-700">
                              UID {b.userUidNumber} · {b.userMobile}
                            </div>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-bold text-slate-900 uppercase">{b.gameId}</div>
                            <div className="text-[10px] text-slate-500 truncate max-w-[150px]">
                              {b.selection} {b.resultSummary ? `· ${b.resultSummary}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            <div className="font-bold text-slate-900">₹{b.amount.toLocaleString()}</div>
                            <div className={b.payout > 0 ? 'text-[10px] font-bold text-emerald-600' : 'text-[10px] text-slate-400'}>
                              {b.payout > 0 ? `+₹${b.payout.toLocaleString()}` : '₹0'}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                b.status === 'Won'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : b.status === 'Pending'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {b.status}
                            </span>
                            <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                              {b.createdAtMs ? new Date(b.createdAtMs).toLocaleTimeString() : '—'}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* LIVE REFERRAL INVITES TRACKER */}
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet-700" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Track Now · Live Referral Link Signups ({recentReferrals.length})
                  </h2>
                </div>
                <span className="text-[11px] font-semibold text-violet-700">Live Tracking</span>
              </div>
              <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 sticky top-0">
                      <th className="py-2.5 px-4">Inviter (Referrer)</th>
                      <th className="py-2.5 px-4">Joined Player</th>
                      <th className="py-2.5 px-4 text-right">Reward &amp; Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {recentReferrals.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-8 text-center text-slate-500">
                          No referral signups yet. Every signup via /r/CODE appears here live.
                        </td>
                      </tr>
                    ) : (
                      recentReferrals.slice(0, 100).map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-slate-900">{r.referrerName}</div>
                            <div className="font-mono text-[10px] text-blue-700">
                              UID {r.referrerUidNumber} · Code {r.referrerCode}
                            </div>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-slate-900">{r.referredName}</div>
                            <div className="text-[10px] text-emerald-700 font-semibold">+1 Free Wheel Spin</div>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono whitespace-nowrap">
                            <div className="font-bold text-emerald-600">
                              {r.bonusEarned > 0 ? `+₹${r.bonusEarned.toLocaleString()}` : '+1 Spin'}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {r.joinedAtMs ? new Date(r.joinedAtMs).toLocaleString() : '—'}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Live Registered Members, Login &amp; Activity ({users.length} Total)
              </h2>
              <span className="text-xs text-slate-500 font-semibold">INSTANT LIVE · All {users.length} Members (365d)</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-3 px-4">Member / Status</th>
                    <th className="py-3 px-4">Phone &amp; Ref</th>
                    <th className="py-3 px-4">Last Login</th>
                    <th className="py-3 px-4">Last Logout</th>
                    <th className="py-3 px-4">Deposit Clicks</th>
                    <th className="py-3 px-4 text-right">Wagered / Balance</th>
                    <th className="py-3 px-4 text-right">Quick Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {users.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        No players registered yet. Share your Maharaj Games link to start tracking live activity.
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => (
                      <tr key={u.uid}>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2 font-semibold text-slate-900">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                u.isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                              }`}
                            />
                            <span>{u.fullName}</span>
                          </div>
                          <div className="font-mono text-blue-700 pl-4">
                            UID {u.uidNumber} · {u.isOnline ? 'Online' : 'Offline'}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700">
                          <div>{u.mobile}</div>
                          <div className="text-[10px] text-slate-500">
                            Ref: {u.referralCode}
                            {u.referredByName ? ` · By ${u.referredByName}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          {u.lastLoginAtMs ? new Date(u.lastLoginAtMs).toLocaleString() : '—'}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-500">
                          {u.lastLogoutAtMs ? new Date(u.lastLogoutAtMs).toLocaleString() : '—'}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-amber-600 tabular-nums">
                          {u.depositClicksCount || 0}
                          {u.lastDepositClickMs ? (
                            <div className="text-[10px] font-normal text-slate-400">
                              {new Date(u.lastDepositClickMs).toLocaleTimeString()}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                          <div>₹{u.balance.toLocaleString()}</div>
                          <div className="text-[10px] font-normal text-slate-500">
                            Wager: ₹{(u.totalWagered || 0).toLocaleString()}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void openMember365Detail(u.uid)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-50 border border-blue-200 text-blue-800 hover:bg-blue-100 font-semibold cursor-pointer"
                              title="View full 365-day member record"
                            >
                              <Eye className="w-3 h-3" />
                              365d
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUser(u);
                                setEditBalance(String(u.balance));
                                setEditDeltaAmount('');
                                setEditVipExp(String(u.vipExp || 0));
                              }}
                              className="px-2 py-1 rounded bg-slate-50 border border-slate-300 text-blue-700 hover:bg-blue-50 font-semibold cursor-pointer"
                            >
                              Edit ₹
                            </button>
                            {confirmDeleteUid === u.uid ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  const resp = await fetch('/api/admin/phone-user-delete', {
                                    method: 'POST',
                                    headers: {
                                      'Content-Type': 'application/json',
                                      Authorization: `Bearer ${adminToken}`,
                                    },
                                    body: JSON.stringify({ uid: u.uid }),
                                  });
                                  const d = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
                                  setConfirmDeleteUid(null);
                                  if (!resp.ok || !d.ok) {
                                    setBannerNotice({ type: 'error', text: d.error || 'Failed to delete user.' });
                                    return;
                                  }
                                  setBannerNotice({
                                    type: 'success',
                                    text: `Deleted ${u.fullName} (UID ${u.uidNumber}) permanently.`,
                                  });
                                  await loadAdminData();
                                  if (isGoogleOwnerReady) {
                                    await deleteUserRecordFromCloudBackup(u.uid);
                                    void syncToFirestoreRef.current(true, {
                                      allowShrink: true,
                                      pruneOrphans: false,
                                    });
                                  }
                                }}
                                className="px-2 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUid(u.uid)}
                                className="p-1.5 rounded bg-slate-50 border border-slate-300 text-red-600 hover:bg-red-50 cursor-pointer"
                                title="Delete user"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 365-DAY DAILY RECORDS & ANALYTICS ARCHIVE */}
      {tab === 'history365' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-blue-700" />
                  <span>365-Day Platform Archive ({archive365?.fromDateStr || '—'} to {archive365?.toDateStr || '—'})</span>
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Records every day of registrations, logins, deposits, withdrawals, game bets, wager volume, and payouts for 365 days.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExport365Csv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl royal-blue-gradient text-white text-xs font-bold cursor-pointer shadow-sm"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV ({filteredArchiveDays.length} Days)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: '365d', label: 'Full 365 Days' },
                  { id: '90d', label: 'Last 90 Days' },
                  { id: '30d', label: 'Last 30 Days' },
                  { id: '7d', label: 'Last 7 Days' },
                  { id: 'today', label: 'Today' },
                  { id: 'yesterday', label: 'Yesterday' },
                  { id: 'custom', label: 'Custom Range' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setArchiveRange(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    archiveRange === opt.id
                      ? 'royal-blue-gradient text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
              {archiveRange === 'custom' && (
                <div className="flex flex-wrap items-center gap-2 ml-1">
                  <input
                    type="date"
                    value={archiveFromDate}
                    onChange={(e) => setArchiveFromDate(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-mono text-slate-800 bg-slate-50"
                  />
                  <span className="text-xs text-slate-500">to</span>
                  <input
                    type="date"
                    value={archiveToDate}
                    onChange={(e) => setArchiveToDate(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-mono text-slate-800 bg-slate-50"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                <div className="text-[11px] font-semibold text-slate-500">Registrations</div>
                <div className="text-xl font-mono font-bold text-slate-900 mt-1 tabular-nums">
                  {filteredArchiveTotals.registrations.toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Logins: {filteredArchiveTotals.logins.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5">
                <div className="text-[11px] font-semibold text-emerald-800">Approved Deposits</div>
                <div className="text-xl font-mono font-bold text-emerald-700 mt-1 tabular-nums">
                  ₹{filteredArchiveTotals.approvedDepositsAmount.toLocaleString()}
                </div>
                <div className="text-[10px] text-emerald-700 mt-0.5">
                  {filteredArchiveTotals.approvedDepositsCount} / {filteredArchiveTotals.depositsCount} requests
                </div>
              </div>
              <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3.5">
                <div className="text-[11px] font-semibold text-amber-800">Approved Withdrawals</div>
                <div className="text-xl font-mono font-bold text-amber-700 mt-1 tabular-nums">
                  ₹{filteredArchiveTotals.approvedWithdrawalsAmount.toLocaleString()}
                </div>
                <div className="text-[10px] text-amber-700 mt-0.5">
                  {filteredArchiveTotals.approvedWithdrawalsCount} / {filteredArchiveTotals.withdrawalsCount} requests
                </div>
              </div>
              <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3.5">
                <div className="text-[11px] font-semibold text-blue-800">Wagered Volume</div>
                <div className="text-xl font-mono font-bold text-blue-700 mt-1 tabular-nums">
                  ₹{filteredArchiveTotals.wageredAmount.toLocaleString()}
                </div>
                <div className="text-[10px] text-blue-700 mt-0.5">
                  {filteredArchiveTotals.betsCount.toLocaleString()} bets · Payout ₹{filteredArchiveTotals.payoutAmount.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl bg-slate-900 text-white p-3.5">
                <div className="text-[11px] font-semibold text-slate-300">Net Cashflow</div>
                <div className="text-xl font-mono font-bold text-white mt-1 tabular-nums">
                  ₹{(filteredArchiveTotals.approvedDepositsAmount - filteredArchiveTotals.approvedWithdrawalsAmount).toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-300 mt-0.5">
                  Across {filteredArchiveDays.length} recorded days
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Daily Breakdown Table (IST · Retained 365 Days)</h3>
              <span className="text-xs font-mono text-slate-500">{filteredArchiveDays.length} days shown</span>
            </div>
            <div className="overflow-x-auto max-h-[580px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 sticky top-0">
                    <th className="py-3 px-4">Date (IST)</th>
                    <th className="py-3 px-4 text-right">New Users</th>
                    <th className="py-3 px-4 text-right">Logins</th>
                    <th className="py-3 px-4 text-right">Deposits</th>
                    <th className="py-3 px-4 text-right">Deposits INR</th>
                    <th className="py-3 px-4 text-right">Withdrawals</th>
                    <th className="py-3 px-4 text-right">Withdrawals INR</th>
                    <th className="py-3 px-4 text-right">Bets</th>
                    <th className="py-3 px-4 text-right">Wagered INR</th>
                    <th className="py-3 px-4 text-right">Payout INR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredArchiveDays.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-10 text-center text-slate-500">
                        No activity recorded in this date window yet.
                      </td>
                    </tr>
                  ) : (
                    filteredArchiveDays.map((r) => (
                      <tr key={r.dateStr} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">{r.dateStr}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-blue-700 tabular-nums">{r.registrations}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-slate-700 tabular-nums">{r.logins}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-slate-600 tabular-nums">
                          {r.approvedDepositsCount}/{r.depositsCount}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700 tabular-nums">
                          ₹{r.approvedDepositsAmount.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-slate-600 tabular-nums">
                          {r.approvedWithdrawalsCount}/{r.withdrawalsCount}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-amber-700 tabular-nums">
                          ₹{r.approvedWithdrawalsAmount.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-slate-700 tabular-nums">{r.betsCount}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          ₹{r.wageredAmount.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-slate-600 tabular-nums">
                          ₹{r.payoutAmount.toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* ALL MEMBERS 365-DAY COMPLETE RECORDS */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-700" />
                  <span>All Members · 365-Day Complete Records ({filteredMember365Records.length})</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Every member stays listed here for 365 days with full deposits, withdrawals, UTRs, bets, logins, referrals, and bank details.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={member365Search}
                    onChange={(e) => setMember365Search(e.target.value)}
                    placeholder="Filter UID, phone, name..."
                    className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleExportMembers365Csv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Members CSV (365d)
                </button>
              </div>
            </div>
            <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 sticky top-0">
                    <th className="py-3 px-4">Member / UID</th>
                    <th className="py-3 px-4">Joined &amp; Last Seen</th>
                    <th className="py-3 px-4 text-right">Logins</th>
                    <th className="py-3 px-4 text-right">Deposits (365d)</th>
                    <th className="py-3 px-4 text-right">Withdrawals (365d)</th>
                    <th className="py-3 px-4 text-right">Bets / Wager / P&amp;L</th>
                    <th className="py-3 px-4 text-right">Balance</th>
                    <th className="py-3 px-4">Bank / UTRs / Refs</th>
                    <th className="py-3 px-4 text-right">Full History</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredMember365Records.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-500">
                        No members match this search yet.
                      </td>
                    </tr>
                  ) : (
                    filteredMember365Records.map((m) => (
                      <tr key={m.uid} className="hover:bg-slate-50">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 font-bold text-slate-900">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                m.isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                              }`}
                            />
                            {m.fullName}
                          </div>
                          <div className="font-mono text-[11px] text-blue-700">
                            UID {m.uidNumber} · {m.mobile}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            VIP{m.vipLevel} · Ref {m.referralCode}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[10px] text-slate-600 whitespace-nowrap space-y-0.5">
                          <div>Reg: {m.createdAtMs ? new Date(m.createdAtMs).toLocaleDateString() : '—'}</div>
                          <div className="text-emerald-700">
                            In: {m.lastLoginAtMs ? new Date(m.lastLoginAtMs).toLocaleString() : '—'}
                          </div>
                          <div className="text-slate-400">
                            Out: {m.lastLogoutAtMs ? new Date(m.lastLogoutAtMs).toLocaleString() : '—'}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-800 tabular-nums">
                          {m.logins365}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="font-bold text-emerald-700">
                            ₹{m.approvedDepositsAmount365.toLocaleString()}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {m.approvedDepositsCount365}/{m.depositsCount365} ok · {m.depositClicksCount} clicks
                          </div>
                          {m.pendingDepositsAmount365 > 0 && (
                            <div className="text-[10px] text-amber-700">
                              Pending: ₹{m.pendingDepositsAmount365.toLocaleString()}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="font-bold text-amber-700">
                            ₹{m.approvedWithdrawalsAmount365.toLocaleString()}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {m.approvedWithdrawalsCount365}/{m.withdrawalsCount365} ok
                          </div>
                          {m.pendingWithdrawalsAmount365 > 0 && (
                            <div className="text-[10px] text-rose-700">
                              Pending: ₹{m.pendingWithdrawalsAmount365.toLocaleString()}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="font-bold text-slate-900">
                            ₹{m.wageredAmount365.toLocaleString()}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {m.betsCount365} bets · Out ₹{m.payoutAmount365.toLocaleString()}
                          </div>
                          <div
                            className={`text-[10px] font-bold ${
                              m.netProfitLoss365 >= 0 ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            P/L: {m.netProfitLoss365 >= 0 ? '+' : ''}₹{m.netProfitLoss365.toLocaleString()}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
                          ₹{m.balance.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-[10px] text-slate-600 max-w-[200px]">
                          <div>
                            Refs: <strong className="text-slate-900">{m.referralsCount365}</strong> · UTRs:{' '}
                            <strong className="text-slate-900">{m.utrsCount365}</strong> · Bank:{' '}
                            <strong className="text-slate-900">{m.beneficiariesCount}</strong>
                          </div>
                          {m.beneficiariesSummary ? (
                            <div className="font-mono text-[10px] text-blue-800 truncate" title={m.beneficiariesSummary}>
                              {m.beneficiariesSummary}
                            </div>
                          ) : (
                            <div className="text-slate-400">No bank/UPI bound</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => void openMember365Detail(m.uid)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg royal-blue-gradient text-white text-[11px] font-bold cursor-pointer shadow-sm"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            365d Details
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MEMBERS MANAGEMENT */}
      {tab === 'members' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search UID, phone, MEMBER..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-3 px-4">Registration &amp; Invite Link</th>
                  <th className="py-3 px-4">Reg / Login / Logout</th>
                  <th className="py-3 px-4">Locked Bank / UPI / USDT &amp; UTRs</th>
                  <th className="py-3 px-4">Deposits, VIP &amp; OTP</th>
                  <th className="py-3 px-4">Invites / Wager</th>
                  <th className="py-3 px-4 text-right">Balance</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredUsers.map((u) => {
                  const inviteLink = buildReferralUrl(
                    u.referralCode,
                    u.uidNumber,
                    paymentConfig.customDomainUrl
                  );
                  const boundList = u.beneficiaries || [];
                  const utrList = u.submittedUtrs || [];
                  return (
                    <tr key={u.uid}>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              u.isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          />
                          <span>{u.fullName}</span>
                        </div>
                        <div className="font-mono text-blue-700 font-semibold">
                          UID {u.uidNumber} · {u.mobile}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {u.country} · Ref {u.referralCode}
                          {u.referredByName
                            ? ` · Invited by ${u.referredByName}`
                            : u.referredBy
                            ? ` · Invited by ${u.referredBy}`
                            : ''}
                        </div>
                        <button
                          type="button"
                          onClick={() => void copyText(`inv_${u.uid}`, inviteLink)}
                          className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-50 border border-slate-300 text-[10px] font-mono text-blue-700 hover:bg-blue-50 cursor-pointer"
                        >
                          {copiedId === `inv_${u.uid}` ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          {copiedId === `inv_${u.uid}` ? 'Copied Invite URL' : 'Copy Invite Link'}
                        </button>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600 space-y-0.5">
                        <div>Reg: {u.createdAtMs ? new Date(u.createdAtMs).toLocaleString() : '—'}</div>
                        <div className="text-emerald-700">
                          In: {u.lastLoginAtMs ? new Date(u.lastLoginAtMs).toLocaleString() : '—'}
                        </div>
                        <div className="text-slate-500">
                          Out: {u.lastLogoutAtMs ? new Date(u.lastLogoutAtMs).toLocaleString() : '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] space-y-1.5 max-w-[280px]">
                        {boundList.length === 0 ? (
                          <div className="text-slate-400">No accounts bound</div>
                        ) : (
                          boundList.map((b) => (
                            <div key={b.id} className="bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-slate-900 space-y-0.5">
                              <div className="text-emerald-700 font-bold text-[10px]">
                                {b.type}
                                {b.bankName ? ` · ${b.bankName}` : ''}
                              </div>
                              {b.holderName && (
                                <div className="text-[10px] text-slate-600">Holder: {b.holderName}</div>
                              )}
                              <div className="text-[11px] break-all font-bold text-blue-800">{b.accountOrAddress}</div>
                              {b.ifscCode && (
                                <div className="text-[10px] text-slate-700">IFSC: {b.ifscCode}</div>
                              )}
                            </div>
                          ))
                        )}
                        {utrList.length > 0 && (
                          <div className="text-[10px] text-amber-700 truncate" title={utrList.join(', ')}>
                            UTRs: {utrList.slice(0, 3).join(', ')}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-blue-700">
                        <div>
                          VIP{u.vipLevel || 0} ({u.vipExp || 0} EXP)
                        </div>
                        <div className="text-[11px] text-emerald-700 font-semibold">
                          Approved Dep: ₹{(u.totalApprovedDeposits || 0).toLocaleString()} ({u.depositClicksCount || 0} clicks)
                        </div>
                        {u.pendingResetOtp && (
                          <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-bold">
                            Reset OTP: {u.pendingResetOtp.code}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-900">
                        {u.referralCount || 0} inv · {u.inviteSpins || 0} spins
                        {(u.wagerRequired || 0) > (u.totalWagered || 0) && (
                          <div className="text-[10px] text-amber-700">
                            Wager rem: ₹{((u.wagerRequired || 0) - (u.totalWagered || 0)).toFixed(0)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                        ₹{u.balance.toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        <span className={u.banned ? 'text-red-600 font-semibold' : u.isOnline ? 'text-emerald-600 font-semibold' : 'text-slate-600'}>
                          {u.banned ? 'Banned' : u.isOnline ? 'Online' : 'Offline'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openMember365Detail(u.uid)}
                            className="p-1.5 rounded bg-blue-50 border border-blue-200 text-blue-800 hover:bg-blue-100 cursor-pointer"
                            title="View full 365-day record"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUser(u);
                              setEditBalance(String(u.balance));
                              setEditDeltaAmount('');
                              setEditVipExp(String(u.vipExp || 0));
                            }}
                            className="p-1.5 rounded bg-slate-50 border border-slate-300 text-blue-700 hover:bg-blue-50 cursor-pointer"
                            title="Edit balance / VIP EXP"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const resp = await fetch('/api/admin/phone-user-update', {
                                method: 'POST',
                                headers: {
                                  'Content-Type': 'application/json',
                                  Authorization: `Bearer ${adminToken}`,
                                },
                                body: JSON.stringify({ uid: u.uid, updates: { banned: !u.banned } }),
                              });
                              const d = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
                              if (!resp.ok || !d.ok) {
                                setBannerNotice({ type: 'error', text: d.error || 'Failed to update status.' });
                                return;
                              }
                              await loadAdminData();
                              if (isGoogleOwnerReady) {
                                void syncToFirestoreRef.current(true);
                              }
                            }}
                            className="p-1.5 rounded bg-slate-50 border border-slate-300 text-amber-600 hover:bg-amber-50 cursor-pointer"
                            title="Ban / Unban"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteUid === u.uid ? (
                            <button
                              type="button"
                              onClick={async () => {
                                const resp = await fetch('/api/admin/phone-user-delete', {
                                  method: 'POST',
                                  headers: {
                                    'Content-Type': 'application/json',
                                    Authorization: `Bearer ${adminToken}`,
                                  },
                                  body: JSON.stringify({ uid: u.uid }),
                                });
                                const d = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
                                setConfirmDeleteUid(null);
                                if (!resp.ok || !d.ok) {
                                  setBannerNotice({ type: 'error', text: d.error || 'Failed to delete user.' });
                                  return;
                                }
                                setBannerNotice({
                                  type: 'success',
                                  text: `Deleted ${u.fullName} (UID ${u.uidNumber}) permanently.`,
                                });
                                await loadAdminData();
                                if (isGoogleOwnerReady) {
                                  await deleteUserRecordFromCloudBackup(u.uid);
                                  void syncToFirestoreRef.current(true, {
                                    allowShrink: true,
                                    pruneOrphans: false,
                                  });
                                }
                              }}
                              className="px-2 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUid(u.uid)}
                              className="p-1.5 rounded bg-slate-50 border border-slate-300 text-red-600 hover:bg-red-50 cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LOGIN / LOGOUT / REGISTRATION AUTH LOGS */}
      {tab === 'auth' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Real-Time Login, Registration &amp; Logout Event History (365-Day Retention)
              </h2>
              <p className="text-[11px] text-slate-500">
                Tracks every account registration, password sign-in, auto remember-login, and manual sign-out.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
              {(['all', 'register', 'login', 'remember-login', 'logout'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setAuthFilter(f)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize cursor-pointer ${
                    authFilter === f ? 'royal-blue-gradient text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto max-h-[580px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Event</th>
                  <th className="py-3 px-4">Member / UID</th>
                  <th className="py-3 px-4">Mobile</th>
                  <th className="py-3 px-4">Session</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredAuthLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      No login or logout events recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredAuthLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {new Date(log.timestampMs).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            log.event === 'register'
                              ? 'bg-blue-100 text-blue-800'
                              : log.event === 'login'
                              ? 'bg-emerald-100 text-emerald-800'
                              : log.event === 'remember-login'
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {log.event}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">
                        {log.fullName} <span className="font-mono text-blue-700">(UID {log.uidNumber})</span>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700">{log.phoneNumber}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-500">
                        {log.ipHash ? `Session ${log.ipHash.slice(0, 8)}` : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DEPOSIT APPROVAL QUEUE */}
      {tab === 'deposits' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Deposit Approval Queue (UPI &amp; Crypto)</h2>
            <span className="text-xs text-slate-500">Balance credits ONLY after Admin clicks Approve</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">UTR / TxHash</th>
                  <th className="py-3 px-4 text-right">Amount (+Bonus)</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {deposits.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No deposits submitted yet.
                    </td>
                  </tr>
                ) : (
                  deposits.map((dep) => (
                    <tr key={dep.id}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{dep.userName || 'Member'}</div>
                        <div className="font-mono text-slate-500">
                          UID {dep.userUidNumber} · {dep.userMobile}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{dep.method}</div>
                        <div className="text-slate-500">{dep.channel}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-blue-700">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="max-w-[160px] truncate">{dep.referenceId}</span>
                          <button
                            type="button"
                            onClick={() => void copyText(dep.id, dep.referenceId)}
                            className="text-slate-400 hover:text-blue-700 cursor-pointer"
                          >
                            {copiedId === dep.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                        <div>₹{dep.amount.toLocaleString()} → ₹{dep.totalCredited.toLocaleString()}</div>
                        {dep.bonusClaimRequested && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-sans">
                            First Deposit Welcome Bonus
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold">
                        <span
                          className={
                            dep.status === 'Completed'
                              ? 'text-emerald-600'
                              : dep.status === 'Pending'
                              ? 'text-amber-600'
                              : dep.status === 'Cancelled'
                              ? 'text-slate-500'
                              : 'text-red-600'
                          }
                        >
                          {dep.status}
                        </span>
                        {dep.autoVerified && (
                          <span className="block text-[10px] text-emerald-700 font-normal mt-0.5">
                            Razorpay Auto-Credited
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {dep.status === 'Pending' ? (
                          <div className="inline-flex gap-2">
                            <button
                              type="button"
                              onClick={() => void resolveDeposit(dep, 'Approved')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                            >
                              Success (Credit ₹{dep.totalCredited})
                            </button>
                            <button
                              type="button"
                              onClick={() => void resolveDeposit(dep, 'Rejected')}
                              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-500">{dep.adminNote || 'Resolved'}</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* WITHDRAWALS QUEUE (COMPLETE PAYOUT DETAILS) */}
      {tab === 'withdrawals' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Withdrawal Requests Queue ({withdrawals.length})</h2>
              <p className="text-[11px] text-slate-500">
                Shows full Member UID, Mobile, Approved Deposit Total, Bank Name, Holder Name, Account No, IFSC Code, UPI ID &amp; USDT Address
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-amber-600">
              Pending: {pendingWithdrawals.length}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-3 px-4">Member &amp; Time</th>
                  <th className="py-3 px-4">Full Payout Details (Bank / A/C / IFSC / UPI / USDT)</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {withdrawals.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      No withdrawal requests yet. New requests appear here automatically within 2 seconds.
                    </td>
                  </tr>
                ) : (
                  withdrawals.map((w) => {
                    const copySummary = [
                      `Member: ${w.userName} (${w.userMobile || w.userEmail})`,
                      `Amount: ₹${w.amount}`,
                      `Method: ${w.methodType || 'BANK CARD'}`,
                      w.bankName ? `Bank Name: ${w.bankName}` : '',
                      w.holderName ? `Holder Name: ${w.holderName}` : '',
                      `Account/Address: ${w.accountOrAddress || w.walletAddress}`,
                      w.ifscCode ? `IFSC: ${w.ifscCode}` : '',
                    ]
                      .filter(Boolean)
                      .join('\n');

                    return (
                      <tr key={w.id} className="align-top">
                        <td className="py-3 px-4 space-y-0.5">
                          <div className="font-semibold text-slate-900">{w.userName}</div>
                          <div className="font-mono text-blue-700 font-semibold">
                            UID {w.userUidNumber || '—'} · {w.userMobile || w.userEmail}
                          </div>
                          <div className="text-[10px] font-mono text-slate-600">
                            Bal: ₹{(w.userBalance ?? 0).toLocaleString()} ·{' '}
                            <span className={(w.totalApprovedDeposits ?? 0) >= 100 ? 'text-emerald-700 font-bold' : 'text-red-600 font-bold'}>
                              Dep: ₹{(w.totalApprovedDeposits ?? 0).toLocaleString()}
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {w.createdAtMs ? new Date(w.createdAtMs).toLocaleString() : '—'}
                          </div>
                        </td>
                        <td className="py-3 px-4 min-w-[270px]">
                          <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1 text-[11px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[10px]">
                                {w.methodType || 'BANK CARD'}
                              </span>
                              <button
                                type="button"
                                onClick={() => void copyText(`wd_row_${w.id}`, copySummary)}
                                className="inline-flex items-center gap-1 text-[10px] text-blue-700 hover:underline cursor-pointer font-semibold"
                              >
                                {copiedId === `wd_row_${w.id}` ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                {copiedId === `wd_row_${w.id}` ? 'Copied!' : 'Copy All'}
                              </button>
                            </div>
                            {w.bankName && (
                              <div>
                                <span className="text-slate-500">Bank Name:</span>{' '}
                                <span className="text-slate-900 font-semibold">{w.bankName}</span>
                              </div>
                            )}
                            {w.holderName && (
                              <div>
                                <span className="text-slate-500">Account Holder:</span>{' '}
                                <span className="text-slate-900 font-semibold">{w.holderName}</span>
                              </div>
                            )}
                            <div className="flex items-center gap-1.5 font-mono">
                              <span className="text-slate-500">
                                {w.methodType === 'UPI'
                                  ? 'UPI ID:'
                                  : w.methodType === 'USDT'
                                  ? 'USDT:'
                                  : 'A/C No:'}
                              </span>{' '}
                              <span className="text-blue-800 font-bold break-all">
                                {w.accountOrAddress || w.walletAddress}
                              </span>
                            </div>
                            {w.ifscCode && (
                              <div className="font-mono">
                                <span className="text-slate-500">IFSC Code:</span>{' '}
                                <span className="text-slate-900 font-bold">{w.ifscCode}</span>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          ₹{w.amount.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-semibold whitespace-nowrap">
                          <span
                            className={
                              w.status === 'Approved'
                                ? 'text-emerald-600'
                                : w.status === 'Processing'
                                ? 'text-blue-600'
                                : w.status === 'Pending'
                                ? 'text-amber-600'
                                : 'text-red-600'
                            }
                          >
                            {w.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {w.status === 'Pending' || w.status === 'Processing' ? (
                            <div className="inline-flex gap-2">
                              <button
                                type="button"
                                disabled={resolvingId === w.id}
                                onClick={() => void resolveWithdrawal(w, 'Approved')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold disabled:opacity-50 cursor-pointer"
                              >
                                Success
                              </button>
                              <button
                                type="button"
                                disabled={resolvingId === w.id}
                                onClick={() => void resolveWithdrawal(w, 'Rejected')}
                                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold disabled:opacity-50 cursor-pointer"
                              >
                                Reject &amp; Refund
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-500">{w.adminNote || 'Resolved'}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* GIFT CODES MANAGER */}
      {tab === 'gifts' && (
        <div className="space-y-4">
          {vipGiftCodes.length > 0 && (
            <div className="bg-gradient-to-br from-blue-50 via-white to-amber-50 border border-blue-200 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    VIP ₹500 Deposit Gift Codes ({vipGiftCodes.length} Codes · ₹100 Each · 15 Members Max)
                  </h2>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Only members with at least <strong>₹500</strong> in approved deposits can redeem each code (1 claim per member, up to 15 members per code).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      'vip_dep500_all',
                      vipGiftCodes
                        .map(
                          (g) =>
                            `${g.code} — ₹${g.amount} (Min ₹${g.minDepositRequired || 0} Deposit · ${getGiftUsedCount(g)}/${getGiftMax(g)} Claimed)`
                        )
                        .join('\n')
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg royal-blue-gradient text-white text-xs font-bold cursor-pointer shadow-xs"
                >
                  {copiedId === 'vip_dep500_all' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedId === 'vip_dep500_all' ? 'Copied All 3!' : 'Copy All 3 VIP Codes'}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {vipGiftCodes.map((g) => {
                  const used = getGiftUsedCount(g);
                  const max = getGiftMax(g);
                  const left = Math.max(0, max - used);
                  const pct = Math.min(100, Math.round((used / max) * 100));
                  const claimsList = Array.isArray(g.claims) ? g.claims : [];
                  return (
                    <div
                      key={g.code}
                      className="bg-white border border-blue-200 rounded-xl p-4 space-y-2.5 shadow-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-base font-extrabold text-slate-900 tracking-wide">
                          {g.code}
                        </span>
                        <span className="font-mono text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                          ₹{g.amount}
                        </span>
                      </div>
                      <div className="text-[11px] font-semibold text-blue-700">
                        Min Deposit: ₹{g.minDepositRequired || 0} · Max {max} Members
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <span className={left === 0 ? 'text-red-600 font-bold' : 'text-amber-700 font-bold'}>
                            {used} / {max} claimed
                          </span>
                          <span className="text-slate-500">
                            {left === 0 ? 'Limit Reached' : `${left} left`}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              left === 0 ? 'bg-red-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                      {claimsList.length > 0 && (
                        <div className="max-h-20 overflow-y-auto border-t border-slate-100 pt-1.5 space-y-0.5">
                          {claimsList.map((cl) => (
                            <div
                              key={`${g.code}_${cl.uid}`}
                              className="text-[10px] font-mono text-slate-500 truncate"
                            >
                              UID {cl.uidNumber || cl.uid} {cl.mobile ? `· ${cl.mobile}` : ''}
                            </div>
                          ))}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => void copyText(`vip_${g.code}`, g.code)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-blue-700 hover:bg-blue-50 text-xs font-bold cursor-pointer"
                      >
                        {copiedId === `vip_${g.code}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedId === `vip_${g.code}` ? 'Copied!' : 'Copy Code'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  All Gift Codes ({availableGifts.length} Available / {giftCodes.length} Total)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Share any available code on official channel {paymentConfig.officialChannelId || '@maharajoffical'} for members to redeem under Account → Gifts.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
                  {(['available', 'claimed', 'all'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setGiftFilter(f)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize cursor-pointer ${
                        giftFilter === f ? 'royal-blue-gradient text-white' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      'all_avail_gifts',
                      availableGifts.map((g) => `${g.code} (₹${g.amount})`).join('\n')
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg royal-blue-gradient text-white text-xs font-bold cursor-pointer"
                >
                  {copiedId === 'all_avail_gifts' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedId === 'all_avail_gifts' ? 'Copied All!' : 'Copy Available'}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Gift Code</th>
                    <th className="py-3 px-4">Rule</th>
                    <th className="py-3 px-4 text-right">Reward</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredGiftCodes.map((g, idx) => {
                    const used = getGiftUsedCount(g);
                    const max = getGiftMax(g);
                    const exhausted = used >= max;
                    return (
                      <tr key={g.code}>
                        <td className="py-2.5 px-4 font-mono text-slate-500">{idx + 1}</td>
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{g.code}</td>
                        <td className="py-2.5 px-4 text-[11px] text-slate-600">
                          {(g.minDepositRequired || 0) > 0
                            ? `Min ₹${g.minDepositRequired} Dep · ${max} members`
                            : 'Single use'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-600">
                          ₹{g.amount}
                        </td>
                        <td className="py-2.5 px-4">
                          {max > 1 ? (
                            <span
                              className={
                                exhausted
                                  ? 'text-slate-500 font-semibold'
                                  : 'text-emerald-700 font-semibold'
                              }
                            >
                              {used}/{max} claimed{exhausted ? ' (Full)' : ` (${max - used} left)`}
                            </span>
                          ) : g.claimedByUid ? (
                            <span className="text-slate-500">
                              Claimed ({g.claimedByMobile || g.claimedByUid})
                            </span>
                          ) : (
                            <span className="text-amber-600 font-semibold">Available</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => void copyText(g.code, g.code)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-50 border border-slate-300 text-blue-700 hover:bg-blue-50 cursor-pointer"
                          >
                            {copiedId === g.code ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            {copiedId === g.code ? 'Copied' : 'Copy'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* OWNER-ONLY WINGO 1 MIN PREDICTION TRACKER */}
      {tab === 'wingo' && adminToken && <WinGoTrackerTab adminToken={adminToken} />}

      {tab === 'support' && adminToken && <SupportInboxTab adminToken={adminToken} />}

      {/* DOMAIN, TELEGRAM CHANNELS, RAZORPAY, UPI & USDT RECEIVER SETTINGS + PASSWORD */}
      {tab === 'receivers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Custom Domain & Razorpay Auto-Credit Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 lg:col-span-2 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-blue-700" />
                <h2 className="text-sm font-bold text-slate-900">
                  Custom Free Domain &amp; Razorpay Auto-Deposit Connection
                </h2>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  paymentConfig.razorpayEnabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {paymentConfig.razorpayEnabled ? 'Auto-Credit Connected' : 'Enter Razorpay Keys Below'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-[11px] font-bold text-blue-700 uppercase">
                  1. Copy This URL into Razorpay Webhooks
                </div>
                <div className="flex items-center justify-between gap-2 text-xs font-mono text-emerald-700 font-semibold">
                  <span className="truncate">{razorpayWebhookUrl}</span>
                  <button
                    type="button"
                    onClick={() => void copyText('wh_card', razorpayWebhookUrl)}
                    className="px-2.5 py-1 rounded bg-white border border-slate-300 text-slate-800 shrink-0 cursor-pointer"
                  >
                    {copiedId === 'wh_card' ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  In Razorpay Dashboard → Settings → Webhooks → Add New Webhook, paste this exact URL and enable events{' '}
                  <strong className="text-slate-900">payment.captured</strong>, <strong className="text-slate-900">order.paid</strong>, and{' '}
                  <strong className="text-slate-900">payment_link.paid</strong>.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="text-[11px] font-bold text-blue-700 uppercase">
                  2. Short Link &amp; Free Custom Domain (No ai.studio)
                </div>
                <input
                  type="url"
                  value={paymentConfig.customDomainUrl || ''}
                  onChange={(e) => setPaymentConfig({ ...paymentConfig, customDomainUrl: e.target.value })}
                  placeholder="https://maharajgames.workers.dev or https://maharaj.in"
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-mono text-slate-900"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={shortAliasInput}
                    onChange={(e) => setShortAliasInput(e.target.value)}
                    placeholder="Optional short alias (e.g. maharajplay)"
                    className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-mono text-slate-900"
                  />
                  <select
                    value={shortProvider}
                    onChange={(e) => setShortProvider(e.target.value === 'isgd' ? 'isgd' : 'tinyurl')}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800"
                  >
                    <option value="tinyurl">TinyURL (Recommended)</option>
                    <option value="isgd">is.gd (Backup)</option>
                  </select>
                  <button
                    type="button"
                    disabled={shorteningLinks}
                    onClick={() => void handleGenerateShortLinks()}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    {shorteningLinks ? 'Generating...' : 'Create Short Links'}
                  </button>
                </div>

                {(paymentConfig.shortGameUrl || paymentConfig.shortDashboardUrl) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {paymentConfig.shortGameUrl && (
                      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-mono text-emerald-800">
                        <span className="truncate">{paymentConfig.shortGameUrl}</span>
                        <button
                          type="button"
                          onClick={() => void copyText('short_game_card', paymentConfig.shortGameUrl!)}
                          className="shrink-0 text-emerald-700 font-sans font-bold cursor-pointer"
                        >
                          {copiedId === 'short_game_card' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                    {paymentConfig.shortDashboardUrl && (
                      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-xs font-mono text-[#1D4ED8]">
                        <span className="truncate">{paymentConfig.shortDashboardUrl}</span>
                        <button
                          type="button"
                          onClick={() => void copyText('short_dash_card', paymentConfig.shortDashboardUrl!)}
                          className="shrink-0 text-blue-700 font-sans font-bold cursor-pointer"
                        >
                          {copiedId === 'short_dash_card' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="p-2.5 rounded-lg bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-600 leading-snug flex-1 min-w-[200px]">
                    Want a free custom subdomain (<span className="font-mono text-slate-900">*.workers.dev</span>) without <span className="font-mono">ai.studio</span>? Paste this free Cloudflare Worker proxy script and enter your new URL above.
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText('cf_worker', buildCloudflareWorkerProxyCode(activeDomainOrigin))}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer shrink-0 inline-flex items-center gap-1"
                  >
                    {copiedId === 'cf_worker' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    {copiedId === 'cf_worker' ? 'Copied Worker Code!' : 'Copy Free Domain Worker'}
                  </button>
                </div>

                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Leave Custom Domain blank to use the live URL (<span className="font-mono text-slate-900 font-semibold">{gamePublicUrl}</span>). All invite links use <span className="font-mono text-blue-700 font-semibold">/r/CODE</span> and Owner Dashboard uses <span className="font-mono text-blue-700 font-semibold">/maharaj-dashboard</span>.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  Razorpay Key ID (Live or Test)
                </label>
                <input
                  type="text"
                  value={paymentConfig.razorpayKeyId || ''}
                  onChange={(e) => setPaymentConfig({ ...paymentConfig, razorpayKeyId: e.target.value })}
                  placeholder="rzp_live_xxxxxxxxxxxx"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  Razorpay Key Secret{' '}
                  {paymentConfig.hasRazorpaySecret && (
                    <span className="text-emerald-600 font-semibold">(Saved)</span>
                  )}
                </label>
                <input
                  type="password"
                  value={rzpKeySecretInput}
                  onChange={(e) => setRzpKeySecretInput(e.target.value)}
                  placeholder={paymentConfig.hasRazorpaySecret ? 'Leave blank to keep existing' : 'Enter Key Secret'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  Razorpay Webhook Secret{' '}
                  {paymentConfig.hasRazorpayWebhookSecret && (
                    <span className="text-emerald-600 font-semibold">(Saved)</span>
                  )}
                </label>
                <input
                  type="password"
                  value={rzpWebhookSecretInput}
                  onChange={(e) => setRzpWebhookSecretInput(e.target.value)}
                  placeholder={paymentConfig.hasRazorpayWebhookSecret ? 'Leave blank to keep existing' : 'Enter Webhook Secret'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-slate-900"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                const payload: Record<string, unknown> = {
                  ...paymentConfig,
                };
                if (rzpKeySecretInput.trim()) payload.razorpayKeySecret = rzpKeySecretInput.trim();
                if (rzpWebhookSecretInput.trim()) payload.razorpayWebhookSecret = rzpWebhookSecretInput.trim();
                const resp = await fetch('/api/admin/payment-config', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${adminToken}`,
                  },
                  body: JSON.stringify(payload),
                });
                const d = (await resp.json()) as {
                  ok?: boolean;
                  error?: string;
                  paymentConfig?: PlatformPaymentConfig;
                };
                if (!resp.ok || !d.ok) {
                  setBannerNotice({ type: 'error', text: d.error || 'Failed to save domain & Razorpay settings.' });
                  return;
                }
                if (d.paymentConfig) setPaymentConfig(d.paymentConfig);
                setRzpKeySecretInput('');
                setRzpWebhookSecretInput('');
                setBannerNotice({
                  type: 'success',
                  text: 'Domain & Razorpay auto-deposit configuration saved live.',
                });
                await onReloadPublicData();
              }}
              className="px-6 py-3 rounded-xl royal-blue-gradient text-white font-bold text-xs cursor-pointer shadow"
            >
              Save Domain &amp; Razorpay Settings
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-sm">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-700" />
              <h2 className="text-sm font-bold text-slate-900">Receivers, Official Channel &amp; Customer Support</h2>
            </div>

            <div>
              <label className="block text-xs text-slate-600 mb-1">UPI Receiver ID</label>
              <input
                type="text"
                value={paymentConfig.upiId}
                onChange={(e) => setPaymentConfig({ ...paymentConfig, upiId: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-600 mb-1">UPI Display Name</label>
              <input
                type="text"
                value={paymentConfig.upiMerchantName}
                onChange={(e) => setPaymentConfig({ ...paymentConfig, upiMerchantName: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-600 mb-1">USDT TRC20 Wallet Address</label>
              <input
                type="text"
                value={paymentConfig.usdtTrc20Address}
                onChange={(e) => setPaymentConfig({ ...paymentConfig, usdtTrc20Address: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">USDT Rate (INR)</label>
                <input
                  type="number"
                  step="0.5"
                  value={paymentConfig.usdtRateInr}
                  onChange={(e) => setPaymentConfig({ ...paymentConfig, usdtRateInr: Number(e.target.value) || 86 })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Support Telegram ID</label>
                <input
                  type="text"
                  value={paymentConfig.supportId || '@maharajgamessupport'}
                  onChange={(e) => setPaymentConfig({ ...paymentConfig, supportId: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Telegram Support URL</label>
                <input
                  type="text"
                  value={paymentConfig.supportChannelUrl}
                  onChange={(e) => setPaymentConfig({ ...paymentConfig, supportChannelUrl: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">Official Gift Channel ID</label>
                <input
                  type="text"
                  value={paymentConfig.officialChannelId || '@maharajoffical'}
                  onChange={(e) => setPaymentConfig({ ...paymentConfig, officialChannelId: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Official Channel URL</label>
                <input
                  type="text"
                  value={paymentConfig.officialChannelUrl || 'https://t.me/maharajoffical'}
                  onChange={(e) => setPaymentConfig({ ...paymentConfig, officialChannelUrl: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                const resp = await fetch('/api/admin/payment-config', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${adminToken}`,
                  },
                  body: JSON.stringify(paymentConfig),
                });
                if (resp.ok) {
                  setBannerNotice({ type: 'success', text: 'Receivers, Support & Official Channel updated live.' });
                  await onReloadPublicData();
                }
              }}
              className="w-full py-3 rounded-xl royal-blue-gradient text-white font-bold text-xs cursor-pointer shadow"
            >
              Save Receiver &amp; Channel Settings
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-sm">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-700" />
              <h2 className="text-sm font-bold text-slate-900">Change Admin Passcode</h2>
            </div>
            {authStatus.envControlled ? (
              <p className="text-xs text-slate-600 leading-relaxed">
                Admin passcode is managed via <span className="font-mono">ADMIN_PASSCODE</span> in AI Studio Secrets.
              </p>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const resp = await fetch('/api/admin/change-password', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${adminToken}`,
                    },
                    body: JSON.stringify({
                      currentPasscode: curAdminPwd,
                      newPasscode: newAdminPwd,
                    }),
                  });
                  const d = (await resp.json()) as { ok?: boolean; error?: string };
                  if (!resp.ok || !d.ok) {
                    setBannerNotice({ type: 'error', text: d.error || 'Unable to change passcode.' });
                    return;
                  }
                  setCurAdminPwd('');
                  setNewAdminPwd('');
                  setBannerNotice({ type: 'success', text: 'Admin passcode updated.' });
                }}
                className="space-y-4"
              >
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Current Passcode</label>
                  <input
                    type="password"
                    required
                    value={curAdminPwd}
                    onChange={(e) => setCurAdminPwd(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">New Passcode</label>
                  <input
                    type="password"
                    required
                    value={newAdminPwd}
                    onChange={(e) => setNewAdminPwd(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl royal-blue-gradient text-white font-bold text-xs cursor-pointer shadow"
                >
                  Update Passcode
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* EDIT USER MODAL */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900">
                  Edit {editingUser.fullName} (UID {editingUser.uidNumber})
                </h3>
                <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                  Current Wallet: ₹{editingUser.balance.toLocaleString()}
                </p>
              </div>
              <button type="button" onClick={() => setEditingUser(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-500 hover:text-slate-900" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quick Add / Deduct (Uses Live Server Balance)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={editDeltaAmount}
                    onChange={(e) => setEditDeltaAmount(e.target.value)}
                    placeholder="Enter amount (e.g. 500)"
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono font-semibold text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={editSaving}
                    onClick={async () => {
                      const d = Number(editDeltaAmount);
                      if (!Number.isFinite(d) || d <= 0) {
                        setBannerNotice({
                          type: 'error',
                          text: 'Enter a positive amount to add.',
                        });
                        return;
                      }
                      const oldBal = editingUser.balance;
                      setEditSaving(true);
                      try {
                        const resp = await fetch('/api/admin/phone-user-update', {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${adminToken}`,
                          },
                          body: JSON.stringify({
                            uid: editingUser.uid,
                            deltaBalance: Number(d.toFixed(2)),
                          }),
                        });
                        const resJson = (await resp.json().catch(() => ({}))) as {
                          ok?: boolean;
                          error?: string;
                          user?: UserProfile;
                        };
                        if (!resp.ok || !resJson.ok || !resJson.user) {
                          setBannerNotice({
                            type: 'error',
                            text: resJson.error || 'Failed to add money.',
                          });
                          return;
                        }
                        const updated = resJson.user;
                        setEditingUser(updated);
                        setEditBalance(String(updated.balance));
                        setEditDeltaAmount('');
                        setBannerNotice({
                          type: 'success',
                          text: `Added +₹${d.toFixed(2)} to ${updated.fullName} (₹${oldBal.toFixed(2)} → ₹${updated.balance.toFixed(2)}).`,
                        });
                        await loadAdminData();
                        if (isGoogleOwnerReady) {
                          void syncToFirestoreRef.current(true);
                        }
                      } finally {
                        setEditSaving(false);
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    + Add Money
                  </button>
                  <button
                    type="button"
                    disabled={editSaving}
                    onClick={async () => {
                      const d = Number(editDeltaAmount);
                      if (!Number.isFinite(d) || d <= 0) {
                        setBannerNotice({
                          type: 'error',
                          text: 'Enter a positive amount to deduct.',
                        });
                        return;
                      }
                      const oldBal = editingUser.balance;
                      setEditSaving(true);
                      try {
                        const resp = await fetch('/api/admin/phone-user-update', {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${adminToken}`,
                          },
                          body: JSON.stringify({
                            uid: editingUser.uid,
                            deltaBalance: -Number(d.toFixed(2)),
                          }),
                        });
                        const resJson = (await resp.json().catch(() => ({}))) as {
                          ok?: boolean;
                          error?: string;
                          user?: UserProfile;
                        };
                        if (!resp.ok || !resJson.ok || !resJson.user) {
                          setBannerNotice({
                            type: 'error',
                            text: resJson.error || 'Failed to deduct money.',
                          });
                          return;
                        }
                        const updated = resJson.user;
                        setEditingUser(updated);
                        setEditBalance(String(updated.balance));
                        setEditDeltaAmount('');
                        setBannerNotice({
                          type: 'success',
                          text: `Deducted -₹${d.toFixed(2)} from ${updated.fullName} (₹${oldBal.toFixed(2)} → ₹${updated.balance.toFixed(2)}).`,
                        });
                        await loadAdminData();
                        if (isGoogleOwnerReady) {
                          void syncToFirestoreRef.current(true);
                        }
                      } finally {
                        setEditSaving(false);
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    - Deduct
                  </button>
                </div>
                <p className="text-[10px] text-slate-500 mt-1">
                  Clicking <strong>+ Add Money</strong> or <strong>- Deduct</strong> updates immediately on the server without overwriting concurrent bets or deposits.
                </p>
              </div>
              <div className="border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Or Set Exact Balance (INR)
                  </label>
                  <button
                    type="button"
                    onClick={() => setEditBalance('0')}
                    className="px-2 py-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 text-[10px] font-bold cursor-pointer"
                  >
                    Set ₹0
                  </button>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={editBalance}
                  onChange={(e) => setEditBalance(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm font-mono font-bold text-slate-900"
                />
                {(() => {
                  const nextVal = Number(editBalance);
                  if (!Number.isFinite(nextVal)) return null;
                  const diff = Number((Math.max(0, nextVal) - editingUser.balance).toFixed(2));
                  if (Math.abs(diff) < 0.005) return null;
                  return (
                    <div
                      className={`mt-1.5 text-[11px] font-mono font-bold ${
                        diff > 0 ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {diff > 0
                        ? `+₹${diff.toFixed(2)} will be added (₹${editingUser.balance.toFixed(2)} → ₹${Math.max(0, nextVal).toFixed(2)})`
                        : `-₹${Math.abs(diff).toFixed(2)} will be deducted (₹${editingUser.balance.toFixed(2)} → ₹${Math.max(0, nextVal).toFixed(2)})`}
                    </div>
                  );
                })()}
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">VIP Experience (1 INR bet = 1 EXP)</label>
                <input
                  type="number"
                  value={editVipExp}
                  onChange={(e) => setEditVipExp(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm font-mono text-slate-900"
                />
              </div>
              <button
                type="button"
                disabled={editSaving}
                onClick={async () => {
                  const pendingDelta = Number(editDeltaAmount);
                  if (editDeltaAmount.trim() !== '' && Number.isFinite(pendingDelta) && pendingDelta > 0) {
                    setBannerNotice({
                      type: 'error',
                      text: `Click "+ Add Money" or "- Deduct" for ₹${pendingDelta.toFixed(2)} first, or clear the adjustment box before saving an exact balance.`,
                    });
                    return;
                  }
                  const parsedBal = Number(editBalance);
                  if (!Number.isFinite(parsedBal) || parsedBal < 0) {
                    setBannerNotice({ type: 'error', text: 'Enter a valid non-negative balance.' });
                    return;
                  }
                  const exactBalance = Number(Math.max(0, parsedBal).toFixed(2));
                  setEditSaving(true);
                  try {
                    const resp = await fetch('/api/admin/phone-user-update', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${adminToken}`,
                      },
                      body: JSON.stringify({
                        uid: editingUser.uid,
                        updates: {
                          balance: exactBalance,
                          vipExp: Math.max(0, Math.floor(Number(editVipExp) || 0)),
                        },
                      }),
                    });
                    const d = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
                    if (!resp.ok || !d.ok) {
                      setBannerNotice({ type: 'error', text: d.error || 'Failed to update balance.' });
                      return;
                    }
                    const targetName = editingUser.fullName;
                    const oldBal = editingUser.balance;
                    setEditingUser(null);
                    setBannerNotice({
                      type: 'success',
                      text: `Updated ${targetName} wallet to exact ₹${exactBalance.toFixed(2)} (was ₹${oldBal.toFixed(2)}).`,
                    });
                    await loadAdminData();
                    if (isGoogleOwnerReady) {
                      void syncToFirestoreRef.current(true);
                    }
                  } finally {
                    setEditSaving(false);
                  }
                }}
                className="w-full py-3 rounded-xl royal-blue-gradient text-white font-bold text-xs cursor-pointer shadow disabled:opacity-50"
              >
                {editSaving
                  ? 'Saving...'
                  : `Save Exact Balance (₹${Number(Math.max(0, Number(editBalance) || 0).toFixed(2)).toLocaleString()})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MEMBER 365-DAY FULL RECORD MODAL */}
      {detailModalUid && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                  {detailData
                    ? `${detailData.member.fullName} · UID ${detailData.member.uidNumber} (365-Day Full Record)`
                    : 'Loading Member 365-Day Record...'}
                </h3>
                {detailData && (
                  <p className="text-[11px] font-mono text-slate-600 mt-0.5">
                    {detailData.member.mobile} · Balance ₹{detailData.member.balance.toLocaleString()} · Ref{' '}
                    {detailData.member.referralCode}
                    {detailData.member.referredByName ? ` · By ${detailData.member.referredByName}` : ''}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {detailData && (
                  <button
                    type="button"
                    onClick={() => handleExportSingleMemberCsv(detailData)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeMemberDetailModal}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {detailLoading ? (
              <div className="p-12 text-center text-sm text-slate-500">
                Fetching complete 365-day history...
              </div>
            ) : detailError || !detailData ? (
              <div className="p-10 text-center text-sm text-rose-700 font-semibold">
                {detailError || 'Member record unavailable.'}
              </div>
            ) : (
              <>
                <div className="px-5 py-2.5 border-b border-slate-200 flex flex-wrap gap-1.5 bg-white">
                  {(
                    [
                      { id: 'summary', label: 'Summary & Bank' },
                      { id: 'logins', label: `Logins (${detailData.authLogs.length})` },
                      { id: 'deposits', label: `Deposits/UTRs (${detailData.deposits.length})` },
                      { id: 'withdrawals', label: `Withdrawals (${detailData.withdrawals.length})` },
                      { id: 'bets', label: `Bets (${detailData.gameBets.length})` },
                      { id: 'transactions', label: `Transactions (${detailData.transactions.length})` },
                      { id: 'referrals', label: `Referrals (${detailData.referrals.length})` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setDetailTab(t.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        detailTab === t.id
                          ? 'royal-blue-gradient text-white shadow-sm'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="flex-1 overflow-y-auto p-5 text-xs">
                  {detailTab === 'summary' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                          <div className="text-[10px] text-slate-500 font-semibold">Wallet Balance</div>
                          <div className="text-lg font-mono font-extrabold text-slate-900 mt-0.5">
                            ₹{detailData.stats365.balance.toLocaleString()}
                          </div>
                        </div>
                        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                          <div className="text-[10px] text-emerald-800 font-semibold">Approved Deposits (365d)</div>
                          <div className="text-lg font-mono font-extrabold text-emerald-700 mt-0.5">
                            ₹{detailData.stats365.approvedDepositsAmount365.toLocaleString()}
                          </div>
                          <div className="text-[10px] text-emerald-700">
                            {detailData.stats365.approvedDepositsCount365}/{detailData.stats365.depositsCount365} req
                          </div>
                        </div>
                        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                          <div className="text-[10px] text-amber-800 font-semibold">Approved Withdrawals (365d)</div>
                          <div className="text-lg font-mono font-extrabold text-amber-700 mt-0.5">
                            ₹{detailData.stats365.approvedWithdrawalsAmount365.toLocaleString()}
                          </div>
                          <div className="text-[10px] text-amber-700">
                            {detailData.stats365.approvedWithdrawalsCount365}/{detailData.stats365.withdrawalsCount365} req
                          </div>
                        </div>
                        <div className="rounded-xl bg-blue-50 border border-blue-200 p-3">
                          <div className="text-[10px] text-blue-800 font-semibold">Wagered (365d)</div>
                          <div className="text-lg font-mono font-extrabold text-blue-700 mt-0.5">
                            ₹{detailData.stats365.wageredAmount365.toLocaleString()}
                          </div>
                          <div className="text-[10px] text-blue-700">
                            {detailData.stats365.betsCount365} bets · Out ₹{detailData.stats365.payoutAmount365.toLocaleString()}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-[11px]">
                        <div className="rounded-xl border border-slate-200 p-3.5 space-y-1">
                          <div className="font-sans font-bold text-slate-900 text-xs mb-1.5">Account Profile</div>
                          <div>Registered: {detailData.member.createdAtMs ? new Date(detailData.member.createdAtMs).toLocaleString() : '—'}</div>
                          <div>Last Login: {detailData.member.lastLoginAtMs ? new Date(detailData.member.lastLoginAtMs).toLocaleString() : '—'}</div>
                          <div>Last Logout: {detailData.member.lastLogoutAtMs ? new Date(detailData.member.lastLogoutAtMs).toLocaleString() : '—'}</div>
                          <div>Total Logins (365d): {detailData.stats365.logins365}</div>
                          <div>Deposit Clicks: {detailData.stats365.depositClicksCount}</div>
                          <div>VIP Level: VIP{detailData.stats365.vipLevel} ({detailData.stats365.vipExp} EXP)</div>
                          <div>Referrals (365d): {detailData.stats365.referralsCount365}</div>
                        </div>
                        <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                          <div className="font-sans font-bold text-slate-900 text-xs">Bound Bank / UPI / USDT</div>
                          {detailData.beneficiaries.length === 0 ? (
                            <div className="text-slate-400">No bank or UPI account bound yet.</div>
                          ) : (
                            detailData.beneficiaries.map((b) => (
                              <div key={b.id} className="rounded-lg bg-slate-50 border border-slate-200 p-2 space-y-0.5">
                                <div className="font-bold text-emerald-700">
                                  {b.type}
                                  {b.bankName ? ` · ${b.bankName}` : ''}
                                </div>
                                {b.holderName && <div>Holder: {b.holderName}</div>}
                                <div className="text-blue-800 font-bold break-all">{b.accountOrAddress}</div>
                                {b.ifscCode && <div>IFSC: {b.ifscCode}</div>}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {detailTab === 'logins' && (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="py-2 px-3">Event</th>
                          <th className="py-2 px-3">Phone</th>
                          <th className="py-2 px-3">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {detailData.authLogs.length === 0 ? (
                          <tr>
                            <td colSpan={3} className="py-6 text-center text-slate-400">No login events recorded.</td>
                          </tr>
                        ) : (
                          detailData.authLogs.map((l) => (
                            <tr key={l.id}>
                              <td className="py-2 px-3 uppercase font-bold text-blue-700">{l.event}</td>
                              <td className="py-2 px-3">{l.phoneNumber}</td>
                              <td className="py-2 px-3">{new Date(l.timestampMs).toLocaleString()}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  )}

                  {detailTab === 'deposits' && (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="py-2 px-3">Method</th>
                          <th className="py-2 px-3">UTR / Ref</th>
                          <th className="py-2 px-3 text-right">Amount</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {detailData.deposits.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-6 text-center text-slate-400">No deposits recorded.</td>
                          </tr>
                        ) : (
                          detailData.deposits.map((dep) => (
                            <tr key={dep.id}>
                              <td className="py-2 px-3">{dep.method}</td>
                              <td className="py-2 px-3 break-all">{dep.referenceId}</td>
                              <td className="py-2 px-3 text-right font-bold">₹{dep.amount.toLocaleString()}</td>
                              <td className="py-2 px-3 font-bold">{dep.status}</td>
                              <td className="py-2 px-3">{new Date(dep.createdAtMs).toLocaleString()}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  )}

                  {detailTab === 'withdrawals' && (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="py-2 px-3">Method / Account</th>
                          <th className="py-2 px-3 text-right">Amount</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {detailData.withdrawals.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-6 text-center text-slate-400">No withdrawals recorded.</td>
                          </tr>
                        ) : (
                          detailData.withdrawals.map((wd) => (
                            <tr key={wd.id}>
                              <td className="py-2 px-3 break-all">
                                <div className="font-bold text-slate-900">{wd.methodType || 'BANK'}</div>
                                <div>{wd.accountOrAddress || wd.walletAddress}</div>
                                {wd.ifscCode && <div className="text-[10px] text-slate-500">IFSC: {wd.ifscCode}</div>}
                              </td>
                              <td className="py-2 px-3 text-right font-bold">₹{wd.amount.toLocaleString()}</td>
                              <td className="py-2 px-3 font-bold">{wd.status}</td>
                              <td className="py-2 px-3">{wd.createdAtMs ? new Date(wd.createdAtMs).toLocaleString() : '—'}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  )}

                  {detailTab === 'bets' && (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="py-2 px-3">Game / Selection</th>
                          <th className="py-2 px-3 text-right">Stake</th>
                          <th className="py-2 px-3 text-right">Payout</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {detailData.gameBets.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-6 text-center text-slate-400">No bets recorded.</td>
                          </tr>
                        ) : (
                          detailData.gameBets.map((b) => (
                            <tr key={b.id}>
                              <td className="py-2 px-3">
                                <div className="uppercase font-bold text-slate-900">{b.gameId}</div>
                                <div className="text-[10px] text-slate-500">
                                  {b.selection} {b.resultSummary ? `· ${b.resultSummary}` : ''}
                                </div>
                              </td>
                              <td className="py-2 px-3 text-right">₹{b.amount.toLocaleString()}</td>
                              <td className="py-2 px-3 text-right text-emerald-700 font-bold">
                                ₹{b.payout.toLocaleString()}
                              </td>
                              <td className="py-2 px-3 font-bold">{b.status}</td>
                              <td className="py-2 px-3">{new Date(b.createdAtMs).toLocaleString()}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  )}

                  {detailTab === 'transactions' && (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="py-2 px-3">Type</th>
                          <th className="py-2 px-3 text-right">Amount</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3">Notes</th>
                          <th className="py-2 px-3">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {detailData.transactions.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-6 text-center text-slate-400">No transactions recorded.</td>
                          </tr>
                        ) : (
                          detailData.transactions.map((tx) => (
                            <tr key={tx.id}>
                              <td className="py-2 px-3 font-bold">{tx.type}</td>
                              <td className="py-2 px-3 text-right font-bold">₹{tx.amount.toLocaleString()}</td>
                              <td className="py-2 px-3">{tx.status}</td>
                              <td className="py-2 px-3 text-[10px] text-slate-500">{tx.notes || '—'}</td>
                              <td className="py-2 px-3">{new Date(tx.createdAtMs).toLocaleString()}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  )}

                  {detailTab === 'referrals' && (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="py-2 px-3">Joined Member</th>
                          <th className="py-2 px-3 text-right">Bonus</th>
                          <th className="py-2 px-3">Joined At</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {detailData.referrals.length === 0 ? (
                          <tr>
                            <td colSpan={3} className="py-6 text-center text-slate-400">No referrals recorded.</td>
                          </tr>
                        ) : (
                          detailData.referrals.map((r) => (
                            <tr key={r.uid}>
                              <td className="py-2 px-3 font-bold">{r.fullName}</td>
                              <td className="py-2 px-3 text-right text-emerald-700">
                                {r.bonusEarned > 0 ? `+₹${r.bonusEarned.toLocaleString()}` : '+1 Spin'}
                              </td>
                              <td className="py-2 px-3">{new Date(r.joinedAtMs).toLocaleString()}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
