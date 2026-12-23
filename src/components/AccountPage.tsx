import { useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  Bell,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  Crown,
  FileText,
  Gift,
  Globe,
  Headphones,
  Info,
  LogOut,
  MessageSquare,
  RefreshCw,
  Settings,
  Wallet,
} from 'lucide-react';
import {
  AppearanceSettings,
  AppLanguage,
  AppPage,
  DepositRecord,
  GameBetRecord,
  TransactionItem,
  UserProfile,
} from '../types';
import { getCopy } from '../utils/i18n';

interface AccountPageProps {
  user: UserProfile;
  appearance: AppearanceSettings;
  language: AppLanguage;
  transactions: TransactionItem[];
  deposits: DepositRecord[];
  withdrawalsCount?: number;
  gameBets: GameBetRecord[];
  onRefresh: () => Promise<void>;
  onToggleLanguage: () => void;
  onNavigatePage: (page: AppPage) => void;
  onNavigateWallet: (tab: 'deposit' | 'withdraw' | 'ledger') => void;
  onSignOut: () => Promise<void>;
}

export function AccountPage({
  user,
  appearance,
  language,
  transactions,
  deposits,
  withdrawalsCount = 0,
  gameBets,
  onRefresh,
  onToggleLanguage,
  onNavigatePage,
  onNavigateWallet,
  onSignOut,
}: AccountPageProps) {
  const [copiedUid, setCopiedUid] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<'games' | 'stats' | null>(null);
  const t = getCopy(language).account;

  const copyUid = async () => {
    try {
      await navigator.clipboard.writeText(user.uidNumber);
      setCopiedUid(true);
      window.setTimeout(() => setCopiedUid(false), 1500);
    } catch {
      // Safe fallback
    }
  };

  const totalBetVolume = gameBets.reduce((s, b) => s + b.amount, 0);
  const totalWonAmount = gameBets.reduce((s, b) => s + b.payout, 0);
  const lastLoginStr = user.lastLoginAtMs
    ? new Date(user.lastLoginAtMs).toLocaleString()
    : 'Just now';

  const serviceItems: { label: string; icon: typeof Settings; page: AppPage }[] = [
    { label: t.settings, icon: Settings, page: 'service' },
    { label: t.feedback, icon: MessageSquare, page: 'service' },
    { label: t.announcement, icon: Bell, page: 'notifications' },
    { label: t.customerService, icon: Headphones, page: 'service' },
    { label: t.beginnersGuide, icon: BookOpen, page: 'guide' },
    { label: t.aboutUs, icon: Info, page: 'about' },
  ];

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {/* Royal Blue Header Card */}
      <div className="royal-blue-gradient text-white rounded-3xl p-5 sm:p-6 space-y-5 shadow-lg">
        <div className="flex items-center gap-4">
          <img
            src={appearance.logoUrl}
            alt={appearance.siteName}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-full object-cover border-2 border-white shadow shrink-0 bg-white"
          />
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base sm:text-lg font-extrabold tracking-wide text-white truncate">
                {user.fullName}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-extrabold">
                VIP{user.vipLevel || 0}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void copyUid()}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-white text-xs font-mono font-bold cursor-pointer hover:bg-white/25"
            >
              <span>UID | {user.uidNumber}</span>
              {copiedUid ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
            </button>

            <div className="text-[11px] font-medium text-orange-100 tabular-nums">
              {t.lastLogin}: {lastLoginStr}
            </div>
          </div>
        </div>

        {/* White Balance Panel + Enter Wallet + 3 Actions (Deposit, Withdraw, VIP) */}
        <div className="bg-white text-slate-900 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs text-slate-500 font-medium">{t.totalBalance}</div>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-2xl font-mono font-extrabold text-slate-900 tabular-nums">
                  ₹{user.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
                <button
                  type="button"
                  onClick={() => void onRefresh()}
                  className="text-[#EA580C] hover:text-orange-800 cursor-pointer"
                  title="Refresh balance"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigateWallet('deposit')}
              className="px-4 py-2 rounded-full royal-blue-gradient text-white font-bold text-xs whitespace-nowrap cursor-pointer shadow-sm"
            >
              {t.enterWallet}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => onNavigateWallet('deposit')}
              className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <ArrowDownToLine className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-slate-800">{t.deposit}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateWallet('withdraw')}
              className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center">
                <ArrowUpFromLine className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-slate-800">{t.withdraw}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigatePage('vip')}
              className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Crown className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-slate-800">{t.vip}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2x2 Shortcut Grid */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setActiveDrawer(activeDrawer === 'games' ? null : 'games')}
          className="bg-white border border-orange-100 hover:border-[#F97316] rounded-2xl p-4 flex items-center gap-3 text-left cursor-pointer shadow-sm"
        >
          <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">{t.gameHistory}</div>
            <div className="text-[11px] text-slate-500">
              {t.myGameHistory} ({gameBets.length})
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateWallet('ledger')}
          className="bg-white border border-orange-100 hover:border-[#F97316] rounded-2xl p-4 flex items-center gap-3 text-left cursor-pointer shadow-sm"
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">{t.transaction}</div>
            <div className="text-[11px] text-slate-500">
              {t.myTransaction} ({transactions.length})
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateWallet('deposit')}
          className="bg-white border border-orange-100 hover:border-[#F97316] rounded-2xl p-4 flex items-center gap-3 text-left cursor-pointer shadow-sm"
        >
          <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center shrink-0">
            <ArrowDownToLine className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">{t.deposit}</div>
            <div className="text-[11px] text-slate-500">
              {t.myDeposit} ({deposits.length})
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateWallet('withdraw')}
          className="bg-white border border-orange-100 hover:border-[#F97316] rounded-2xl p-4 flex items-center gap-3 text-left cursor-pointer shadow-sm"
        >
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <ArrowUpFromLine className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">{t.withdraw}</div>
            <div className="text-[11px] text-slate-500">
              {t.myWithdraw} ({withdrawalsCount})
            </div>
          </div>
        </button>
      </div>

      {/* Expandable History / Stats Drawer */}
      {activeDrawer === 'games' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-900">
            <span>{t.gameHistory}</span>
            <button type="button" onClick={() => setActiveDrawer(null)} className="text-[#EA580C] cursor-pointer">
              Close
            </button>
          </div>
          {gameBets.length === 0 ? (
            <div className="text-xs text-slate-500 py-3">No bets placed yet.</div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {gameBets.slice(0, 8).map((b) => (
                <div key={b.id} className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {b.gameId.toUpperCase()} · {b.selection}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">#{b.periodId}</div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-slate-900">Bet ₹{b.amount}</div>
                    <div className={b.status === 'Won' ? 'text-emerald-600 font-bold' : 'text-slate-500'}>
                      {b.status === 'Won' ? `+₹${b.payout}` : b.status}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeDrawer === 'stats' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-3 gap-3 text-center shadow-sm">
          <div>
            <div className="text-[11px] text-slate-500">Total Bet Volume</div>
            <div className="text-base font-mono font-bold text-slate-900 tabular-nums mt-0.5">
              ₹{totalBetVolume.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Total Payouts</div>
            <div className="text-base font-mono font-bold text-emerald-600 tabular-nums mt-0.5">
              ₹{totalWonAmount.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">VIP EXP</div>
            <div className="text-base font-mono font-bold text-[#EA580C] tabular-nums mt-0.5">
              {user.vipExp || 0}
            </div>
          </div>
        </div>
      )}

      {/* Menu List */}
      <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden shadow-sm">
        <button
          type="button"
          onClick={() => onNavigatePage('notifications')}
          className="w-full px-5 py-3.5 flex items-center justify-between text-sm text-slate-900 hover:bg-slate-50 cursor-pointer"
        >
          <span className="inline-flex items-center gap-3 font-medium">
            <Bell className="w-4 h-4 text-[#EA580C]" />
            {t.notification}
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => onNavigatePage('gifts')}
          className="w-full px-5 py-3.5 flex items-center justify-between text-sm text-slate-900 hover:bg-slate-50 cursor-pointer"
        >
          <span className="inline-flex items-center gap-3 font-medium">
            <Gift className="w-4 h-4 text-[#EA580C]" />
            {t.gifts}
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => setActiveDrawer(activeDrawer === 'stats' ? null : 'stats')}
          className="w-full px-5 py-3.5 flex items-center justify-between text-sm text-slate-900 hover:bg-slate-50 cursor-pointer"
        >
          <span className="inline-flex items-center gap-3 font-medium">
            <BarChart3 className="w-4 h-4 text-[#EA580C]" />
            {t.gameStats}
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={onToggleLanguage}
          className="w-full px-5 py-3.5 flex items-center justify-between text-sm text-slate-900 hover:bg-slate-50 cursor-pointer"
        >
          <span className="inline-flex items-center gap-3 font-medium">
            <Globe className="w-4 h-4 text-[#EA580C]" />
            {t.language}
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#EA580C]">
            <span>{language === 'en' ? 'English' : 'हिन्दी'}</span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </span>
        </button>
      </div>

      {/* Service Center Grid */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
        <div className="text-sm font-bold text-slate-900">{t.serviceCenter}</div>
        <div className="grid grid-cols-3 gap-4 text-center">
          {serviceItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => onNavigatePage(item.page)}
                className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-orange-50 cursor-pointer"
              >
                <Icon className="w-6 h-6 text-[#EA580C]" />
                <span className="text-[11px] font-medium text-slate-700">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Log Out */}
      <button
        type="button"
        onClick={() => void onSignOut()}
        className="w-full py-3.5 rounded-full bg-white border border-red-200 text-red-600 hover:bg-red-50 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
      >
        <LogOut className="w-4 h-4" />
        {t.logout}
      </button>
    </div>
  );
}
