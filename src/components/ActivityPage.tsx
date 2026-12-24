import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Download,
  ExternalLink,
  Flame,
  Gift,
  MessageCircle,
  ScrollText,
  Send,
  ShieldAlert,
  Sparkles,
  Star,
  Target,
  Trophy,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import {
  AppearanceSettings,
  AppPage,
  PlatformPaymentConfig,
  ReferralEntry,
  UserProfile,
} from '../types';

interface ActivityPageProps {
  user: UserProfile;
  phoneToken: string | null;
  appearance: AppearanceSettings;
  paymentConfig?: PlatformPaymentConfig;
  referrals?: ReferralEntry[];
  onUserUpdated: (partial: Partial<UserProfile>) => void;
  onSyncAccount: () => Promise<void>;
  onNavigateWallet: (tab: 'deposit' | 'withdraw') => void;
  onNavigatePage: (page: AppPage) => void;
}

type PromoView =
  | 'hub'
  | 'betting_tasks'
  | 'attendance'
  | 'points'
  | 'weekly_deposit'
  | 'weekly_card'
  | 'rebate'
  | 'loss_relief'
  | 'invitation'
  | 'deposit_tiers'
  | 'vip_reward'
  | 'streak'
  | 'video_agency';

const CHEST_CLOSED_IMG = '/src/assets/images/luxury_3d_chest_closed_1797452273806.jpg';
const CHEST_OPEN_IMG = '/src/assets/images/luxury_3d_chest_open_1797452274189.jpg';

const INVITE_BONUS_TIERS = [
  { tier: 1, invitees: 1, minRecharge: 300, reward: 38 },
  { tier: 2, invitees: 3, minRecharge: 300, reward: 158 },
  { tier: 3, invitees: 10, minRecharge: 500, reward: 580 },
  { tier: 4, invitees: 30, minRecharge: 800, reward: 1800 },
  { tier: 5, invitees: 50, minRecharge: 1200, reward: 2800 },
  { tier: 6, invitees: 75, minRecharge: 1200, reward: 4500 },
  { tier: 7, invitees: 100, minRecharge: 1200, reward: 5800 },
  { tier: 8, invitees: 200, minRecharge: 1200, reward: 11800 },
];

const ATTENDANCE_DAYS = [
  { day: 1, reward: 8, reqDeposit: 200 },
  { day: 2, reward: 10, reqDeposit: 200 },
  { day: 3, reward: 10, reqDeposit: 200 },
  { day: 4, reward: 26, reqDeposit: 500 },
  { day: 5, reward: 26, reqDeposit: 500 },
  { day: 6, reward: 26, reqDeposit: 500 },
  { day: 7, reward: 66, reqDeposit: 500 },
];

const WEEKLY_DEPOSIT_TIERS = [
  { req: 300, reward: 6 },
  { req: 500, reward: 12 },
  { req: 1000, reward: 20 },
  { req: 3000, reward: 36 },
  { req: 5000, reward: 66 },
  { req: 10000, reward: 86 },
  { req: 30000, reward: 116 },
  { req: 50000, reward: 166 },
  { req: 100000, reward: 466 },
  { req: 200000, reward: 566 },
  { req: 500000, reward: 1238 },
  { req: 1000000, reward: 8888 },
];

const BETTING_TASKS_CONFIG: Record<
  'daily' | 'weekly',
  Record<string, { label: string; tasks: { target: number; reward: number }[] }>
> = {
  daily: {
    lottery: {
      label: 'Lottery',
      tasks: [
        { target: 500, reward: 6 },
        { target: 5000, reward: 26 },
        { target: 50000, reward: 166 },
        { target: 500000, reward: 1066 },
      ],
    },
    slots: {
      label: 'Slots',
      tasks: [
        { target: 5000, reward: 10 },
        { target: 10000, reward: 16 },
        { target: 30000, reward: 56 },
        { target: 100000, reward: 166 },
      ],
    },
    casino: {
      label: 'Casino',
      tasks: [
        { target: 5000, reward: 10 },
        { target: 10000, reward: 16 },
        { target: 30000, reward: 56 },
        { target: 100000, reward: 166 },
      ],
    },
    rummy: {
      label: 'Rummy',
      tasks: [
        { target: 5000, reward: 10 },
        { target: 10000, reward: 16 },
        { target: 30000, reward: 56 },
        { target: 100000, reward: 166 },
      ],
    },
  },
  weekly: {
    lottery: {
      label: 'Lottery',
      tasks: [
        { target: 300, reward: 6 },
        { target: 30000, reward: 106 },
        { target: 300000, reward: 666 },
        { target: 3000000, reward: 6666 },
      ],
    },
    slots: {
      label: 'Slots',
      tasks: [
        { target: 1000, reward: 10 },
        { target: 50000, reward: 106 },
        { target: 500000, reward: 666 },
        { target: 5000000, reward: 5666 },
      ],
    },
    casino: {
      label: 'Casino',
      tasks: [
        { target: 2000, reward: 10 },
        { target: 100000, reward: 106 },
        { target: 1000000, reward: 666 },
      ],
    },
    rummy: {
      label: 'Rummy',
      tasks: [
        { target: 1000, reward: 10 },
        { target: 50000, reward: 106 },
        { target: 500000, reward: 666 },
        { target: 5000000, reward: 5666 },
      ],
    },
    sports: {
      label: 'Sports',
      tasks: [
        { target: 1000, reward: 10 },
        { target: 30000, reward: 106 },
        { target: 300000, reward: 666 },
        { target: 3000000, reward: 5666 },
      ],
    },
  },
};

const VIP_REWARD_TABLE = [
  { level: 1, exp: 3000, levelUp: 60, monthly: 30, rebate: '0.05%' },
  { level: 2, exp: 10000, levelUp: 180, monthly: 60, rebate: '0.05%' },
  { level: 3, exp: 30000, levelUp: 690, monthly: 180, rebate: '0.10%' },
  { level: 4, exp: 100000, levelUp: 1690, monthly: 480, rebate: '0.10%' },
  { level: 5, exp: 300000, levelUp: 4888, monthly: 1200, rebate: '0.10%' },
  { level: 6, exp: 800000, levelUp: 9888, monthly: 2500, rebate: '0.15%' },
  { level: 7, exp: 1500000, levelUp: 16888, monthly: 4500, rebate: '0.15%' },
  { level: 8, exp: 2500000, levelUp: 28888, monthly: 8000, rebate: '0.15%' },
  { level: 9, exp: 3500000, levelUp: 48888, monthly: 15000, rebate: '0.20%' },
  { level: 10, exp: 5000000, levelUp: 88888, monthly: 30000, rebate: '0.30%' },
];

function getCountdownToNextWeekday(targetDay: number, nowMs: number): string {
  const d = new Date(nowMs);
  const currentDay = d.getUTCDay();
  let diffDays = (targetDay - currentDay + 7) % 7;
  if (diffDays === 0) diffDays = 7;
  const target = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diffDays, 0, 0, 0)
  );
  const rem = Math.max(0, Math.floor((target.getTime() - nowMs) / 1000));
  const days = Math.floor(rem / 86400);
  const hrs = Math.floor((rem % 86400) / 3600);
  const mins = Math.floor((rem % 3600) / 60);
  const secs = rem % 60;
  return `${days}d ${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ActivityPage({
  user,
  phoneToken,
  appearance,
  paymentConfig,
  referrals = [],
  onUserUpdated,
  onSyncAccount,
  onNavigateWallet,
  onNavigatePage,
}: ActivityPageProps) {
  const [subView, setSubView] = useState<PromoView>('hub');
  const [taskScope, setTaskScope] = useState<'daily' | 'weekly'>('daily');
  const [taskCat, setTaskCat] = useState<string>('lottery');
  const [rebateCat, setRebateCat] = useState<'all' | 'lottery' | 'slots' | 'casino'>('all');
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showInviteRecord, setShowInviteRecord] = useState(false);
  const [attendanceDepositPopup, setAttendanceDepositPopup] = useState<number | null>(null);

  const [claimingAction, setClaimingAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const todayStr = new Date().toISOString().slice(0, 10);
  const alreadyAttendedToday = user.attendanceLastDate === todayStr;
  const attendanceStreak = user.attendanceDays || 0;
  const officialChannelUrl = paymentConfig?.officialChannelUrl || 'https://t.me/maharajoffical';
  const officialChannelId = paymentConfig?.officialChannelId || '@maharajoffical';
  const supportUrl = paymentConfig?.supportChannelUrl || 'https://t.me/maharajgamessupport';
  const supportId = paymentConfig?.supportId || '@maharajgamessupport';

  const runPostAction = async (
    key: string,
    endpoint: string,
    body: Record<string, unknown>,
    successMsgFn: (data: Record<string, unknown>) => string
  ) => {
    if (!phoneToken || claimingAction) return;
    setFeedback(null);
    setClaimingAction(key);
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${phoneToken}`,
        },
        body: JSON.stringify(body),
      });
      const data = (await resp.json()) as Record<string, unknown> & {
        ok?: boolean;
        user?: UserProfile;
        error?: string;
        requiresDeposit?: boolean;
        requiredAmount?: number;
      };
      if (!resp.ok || !data.ok || !data.user) {
        if (data.requiresDeposit && data.requiredAmount) {
          setAttendanceDepositPopup(Number(data.requiredAmount));
        } else {
          setFeedback({ type: 'error', text: String(data.error || 'Action could not be completed yet.') });
        }
        return;
      }
      onUserUpdated(data.user);
      await onSyncAccount();
      setFeedback({ type: 'success', text: successMsgFn(data) });
    } catch {
      setFeedback({ type: 'error', text: 'Network error. Please try again.' });
    } finally {
      setClaimingAction(null);
    }
  };

  const viewTitleMap: Record<PromoView, string> = {
    hub: `${appearance.siteName} Promotion`,
    betting_tasks: 'Betting Tasks',
    attendance: 'Attendance Bonus',
    points: 'Points Mission',
    weekly_deposit: 'Weekly Deposit Bonus',
    weekly_card: 'Weekly Card Pass',
    rebate: 'Real-Time Betting Rebate',
    loss_relief: 'Daily Loss Relief Fund',
    invitation: 'Invitation Bonus',
    deposit_tiers: '1st, 2nd & 3rd Deposit Bonus',
    vip_reward: 'VIP Upgrade Reward',
    streak: 'WinGo 1Min Win Streak Bonus',
    video_agency: 'Video Contest & Agency',
  };

  const accumulatedAttendance = ATTENDANCE_DAYS.slice(0, attendanceStreak).reduce((s, d) => s + d.reward, 0);
  const currentScopeTasks = BETTING_TASKS_CONFIG[taskScope];
  const activeTaskCat = currentScopeTasks[taskCat] ? taskCat : 'lottery';
  const thursdayReset = getCountdownToNextWeekday(4, nowMs);
  const saturdayReset = getCountdownToNextWeekday(6, nowMs);

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Top Sub-View / Hub Header */}
      {subView !== 'hub' ? (
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setSubView('hub');
              setFeedback(null);
              setShowRulesModal(false);
            }}
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-800 hover:text-[#EA580C] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {viewTitleMap[subView]}
          </button>
          <span className="text-xs font-mono font-semibold text-[#EA580C]">UID {user.uidNumber}</span>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              {appearance.siteName} Promotion Center
            </h1>
            <p className="text-xs text-slate-500">
              ₹30 Signup Bonus · Betting Tasks · Attendance · Points · Weekly Deposit · Loss Relief
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigatePage('wheel')}
            className="px-4 py-2 rounded-full royal-blue-gradient text-white font-bold text-xs cursor-pointer shadow-sm whitespace-nowrap"
          >
            ₹200 Cash Wheel (X{user.inviteSpins || 0})
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* ======================================================= */}
      {/* HUB VIEW                                                */}
      {/* ======================================================= */}
      {subView === 'hub' && (
        <div className="space-y-5">
          {/* 4 Primary Shortcut Grid */}
          <div className="grid grid-cols-4 gap-2.5">
            {[
              { id: 'betting_tasks' as const, label: 'Betting tasks', icon: Target, tint: 'bg-orange-50 text-[#EA580C]' },
              { id: 'attendance' as const, label: 'Attendance bonus', icon: CalendarCheck2, tint: 'bg-emerald-50 text-emerald-600' },
              { id: 'points' as const, label: 'Points mission', icon: Star, tint: 'bg-amber-50 text-amber-600' },
              { id: 'weekly_deposit' as const, label: 'Weekly deposit', icon: Wallet, tint: 'bg-sky-50 text-sky-600' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubView(item.id)}
                  className="bg-white border border-slate-200 hover:border-[#F97316] rounded-2xl p-3 flex flex-col items-center gap-2 text-center cursor-pointer shadow-xs transition-all"
                >
                  <span className={`w-10 h-10 rounded-xl ${item.tint} flex items-center justify-center`}>
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="text-[11px] font-bold text-slate-900 leading-tight">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Secondary Action Strip: Rebate & Daily Loss Relief Fund */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setSubView('rebate')}
              className="bg-white border border-slate-200 hover:border-[#EA580C] rounded-2xl p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer shadow-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center shrink-0">
                  <Coins className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900">Betting Rebate</div>
                  <div className="text-[11px] text-slate-500 font-mono truncate">
                    Ready: ₹{(user.rebateAccrued || 0).toFixed(2)}
                  </div>
                </div>
              </div>
              <Zap className="w-4 h-4 text-[#EA580C] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setSubView('loss_relief')}
              className="bg-white border border-slate-200 hover:border-[#EA580C] rounded-2xl p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer shadow-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900">Daily Loss Relief</div>
                  <div className="text-[11px] text-slate-500 truncate">Up to 7% Rescue Bonus</div>
                </div>
              </div>
              <Flame className="w-4 h-4 text-amber-500 shrink-0" />
            </button>
          </div>

          {/* 2 Feature Cards: Invitation Bonus & Weekly Card */}
          <div className="grid grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => setSubView('invitation')}
              className="rounded-2xl overflow-hidden bg-white border border-slate-200 hover:border-[#F97316] text-left cursor-pointer shadow-sm"
            >
              <div className="h-24 royal-blue-gradient flex flex-col items-center justify-center text-white px-3 text-center">
                <Users className="w-8 h-8 mb-1 text-amber-200" />
                <span className="text-xs font-extrabold">Up to ₹11,800</span>
              </div>
              <div className="p-3.5 space-y-1">
                <div className="text-sm font-bold text-slate-900">Invitation bonus</div>
                <div className="text-[11px] text-slate-500 leading-snug">
                  Earn progressive cash rewards as invited friends deposit
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSubView('weekly_card')}
              className="rounded-2xl overflow-hidden bg-white border border-slate-200 hover:border-[#F97316] text-left cursor-pointer shadow-sm"
            >
              <div className="h-24 bg-gradient-to-br from-[#0F172A] to-[#EA580C] flex flex-col items-center justify-center text-white px-3 text-center">
                <Calendar className="w-8 h-8 mb-1 text-amber-300" />
                <span className="text-xs font-extrabold">Daily Claim · 7 Days</span>
              </div>
              <div className="p-3.5 space-y-1">
                <div className="text-sm font-bold text-slate-900">Weekly Card</div>
                <div className="text-[11px] text-slate-500 leading-snug">
                  Activate ₹300 / ₹1,000 / ₹3,000 pass for ₹6–₹66 daily cash
                </div>
              </div>
            </button>
          </div>

          {/* All Activity Event Banners */}
          <div className="space-y-3">
            {[
              {
                key: 'deposit_tiers',
                title: 'Christmas Deposit Bonus Tiers (Up to +₹1,250)',
                subtitle: '₹100→+₹28 · ₹200→+₹56 · ₹300→+₹80 · ₹500→+₹100 · ₹1K→+₹200 · ₹2K→+₹350 · ₹3K→+₹500 · ₹5K→+₹1,250',
                tag: 'UP TO +₹1,250',
                onClick: () => setSubView('deposit_tiers'),
                gradient: 'from-[#EA580C] to-[#9A3412]',
              },
              {
                key: 'vip_reward',
                title: 'VIP Club Upgrade & Monthly Rebate Rewards',
                subtitle: 'Climb VIP 1 to VIP 10 — unlock up to ₹88,888 level-up cash & 0.30% real-time rebate',
                tag: 'VIP 1 – VIP 10',
                onClick: () => setSubView('vip_reward'),
                gradient: 'from-[#0F172A] to-[#EA580C]',
              },
              {
                key: 'streak',
                title: 'WinGo 1Min Win Streak Challenge',
                subtitle: 'Hit 3 to 15 consecutive wins on ₹10+ or ₹100+ tickets to claim ₹26 – ₹4,666 bonus',
                tag: 'UP TO ₹4,666',
                onClick: () => setSubView('streak'),
                gradient: 'from-[#C2410C] to-[#0284C7]',
              },
              {
                key: 'video_agency',
                title: 'Creative Video Contest & Agent Recruitment',
                subtitle: 'Earn ₹800 – ₹26,000 per promo video or become a salaried Maharaj Games Agent',
                tag: '₹800 – ₹26,000',
                onClick: () => setSubView('video_agency'),
                gradient: 'from-[#0F172A] to-[#C2410C]',
              },
            ].map((banner) => (
              <button
                key={banner.title}
                type="button"
                onClick={banner.onClick}
                className="w-full text-left rounded-2xl overflow-hidden bg-white border border-slate-200 hover:border-[#F97316] transition-all cursor-pointer shadow-sm"
              >
                <div className={`bg-gradient-to-r ${banner.gradient} px-5 py-4 flex items-center justify-between gap-4 text-white`}>
                  <div className="space-y-1">
                    <div className="text-[10px] font-bold tracking-wider uppercase text-amber-200">
                      Maharaj Games Event · {banner.tag}
                    </div>
                    <div className="text-base font-extrabold">{banner.title}</div>
                  </div>
                  {banner.key === 'streak' ? (
                    <div className="w-11 h-11 rounded-full bg-gradient-to-br from-rose-500 via-red-600 to-rose-800 border-2 border-white/80 flex items-center justify-center shrink-0 shadow-lg">
                      <span className="w-6 h-6 rounded-full bg-white text-red-700 font-black text-sm flex items-center justify-center shadow-inner">
                        8
                      </span>
                    </div>
                  ) : banner.key === 'video_agency' ? (
                    <svg viewBox="0 0 48 34" className="w-11 h-8 shrink-0 drop-shadow-md" aria-hidden="true">
                      <rect x="0" y="0" width="48" height="34" rx="9" fill="#FF0000" />
                      <polygon points="19,10 19,24 33,17" fill="#FFFFFF" />
                    </svg>
                  ) : banner.key === 'vip_reward' ? (
                    <Crown className="w-8 h-8 text-amber-300 shrink-0" />
                  ) : (
                    <Gift className="w-8 h-8 text-amber-300 shrink-0" />
                  )}
                </div>
                <div className="px-5 py-2.5 text-xs text-slate-600 font-medium">{banner.subtitle}</div>
              </button>
            ))}
          </div>

          {/* Official Telegram Channel & Gifts Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigatePage('gifts')}
              className="bg-white border border-slate-200 hover:border-[#EA580C] rounded-2xl p-4 flex items-center justify-between gap-3 text-left cursor-pointer shadow-xs"
            >
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center shrink-0">
                  <Gift className="w-5 h-5" />
                </span>
                <div>
                  <div className="text-sm font-bold text-slate-900">Gift Codes</div>
                  <div className="text-[11px] text-slate-500">Redeem channel gift codes instantly</div>
                </div>
              </div>
            </button>

            <a
              href={officialChannelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-white border border-orange-200 hover:border-[#EA580C] rounded-2xl p-4 flex items-center justify-between gap-3 shadow-xs"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center shrink-0">
                  <Send className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">Official Telegram</div>
                  <div className="text-xs font-mono font-semibold text-[#EA580C] truncate">
                    {officialChannelId} · {supportId}
                  </div>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-[#EA580C] shrink-0" />
            </a>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* 1. BETTING TASKS (Daily | Weekly, Reset Thursday)       */}
      {/* ======================================================= */}
      {subView === 'betting_tasks' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-1.5 grid grid-cols-2 gap-1.5 shadow-xs">
            <button
              type="button"
              onClick={() => setTaskScope('daily')}
              className={`py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                taskScope === 'daily' ? 'royal-blue-gradient text-white shadow' : 'text-slate-600'
              }`}
            >
              Daily Betting Tasks
            </button>
            <button
              type="button"
              onClick={() => setTaskScope('weekly')}
              className={`py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                taskScope === 'weekly' ? 'royal-blue-gradient text-white shadow' : 'text-slate-600'
              }`}
            >
              Weekly Betting Tasks
            </button>
          </div>

          <div className="royal-blue-gradient text-white rounded-2xl p-5 space-y-2 shadow">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold">
                {taskScope === 'daily' ? 'Daily Betting Tasks' : 'Weekly Betting Tasks'}
              </h2>
              <span className="inline-flex items-center gap-1 text-xs font-mono text-amber-200">
                <Clock className="w-3.5 h-3.5" />
                Reset (Thu): {thursdayReset}
              </span>
            </div>
            <p className="text-xs text-orange-100">
              Complete turnover milestones in Lottery, Slots, Casino, Rummy, or Sports to claim cash rewards.
            </p>
          </div>

          {/* Category Switcher */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {Object.entries(currentScopeTasks).map(([catKey, catInfo]) => (
              <button
                key={catKey}
                type="button"
                onClick={() => setTaskCat(catKey)}
                className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer ${
                  activeTaskCat === catKey
                    ? 'royal-blue-gradient text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:border-[#EA580C]'
                }`}
              >
                {catInfo.label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {currentScopeTasks[activeTaskCat].tasks.map((t) => {
              const taskKey = `${taskScope}:${activeTaskCat}:${t.target}`;
              const claimed = (user.claimedBettingTasks || []).includes(taskKey);
              const progress =
                taskScope === 'daily'
                  ? user.betByCategoryToday?.[activeTaskCat] || 0
                  : user.betByCategoryWeek?.[activeTaskCat] || 0;
              const pct = Math.min(100, Math.round((progress / t.target) * 100));
              const ready = !claimed && progress >= t.target;

              return (
                <div
                  key={taskKey}
                  className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900">
                      {currentScopeTasks[activeTaskCat].label} Bet ₹{t.target.toLocaleString()}
                    </span>
                    <span className="font-mono font-extrabold text-amber-600">+₹{t.reward.toLocaleString()}</span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-[#EA580C] rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] font-mono text-slate-500 tabular-nums">
                      <span>
                        ₹{Math.min(progress, t.target).toFixed(0)} / ₹{t.target.toLocaleString()}
                      </span>
                      <span>{pct}%</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={claimed || claimingAction === taskKey}
                    onClick={() =>
                      ready
                        ? void runPostAction(
                            taskKey,
                            '/api/phone-user/claim-betting-task',
                            { taskKey },
                            (d) => `Betting task reward claimed! +₹${Number(d.reward || t.reward).toFixed(2)} credited.`
                          )
                        : onNavigatePage('home')
                    }
                    className={`w-full py-2.5 rounded-full text-xs font-bold cursor-pointer ${
                      claimed
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-700 cursor-default'
                        : ready
                        ? 'royal-blue-gradient text-white shadow'
                        : 'bg-orange-50 border border-orange-200 text-[#EA580C]'
                    }`}
                  >
                    {claimed ? 'Claimed ✓' : ready ? `Claim ₹${t.reward}` : 'Go Play'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* 2. ATTENDANCE BONUS (₹8..₹66 + Game Rules + ! Popup)    */}
      {/* ======================================================= */}
      {subView === 'attendance' && (
        <div className="space-y-4">
          <div className="rounded-3xl royal-blue-gradient text-white p-5 space-y-3 shadow-lg">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold">Attendance bonus</h2>
                <p className="text-xs text-orange-100">Get rewards based on consecutive login &amp; deposit days</p>
              </div>
              <button
                type="button"
                onClick={() => setShowRulesModal((v) => !v)}
                className="px-3 py-1.5 rounded-full bg-white text-[#EA580C] text-xs font-bold cursor-pointer shrink-0"
              >
                Game Rules
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="px-3 py-1 rounded-lg bg-white/15 border border-white/20 text-xs font-bold">
                Attended consecutively {attendanceStreak} Day(s)
              </div>
              <div className="text-right">
                <div className="text-[11px] text-orange-100">Accumulated</div>
                <div className="text-2xl font-mono font-black tabular-nums">₹{accumulatedAttendance.toFixed(2)}</div>
              </div>
            </div>
          </div>

          {showRulesModal && (
            <div className="bg-white border border-orange-200 rounded-2xl p-4 text-xs text-slate-700 space-y-1.5 shadow-sm">
              <div className="flex items-center justify-between font-bold text-slate-900">
                <span>Attendance Rules</span>
                <button type="button" onClick={() => setShowRulesModal(false)} className="cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p>• Consecutive 7-day cycle resets if a day is missed.</p>
              <p>• Days 1–3 require ₹200 deposit on that day (Rewards: ₹8, ₹10, ₹10).</p>
              <p>• Days 4–7 require ₹500 deposit on that day (Rewards: ₹26, ₹26, ₹26, ₹66).</p>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            {ATTENDANCE_DAYS.slice(0, 6).map((item) => {
              const done = attendanceStreak >= item.day;
              return (
                <div
                  key={item.day}
                  className={`rounded-2xl p-4 text-center space-y-2 border shadow-xs ${
                    done ? 'bg-orange-50 border-[#EA580C]' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="font-mono font-bold text-sm text-slate-900">₹{item.reward.toFixed(2)}</div>
                  <div className="w-10 h-10 rounded-full mx-auto bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 font-black flex items-center justify-center shadow">
                    ₹
                  </div>
                  <div className="text-xs font-semibold text-slate-700">{item.day} Day</div>
                  <div className="text-[10px] text-slate-400">Dep ₹{item.reqDeposit}</div>
                </div>
              );
            })}
          </div>

          <div
            className={`rounded-2xl p-5 flex items-center justify-between border shadow-sm ${
              attendanceStreak >= 7 ? 'bg-orange-50 border-[#EA580C]' : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl royal-blue-gradient text-white flex items-center justify-center shadow-md">
                <Gift className="w-8 h-8" />
              </div>
              <div>
                <div className="text-xl font-mono font-black text-slate-900">₹66.00</div>
                <div className="text-xs text-slate-500">Day 7 Grand Attendance (Dep ₹500)</div>
              </div>
            </div>
            <span className="text-xs font-bold text-[#EA580C]">Day 7</span>
          </div>

          <button
            type="button"
            disabled={alreadyAttendedToday || claimingAction === 'attendance'}
            onClick={() =>
              void runPostAction(
                'attendance',
                '/api/phone-user/claim-attendance',
                {},
                (d) => `Day ${String(d.day)} Attendance claimed! +₹${Number(d.reward || 0).toFixed(2)} credited.`
              )
            }
            className="w-full py-3.5 rounded-full royal-blue-gradient text-white font-extrabold text-sm hover:opacity-95 disabled:opacity-60 cursor-pointer shadow-md"
          >
            {alreadyAttendedToday
              ? 'Today Attendance Claimed ✓'
              : claimingAction === 'attendance'
              ? 'Claiming...'
              : 'Attendance'}
          </button>
        </div>
      )}

      {/* ======================================================= */}
      {/* 3. POINTS MISSION (100/200/500/1000 Chests + Social)    */}
      {/* ======================================================= */}
      {subView === 'points' && (
        <div className="space-y-4">
          <div className="royal-blue-gradient text-white rounded-3xl p-5 flex items-center justify-between gap-4 shadow-lg">
            <div>
              <div className="text-xs text-orange-100">My Event Points</div>
              <div className="text-3xl font-mono font-black tabular-nums">{user.points || 0} pts</div>
            </div>
            <div className="text-right text-xs text-amber-200 font-mono">
              Resets weekly · {thursdayReset}
            </div>
          </div>

          {/* 4 Point Chests */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
            <h3 className="text-sm font-extrabold text-slate-900">Unlock Points Chests</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { pts: 100, reward: 10 },
                { pts: 200, reward: 25 },
                { pts: 500, reward: 66 },
                { pts: 1000, reward: 150 },
              ].map((c) => {
                const claimed = (user.claimedPointChests || []).includes(c.pts);
                const ready = !claimed && (user.points || 0) >= c.pts;
                return (
                  <button
                    key={c.pts}
                    type="button"
                    disabled={claimed || claimingAction === `ptc_${c.pts}`}
                    onClick={() =>
                      void runPostAction(
                        `ptc_${c.pts}`,
                        '/api/phone-user/claim-points-mission',
                        { action: 'chest', chestPoints: c.pts },
                        (d) => `Unlocked ${c.pts}pt chest! +₹${Number(d.reward || c.reward).toFixed(2)} credited.`
                      )
                    }
                    className={`rounded-2xl p-3 border text-center space-y-1.5 cursor-pointer ${
                      claimed
                        ? 'bg-emerald-50 border-emerald-200 opacity-80'
                        : ready
                        ? 'bg-orange-50 border-[#EA580C] shadow'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="w-14 h-10 mx-auto rounded-lg overflow-hidden bg-slate-950">
                      <img
                        src={claimed || ready ? CHEST_OPEN_IMG : CHEST_CLOSED_IMG}
                        alt={`${c.pts} pts chest`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="text-[11px] font-bold text-slate-600">{c.pts} pts</div>
                    <div className="font-mono font-extrabold text-sm text-[#EA580C]">₹{c.reward}</div>
                    <div className="text-[10px] font-bold text-slate-700">
                      {claimed ? 'Opened' : ready ? 'Claim' : 'Locked'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Social & Invite Missions */}
          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 shadow-xs">
            {[
              { key: 'follow_telegram', title: `Follow Official Telegram (${officialChannelId})`, pts: 66, url: officialChannelUrl },
              { key: 'follow_whatsapp', title: 'Follow Official WhatsApp Alerts', pts: 66 },
              { key: 'daily_invite_1', title: 'Invite 1 First-Deposit User', pts: 100 },
              { key: 'daily_invite_2', title: 'Invite 2 First-Deposit Users', pts: 200 },
              { key: 'daily_invite_3', title: 'Invite 3 First-Deposit Users', pts: 300 },
              { key: 'daily_invite_4', title: 'Invite 4 First-Deposit Users', pts: 400 },
              { key: 'daily_invite_5', title: 'Invite 5 First-Deposit Users', pts: 500 },
            ].map((m) => {
              const done = (user.completedSocialMissions || []).includes(m.key);
              return (
                <div key={m.key} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">{m.title}</div>
                    <div className="font-mono font-bold text-amber-600">+{m.pts} Points</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {m.url && (
                      <a
                        href={m.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-full border border-orange-200 text-[#EA580C] font-bold"
                      >
                        Open
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={done || claimingAction === `ptm_${m.key}`}
                      onClick={() =>
                        void runPostAction(
                          `ptm_${m.key}`,
                          '/api/phone-user/claim-points-mission',
                          { action: 'mission', missionKey: m.key },
                          () => `Collected +${m.pts} Points!`
                        )
                      }
                      className={`px-4 py-1.5 rounded-full font-bold cursor-pointer ${
                        done
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'royal-blue-gradient text-white'
                      }`}
                    >
                      {done ? 'Collected' : 'Collect'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* 4. WEEKLY DEPOSIT BONUS (12 Tiers, Reset Saturdays)     */}
      {/* ======================================================= */}
      {subView === 'weekly_deposit' && (
        <div className="space-y-4">
          <div className="royal-blue-gradient text-white rounded-3xl p-5 space-y-2 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Weekly Deposit Bonus</h2>
              <button
                type="button"
                onClick={() => setShowRulesModal((v) => !v)}
                className="px-3 py-1 rounded-full bg-white text-[#EA580C] text-xs font-bold cursor-pointer"
              >
                Rules
              </button>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1">
              <div className="text-2xl font-mono font-black tabular-nums">
                ₹{(user.weeklyDepositAmount || 0).toLocaleString()}
                <span className="text-xs font-sans font-normal text-orange-100 ml-2">deposited this week</span>
              </div>
              <span className="text-xs font-mono text-amber-200">Reset (Sat): {saturdayReset}</span>
            </div>
          </div>

          {showRulesModal && (
            <div className="bg-white border border-orange-200 rounded-2xl p-4 text-xs text-slate-700 shadow-xs">
              Accumulate approved deposits from Sunday to Saturday. Tap Receive on each unlocked milestone before the Saturday reset.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {WEEKLY_DEPOSIT_TIERS.map((tier) => {
              const claimed = (user.claimedWeeklyDepositTiers || []).includes(tier.req);
              const cur = user.weeklyDepositAmount || 0;
              const ready = !claimed && cur >= tier.req;
              return (
                <div
                  key={tier.req}
                  className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-xs"
                >
                  <div>
                    <div className="text-xs text-slate-500 font-semibold">
                      Deposit ₹{tier.req.toLocaleString()}
                    </div>
                    <div className="text-lg font-mono font-black text-[#EA580C]">+₹{tier.reward.toLocaleString()}</div>
                    <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                      ₹{Math.min(cur, tier.req).toLocaleString()} / ₹{tier.req.toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={claimed || claimingAction === `wk_${tier.req}`}
                    onClick={() =>
                      ready
                        ? void runPostAction(
                            `wk_${tier.req}`,
                            '/api/phone-user/claim-weekly-deposit',
                            { tierDeposit: tier.req },
                            (d) => `Weekly deposit milestone claimed! +₹${Number(d.reward || tier.reward).toLocaleString()} credited.`
                          )
                        : onNavigateWallet('deposit')
                    }
                    className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer ${
                      claimed
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : ready
                        ? 'royal-blue-gradient text-white shadow'
                        : 'bg-orange-50 text-[#EA580C] border border-orange-200'
                    }`}
                  >
                    {claimed ? 'Received' : ready ? 'Receive' : 'Deposit'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* 5. WEEKLY CARD PASS (₹300 / ₹1000 / ₹3000)              */}
      {/* ======================================================= */}
      {subView === 'weekly_card' && (
        <div className="space-y-4">
          <div className="royal-blue-gradient text-white rounded-3xl p-5 space-y-2 shadow-lg">
            <h2 className="text-lg font-extrabold">Weekly Card Pass (7-Day Daily Cash)</h2>
            <p className="text-xs text-orange-100">
              Activate a 7-day pass with your wallet balance to claim guaranteed daily cash every 24 hours.
            </p>
          </div>

          {user.weeklyCard && user.weeklyCard.daysClaimed < 7 && (
            <div className="bg-white border border-orange-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
              <div>
                <div className="text-xs font-bold text-[#EA580C]">
                  Active ₹{user.weeklyCard.tier} Weekly Card
                </div>
                <div className="text-lg font-mono font-black text-slate-900 mt-0.5">
                  +₹{user.weeklyCard.dailyReward}/day · Day {user.weeklyCard.daysClaimed}/7
                </div>
              </div>
              <button
                type="button"
                disabled={
                  user.weeklyCard.lastClaimDate === todayStr || claimingAction === 'wc_claim'
                }
                onClick={() =>
                  void runPostAction(
                    'wc_claim',
                    '/api/phone-user/weekly-card',
                    { action: 'claim' },
                    (d) => `Weekly Card daily cash claimed! +₹${Number(d.reward || 0)} credited.`
                  )
                }
                className="px-5 py-2.5 rounded-full royal-blue-gradient text-white text-xs font-bold disabled:opacity-50 cursor-pointer shadow"
              >
                {user.weeklyCard.lastClaimDate === todayStr ? 'Claimed Today ✓' : 'Claim Daily Cash'}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { tier: 300, daily: 6, total: 42 },
              { tier: 1000, daily: 20, total: 140 },
              { tier: 3000, daily: 66, total: 462 },
            ].map((card) => (
              <div
                key={card.tier}
                className="bg-white border border-slate-200 rounded-2xl p-5 text-center space-y-3 shadow-xs"
              >
                <div className="text-xs font-bold text-slate-500">7-Day Pass</div>
                <div className="text-2xl font-mono font-black text-slate-900">₹{card.tier.toLocaleString()}</div>
                <div className="text-xs text-[#EA580C] font-bold">
                  +₹{card.daily}/day (Total ₹{card.total} bonus)
                </div>
                <button
                  type="button"
                  disabled={claimingAction === `wcbuy_${card.tier}`}
                  onClick={() =>
                    void runPostAction(
                      `wcbuy_${card.tier}`,
                      '/api/phone-user/weekly-card',
                      { action: 'buy', tier: card.tier },
                      (d) => `Activated ₹${card.tier} Weekly Card! Day 1 (+₹${Number(d.reward || card.daily)}) credited.`
                    )
                  }
                  className="w-full py-2.5 rounded-full royal-blue-gradient text-white text-xs font-bold cursor-pointer shadow"
                >
                  Activate ₹{card.tier}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* 6. REBATE PAGE                                          */}
      {/* ======================================================= */}
      {subView === 'rebate' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {(['all', 'lottery', 'slots', 'casino'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setRebateCat(cat)}
                className={`px-4 py-2 rounded-full text-xs font-bold capitalize cursor-pointer ${
                  rebateCat === cat
                    ? 'royal-blue-gradient text-white'
                    : 'bg-white border border-slate-200 text-slate-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="royal-blue-gradient text-white rounded-3xl p-6 space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-orange-100">Available Real-Time Betting Rebate</div>
                <div className="text-3xl font-mono font-black tabular-nums mt-1">
                  ₹{(user.rebateAccrued || 0).toFixed(2)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-orange-100">VIP Level {user.vipLevel || 0}</div>
                <div className="text-base font-mono font-extrabold text-amber-300">
                  {VIP_REWARD_TABLE[Math.max(0, (user.vipLevel || 1) - 1)]?.rebate || '0.05%'} Rate
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center text-xs">
              <div className="p-3 rounded-xl bg-white/15 border border-white/20">
                <div className="font-mono font-bold text-base">₹{(user.rebateTodayAmount || 0).toFixed(2)}</div>
                <div className="text-orange-100">Today Rebate</div>
              </div>
              <div className="p-3 rounded-xl bg-white/15 border border-white/20">
                <div className="font-mono font-bold text-base">₹{(user.totalRebateClaimed || 0).toFixed(2)}</div>
                <div className="text-orange-100">Total Rebate</div>
              </div>
            </div>

            <button
              type="button"
              disabled={claimingAction === 'rebate'}
              onClick={() =>
                void runPostAction(
                  'rebate',
                  '/api/phone-user/claim-rebate',
                  {},
                  (d) => `One-Click Rebate claimed! +₹${Number(d.reward || 0).toFixed(2)} credited.`
                )
              }
              className="w-full py-3 rounded-full bg-white text-[#EA580C] font-extrabold text-sm shadow cursor-pointer hover:bg-orange-50"
            >
              {claimingAction === 'rebate' ? 'Claiming...' : 'One-Click Rebate'}
            </button>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* 7. DAILY LOSS RELIEF FUND                               */}
      {/* ======================================================= */}
      {subView === 'loss_relief' && (
        <div className="space-y-4">
          <div className="royal-blue-gradient text-white rounded-3xl p-5 space-y-2 shadow-lg">
            <h2 className="text-lg font-extrabold">Daily Loss Relief Fund (Support Funds)</h2>
            <p className="text-xs text-orange-100">
              Tracked Daily Net Loss: <strong className="font-mono text-amber-200">₹{(user.dailyLossAmount || 0).toFixed(2)}</strong>
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-bold">Daily Loss Range</th>
                  <th className="py-3 px-4 text-right font-bold">Cashback Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[
                  { range: '₹100 – ₹2,999', pct: '2%' },
                  { range: '₹3,000 – ₹7,999', pct: '3%' },
                  { range: '₹8,000 – ₹19,999', pct: '4%' },
                  { range: '₹20,000 – ₹49,999', pct: '5%' },
                  { range: '₹50,000+', pct: '7%' },
                ].map((r) => (
                  <tr key={r.range}>
                    <td className="py-2.5 px-4 font-mono text-slate-900">{r.range}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-[#EA580C]">{r.pct}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            disabled={user.lossReliefLastDate === todayStr || claimingAction === 'loss_relief'}
            onClick={() =>
              void runPostAction(
                'loss_relief',
                '/api/phone-user/claim-loss-relief',
                {},
                (d) => `Daily Loss Relief claimed! +₹${Number(d.reward || 0).toFixed(2)} credited (3x wager applied).`
              )
            }
            className="w-full py-3.5 rounded-full royal-blue-gradient text-white font-extrabold text-sm cursor-pointer disabled:opacity-50 shadow"
          >
            {user.lossReliefLastDate === todayStr ? 'Relief Claimed Today ✓' : 'Claim Loss Relief'}
          </button>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 text-xs text-slate-600 space-y-1.5">
            <div className="font-bold text-slate-900">Support Funds Rules</div>
            <p>1. Minimum ₹100 daily net loss qualifies for relief cashback.</p>
            <p>2. Maximum single daily relief cap is ₹5,000.00.</p>
            <p>3. Relief funds carry a 3x turnover requirement before withdrawal.</p>
            <p>4. Can be claimed once every 24 hours across active Maharaj Games sessions.</p>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* 8. INVITATION BONUS (Tiers 1 - 8)                       */}
      {/* ======================================================= */}
      {subView === 'invitation' && (
        <div className="space-y-4">
          <div className="rounded-2xl royal-blue-gradient text-white p-5 space-y-3 shadow-md">
            <div>
              <h2 className="text-lg font-extrabold">Invite friends and deposit</h2>
              <p className="text-xs text-orange-100">
                Both you and your team earn rewards as your invited friends recharge.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowRulesModal((v) => !v)}
                className="py-2 px-3 rounded-xl bg-white text-slate-900 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ScrollText className="w-4 h-4 text-[#EA580C]" />
                Rules
              </button>
              <button
                type="button"
                onClick={() => setShowInviteRecord((v) => !v)}
                className="py-2 px-3 rounded-xl bg-white text-slate-900 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Users className="w-4 h-4 text-amber-500" />
                Records ({referrals.length})
              </button>
            </div>
          </div>

          {showRulesModal && (
            <div className="bg-white border border-orange-200 rounded-2xl p-4 text-xs text-slate-700 shadow-xs">
              Share your UID link from the Agent tab. Each invited member who completes a qualifying deposit unlocks progressive rewards up to ₹11,800.
            </div>
          )}

          {showInviteRecord && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 text-xs space-y-2 shadow-xs">
              <div className="font-bold text-slate-900">Invited Members ({referrals.length})</div>
              {referrals.length === 0 ? (
                <div className="text-slate-500">No invited members recorded yet.</div>
              ) : (
                referrals.map((r) => (
                  <div key={r.uid} className="py-1.5 flex justify-between border-t border-slate-100">
                    <span>{r.fullName}</span>
                    <span className="font-mono text-slate-500">
                      {r.joinedAtMs ? new Date(r.joinedAtMs).toLocaleDateString() : 'Active'}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          <div className="space-y-3">
            {INVITE_BONUS_TIERS.map((tier) => {
              const claimed = (user.claimedInviteTiers || []).includes(tier.tier);
              const invCount = user.referralCount || 0;
              const depCount = user.qualifyingInviteDepositsCount || 0;
              const ready = !claimed && invCount >= tier.invitees && depCount >= tier.invitees;
              return (
                <div key={tier.tier} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-[#EA580C]">Bonus Tier {tier.tier}</span>
                    <span className="font-mono font-extrabold text-sm text-amber-600">
                      ₹{tier.reward.toLocaleString()}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 text-xs text-slate-600">
                    <span>Invitees: {Math.min(invCount, tier.invitees)}/{tier.invitees}</span>
                    <span className="text-right">Deposits (₹{tier.minRecharge}+): {Math.min(depCount, tier.invitees)}/{tier.invitees}</span>
                  </div>
                  <button
                    type="button"
                    disabled={claimed || claimingAction === `inv_${tier.tier}`}
                    onClick={() =>
                      void runPostAction(
                        `inv_${tier.tier}`,
                        '/api/phone-user/claim-invite-bonus',
                        { tier: tier.tier },
                        (d) => `Invitation Bonus ${tier.tier} claimed! +₹${Number(d.reward || tier.reward).toFixed(2)} credited.`
                      )
                    }
                    className={`w-full py-2.5 rounded-full text-xs font-bold cursor-pointer ${
                      claimed
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : ready
                        ? 'royal-blue-gradient text-white'
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                    }`}
                  >
                    {claimed ? 'Received ✓' : ready ? `Claim ₹${tier.reward}` : 'Unfinished'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* 9. 1ST, 2ND & 3RD DEPOSIT BONUS                         */}
      {/* ======================================================= */}
      {subView === 'deposit_tiers' && (
        <div className="space-y-4">
          <div className="royal-blue-gradient text-white rounded-3xl p-5 space-y-2 shadow-lg">
            <h2 className="text-lg font-extrabold">Deposit Bonus Tiers — Up to +₹1,250 Extra</h2>
            <p className="text-xs text-orange-100">
              Earn instant extra bonus cash on every qualifying approved deposit! Higher deposits unlock bigger bonuses automatically.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4">Deposit Amount</th>
                  <th className="py-3 px-4 text-right">Bonus Cash</th>
                  <th className="py-3 px-4 text-right">Total Credited</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {[
                  { dep: 100, bonus: 28 },
                  { dep: 200, bonus: 56 },
                  { dep: 300, bonus: 80 },
                  { dep: 500, bonus: 100 },
                  { dep: 1000, bonus: 200 },
                  { dep: 2000, bonus: 350 },
                  { dep: 3000, bonus: 500 },
                  { dep: 5000, bonus: 1250 },
                ].map((r) => (
                  <tr key={r.dep} className={r.dep === 5000 ? 'bg-orange-50/70' : ''}>
                    <td className="py-2.5 px-4 font-bold text-slate-900">₹{r.dep.toLocaleString()}</td>
                    <td className="py-2.5 px-4 text-right text-emerald-600 font-bold">+₹{r.bonus.toLocaleString()}</td>
                    <td className="py-2.5 px-4 text-right text-[#EA580C] font-bold">₹{(r.dep + r.bonus).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            onClick={() => onNavigateWallet('deposit')}
            className="w-full py-3.5 rounded-full royal-blue-gradient text-white font-extrabold text-sm cursor-pointer shadow"
          >
            Deposit Now
          </button>
        </div>
      )}

      {/* ======================================================= */}
      {/* 10. VIP UPGRADE REWARD TABLE                            */}
      {/* ======================================================= */}
      {subView === 'vip_reward' && (
        <div className="space-y-4">
          <div className="royal-blue-gradient text-white rounded-3xl p-5 flex items-center justify-between gap-4 shadow-lg">
            <div>
              <h2 className="text-lg font-extrabold">VIP 1 – VIP 10 Upgrade Rewards</h2>
              <p className="text-xs text-orange-100">Every ₹1 wagered = +1 VIP EXP across all games.</p>
            </div>
            <Crown className="w-10 h-10 text-amber-300 shrink-0" />
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-3">Level</th>
                  <th className="py-3 px-3 text-right">Required EXP</th>
                  <th className="py-3 px-3 text-right">Level Up</th>
                  <th className="py-3 px-3 text-right">Monthly</th>
                  <th className="py-3 px-3 text-right">Rebate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {VIP_REWARD_TABLE.map((row) => (
                  <tr key={row.level}>
                    <td className="py-2.5 px-3 font-bold text-[#EA580C]">VIP{row.level}</td>
                    <td className="py-2.5 px-3 text-right text-slate-700">{row.exp.toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-amber-600">₹{row.levelUp.toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right text-emerald-600 font-bold">₹{row.monthly.toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900">{row.rebate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            onClick={() => onNavigatePage('vip')}
            className="w-full py-3 rounded-full royal-blue-gradient text-white font-bold text-xs cursor-pointer shadow"
          >
            Open My VIP Club Status
          </button>
        </div>
      )}

      {/* ======================================================= */}
      {/* 11. WINGO 1MIN WIN STREAK BONUS                         */}
      {/* ======================================================= */}
      {subView === 'streak' && (
        <div className="space-y-4">
          <div className="royal-blue-gradient text-white rounded-3xl p-5 space-y-2 shadow-lg">
            <h2 className="text-lg font-extrabold">WinGo 1Min Win Streak Bonus</h2>
            <p className="text-xs text-orange-100">
              Current WinGo Streak: <strong className="font-mono text-amber-300">{user.wingoWinStreak || 0} Consecutive Wins</strong>
            </p>
          </div>

          {[
            {
              title: '₹10+ Per Bet Streak Rewards',
              items: [
                { key: '10_5', streak: 5, reward: 26 },
                { key: '10_8', streak: 8, reward: 86 },
                { key: '10_10', streak: 10, reward: 266 },
                { key: '10_15', streak: 15, reward: 766 },
              ],
            },
            {
              title: '₹100+ High-Roller Streak Rewards',
              items: [
                { key: '100_3', streak: 3, reward: 26 },
                { key: '100_5', streak: 5, reward: 106 },
                { key: '100_8', streak: 8, reward: 566 },
                { key: '100_15', streak: 15, reward: 4666 },
              ],
            },
          ].map((group) => (
            <div key={group.title} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
              <div className="text-sm font-extrabold text-slate-900">{group.title}</div>
              <div className="grid grid-cols-2 gap-2.5">
                {group.items.map((item) => {
                  const claimed = (user.claimedStreakTiers || []).includes(item.key);
                  const ready = !claimed && (user.wingoWinStreak || 0) >= item.streak;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      disabled={claimed || claimingAction === `stk_${item.key}`}
                      onClick={() =>
                        void runPostAction(
                          `stk_${item.key}`,
                          '/api/phone-user/claim-streak-bonus',
                          { tierKey: item.key },
                          (d) => `Win Streak Bonus claimed! +₹${Number(d.reward || item.reward).toLocaleString()} credited.`
                        )
                      }
                      className={`p-3 rounded-xl border text-left space-y-1 cursor-pointer ${
                        claimed
                          ? 'bg-emerald-50 border-emerald-200'
                          : ready
                          ? 'bg-orange-50 border-[#EA580C]'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-700">{item.streak} Consecutive Wins</div>
                      <div className="font-mono font-black text-base text-[#EA580C]">+₹{item.reward.toLocaleString()}</div>
                      <div className="text-[10px] font-bold text-slate-500">
                        {claimed ? 'Claimed ✓' : ready ? 'Tap to Claim' : `${user.wingoWinStreak || 0}/${item.streak} wins`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ======================================================= */}
      {/* 12. CREATIVE VIDEO CONTEST & AGENT RECRUITMENT          */}
      {/* ======================================================= */}
      {subView === 'video_agency' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
            <div className="flex items-center gap-2.5 text-base font-extrabold text-slate-900">
              <svg viewBox="0 0 36 26" className="w-7 h-5 shrink-0" aria-hidden="true">
                <rect x="0" y="0" width="36" height="26" rx="7" fill="#FF0000" />
                <polygon points="14,7.5 14,18.5 24,13" fill="#FFFFFF" />
              </svg>
              <span>Creative Video Contest (₹800 – ₹26,000)</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Publish an original Maharaj Games YouTube showcase or gameplay video with your UID invitation link. Earn between ₹800 and ₹26,000 depending on verified views &amp; engagement!
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
            <div className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <Crown className="w-5 h-5 text-amber-500" />
              <span>Official Agent Recruitment Program</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Grow your Maharaj Games team with 16-tier invite chests (up to ₹166,666) plus daily agency salary support. Contact our official Telegram Agent Desk to verify your channel.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <a
                href={supportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-2.5 rounded-full royal-blue-gradient text-white font-bold text-xs inline-flex items-center gap-1.5 shadow"
              >
                <MessageCircle className="w-4 h-4" />
                Apply on Telegram ({supportId})
              </a>
              <button
                type="button"
                onClick={() => onNavigatePage('promotion')}
                className="px-5 py-2.5 rounded-full bg-orange-50 border border-orange-200 text-[#EA580C] font-bold text-xs cursor-pointer"
              >
                Open Agent Center
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Centered ! Deposit Prompt Modal for Attendance */}
      {attendanceDepositPopup !== null && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white border border-slate-200 p-6 text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 mx-auto rounded-full bg-amber-50 border-4 border-amber-100 text-amber-500 flex items-center justify-center">
              <span className="text-3xl font-black leading-none">!</span>
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-extrabold text-slate-900">Daily Deposit Required</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Complete at least <strong className="font-mono text-[#EA580C]">₹{attendanceDepositPopup}.00</strong> deposit today to claim your consecutive Attendance bonus!
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setAttendanceDepositPopup(null)}
                className="py-2.5 rounded-full border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Later
              </button>
              <button
                type="button"
                onClick={() => {
                  setAttendanceDepositPopup(null);
                  onNavigateWallet('deposit');
                }}
                className="py-2.5 rounded-full royal-blue-gradient text-white text-xs font-bold cursor-pointer shadow"
              >
                Deposit Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
