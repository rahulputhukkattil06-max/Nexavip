import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  Award,
  Ban,
  Gift,
  Headphones,
  Home,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppearanceSettings,
  AppLanguage,
  AppPage,
  BeneficiaryInfo,
  DEFAULT_APPEARANCE_SETTINGS,
  DEFAULT_GLOBAL_SETTINGS,
  DEFAULT_PLATFORM_PAYMENT_CONFIG,
  DepositRecord,
  GameBetRecord,
  GlobalSettings,
  PlatformPaymentConfig,
  ReferralEntry,
  TransactionItem,
  UserProfile,
  WithdrawalRequest,
} from './types';
import { fetchAppearanceSettings, fetchGlobalSettings } from './services/firestoreService';
import { getCopy } from './utils/i18n';
import { MiniGameId, PredictionGameId } from './utils/periodEngine';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthView } from './components/AuthView';
import { HomePage } from './components/HomePage';
import { LoginNotificationModal } from './components/LoginNotificationModal';

const ActivityPage = lazy(() =>
  import('./components/ActivityPage').then((m) => ({ default: m.ActivityPage }))
);
const InviteWheelPage = lazy(() =>
  import('./components/InviteWheelPage').then((m) => ({ default: m.InviteWheelPage }))
);
const PromotionPage = lazy(() =>
  import('./components/PromotionPage').then((m) => ({ default: m.PromotionPage }))
);
const AccountPage = lazy(() =>
  import('./components/AccountPage').then((m) => ({ default: m.AccountPage }))
);
const SelfServicePage = lazy(() =>
  import('./components/SelfServicePage').then((m) => ({ default: m.SelfServicePage }))
);
const VipPage = lazy(() => import('./components/VipPage').then((m) => ({ default: m.VipPage })));
const WalletPage = lazy(() =>
  import('./components/WalletPage').then((m) => ({ default: m.WalletPage }))
);
const AdminPage = lazy(() =>
  import('./components/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const GiftsPage = lazy(() =>
  import('./components/InfoPages').then((m) => ({ default: m.GiftsPage }))
);
const NotificationPage = lazy(() =>
  import('./components/InfoPages').then((m) => ({ default: m.NotificationPage }))
);
const BeginnersGuidePage = lazy(() =>
  import('./components/InfoPages').then((m) => ({ default: m.BeginnersGuidePage }))
);
const AboutUsPage = lazy(() =>
  import('./components/InfoPages').then((m) => ({ default: m.AboutUsPage }))
);

const REMEMBER_TOKEN_KEY = 'maharaj_remember_token';
const LANG_STORAGE_KEY = 'maharaj_lang';
const LOGIN_NOTICE_SESSION_KEY = 'maharaj_login_notice_santa_xmas_2026';
const PENDING_INVITE_KEY = 'maharaj_pending_invite';

function purgeLegacyStorageKeys() {
  try {
    window.localStorage.removeItem('nexavip_remember_token');
    window.localStorage.removeItem('nexavip_lang');
    window.localStorage.removeItem('nexavip_pending_invite');
    window.localStorage.removeItem('nexavip_admin_token');
    window.sessionStorage.removeItem('nexavip_login_notice_shown');
  } catch {
    // Ignore storage cleanup error
  }
}

function getInitialRouteFromLocation(): AppPage {
  const pathLower = window.location.pathname.toLowerCase();
  const hashLower = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  if (
    pathLower.startsWith('/maharaj-dashboard') ||
    pathLower.startsWith('/owner') ||
    pathLower.startsWith('/admin') ||
    hashLower.startsWith('#/maharaj-dashboard') ||
    hashLower.startsWith('#/owner') ||
    hashLower.startsWith('#/admin') ||
    params.get('dashboard') === '1' ||
    params.get('owner') === '1' ||
    params.get('admin') === '1'
  ) {
    return 'admin';
  }
  return 'home';
}

function getInviteParamsFromLocation(): { ref: string; uid: string } {
  const pickCode = (sp: URLSearchParams) =>
    (
      sp.get('ref') ||
      sp.get('r') ||
      sp.get('invite') ||
      sp.get('inviteCode') ||
      sp.get('referral') ||
      sp.get('code') ||
      ''
    ).trim();

  const searchParams = new URLSearchParams(window.location.search);
  let ref = pickCode(searchParams);
  let uid = (searchParams.get('uid') || '').trim();

  // Also inspect hash query params (e.g. #/?ref=... or #/register?ref=...)
  const hash = window.location.hash || '';
  const qIdx = hash.indexOf('?');
  if (qIdx !== -1) {
    const hashParams = new URLSearchParams(hash.slice(qIdx + 1));
    if (!ref) ref = pickCode(hashParams);
    if (!uid) uid = (hashParams.get('uid') || '').trim();
  }

  // Support /ref/CODE or /invite/CODE path segments
  if (!ref) {
    const pathMatch = window.location.pathname.match(/^\/(?:ref|invite|r)\/([A-Za-z0-9_-]+)/i);
    if (pathMatch?.[1]) {
      ref = pathMatch[1].trim();
    }
  }

  if (ref || uid) {
    try {
      window.localStorage.setItem(PENDING_INVITE_KEY, JSON.stringify({ ref, uid }));
    } catch {
      // Ignore storage error
    }
    return { ref, uid };
  }

  try {
    const savedRaw = window.localStorage.getItem(PENDING_INVITE_KEY);
    if (savedRaw) {
      const parsed = JSON.parse(savedRaw) as { ref?: unknown; uid?: unknown };
      const savedRef = typeof parsed.ref === 'string' ? parsed.ref.trim() : '';
      const savedUid = typeof parsed.uid === 'string' ? parsed.uid.trim() : '';
      if (savedRef || savedUid) {
        return { ref: savedRef, uid: savedUid };
      }
    }
  } catch {
    // Ignore parse error
  }

  return { ref: '', uid: '' };
}

function getInitialLanguage(): AppLanguage {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'hi' ? 'hi' : 'en';
  } catch {
    return 'en';
  }
}

function MaharajGamesApp() {
  const [phoneToken, setPhoneToken] = useState<string | null>(null);
  const [checkingSession, setCheckingSession] = useState<boolean>(() => {
    try {
      return Boolean(window.localStorage.getItem(REMEMBER_TOKEN_KEY));
    } catch {
      return false;
    }
  });
  const [language, setLanguage] = useState<AppLanguage>(getInitialLanguage);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [referrals, setReferrals] = useState<ReferralEntry[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<BeneficiaryInfo[]>([]);
  const [deposits, setDeposits] = useState<DepositRecord[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [gameBets, setGameBets] = useState<GameBetRecord[]>([]);
  const [walletTab, setWalletTab] = useState<'deposit' | 'withdraw' | 'ledger'>('deposit');

  const [appearance, setAppearance] = useState<AppearanceSettings>(DEFAULT_APPEARANCE_SETTINGS);
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings>(DEFAULT_GLOBAL_SETTINGS);
  const [paymentConfig, setPaymentConfig] = useState<PlatformPaymentConfig>(
    DEFAULT_PLATFORM_PAYMENT_CONFIG
  );

  const [activePage, setActivePage] = useState<AppPage>(getInitialRouteFromLocation);
  const [activeGame, setActiveGame] = useState<
    { kind: 'lottery'; id: PredictionGameId } | { kind: 'mini'; id: MiniGameId; keralaDraw?: string } | null
  >(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showLoginNotice, setShowLoginNotice] = useState(false);

  const [inviteParams, setInviteParams] = useState(getInviteParamsFromLocation);

  const toggleLanguage = useCallback(() => {
    setLanguage((prev) => {
      const next: AppLanguage = prev === 'en' ? 'hi' : 'en';
      try {
        window.localStorage.setItem(LANG_STORAGE_KEY, next);
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const loadPublicConfigs = useCallback(async () => {
    try {
      const [appCfg, globCfg, payRes] = await Promise.all([
        fetchAppearanceSettings().catch(() => DEFAULT_APPEARANCE_SETTINGS),
        fetchGlobalSettings().catch(() => DEFAULT_GLOBAL_SETTINGS),
        fetch('/api/payment-config').catch(() => null),
      ]);
      setAppearance({
        ...DEFAULT_APPEARANCE_SETTINGS,
        ...appCfg,
        siteName: 'Maharaj Games',
        footerText: '© 2026 Maharaj Games. All rights reserved.',
        logoUrl: DEFAULT_APPEARANCE_SETTINGS.logoUrl,
        bannerUrl: DEFAULT_APPEARANCE_SETTINGS.bannerUrl,
      });
      setGlobalSettings(globCfg);
      if (payRes && payRes.ok) {
        const payData = (await payRes.json()) as {
          paymentConfig?: PlatformPaymentConfig;
          config?: PlatformPaymentConfig;
        };
        const resolvedConfig = payData.paymentConfig || payData.config;
        if (resolvedConfig) {
          setPaymentConfig(resolvedConfig);
        }
      }
      document.title = 'Maharaj Games — Gaming & Rewards';
    } catch {
      // Safe fallback defaults already loaded
    }
  }, []);

  const loadPhoneUserData = useCallback(async (token: string) => {
    try {
      const resp = await fetch('/api/phone-user/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) {
        if (resp.status === 401) {
          setPhoneToken(null);
          setUserProfile(null);
        }
        return;
      }
      const data = (await resp.json()) as {
        user: UserProfile;
        transactions?: TransactionItem[];
        referrals?: ReferralEntry[];
        beneficiaries?: BeneficiaryInfo[];
        deposits?: DepositRecord[];
        withdrawals?: WithdrawalRequest[];
        gameBets?: GameBetRecord[];
        paymentConfig?: PlatformPaymentConfig;
      };
      setUserProfile(data.user);
      setTransactions(data.transactions || []);
      setReferrals(data.referrals || []);
      setBeneficiaries(data.beneficiaries || []);
      setDeposits(data.deposits || []);
      setWithdrawals(data.withdrawals || []);
      setGameBets(data.gameBets || []);
      if (data.paymentConfig) {
        setPaymentConfig(data.paymentConfig);
      }
    } catch {
      // Keep current state
    }
  }, []);

  useEffect(() => {
    purgeLegacyStorageKeys();
    void loadPublicConfigs();
  }, [loadPublicConfigs]);

  // Restore saved Remember Password session via HMAC-signed rememberToken
  useEffect(() => {
    let savedToken = '';
    try {
      savedToken = window.localStorage.getItem(REMEMBER_TOKEN_KEY) || '';
    } catch {
      savedToken = '';
    }
    if (!savedToken) {
      setCheckingSession(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const resp = await fetch('/api/phone-auth/remember-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rememberToken: savedToken }),
        });
        if (!resp.ok) {
          if (resp.status === 401) {
            try {
              window.localStorage.removeItem(REMEMBER_TOKEN_KEY);
            } catch {
              // Ignore
            }
          }
          return;
        }
        const data = (await resp.json()) as { ok?: boolean; token?: string; user?: UserProfile };
        if (!cancelled && data.ok && data.token && data.user) {
          setPhoneToken(data.token);
          setUserProfile(data.user);
          try {
            if (!window.sessionStorage.getItem(LOGIN_NOTICE_SESSION_KEY)) {
              window.sessionStorage.setItem(LOGIN_NOTICE_SESSION_KEY, '1');
              setShowLoginNotice(true);
            }
          } catch {
            setShowLoginNotice(true);
          }
          await loadPhoneUserData(data.token);
        }
      } catch {
        // Fallback to sign in screen
      } finally {
        if (!cancelled) setCheckingSession(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadPhoneUserData]);

  // Background settlement whenever any bet is Pending across games
  const hasPendingGameBets = gameBets.some((b) => b.status === 'Pending');
  useEffect(() => {
    if (!phoneToken || !hasPendingGameBets) return;
    let active = true;
    let rateLimitedUntilMs = 0;
    const tick = async () => {
      if (document.visibilityState !== 'visible' || Date.now() < rateLimitedUntilMs) return;
      try {
        const resp = await fetch('/api/games/settle', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${phoneToken}`,
          },
          body: JSON.stringify({}),
        });
        if (resp.status === 429) {
          rateLimitedUntilMs = Date.now() + 30000;
          return;
        }
        if (!resp.ok || !active) return;
        const data = (await resp.json()) as {
          settledCount?: number;
          user?: UserProfile;
          gameBets?: GameBetRecord[];
          transactions?: TransactionItem[];
        };
        if ((data.settledCount || 0) > 0 && active) {
          if (data.user) setUserProfile(data.user);
          if (data.gameBets) setGameBets(data.gameBets);
          if (data.transactions) setTransactions(data.transactions);
        }
      } catch {
        // Ignore transient network errors
      }
    };
    const timer = window.setInterval(() => {
      void tick();
    }, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [phoneToken, hasPendingGameBets]);

  // Keep member wallet & presence synced calmly (no aggressive polling that triggers HTTP 429)
  useEffect(() => {
    if (!phoneToken || activePage === 'admin') return;
    let lastPingMs = 0;
    let lastSyncMs = Date.now();
    const sendPingIfDue = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastPingMs < 120000) return;
      lastPingMs = now;
      void fetch('/api/phone-auth/ping', {
        method: 'POST',
        headers: { Authorization: `Bearer ${phoneToken}` },
      }).catch(() => undefined);
    };
    const syncMember = (force = false) => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (!force && now - lastSyncMs < 5000) return;
      lastSyncMs = now;
      sendPingIfDue();
      void loadPhoneUserData(phoneToken);
    };
    sendPingIfDue();
    const timer = window.setInterval(() => syncMember(true), 25000);
    const onFocusOrVisible = () => syncMember(false);
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [activePage, loadPhoneUserData, phoneToken]);

  useEffect(() => {
    const initialState = window.history.state as {
      maharajPage?: AppPage;
      maharajGame?: { kind: 'lottery'; id: PredictionGameId } | { kind: 'mini'; id: MiniGameId; keralaDraw?: string } | null;
      maharajAdminInternal?: boolean;
    } | null;
    if (!initialState || !initialState.maharajPage) {
      const initPage = getInitialRouteFromLocation();
      window.history.replaceState(
        { maharajPage: initPage, maharajGame: null },
        '',
        `${window.location.pathname}${window.location.search}${window.location.hash}`
      );
    }

    const onRouteChange = (ev: Event) => {
      const st = (ev as PopStateEvent).state as {
        maharajPage?: AppPage;
        maharajGame?: { kind: 'lottery'; id: PredictionGameId } | { kind: 'mini'; id: MiniGameId; keralaDraw?: string } | null;
        maharajAdminInternal?: boolean;
      } | null;
      if (st?.maharajAdminInternal) {
        setActivePage('admin');
        setActiveGame(null);
        return;
      }
      if (st && typeof st.maharajPage === 'string') {
        setActivePage(st.maharajPage);
        setActiveGame(st.maharajGame ?? null);
        setMobileMenuOpen(false);
      } else {
        setActivePage(getInitialRouteFromLocation());
        setActiveGame(null);
      }
      const nextInvite = getInviteParamsFromLocation();
      if (nextInvite.ref || nextInvite.uid) {
        setInviteParams(nextInvite);
      }
    };
    window.addEventListener('popstate', onRouteChange);
    window.addEventListener('hashchange', onRouteChange);
    return () => {
      window.removeEventListener('popstate', onRouteChange);
      window.removeEventListener('hashchange', onRouteChange);
    };
  }, []);

  const navigateTo = useCallback((page: AppPage) => {
    setActiveGame(null);
    setActivePage(page);
    setMobileMenuOpen(false);
    const currentFull = `${window.location.pathname}${window.location.search}`;
    const targetUrl =
      page === 'admin'
        ? '/maharaj-dashboard'
        : window.location.pathname.toLowerCase().startsWith('/maharaj-dashboard') ||
          window.location.pathname.toLowerCase().startsWith('/owner') ||
          window.location.pathname.toLowerCase().startsWith('/admin')
        ? '/'
        : currentFull || '/';
    const prevState = window.history.state as { maharajPage?: AppPage; maharajGame?: unknown } | null;
    if (prevState?.maharajPage !== page || prevState?.maharajGame !== null || currentFull !== targetUrl) {
      window.history.pushState({ maharajPage: page, maharajGame: null }, '', targetUrl);
    }
  }, []);

  const handleSelectGame = useCallback(
    (
      game:
        | { kind: 'lottery'; id: PredictionGameId }
        | { kind: 'mini'; id: MiniGameId; keralaDraw?: string }
        | null
    ) => {
      setActiveGame(game);
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (game) {
        window.history.pushState({ maharajPage: 'home', maharajGame: game }, '', currentFull || '/');
      } else {
        const st = window.history.state as { maharajGame?: unknown } | null;
        if (st?.maharajGame) {
          window.history.replaceState({ maharajPage: 'home', maharajGame: null }, '', currentFull || '/');
        }
      }
    },
    []
  );

  const navigateWalletTab = useCallback(
    (tab: 'deposit' | 'withdraw' | 'ledger') => {
      setWalletTab(tab);
      navigateTo('wallet');
    },
    [navigateTo]
  );

  const handleUserPartialUpdate = useCallback((partial: Partial<UserProfile>) => {
    setUserProfile((prev) => (prev ? { ...prev, ...partial } : prev));
  }, []);

  const refreshAccount = useCallback(async () => {
    if (phoneToken) {
      await loadPhoneUserData(phoneToken);
    }
  }, [loadPhoneUserData, phoneToken]);

  const handleSignOut = async () => {
    const activeTok = phoneToken;
    if (activeTok) {
      try {
        await fetch('/api/phone-auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${activeTok}` },
        });
      } catch {
        // Ignore network error on logout
      }
    }
    try {
      window.localStorage.removeItem(REMEMBER_TOKEN_KEY);
    } catch {
      // Ignore
    }
    setPhoneToken(null);
    setUserProfile(null);
    setTransactions([]);
    setReferrals([]);
    setBeneficiaries([]);
    setDeposits([]);
    setWithdrawals([]);
    setGameBets([]);
    navigateTo('home');
  };

  if (activePage === 'admin') {
    return (
      <div className="min-h-screen bg-[#FFF7ED] text-[#1C1917] p-4 sm:p-6">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-orange-200 pb-4">
            <div className="flex items-center gap-3">
              <img
                src={appearance.logoUrl}
                alt={appearance.siteName}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl object-cover border border-orange-300 shadow-sm"
              />
              <div>
                <span className="text-lg font-extrabold text-[#1C1917] block leading-tight">
                  Maharaj Games · Owner Dashboard
                </span>
                <span className="text-[11px] text-slate-500">
                  Member Login/Logout Tracking, Deposit Approvals &amp; Withdrawals Control
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="px-4 py-2 rounded-xl bg-white border border-orange-200 text-xs font-bold text-[#EA580C] hover:bg-orange-50 shadow-xs cursor-pointer"
            >
              {phoneToken ? 'Open Member App' : 'Member Sign In'}
            </button>
          </div>
          <Suspense fallback={<div className="py-12 text-center text-xs text-slate-500">Loading Owner Dashboard...</div>}>
            <AdminPage onReloadPublicData={loadPublicConfigs} />
          </Suspense>
        </div>
      </div>
    );
  }

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[#FFF7ED] text-[#C2410C] flex items-center justify-center text-sm font-semibold">
        Loading Maharaj Games...
      </div>
    );
  }

  if (!phoneToken) {
    return (
      <AuthView
        appearance={appearance}
        globalSettings={globalSettings}
        referralCodeFromUrl={inviteParams.ref}
        referrerUidFromUrl={inviteParams.uid}
        supportChannelUrl={paymentConfig.supportChannelUrl}
        language={language}
        onToggleLanguage={toggleLanguage}
        onPhoneAuthSuccess={(token, user, rememberToken) => {
          try {
            window.localStorage.removeItem(PENDING_INVITE_KEY);
            if (rememberToken) {
              window.localStorage.setItem(REMEMBER_TOKEN_KEY, rememberToken);
            } else {
              window.localStorage.removeItem(REMEMBER_TOKEN_KEY);
            }
            window.sessionStorage.setItem(LOGIN_NOTICE_SESSION_KEY, '1');
          } catch {
            // Ignore storage error
          }
          setInviteParams({ ref: '', uid: '' });
          setPhoneToken(token);
          setUserProfile(user);
          navigateTo('home');
          setShowLoginNotice(true);
          void loadPhoneUserData(token);
        }}
      />
    );
  }

  if (!userProfile) {
    return (
      <div className="min-h-screen bg-[#FFF7ED] text-[#C2410C] flex items-center justify-center text-sm font-semibold">
        Loading Maharaj Games...
      </div>
    );
  }

  if (userProfile.banned) {
    return (
      <div className="min-h-screen bg-[#FFF7ED] text-[#1C1917] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-red-200 rounded-2xl p-6 space-y-4 text-center shadow-lg">
          <Ban className="w-10 h-10 text-red-500 mx-auto" />
          <h1 className="text-xl font-bold text-[#1C1917]">Account Suspended</h1>
          <p className="text-sm text-slate-600">
            This account has been suspended by an administrator. Contact customer service if you believe this is an error.
          </p>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="px-4 py-2 rounded-lg royal-blue-gradient text-white text-sm font-semibold cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const navT = getCopy(language).nav;

  const sidebarItems: { id: AppPage; label: string; icon: typeof Home }[] = [
    { id: 'home', label: navT.home, icon: Home },
    { id: 'activity', label: navT.activity, icon: Sparkles },
    { id: 'wheel', label: navT.wheel, icon: Gift },
    { id: 'promotion', label: navT.promotion, icon: Award },
    { id: 'wallet', label: navT.wallet, icon: Wallet },
    { id: 'vip', label: navT.vip, icon: ShieldCheck },
    { id: 'service', label: navT.service, icon: Headphones },
    { id: 'account', label: navT.account, icon: UserIcon },
  ];

  const pageTitleMap: Record<AppPage, string> = {
    home: navT.home,
    activity: navT.activity,
    wheel: navT.wheel,
    promotion: navT.promotion,
    account: navT.account,
    vip: navT.vip,
    wallet: navT.wallet,
    service: navT.service,
    gifts: getCopy(language).gifts.title,
    notifications: getCopy(language).notifications.pageTitle,
    guide: getCopy(language).guide.pageTitle,
    about: getCopy(language).about.pageTitle,
    admin: 'Admin Console',
  };

  return (
    <div className="min-h-screen bg-[#FFF7ED] text-[#1C1917] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-orange-100 shadow-sm">
        <div className="px-6 py-5 border-b border-orange-100 flex items-center gap-3 royal-blue-gradient text-white">
          <img
            src={appearance.logoUrl}
            alt={appearance.siteName}
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-xl object-cover border-2 border-white/80 shrink-0 shadow-xs bg-white"
          />
          <span className="text-lg font-extrabold text-white tracking-tight truncate">
            {appearance.siteName}
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'royal-blue-gradient text-white font-bold shadow-sm'
                    : 'text-slate-600 hover:text-[#EA580C] hover:bg-orange-50'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'wheel' && (userProfile.inviteSpins || 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-bold">
                    {userProfile.inviteSpins}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-orange-100 space-y-3 bg-orange-50/50">
          <div className="px-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#1C1917] truncate">{userProfile.fullName}</span>
              <span className="px-2 py-0.5 rounded bg-orange-100 text-[#C2410C] text-[10px] font-bold">
                VIP{userProfile.vipLevel || 0}
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
              UID {userProfile.uidNumber} · {userProfile.mobile}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{navT.logout}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-24 lg:pb-0">
        {/* Vibrant Orange Top Bar */}
        <header className="sticky top-0 z-30 royal-blue-gradient text-white px-4 sm:px-8 h-14 flex items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle Menu"
              className="lg:hidden p-1.5 rounded-lg text-white hover:bg-white/15 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <img
              src={appearance.logoUrl}
              alt={appearance.siteName}
              referrerPolicy="no-referrer"
              className="lg:hidden w-8 h-8 rounded-lg object-cover border border-white/80 shrink-0 bg-white"
            />
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="font-extrabold text-white tracking-tight">{appearance.siteName}</span>
              <span className="hidden sm:inline text-white/50" aria-hidden="true">/</span>
              <span className="hidden sm:inline text-xs font-medium text-orange-100 truncate">
                {pageTitleMap[activePage]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigateWalletTab('deposit')}
              className="inline-flex items-center gap-2 pl-3 pr-1 py-1 rounded-full bg-white text-[#1C1917] hover:bg-orange-50 cursor-pointer shadow-xs"
            >
              <span className="text-xs font-mono font-extrabold text-[#1C1917] tabular-nums">
                ₹{userProfile.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#EA580C] text-white text-[10px] font-bold">
                + {getCopy(language).home.deposit}
              </span>
            </button>
          </div>
        </header>

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-b border-orange-200 px-4 py-3 space-y-1 shadow-md">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                    active ? 'royal-blue-gradient text-white font-bold' : 'text-slate-700 hover:bg-orange-50'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{navT.logout}</span>
            </button>
          </div>
        )}

        {/* Viewport Container */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-5 sm:py-7">
          <Suspense fallback={<div className="py-12 text-center text-xs text-slate-500">Loading...</div>}>
            {activePage === 'home' && (
              <HomePage
                user={userProfile}
                phoneToken={phoneToken}
                gameBets={gameBets}
                language={language}
                activeGame={activeGame}
                officialChannelUrl={paymentConfig.officialChannelUrl}
                supportChannelUrl={paymentConfig.supportChannelUrl}
                onSelectGame={handleSelectGame}
                onUserUpdated={handleUserPartialUpdate}
                onGameBetsUpdated={setGameBets}
                onSyncAccount={refreshAccount}
                onNavigateWallet={navigateWalletTab}
                onNavigatePage={navigateTo}
              />
            )}

            {activePage === 'activity' && (
              <ActivityPage
                user={userProfile}
                phoneToken={phoneToken}
                appearance={appearance}
                paymentConfig={paymentConfig}
                referrals={referrals}
                onUserUpdated={handleUserPartialUpdate}
                onSyncAccount={refreshAccount}
                onNavigateWallet={navigateWalletTab}
                onNavigatePage={navigateTo}
              />
            )}

            {activePage === 'wheel' && (
              <InviteWheelPage
                user={userProfile}
                phoneToken={phoneToken}
                referrals={referrals}
                onUserUpdated={handleUserPartialUpdate}
                onSyncAccount={refreshAccount}
                onNavigateWallet={navigateWalletTab}
                customDomainUrl={paymentConfig.customDomainUrl}
              />
            )}

            {activePage === 'promotion' && (
              <PromotionPage
                user={userProfile}
                phoneToken={phoneToken}
                referrals={referrals}
                onNavigatePage={navigateTo}
                onUserUpdated={handleUserPartialUpdate}
                onSyncAccount={refreshAccount}
                customDomainUrl={paymentConfig.customDomainUrl}
              />
            )}

            {activePage === 'account' && (
              <AccountPage
                user={userProfile}
                appearance={appearance}
                language={language}
                transactions={transactions}
                deposits={deposits}
                withdrawalsCount={withdrawals.length}
                gameBets={gameBets}
                onRefresh={refreshAccount}
                onToggleLanguage={toggleLanguage}
                onNavigatePage={navigateTo}
                onNavigateWallet={navigateWalletTab}
                onSignOut={handleSignOut}
              />
            )}

            {activePage === 'gifts' && (
              <GiftsPage
                user={userProfile}
                phoneToken={phoneToken}
                language={language}
                beneficiaries={beneficiaries}
                onNavigateBind={() => navigateWalletTab('withdraw')}
                onBack={() => navigateTo('account')}
                onUserUpdated={handleUserPartialUpdate}
                onSyncAccount={refreshAccount}
              />
            )}

            {activePage === 'notifications' && (
              <NotificationPage
                language={language}
                transactions={transactions}
                onToggleLanguage={toggleLanguage}
                onBack={() => navigateTo('account')}
              />
            )}

            {activePage === 'guide' && (
              <BeginnersGuidePage
                language={language}
                onToggleLanguage={toggleLanguage}
                onBack={() => navigateTo('account')}
              />
            )}

            {activePage === 'about' && (
              <AboutUsPage
                language={language}
                onToggleLanguage={toggleLanguage}
                onBack={() => navigateTo('account')}
              />
            )}

            {activePage === 'service' && (
              <SelfServicePage
                user={userProfile}
                phoneToken={phoneToken}
                appearance={appearance}
                paymentConfig={paymentConfig}
                beneficiaries={beneficiaries}
                onBack={() => navigateTo('account')}
                onBeneficiariesUpdated={setBeneficiaries}
              />
            )}

            {activePage === 'vip' && (
              <VipPage
                user={userProfile}
                phoneToken={phoneToken}
                appearance={appearance}
                onBack={() => navigateTo('account')}
                onUserUpdated={handleUserPartialUpdate}
                onSyncAccount={refreshAccount}
              />
            )}

            {activePage === 'wallet' && (
              <WalletPage
                user={userProfile}
                phoneToken={phoneToken}
                tokenSymbol={appearance.tokenSymbol}
                transactions={transactions}
                beneficiaries={beneficiaries}
                deposits={deposits}
                withdrawals={withdrawals}
                paymentConfig={paymentConfig}
                initialTab={walletTab}
                onUserUpdated={handleUserPartialUpdate}
                onBeneficiariesUpdated={setBeneficiaries}
                onDepositsUpdated={setDeposits}
                onWithdrawalsUpdated={setWithdrawals}
                onTransactionsUpdated={setTransactions}
                onRefreshTransactions={refreshAccount}
              />
            )}
          </Suspense>
        </main>

        <footer className="hidden lg:block px-6 py-4 border-t border-orange-100 bg-white text-center text-xs text-slate-500">
          {appearance.footerText}
        </footer>
      </div>

      {/* 5-Slot Mobile Bottom Nav with Raised Center Invite Wheel */}
      <nav
        aria-label="Primary Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-orange-100 h-16 px-2 grid grid-cols-5 items-center shadow-lg"
      >
        <button
          type="button"
          onClick={() => navigateTo('home')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            activePage === 'home' ? 'text-[#EA580C]' : 'text-slate-500'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>{navT.home}</span>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('activity')}
          className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            activePage === 'activity' ? 'text-[#EA580C]' : 'text-slate-500'
          }`}
        >
          <div className="relative">
            <Sparkles className="w-5 h-5" />
          </div>
          <span>{navT.activity}</span>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('wheel')}
          className="relative flex flex-col items-center justify-end h-full pb-1 cursor-pointer"
        >
          <div
            className={`-mt-6 w-12 h-12 rounded-full border-2 flex items-center justify-center shadow-lg transition-transform ${
              activePage === 'wheel'
                ? 'border-[#FACC15] scale-110'
                : 'border-amber-400'
            }`}
            style={{
              background:
                'conic-gradient(#EA580C 0deg 45deg, #FEF08A 45deg 90deg, #F97316 90deg 135deg, #FEF08A 135deg 180deg, #EA580C 180deg 225deg, #FEF08A 225deg 270deg, #F97316 270deg 315deg, #FEF08A 315deg 360deg)',
            }}
          >
            <span className="w-6 h-6 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 border border-orange-700 text-orange-950 text-[9px] font-black flex items-center justify-center">
              ₹200
            </span>
          </div>
          <span
            className={`text-[10px] font-bold mt-0.5 whitespace-nowrap ${
              activePage === 'wheel' ? 'text-[#EA580C]' : 'text-slate-700'
            }`}
          >
            {navT.get200}
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('promotion')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            activePage === 'promotion' ? 'text-[#EA580C]' : 'text-slate-500'
          }`}
        >
          <Award className="w-5 h-5" />
          <span>{navT.promotion}</span>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('account')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            activePage === 'account' ? 'text-[#EA580C]' : 'text-slate-500'
          }`}
        >
          <UserIcon className="w-5 h-5" />
          <span>{navT.account}</span>
        </button>
      </nav>

      <LoginNotificationModal
        open={showLoginNotice}
        supportChannelUrl={paymentConfig.supportChannelUrl}
        supportId={paymentConfig.supportId}
        officialChannelUrl={paymentConfig.officialChannelUrl}
        officialChannelId={paymentConfig.officialChannelId}
        onClose={() => setShowLoginNotice(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MaharajGamesApp />
    </ErrorBoundary>
  );
}
