import { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Coins, Crown, Gift, Lock, Sparkles } from 'lucide-react';
import { AppearanceSettings, UserProfile } from '../types';

interface VipPageProps {
  user: UserProfile;
  phoneToken: string | null;
  appearance: AppearanceSettings;
  onBack: () => void;
  onUserUpdated: (partial: Partial<UserProfile>) => void;
  onSyncAccount: () => Promise<void>;
}

const VIP_TIERS = [
  { level: 1, reqExp: 3000, levelUpReward: 60, monthlyReward: 30, rebate: '0.05%' },
  { level: 2, reqExp: 10000, levelUpReward: 180, monthlyReward: 60, rebate: '0.05%' },
  { level: 3, reqExp: 30000, levelUpReward: 690, monthlyReward: 180, rebate: '0.10%' },
  { level: 4, reqExp: 100000, levelUpReward: 1690, monthlyReward: 480, rebate: '0.10%' },
  { level: 5, reqExp: 300000, levelUpReward: 4888, monthlyReward: 1200, rebate: '0.10%' },
  { level: 6, reqExp: 800000, levelUpReward: 9888, monthlyReward: 2500, rebate: '0.15%' },
  { level: 7, reqExp: 1500000, levelUpReward: 16888, monthlyReward: 4500, rebate: '0.15%' },
  { level: 8, reqExp: 2500000, levelUpReward: 28888, monthlyReward: 8000, rebate: '0.15%' },
  { level: 9, reqExp: 3500000, levelUpReward: 48888, monthlyReward: 15000, rebate: '0.20%' },
  { level: 10, reqExp: 5000000, levelUpReward: 88888, monthlyReward: 30000, rebate: '0.30%' },
];

function getCurrentIstMonthKey(): string {
  // UTC + 05:30
  return new Date(Date.now() + 19800000).toISOString().slice(0, 7);
}

export function VipPage({
  user,
  phoneToken,
  appearance,
  onBack,
  onUserUpdated,
  onSyncAccount,
}: VipPageProps) {
  const userVipLevel = Math.min(10, Math.max(0, user.vipLevel || 0));
  const [selectedTierIdx, setSelectedTierIdx] = useState<number>(() =>
    userVipLevel >= 1 ? Math.min(9, userVipLevel - 1) : 0
  );
  const [subTab, setSubTab] = useState<'history' | 'rules'>('history');
  const [claimingKey, setClaimingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const tier = VIP_TIERS[selectedTierIdx] || VIP_TIERS[0];
  const curExp = user.vipExp || 0;
  const remaining = Math.max(0, tier.reqExp - curExp);
  const pct = Math.min(100, Math.round((curExp / tier.reqExp) * 100));
  const unlocked = curExp >= tier.reqExp || userVipLevel >= tier.level;

  const currentMonthKey = useMemo(() => getCurrentIstMonthKey(), []);
  const claimedLevels = user.claimedVipLevelRewards || [];
  const claimedMonths = user.claimedVipMonthlyRewards || [];
  const isSelectedLevelClaimed = claimedLevels.includes(tier.level);
  const isMonthlyClaimedThisMonth = claimedMonths.includes(currentMonthKey);
  const rebateAvailable = Number((user.rebateAccrued || 0).toFixed(2));

  const claimableLevelTiers = VIP_TIERS.filter(
    (t) => userVipLevel >= t.level && !claimedLevels.includes(t.level)
  );
  const canClaimMonthly = userVipLevel >= 1 && !isMonthlyClaimedThisMonth;
  const currentMonthlyReward = userVipLevel >= 1 ? VIP_TIERS[userVipLevel - 1]?.monthlyReward || 30 : 0;

  const handleClaimLevelReward = async (level: number) => {
    if (!phoneToken) {
      setFeedback({ type: 'error', text: 'Please sign in with your mobile number to claim VIP rewards.' });
      return;
    }
    setClaimingKey(`lvl_${level}`);
    setFeedback(null);
    try {
      const resp = await fetch('/api/vip/claim-level-reward', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${phoneToken}`,
        },
        body: JSON.stringify({ level }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        reward?: number;
        user?: UserProfile;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not claim level-up reward.' });
      } else {
        if (data.user) onUserUpdated(data.user);
        setFeedback({
          type: 'success',
          text: `VIP${level} Level-Up Reward +₹${Number(data.reward || 0).toFixed(2)} credited to your wallet!`,
        });
        await onSyncAccount();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Network error while claiming VIP reward.' });
    } finally {
      setClaimingKey(null);
    }
  };

  const handleClaimMonthlyReward = async () => {
    if (!phoneToken) {
      setFeedback({ type: 'error', text: 'Please sign in with your mobile number to claim monthly reward.' });
      return;
    }
    setClaimingKey('monthly');
    setFeedback(null);
    try {
      const resp = await fetch('/api/vip/claim-monthly-reward', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${phoneToken}`,
        },
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        reward?: number;
        level?: number;
        user?: UserProfile;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not claim monthly reward.' });
      } else {
        if (data.user) onUserUpdated(data.user);
        setFeedback({
          type: 'success',
          text: `VIP${data.level || userVipLevel} Monthly Reward +₹${Number(data.reward || 0).toFixed(2)} credited to your wallet!`,
        });
        await onSyncAccount();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Network error while claiming monthly reward.' });
    } finally {
      setClaimingKey(null);
    }
  };

  const handleClaimRebate = async () => {
    if (!phoneToken) {
      setFeedback({ type: 'error', text: 'Please sign in with your mobile number to claim rebate.' });
      return;
    }
    setClaimingKey('rebate');
    setFeedback(null);
    try {
      const resp = await fetch('/api/phone-user/claim-rebate', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${phoneToken}`,
        },
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        reward?: number;
        user?: UserProfile;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        setFeedback({ type: 'error', text: data.error || 'No rebate available to claim yet.' });
      } else {
        if (data.user) onUserUpdated(data.user);
        setFeedback({
          type: 'success',
          text: `Real-time VIP Rebate +₹${Number(data.reward || 0).toFixed(2)} credited to your wallet!`,
        });
        await onSyncAccount();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Network error while claiming rebate.' });
    } finally {
      setClaimingKey(null);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-[#EA580C] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          VIP Center
        </button>
        <span className="text-xs font-mono font-semibold text-[#EA580C]">1 INR Bet = 1 EXP</span>
      </div>

      {/* Royal Blue Top Banner */}
      <div className="royal-blue-gradient text-white rounded-3xl p-5 space-y-4 shadow-lg">
        <div className="flex items-center gap-4">
          <img
            src={appearance.logoUrl}
            alt={appearance.siteName}
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-full object-cover border-2 border-white shrink-0 bg-white"
          />
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold">
              VIP{userVipLevel}
            </span>
            <div className="text-base font-extrabold mt-1">{user.fullName}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white/15 border border-white/20 text-white rounded-2xl p-3.5 text-center backdrop-blur-sm">
            <div className="text-lg font-mono font-bold text-amber-300 tabular-nums">
              {curExp.toLocaleString()} EXP
            </div>
            <div className="text-xs text-orange-100 mt-0.5">My experience</div>
          </div>
          <div className="bg-white/15 border border-white/20 text-white rounded-2xl p-3.5 text-center backdrop-blur-sm">
            <div className="text-lg font-mono font-bold text-emerald-300 tabular-nums">
              ₹{rebateAvailable.toFixed(2)}
            </div>
            <div className="text-xs text-orange-100 mt-0.5">Claimable Rebate</div>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Ready-to-Claim VIP Rewards Summary */}
      {(claimableLevelTiers.length > 0 || canClaimMonthly || rebateAvailable >= 0.01) && (
        <div className="rounded-2xl bg-gradient-to-r from-amber-50 via-yellow-50 to-amber-50 border border-amber-300 p-4 space-y-2.5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-extrabold text-amber-950 flex items-center gap-2">
              <Gift className="w-4 h-4 text-amber-600" />
              <span>Ready to Claim VIP Rewards</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {claimableLevelTiers.map((t) => (
              <button
                key={t.level}
                type="button"
                disabled={claimingKey !== null}
                onClick={() => void handleClaimLevelReward(t.level)}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black shadow cursor-pointer disabled:opacity-60"
              >
                {claimingKey === `lvl_${t.level}`
                  ? 'Claiming...'
                  : `Claim VIP${t.level} Level-Up ₹${t.levelUpReward}`}
              </button>
            ))}
            {canClaimMonthly && (
              <button
                type="button"
                disabled={claimingKey !== null}
                onClick={() => void handleClaimMonthlyReward()}
                className="px-3.5 py-2 rounded-xl bg-[#EA580C] hover:bg-orange-700 text-white text-xs font-black shadow cursor-pointer disabled:opacity-60"
              >
                {claimingKey === 'monthly'
                  ? 'Claiming...'
                  : `Claim Monthly VIP${userVipLevel} ₹${currentMonthlyReward}`}
              </button>
            )}
            {rebateAvailable >= 0.01 && (
              <button
                type="button"
                disabled={claimingKey !== null}
                onClick={() => void handleClaimRebate()}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow cursor-pointer disabled:opacity-60"
              >
                {claimingKey === 'rebate'
                  ? 'Claiming...'
                  : `Claim Rebate ₹${rebateAvailable.toFixed(2)}`}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-center text-xs text-slate-600 shadow-sm">
        Claim your VIP Level-Up Bonus, Monthly Reward &amp; Real-Time Rebate directly below
      </div>

      {/* Tier Selector Tabs */}
      <div className="grid grid-cols-5 gap-2">
        {VIP_TIERS.map((t, idx) => {
          const tierUnlocked = userVipLevel >= t.level;
          const tierUnclaimed = tierUnlocked && !claimedLevels.includes(t.level);
          return (
            <button
              key={t.level}
              type="button"
              onClick={() => setSelectedTierIdx(idx)}
              className={`relative py-2 rounded-xl text-xs font-bold cursor-pointer ${
                selectedTierIdx === idx
                  ? 'royal-blue-gradient text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-[#F97316]'
              }`}
            >
              VIP{t.level}
              {tierUnclaimed && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 border-2 border-white" />
              )}
            </button>
          );
        })}
      </div>

      {/* Metallic Silver-Blue VIP Card */}
      <div className="rounded-2xl p-5 bg-gradient-to-br from-slate-100 via-blue-50 to-slate-200 border border-orange-200 text-slate-900 shadow-sm space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-[#EA580C]" />
              <span className="text-2xl font-black tracking-tight">VIP{tier.level}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  unlocked ? 'bg-emerald-100 text-emerald-700' : 'bg-orange-100 text-[#EA580C]'
                }`}
              >
                {unlocked ? 'Unlocked ✓' : 'Not open yet'}
              </span>
            </div>
            <p className="text-xs font-semibold text-slate-700">
              {unlocked
                ? `VIP${tier.level} requirement reached! Claim your rewards below.`
                : `Upgrading VIP${tier.level} requires ${remaining.toLocaleString()} EXP`}
            </p>
            <span className="inline-block px-2.5 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-bold text-slate-800">
              Bet ₹1 = 1 EXP
            </span>
          </div>

          <div className="w-16 h-16 rounded-full bg-white border-2 border-orange-200 flex items-center justify-center shrink-0 shadow-sm">
            <Sparkles className="w-8 h-8 text-[#EA580C]" />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="h-2.5 w-full rounded-full bg-slate-300/70 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#EA580C] transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs font-mono font-bold tabular-nums text-slate-700">
            <span>
              {curExp.toLocaleString()}/{tier.reqExp.toLocaleString()}
            </span>
            <span>{tier.reqExp.toLocaleString()} EXP to unlock</span>
          </div>
        </div>
      </div>

      {/* VIP Benefits & Claim Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Crown className="w-4 h-4 text-[#EA580C]" />
          <span>VIP{tier.level} Benefits &amp; Claim Rewards</span>
        </div>

        <div className="space-y-3">
          {/* 1. Level-Up Reward */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <Gift className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Level up reward</div>
                <div className="text-[11px] text-slate-500">
                  One-time cash bonus · ₹{tier.levelUpReward.toLocaleString()}
                </div>
              </div>
            </div>
            {userVipLevel >= tier.level ? (
              isSelectedLevelClaimed ? (
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold text-xs">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Claimed
                </span>
              ) : (
                <button
                  type="button"
                  disabled={claimingKey !== null}
                  onClick={() => void handleClaimLevelReward(tier.level)}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow cursor-pointer disabled:opacity-60 tabular-nums"
                >
                  {claimingKey === `lvl_${tier.level}` ? 'Claiming...' : `Claim ₹${tier.levelUpReward}`}
                </button>
              )
            ) : (
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-200/70 text-slate-600 font-mono font-bold text-xs tabular-nums">
                <Lock className="w-3.5 h-3.5" />
                ₹{tier.levelUpReward}
              </span>
            )}
          </div>

          {/* 2. Monthly Reward */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-yellow-50 text-yellow-600 flex items-center justify-center shrink-0">
                <Coins className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Monthly reward</div>
                <div className="text-[11px] text-slate-500">
                  Claim once every month ({currentMonthKey}) · ₹{tier.monthlyReward.toLocaleString()}
                </div>
              </div>
            </div>
            {userVipLevel >= 1 && userVipLevel === tier.level ? (
              isMonthlyClaimedThisMonth ? (
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold text-xs">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Claimed
                </span>
              ) : (
                <button
                  type="button"
                  disabled={claimingKey !== null}
                  onClick={() => void handleClaimMonthlyReward()}
                  className="px-4 py-2 rounded-xl royal-blue-gradient text-white font-black text-xs shadow cursor-pointer disabled:opacity-60 tabular-nums"
                >
                  {claimingKey === 'monthly' ? 'Claiming...' : `Claim ₹${tier.monthlyReward}`}
                </button>
              )
            ) : canClaimMonthly && userVipLevel >= 1 ? (
              <button
                type="button"
                disabled={claimingKey !== null}
                onClick={() => void handleClaimMonthlyReward()}
                className="px-3.5 py-2 rounded-xl bg-orange-50 border border-orange-200 text-[#EA580C] font-bold text-xs hover:bg-orange-100 cursor-pointer disabled:opacity-60 tabular-nums"
              >
                {claimingKey === 'monthly' ? 'Claiming...' : `Claim VIP${userVipLevel} ₹${currentMonthlyReward}`}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-200/70 text-slate-600 font-mono font-bold text-xs tabular-nums">
                <Lock className="w-3.5 h-3.5" />
                ₹{tier.monthlyReward}
              </span>
            )}
          </div>

          {/* 3. Real-Time Rebate */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Real-time rebate ({tier.rebate})</div>
                <div className="text-[11px] text-slate-500">
                  Ready to claim: <strong className="text-emerald-700 font-mono">₹{rebateAvailable.toFixed(2)}</strong>
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={claimingKey !== null || rebateAvailable < 0.01}
              onClick={() => void handleClaimRebate()}
              className={`px-4 py-2 rounded-xl text-xs font-black tabular-nums ${
                rebateAvailable >= 0.01
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow cursor-pointer'
                  : 'bg-orange-50 border border-orange-200 text-[#EA580C] opacity-75 cursor-not-allowed'
              }`}
            >
              {claimingKey === 'rebate'
                ? 'Claiming...'
                : rebateAvailable >= 0.01
                ? `Claim ₹${rebateAvailable.toFixed(2)}`
                : tier.rebate}
            </button>
          </div>
        </div>
      </div>

      {/* History | Rules */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="grid grid-cols-2 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`py-3 text-sm font-bold cursor-pointer ${
              subTab === 'history' ? 'bg-orange-50 text-[#EA580C] border-b-2 border-[#EA580C]' : 'text-slate-500'
            }`}
          >
            History
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rules')}
            className={`py-3 text-sm font-bold cursor-pointer ${
              subTab === 'rules' ? 'bg-orange-50 text-[#EA580C] border-b-2 border-[#EA580C]' : 'text-slate-500'
            }`}
          >
            Rules
          </button>
        </div>

        {subTab === 'history' ? (
          <div className="divide-y divide-slate-100 p-4">
            {(user.vipHistory || []).length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-500">
                Place bets in WinGo, K3, 5D, TrxWinGo, Kerala Lottery, Aviator, Mines, Plinko, Coin Flip, Dice, Limbo, or HiLo to earn 1 VIP EXP per ₹1 bet!
              </div>
            ) : (
              (user.vipHistory || []).slice(0, 15).map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-[#EA580C]">{item.title}</div>
                    <div className="text-slate-600 mt-0.5">{item.subtitle}</div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                      {new Date(item.createdAtMs).toLocaleString()}
                    </div>
                  </div>
                  <div className="font-mono font-bold text-emerald-600 tabular-nums">
                    {item.expChange > 0 ? `+${item.expChange} EXP` : 'Bonus'}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="p-5 space-y-2.5 text-xs text-slate-700 leading-relaxed">
            <div>1. Every ₹1 wagered on any Maharaj Games Lottery, Kerala Draw, or Mini Game grants <strong className="text-slate-900">1 VIP EXP</strong>.</div>
            <div>2. Reaching <strong className="text-slate-900">3,000 EXP</strong> upgrades your account to <strong className="text-[#EA580C]">VIP1</strong> — claim your Level-Up bonus and Monthly Reward directly on this page.</div>
            <div>3. Higher VIP tiers (VIP2–VIP10) unlock up to <strong className="text-[#EA580C]">₹88,888</strong> level-up bonuses, up to <strong className="text-[#EA580C]">₹30,000</strong> monthly rewards, and up to <strong className="text-[#EA580C]">0.30%</strong> real-time betting rebate.</div>
          </div>
        )}
      </div>
    </div>
  );
}
