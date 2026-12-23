import { useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  FileText,
  Gift,
  Globe,
  Megaphone,
  ScrollText,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { AppLanguage, BeneficiaryInfo, TransactionItem, UserProfile } from '../types';
import { getCopy } from '../utils/i18n';

/* =========================================================
 * 1. GIFTS SCREEN (Gift Code Redemption)
 * ========================================================= */
interface GiftsPageProps {
  user: UserProfile;
  phoneToken: string | null;
  language: AppLanguage;
  beneficiaries?: BeneficiaryInfo[];
  onNavigateBind?: () => void;
  onBack: () => void;
  onUserUpdated: (partial: Partial<UserProfile>) => void;
  onSyncAccount: () => Promise<void>;
}

export function GiftsPage({
  user,
  phoneToken,
  language,
  beneficiaries = [],
  onNavigateBind,
  onBack,
  onUserUpdated,
  onSyncAccount,
}: GiftsPageProps) {
  const hasBankOrUpi = beneficiaries.some(
    (b) => b.type === 'BANK CARD' || b.type === 'UPI'
  );
  const t = getCopy(language).gifts;
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!hasBankOrUpi) {
      setFeedback({
        type: 'error',
        text: 'Please bind your Bank Account or UPI ID first (Wallet → Withdraw) before claiming gift codes.',
      });
      return;
    }
    const clean = code.trim().toUpperCase();
    if (!clean) {
      setFeedback({ type: 'error', text: t.placeholder });
      return;
    }
    if (!phoneToken) return;
    setSubmitting(true);
    try {
      const resp = await fetch('/api/phone-user/redeem-gift', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${phoneToken}`,
        },
        body: JSON.stringify({ code: clean }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        amount?: number;
        claimsUsed?: number;
        maxClaims?: number;
        gift?: { amount?: number };
        user?: UserProfile;
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.user) {
        setFeedback({ type: 'error', text: data.error || 'Invalid or already claimed gift code.' });
        return;
      }
      const creditedAmount = Number(data.amount ?? data.gift?.amount ?? 0);
      onUserUpdated(data.user);
      await onSyncAccount();
      setCode('');
      setFeedback({
        type: 'success',
        text: `Gift code claimed! +₹${creditedAmount.toFixed(2)} credited to your wallet.`,
      });
    } catch {
      setFeedback({ type: 'error', text: 'Network error while redeeming gift code.' });
    } finally {
      setSubmitting(false);
    }
  };

  const claims = user.giftClaims || [];

  return (
    <div className="max-w-lg mx-auto space-y-5">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-[#EA580C] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.title}
        </button>
        <span className="text-xs font-mono font-semibold text-[#EA580C]">UID {user.uidNumber}</span>
      </div>

      {/* Royal Blue Hero */}
      <div className="royal-blue-gradient text-white rounded-3xl p-6 relative overflow-hidden shadow-lg">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold">{t.hi}</h1>
            <p className="text-sm font-semibold text-orange-100">{t.subtitle}</p>
          </div>
          <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/25 text-amber-300 flex items-center justify-center shadow-lg shrink-0">
            <Gift className="w-9 h-9" />
          </div>
        </div>
      </div>

      {/* White Gift Input Card */}
      <form
        onSubmit={handleRedeem}
        className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4 shadow-sm"
      >
        <div className="space-y-1">
          <div className="text-base font-bold text-slate-900">{t.hi}</div>
          <div className="text-xs text-slate-500">{t.enterPrompt}</div>
        </div>

        {!hasBankOrUpi && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2.5">
            <div className="flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Bank Account or UPI Required</div>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  Everyone must bind a <strong>Bank Account</strong> or <strong>UPI ID</strong> (one-time permanent bind) before claiming any gift code.
                </p>
              </div>
            </div>
            {onNavigateBind && (
              <button
                type="button"
                onClick={onNavigateBind}
                className="w-full py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer"
              >
                Bind Bank / UPI Account Now
              </button>
            )}
          </div>
        )}

        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder={t.placeholder}
          className="w-full px-4 py-3.5 rounded-full bg-slate-50 border border-slate-300 text-sm font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#EA580C]"
        />

        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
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

        <button
          type="submit"
          disabled={submitting || !hasBankOrUpi}
          className="w-full py-3.5 rounded-full royal-blue-gradient text-white font-extrabold text-sm hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer shadow-sm"
        >
          {submitting
            ? t.receivingBtn
            : !hasBankOrUpi
            ? 'Bind Bank or UPI First'
            : t.receiveBtn}
        </button>
      </form>

      {/* History Card */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 space-y-4 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <ScrollText className="w-4 h-4 text-[#EA580C]" />
          <span>{t.historyTitle}</span>
        </div>

        {claims.length === 0 ? (
          <div className="py-8 flex flex-col items-center justify-center gap-2 text-center">
            <div className="w-16 h-16 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400">
              <FileText className="w-8 h-8" />
            </div>
            <div className="text-xs text-slate-500">{t.noData}</div>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {claims.map((c, idx) => (
              <div key={`${c.code}_${idx}`} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-mono font-bold text-slate-900">{c.code}</div>
                  <div className="text-[11px] text-slate-500">
                    {new Date(c.claimedAtMs).toLocaleString()}
                  </div>
                </div>
                <span className="font-mono font-bold text-emerald-600 tabular-nums">
                  +₹{c.amount.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Redemption Notes */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 text-xs text-slate-600 shadow-sm">
        <div className="font-bold text-slate-900 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#EA580C]" />
          <span>{t.notesTitle}</span>
        </div>
        <ul className="space-y-1.5 list-disc pl-4 leading-relaxed">
          {t.notes.map((n, idx) => (
            <li key={idx}>{n}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* =========================================================
 * 2. NOTIFICATION & INFORMATION SCREEN (Announcement)
 * ========================================================= */
interface NotificationPageProps {
  language: AppLanguage;
  transactions: TransactionItem[];
  onToggleLanguage: () => void;
  onBack: () => void;
}

export function NotificationPage({
  language,
  transactions,
  onToggleLanguage,
  onBack,
}: NotificationPageProps) {
  const t = getCopy(language).notifications;
  const [activeTab, setActiveTab] = useState<'notification' | 'information'>('information');

  const recentAlerts = transactions
    .filter(
      (tx) =>
        tx.type === 'Signup Bonus' ||
        tx.type === 'Deposit' ||
        tx.type === 'Gift Code' ||
        tx.type === 'Invite Wheel'
    )
    .slice(0, 8);

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-[#EA580C] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.pageTitle}
        </button>

        <button
          type="button"
          onClick={onToggleLanguage}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-xs font-semibold text-[#EA580C] hover:border-[#EA580C] cursor-pointer shadow-sm"
        >
          <Globe className="w-3.5 h-3.5" />
          <span>{language === 'en' ? 'EN / हिन्दी' : 'हिन्दी / EN'}</span>
        </button>
      </div>

      {/* Top Tabs */}
      <div className="grid grid-cols-2 gap-2 p-1.5 bg-white border border-slate-200 rounded-2xl shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab('notification')}
          className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
            activeTab === 'notification' ? 'royal-blue-gradient text-white shadow-sm' : 'text-slate-600'
          }`}
        >
          <Bell className="w-4 h-4" />
          {t.tabNotification}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('information')}
          className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
            activeTab === 'information' ? 'royal-blue-gradient text-white shadow-sm' : 'text-slate-600'
          }`}
        >
          <Megaphone className="w-4 h-4" />
          {t.tabInformation}
        </button>
      </div>

      {activeTab === 'information' && (
        <div className="space-y-4">
          <div className="bg-white border border-orange-200 rounded-2xl p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="text-base font-extrabold text-slate-900">{t.welcomeBannerTitle}</div>
              <span className="text-[11px] font-mono font-bold text-[#EA580C]">Maharaj Games</span>
            </div>
            <div className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
              {t.welcomeBannerBody.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2 shadow-sm">
            <div className="text-sm font-bold text-slate-900">{t.rulesHeading}</div>
            <p className="text-xs text-slate-600 leading-relaxed">{t.rulesBody}</p>
          </div>
        </div>
      )}

      {activeTab === 'notification' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-sm">
          <div className="text-sm font-bold text-slate-900">{t.accountAlertsTitle}</div>
          {recentAlerts.length === 0 ? (
            <div className="text-xs text-slate-500 py-4">
              {language === 'hi'
                ? 'कोई नई सूचना नहीं है।'
                : 'Your account notifications will appear here.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentAlerts.map((tx) => (
                <div
                  key={tx.id}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-bold text-slate-900">{tx.type}</div>
                    <div className="text-slate-600">{tx.description}</div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {tx.createdAtMs ? new Date(tx.createdAtMs).toLocaleString() : 'Recent'}
                    </div>
                  </div>
                  <span
                    className={`font-mono font-bold shrink-0 ${
                      tx.amount >= 0 ? 'text-emerald-600' : 'text-red-600'
                    }`}
                  >
                    {tx.amount >= 0 ? `+₹${tx.amount}` : `₹${tx.amount}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* =========================================================
 * 3. BEGINNER'S GUIDE (Numbered Maharaj Games Guide, EN / HI)
 * ========================================================= */
interface BeginnersGuidePageProps {
  language: AppLanguage;
  onToggleLanguage: () => void;
  onBack: () => void;
}

export function BeginnersGuidePage({
  language,
  onToggleLanguage,
  onBack,
}: BeginnersGuidePageProps) {
  const t = getCopy(language).guide;

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-[#EA580C] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.pageTitle}
        </button>

        <button
          type="button"
          onClick={onToggleLanguage}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-xs font-semibold text-[#EA580C] hover:border-[#EA580C] cursor-pointer shadow-sm"
        >
          <Globe className="w-3.5 h-3.5" />
          <span>{language === 'en' ? 'EN / हिन्दी' : 'हिन्दी / EN'}</span>
        </button>
      </div>

      <div className="royal-blue-gradient text-white rounded-2xl p-5 flex items-center gap-4 shadow-md">
        <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 text-white flex items-center justify-center shrink-0">
          <BookOpen className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-lg font-extrabold">{t.pageTitle}</h1>
          <p className="text-xs font-medium text-orange-100">{t.intro}</p>
        </div>
      </div>

      <div className="space-y-4">
        {t.steps.map((step) => (
          <div
            key={step.step}
            className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5 shadow-sm"
          >
            <h2 className="text-sm sm:text-base font-bold text-[#EA580C]">{step.title}</h2>
            <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed list-disc pl-4">
              {step.body.map((line, idx) => (
                <li key={idx}>{line}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/* =========================================================
 * 4. ABOUT US (Confidentiality & Risk Disclosure, Maharaj Games)
 * ========================================================= */
interface AboutUsPageProps {
  language: AppLanguage;
  onToggleLanguage: () => void;
  onBack: () => void;
}

export function AboutUsPage({ language, onToggleLanguage, onBack }: AboutUsPageProps) {
  const t = getCopy(language).about;
  const [subDoc, setSubDoc] = useState<'list' | 'confidentiality' | 'risk'>('list');

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => (subDoc === 'list' ? onBack() : setSubDoc('list'))}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-[#EA580C] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {subDoc === 'list'
            ? t.pageTitle
            : subDoc === 'confidentiality'
            ? t.confidentialityTitle
            : t.riskTitle}
        </button>

        <button
          type="button"
          onClick={onToggleLanguage}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-xs font-semibold text-[#EA580C] hover:border-[#EA580C] cursor-pointer shadow-sm"
        >
          <Globe className="w-3.5 h-3.5" />
          <span>{language === 'en' ? 'EN / हिन्दी' : 'हिन्दी / EN'}</span>
        </button>
      </div>

      {subDoc === 'list' && (
        <div className="space-y-4">
          {/* Top Hero Graphic */}
          <div className="rounded-2xl overflow-hidden bg-gradient-to-br from-white via-blue-50 to-blue-100 text-slate-900 p-6 flex items-center justify-between border border-orange-200 shadow-sm">
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-[#EA580C]">Maharaj Games</div>
              <div className="text-xl font-black text-slate-900">{t.pageTitle}</div>
              <div className="text-xs text-slate-600">
                {language === 'hi'
                  ? 'प्लेटफ़ॉर्म नीतियाँ और समझौते'
                  : 'Platform Policies & Member Agreements'}
              </div>
            </div>
            <img
              src="/src/assets/images/maharaj_games_logo_1797422718157.jpg"
              alt="Maharaj Games"
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-2xl object-cover border-2 border-white shadow-md bg-white"
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 shadow-sm">
            <button
              type="button"
              onClick={() => setSubDoc('confidentiality')}
              className="w-full px-5 py-4 flex items-center justify-between text-sm text-slate-900 hover:bg-slate-50 cursor-pointer"
            >
              <span className="inline-flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-orange-50 text-[#EA580C] flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </span>
                <span className="font-medium">{t.confidentialityTitle}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={() => setSubDoc('risk')}
              className="w-full px-5 py-4 flex items-center justify-between text-sm text-slate-900 hover:bg-slate-50 cursor-pointer"
            >
              <span className="inline-flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-orange-50 text-[#EA580C] flex items-center justify-center">
                  <ShieldAlert className="w-4 h-4" />
                </span>
                <span className="font-medium">{t.riskTitle}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          </div>
        </div>
      )}

      {subDoc !== 'list' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm">
          {(subDoc === 'confidentiality' ? t.confidentialitySections : t.riskSections).map(
            (sec, idx) => (
              <div key={idx} className="space-y-2">
                <h2 className="text-sm font-bold text-[#EA580C]">{sec.heading}</h2>
                {sec.paragraphs.map((p, pIdx) => (
                  <p key={pIdx} className="text-xs text-slate-700 leading-relaxed">
                    {p}
                  </p>
                ))}
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}
