import { useState } from 'react';
import { ArrowLeft, Coins, Crown, Gift, Sparkles } from 'lucide-react';
import { AppearanceSettings, UserProfile } from '../types';

interface VipPageProps {
  user: UserProfile;
  appearance: AppearanceSettings;
  onBack: () => void;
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

export function VipPage({ user, appearance, onBack }: VipPageProps) {
  const [selectedTierIdx, setSelectedTierIdx] = useState(0);
  const [subTab, setSubTab] = useState<'history' | 'rules'>('history');

  const tier = VIP_TIERS[selectedTierIdx] || VIP_TIERS[0];
  const curExp = user.vipExp || 0;
  const remaining = Math.max(0, tier.reqExp - curExp);
  const pct = Math.min(100, Math.round((curExp / tier.reqExp) * 100));
  const unlocked = curExp >= tier.reqExp;

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-[#1D4ED8] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          VIP Center
        </button>
        <span className="text-xs font-mono font-semibold text-[#1D4ED8]">1 INR Bet = 1 EXP</span>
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
              VIP{user.vipLevel || 0}
            </span>
            <div className="text-base font-extrabold mt-1">{user.fullName}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white/15 border border-white/20 text-white rounded-2xl p-3.5 text-center backdrop-blur-sm">
            <div className="text-lg font-mono font-bold text-amber-300 tabular-nums">
              {curExp.toLocaleString()} EXP
            </div>
            <div className="text-xs text-blue-100 mt-0.5">My experience</div>
          </div>
          <div className="bg-white/15 border border-white/20 text-white rounded-2xl p-3.5 text-center backdrop-blur-sm">
            <div className="text-lg font-mono font-bold text-white tabular-nums">1st Monthly</div>
            <div className="text-xs text-blue-100 mt-0.5">Payout time</div>
          </div>
        </div>
      </div>

      <div className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-center text-xs text-slate-600 shadow-sm">
        VIP level rewards are settled at 02:00 on the 1st of every month · Instant level-up credit active
      </div>

      {/* Tier Selector Tabs */}
      <div className="grid grid-cols-5 gap-2">
        {VIP_TIERS.map((t, idx) => (
          <button
            key={t.level}
            type="button"
            onClick={() => setSelectedTierIdx(idx)}
            className={`py-2 rounded-xl text-xs font-bold cursor-pointer ${
              selectedTierIdx === idx
                ? 'royal-blue-gradient text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:border-[#2563EB]'
            }`}
          >
            VIP{t.level}
          </button>
        ))}
      </div>

      {/* Metallic Silver-Blue VIP Card */}
      <div className="rounded-2xl p-5 bg-gradient-to-br from-slate-100 via-blue-50 to-slate-200 border border-blue-200 text-slate-900 shadow-sm space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-[#1D4ED8]" />
              <span className="text-2xl font-black tracking-tight">VIP{tier.level}</span>
              <span className="px-2 py-0.5 rounded-full bg-blue-100 text-[#1D4ED8] text-[11px] font-bold">
                {unlocked ? 'Unlocked ✓' : 'Not open yet'}
              </span>
            </div>
            <p className="text-xs font-semibold text-slate-700">
              {unlocked
                ? `VIP${tier.level} requirement reached!`
                : `Upgrading VIP${tier.level} requires ${remaining.toLocaleString()} EXP`}
            </p>
            <span className="inline-block px-2.5 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-bold text-slate-800">
              Bet ₹1 = 1 EXP
            </span>
          </div>

          <div className="w-16 h-16 rounded-full bg-white border-2 border-blue-200 flex items-center justify-center shrink-0 shadow-sm">
            <Sparkles className="w-8 h-8 text-[#1D4ED8]" />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="h-2.5 w-full rounded-full bg-slate-300/70 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#1D4ED8] transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs font-mono font-bold tabular-nums text-slate-700">
            <span>
              {curExp.toLocaleString()}/{tier.reqExp.toLocaleString()}
            </span>
            <span>{tier.reqExp.toLocaleString()} EXP can be leveled up</span>
          </div>
        </div>
      </div>

      {/* VIP Benefits Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Crown className="w-4 h-4 text-[#1D4ED8]" />
          <span>VIP{tier.level} Benefits level</span>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Gift className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Level up rewards</div>
                <div className="text-[11px] text-slate-500">Each account can only receive 1 time</div>
              </div>
            </div>
            <div className="px-3.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 font-mono font-bold text-xs tabular-nums">
              ₹{tier.levelUpReward}
            </div>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-yellow-50 text-yellow-600 flex items-center justify-center">
                <Coins className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Monthly reward</div>
                <div className="text-[11px] text-slate-500">Each account can receive 1 time per month</div>
              </div>
            </div>
            <div className="px-3.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 font-mono font-bold text-xs tabular-nums">
              ₹{tier.monthlyReward}
            </div>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#1D4ED8] flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">Rebate rate</div>
                <div className="text-[11px] text-slate-500">Increase income of rebate</div>
              </div>
            </div>
            <div className="px-3.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[#1D4ED8] font-mono font-bold text-xs tabular-nums">
              {tier.rebate}
            </div>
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
              subTab === 'history' ? 'bg-blue-50 text-[#1D4ED8] border-b-2 border-[#1D4ED8]' : 'text-slate-500'
            }`}
          >
            History
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rules')}
            className={`py-3 text-sm font-bold cursor-pointer ${
              subTab === 'rules' ? 'bg-blue-50 text-[#1D4ED8] border-b-2 border-[#1D4ED8]' : 'text-slate-500'
            }`}
          >
            Rules
          </button>
        </div>

        {subTab === 'history' ? (
          <div className="divide-y divide-slate-100 p-4">
            {(user.vipHistory || []).length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-500">
                Place bets in WinGo, K3, 5D, TrxWinGo, Kerala Lottery, Aviator, Mines, Plinko, Coin Flip, Dice, Limbo, HiLo, or SaBa Sports to earn 1 VIP EXP per ₹1 bet!
              </div>
            ) : (
              (user.vipHistory || []).slice(0, 15).map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-[#1D4ED8]">{item.title}</div>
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
            <div>1. Every ₹1 wagered on any Maharaj Games Lottery, Kerala Draw, Mini Game, or SaBa Sports event grants <strong className="text-slate-900">1 VIP EXP</strong>.</div>
            <div>2. Reaching <strong className="text-slate-900">3,000 EXP</strong> upgrades your account to <strong className="text-[#1D4ED8]">VIP1</strong> and automatically credits your ₹60 Level-Up reward.</div>
            <div>3. Higher VIP tiers (VIP2–VIP10) unlock up to <strong className="text-[#1D4ED8]">₹88,888</strong> level-up bonuses, monthly rewards, and up to <strong className="text-[#1D4ED8]">0.30%</strong> real-time betting rebate.</div>
          </div>
        )}
      </div>
    </div>
  );
}
