import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Link2,
  Share2,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import { ReferralEntry, UserProfile } from '../types';
import { buildReferralUrl, copyToClipboard } from '../utils/appDomain';

interface InviteWheelPageProps {
  user: UserProfile;
  phoneToken: string | null;
  referrals: ReferralEntry[];
  onUserUpdated: (partial: Partial<UserProfile>) => void;
  onSyncAccount: () => Promise<void>;
  onNavigateWallet: (tab: 'deposit' | 'withdraw') => void;
  customDomainUrl?: string;
}

const WHEEL_SEGMENTS = [
  { label: 'Super\nJackpot', amount: '₹200', bg: '#FACC15', text: '#DC2626', isJackpot: true },
  { label: '₹0.50', amount: '₹0.50', bg: '#FFFFFF', text: '#DC2626', isJackpot: false },
  { label: 'Draw\nagain', amount: '+1 Spin', bg: '#FDE047', text: '#DC2626', isJackpot: false },
  { label: '₹0.15', amount: '₹0.15', bg: '#FFFFFF', text: '#EA580C', isJackpot: false },
  { label: '₹0.30', amount: '₹0.30', bg: '#FDE047', text: '#DC2626', isJackpot: false },
  { label: '₹0.10', amount: '₹0.10', bg: '#FFFFFF', text: '#DC2626', isJackpot: false },
  { label: '₹0.20', amount: '₹0.20', bg: '#FDE047', text: '#DC2626', isJackpot: false },
  { label: '₹0.40', amount: '₹0.40', bg: '#FFFFFF', text: '#EA580C', isJackpot: false },
];

const PERIMETER_LIGHTS = Array.from({ length: 18 }, (_, idx) => idx);

function formatCountdown72h(cycleStartMs: number, nowMs: number): string {
  const endMs = (cycleStartMs || nowMs) + 72 * 3600 * 1000;
  const remSec = Math.max(0, Math.floor((endMs - nowMs) / 1000));
  const hrs = Math.floor(remSec / 3600);
  const mins = Math.floor((remSec % 3600) / 60);
  const secs = remSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// High-craft Red & Gold Gift Box SVG matching Screenshots 02-08-12 & 02-09-33
function RedGoldGiftBoxSvg({ isOpen }: { isOpen: boolean }) {
  return (
    <svg viewBox="0 0 120 120" className="w-28 h-28 sm:w-32 sm:h-32 drop-shadow-[0_12px_20px_rgba(0,0,0,0.45)]">
      <defs>
        <linearGradient id="boxRed" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="45%" stopColor="#EF4444" />
          <stop offset="100%" stopColor="#B91C1C" />
        </linearGradient>
        <linearGradient id="boxSide" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#DC2626" />
          <stop offset="100%" stopColor="#991B1B" />
        </linearGradient>
        <linearGradient id="ribbonGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>

      {/* Overflowing Gold Coins when opened */}
      {isOpen && (
        <g>
          <circle cx="42" cy="40" r="9" fill="url(#ribbonGold)" stroke="#FFFBEB" strokeWidth="1.5" />
          <text x="42" y="44" textAnchor="middle" fill="#78350F" fontSize="10" fontWeight="900">₹</text>
          <circle cx="62" cy="34" r="10" fill="url(#ribbonGold)" stroke="#FFFBEB" strokeWidth="1.5" />
          <text x="62" y="38" textAnchor="middle" fill="#78350F" fontSize="11" fontWeight="900">₹</text>
          <circle cx="80" cy="42" r="8.5" fill="url(#ribbonGold)" stroke="#FFFBEB" strokeWidth="1.5" />
          <text x="80" y="46" textAnchor="middle" fill="#78350F" fontSize="10" fontWeight="900">₹</text>
        </g>
      )}

      {/* Isometric Box Body */}
      <polygon points="22,52 60,64 60,106 22,92" fill="url(#boxRed)" />
      <polygon points="60,64 98,52 98,92 60,106" fill="url(#boxSide)" />

      {/* Vertical Gold Ribbon on Box Body */}
      <polygon points="36,56 45,59 45,100 36,97" fill="url(#ribbonGold)" />
      <polygon points="75,59 84,56 84,97 75,100" fill="url(#ribbonGold)" />

      {/* Box Lid (lifts and tilts when opened) */}
      <g transform={isOpen ? 'translate(-8, -22) rotate(-18 60 44)' : ''}>
        <polygon points="18,44 60,30 102,44 60,58" fill="#F43F5E" stroke="#FECDD3" strokeWidth="1" />
        <polygon points="18,44 60,58 60,66 18,52" fill="#E11D48" />
        <polygon points="60,58 102,44 102,52 60,66" fill="#BE123C" />
        {/* Lid Ribbon Cross */}
        <polygon points="35,38 46,35 85,49 74,52" fill="url(#ribbonGold)" />
        <polygon points="74,35 85,38 46,52 35,49" fill="url(#ribbonGold)" />
        {/* Golden Bow Loops */}
        <path
          d="M60,37 C46,20 34,27 42,38 C48,42 56,40 60,37 Z"
          fill="url(#ribbonGold)"
          stroke="#FEF9C3"
          strokeWidth="1"
        />
        <path
          d="M60,37 C74,20 86,27 78,38 C72,42 64,40 60,37 Z"
          fill="url(#ribbonGold)"
          stroke="#FEF9C3"
          strokeWidth="1"
        />
        <circle cx="60" cy="38" r="5" fill="#FDE047" stroke="#B45309" strokeWidth="1" />
      </g>
    </svg>
  );
}

export function InviteWheelPage({
  user,
  phoneToken,
  referrals,
  onUserUpdated,
  onSyncAccount,
  onNavigateWallet,
  customDomainUrl,
}: InviteWheelPageProps) {
  const [openingIntroBox, setOpeningIntroBox] = useState<number | null>(null);
  const [revealedIntro, setRevealedIntro] = useState<{ idx: number; amount: number } | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [wheelAngle, setWheelAngle] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);
  const [shortInviteUrl, setShortInviteUrl] = useState('');
  const [shorteningLink, setShorteningLink] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const inviteLink = buildReferralUrl(user.referralCode, user.uidNumber, customDomainUrl);

  const handleCopyInvite = async () => {
    const ok = await copyToClipboard(shortInviteUrl || inviteLink);
    if (!ok) return;
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleCopyShortInvite = async () => {
    if (shorteningLink) return;
    if (shortInviteUrl) {
      await copyToClipboard(shortInviteUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
      return;
    }
    if (!phoneToken) return;
    setShorteningLink(true);
    try {
      const resp = await fetch('/api/short-link', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${phoneToken}`,
        },
        body: JSON.stringify({ url: inviteLink }),
      });
      const d = (await resp.json()) as { ok?: boolean; shortUrl?: string; error?: string };
      if (!resp.ok || !d.ok || !d.shortUrl) {
        setFeedback({ type: 'error', text: d.error || 'Could not create short link.' });
        return;
      }
      setShortInviteUrl(d.shortUrl);
      await copyToClipboard(d.shortUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
      setFeedback({ type: 'success', text: `Short link copied: ${d.shortUrl}` });
    } catch {
      setFeedback({ type: 'error', text: 'Network error creating short link.' });
    } finally {
      setShorteningLink(false);
    }
  };

  const handleOpenIntroBox = async (idx: number) => {
    if (!phoneToken || openingIntroBox !== null) return;
    setFeedback(null);
    setOpeningIntroBox(idx);
    try {
      const resp = await fetch('/api/phone-user/wheel-open-box', {
        method: 'POST',
        headers: { Authorization: `Bearer ${phoneToken}` },
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        revealedAmount?: number;
        user?: UserProfile;
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.user) {
        setOpeningIntroBox(null);
        setFeedback({ type: 'error', text: data.error || 'Unable to open reward box.' });
        return;
      }
      const amt = Number(data.revealedAmount || data.user.inviteWheelAmount || 197.5);
      setRevealedIntro({ idx, amount: amt });
      window.setTimeout(async () => {
        onUserUpdated(data.user!);
        await onSyncAccount();
        setOpeningIntroBox(null);
        setRevealedIntro(null);
        setFeedback({
          type: 'success',
          text: `Gift Box opened! You received ₹${amt.toFixed(2)} + 1 Free Spin towards ₹200!`,
        });
      }, 1500);
    } catch {
      setOpeningIntroBox(null);
      setFeedback({ type: 'error', text: 'Network error opening reward box.' });
    }
  };

  const handleSpin = async () => {
    if (spinning || !phoneToken) return;
    setFeedback(null);
    if ((user.inviteSpins || 0) <= 0) {
      setFeedback({
        type: 'error',
        text: '0 Spins remaining. Tap "Share with others" to invite a friend and earn +1 Free Spin!',
      });
      return;
    }

    setSpinning(true);
    try {
      const resp = await fetch('/api/phone-user/spin-wheel', {
        method: 'POST',
        headers: { Authorization: `Bearer ${phoneToken}` },
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        prize?: { label: string; amount: number; index: number };
        completedCycle?: boolean;
        payout?: number;
        user?: UserProfile;
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.prize || !data.user) {
        setSpinning(false);
        setFeedback({ type: 'error', text: data.error || 'Spin failed.' });
        return;
      }

      const sliceDeg = 360 / 8;
      const targetRotation = 1440 + (360 - data.prize.index * sliceDeg);
      setWheelAngle((prev) => prev + targetRotation);

      window.setTimeout(async () => {
        setSpinning(false);
        onUserUpdated(data.user!);
        await onSyncAccount();
        if (data.completedCycle) {
          setFeedback({
            type: 'success',
            text: `Congratulations! ₹${Number(data.payout || 200).toFixed(
              2
            )} has been credited to your wallet (3x wager applied). Pick a new reward box!`,
          });
        } else {
          setFeedback({
            type: 'success',
            text: `Lucky Wheel landed on ${data.prize!.label}! Spin again or invite a friend to reach ₹200.00!`,
          });
        }
      }, 2800);
    } catch {
      setSpinning(false);
      setFeedback({ type: 'error', text: 'Network error while spinning wheel.' });
    }
  };

  // 1. INTRO 4 RED & GOLD GIFT BOXES SCREEN (Matching Screenshots 02-08-12 & 02-09-33)
  if (!user.wheelIntroBoxOpened) {
    return (
      <div className="max-w-xl mx-auto rounded-3xl overflow-hidden bg-gradient-to-b from-[#6B1215] via-[#450A0A] to-[#2B0606] text-white shadow-2xl border border-red-400/25 relative">
        {/* Top Coral Header Bar */}
        <div className="bg-gradient-to-r from-[#FB7185] via-[#EF4444] to-[#F97316] px-4 py-3 text-center font-extrabold text-base sm:text-lg tracking-wide shadow">
          Lucky Roulette Draw
        </div>

        <div className="p-6 sm:p-8 text-center space-y-6 relative">
          {/* Celebratory Starburst Headline */}
          <div className="space-y-2 relative z-10">
            <div className="inline-flex items-center gap-2 text-amber-300 font-black text-xs uppercase tracking-widest">
              <Sparkles className="w-4 h-4" />
              Maharaj Games · ₹200 Cash Reward
              <Sparkles className="w-4 h-4" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white drop-shadow-[0_2px_10px_rgba(250,204,21,0.45)] uppercase">
              CHOOSE YOUR REWARD
            </h1>
            <p className="text-xs text-rose-100/90 max-w-sm mx-auto">
              Tap any red gift box below to unlock your starting cash progress and claim +1 Free Spin.
            </p>
          </div>

          {/* 2x2 Grid of 4 Red & Gold Gift Boxes */}
          <div className="grid grid-cols-2 gap-5 max-w-sm mx-auto relative z-10 py-2">
            {[0, 1, 2, 3].map((idx) => {
              const isPicked = revealedIntro?.idx === idx;
              const isOpening = openingIntroBox === idx;
              const dimmed = openingIntroBox !== null && !isOpening && !isPicked;

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={openingIntroBox !== null}
                  onClick={() => void handleOpenIntroBox(idx)}
                  className={`group relative rounded-2xl p-3 flex flex-col items-center justify-center transition-all duration-300 cursor-pointer ${
                    isPicked
                      ? 'scale-110 z-20'
                      : isOpening
                      ? 'scale-105 animate-pulse'
                      : dimmed
                      ? 'opacity-40'
                      : 'hover:-translate-y-1.5 hover:scale-105'
                  }`}
                >
                  {/* Golden Radial Sunburst behind opened gift box */}
                  {isPicked && (
                    <div
                      className="absolute inset-0 -m-6 rounded-full pointer-events-none opacity-80"
                      style={{
                        background:
                          'repeating-conic-gradient(from 0deg, rgba(254,240,138,0.45) 0deg 12deg, transparent 12deg 24deg)',
                      }}
                    />
                  )}

                  <RedGoldGiftBoxSvg isOpen={isPicked || isOpening} />

                  {isPicked && revealedIntro ? (
                    <div className="relative z-10 mt-1 px-4 py-1 rounded-full bg-gradient-to-r from-[#FEF08A] via-[#FACC15] to-[#F59E0B] text-red-900 font-mono font-black text-base shadow-lg">
                      +₹{revealedIntro.amount.toFixed(2)}
                    </div>
                  ) : idx === 2 && openingIntroBox === null ? (
                    <span className="text-2xl -mt-3 animate-bounce select-none pointer-events-none" aria-hidden="true">
                      👆
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold text-amber-200/90 mt-1">
                      {isOpening ? 'Opening...' : 'Tap to Open'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {feedback && (
            <div className="p-3 rounded-xl bg-black/40 border border-amber-300/40 text-xs text-amber-100">
              {feedback.text}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 2. MAIN LUCKY ROULETTE DRAW SCREEN (Matching Screenshots 02-08-27 & 02-08-31)
  const currentWheelAmount = Number(user.inviteWheelAmount || 0);
  const remainingTo200 = Math.max(0, 200 - currentWheelAmount);
  const wheelProgressPct = Math.min(100, Math.max(4, (currentWheelAmount / 200) * 100));
  const cycleTimer = formatCountdown72h(user.inviteWheelCycleStartMs || nowMs, nowMs);

  return (
    <div className="max-w-xl mx-auto rounded-3xl overflow-hidden bg-gradient-to-b from-[#FF6B5B] via-[#EF4444] to-[#DC2626] text-white shadow-2xl border border-red-300/40">
      {/* Top Bar */}
      <div className="bg-gradient-to-r from-[#FF7B6B] via-[#F44336] to-[#FF7043] px-4 py-3 flex items-center justify-between border-b border-white/15">
        <span className="w-12" />
        <h1 className="text-base sm:text-lg font-extrabold tracking-wide text-white">
          Lucky Roulette Draw
        </h1>
        <button
          type="button"
          onClick={() => setShowRules((v) => !v)}
          className="px-3 py-0.5 rounded-full bg-black/20 border border-white/25 text-xs font-bold text-white cursor-pointer"
        >
          Rules
        </button>
      </div>

      {showRules && (
        <div className="mx-4 mt-3 p-3.5 rounded-2xl bg-black/30 border border-white/20 text-xs text-amber-50 leading-relaxed">
          Open a reward box to start close to ₹200. Invite friends with your referral link — your friend gets ₹30 Signup Bonus and you earn +1 Free Spin on the Lucky Wheel!
        </div>
      )}

      {/* Balance Capsule */}
      <div className="pt-4 pb-2 flex justify-center">
        <div className="px-6 py-1.5 rounded-full bg-white text-slate-800 shadow-lg flex items-center gap-2 text-xs sm:text-sm font-extrabold">
          <span>💵</span>
          <span>Balance:</span>
          <span className="font-mono text-red-600 font-black tabular-nums">
            ₹{currentWheelAmount.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Warm Cream & Gold Celebration Voucher Card */}
      <div className="px-4 pt-2 pb-4">
        <div className="rounded-3xl bg-gradient-to-b from-[#FFFBF0] via-[#FFF3D6] to-[#FDE6B8] text-[#5C2D0C] p-5 shadow-[0_12px_30px_rgba(127,29,29,0.45)] border-2 border-[#FCD34D] space-y-4">
          <div className="text-center space-y-1">
            <div className="text-base sm:text-lg font-extrabold text-[#78350F]">Congratulations!</div>
            <div className="text-xs sm:text-sm font-bold text-[#78350F]">
              You have received{' '}
              <span className="text-xl sm:text-2xl font-mono font-black text-[#DC2626] tabular-nums mx-1">
                ₹{currentWheelAmount.toFixed(2)}
              </span>{' '}
              in cash
            </div>
          </div>

          {/* Golden Progress Bar with ₹200 Red Envelope Target */}
          <div className="flex items-center gap-2.5 max-w-sm mx-auto">
            <div className="flex-1 h-3.5 rounded-full bg-[#E5D3B3] overflow-hidden p-0.5 shadow-inner">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FACC15] to-[#EF4444] transition-all duration-500"
                style={{ width: `${wheelProgressPct}%` }}
              />
            </div>
            <div className="px-2 py-1 rounded-md bg-gradient-to-b from-red-500 to-red-700 text-white font-mono font-black text-[11px] shadow">
              ₹200
            </div>
          </div>

          {/* Perforated Voucher Metrics Box */}
          <div className="bg-white/90 rounded-2xl border border-amber-200 p-3 grid grid-cols-2 divide-x divide-dashed divide-amber-300 text-center">
            <div>
              <div className="text-[11px] font-semibold text-amber-800">Just missing</div>
              <div className="text-base font-mono font-black text-[#DC2626] tabular-nums">
                ₹{remainingTo200.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-amber-800">Activity bonus</div>
              <div className="text-base font-mono font-black text-[#78350F] tabular-nums">₹200</div>
            </div>
          </div>

          {/* Share with others & Cash Out CTAs */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              className="flex-1 py-3 px-3 rounded-full bg-white border-2 border-amber-300 text-[#78350F] font-extrabold text-xs sm:text-sm shadow-md inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-amber-50"
            >
              {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4" />}
              {copiedLink ? 'Copied!' : 'Share with others'}
            </button>
            <button
              type="button"
              disabled={shorteningLink}
              onClick={() => void handleCopyShortInvite()}
              className="py-3 px-3.5 rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-extrabold text-xs shadow-md inline-flex items-center gap-1 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              {shorteningLink ? '...' : 'Short Link'}
            </button>
            <button
              type="button"
              onClick={() => onNavigateWallet('withdraw')}
              className="py-3 px-4 rounded-full bg-gradient-to-r from-[#F59E0B] to-[#EA580C] text-white font-extrabold text-xs shadow-md cursor-pointer"
            >
              Withdraw
            </button>
          </div>

          <div className="flex items-center justify-center gap-1.5 text-[11px] font-mono text-amber-900">
            <Clock className="w-3.5 h-3.5" />
            <span>Cycle expires in {cycleTimer}</span>
          </div>
        </div>
      </div>

      {/* Golden-Rimmed 8-Wedge Red/White/Gold Lucky Wheel matching Screenshot 02-08-31 */}
      <div className="relative flex flex-col items-center justify-center py-4 px-4">
        <div className="relative w-72 h-72 sm:w-80 sm:h-80 rounded-full p-4 bg-gradient-to-b from-[#FEF08A] via-[#F59E0B] to-[#B45309] shadow-[0_18px_40px_rgba(127,29,29,0.6),inset_0_2px_4px_rgba(255,255,255,0.75)] flex items-center justify-center">
          {/* Crimson Inner Bezel Ring with Light Bulbs */}
          <div className="relative w-full h-full rounded-full p-2.5 bg-[#DC2626] border-2 border-[#FDE047] flex items-center justify-center shadow-inner">
            {PERIMETER_LIGHTS.map((idx) => (
              <span
                key={idx}
                className="absolute inset-0.5 pointer-events-none"
                style={{ transform: `rotate(${idx * 20}deg)` }}
              >
                <span className="block w-2 h-2 mx-auto rounded-full bg-white shadow-[0_0_6px_#fff]" />
              </span>
            ))}

            {/* Top Pointer Wedge */}
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-30 w-0 h-0 border-l-[12px] border-r-[12px] border-t-[20px] border-l-transparent border-r-transparent border-t-[#FEF08A] drop-shadow" />

            {/* Rotating 8-Slice Wheel SVG */}
            <svg
              viewBox="0 0 200 200"
              className="w-full h-full rounded-full transition-transform duration-[2800ms] ease-out"
              style={{ transform: `rotate(${wheelAngle}deg)` }}
            >
              {WHEEL_SEGMENTS.map((seg, i) => {
                const startDeg = i * 45 - 90 - 22.5;
                const endDeg = startDeg + 45;
                const a1 = (startDeg * Math.PI) / 180;
                const a2 = (endDeg * Math.PI) / 180;
                const x1 = 100 + 100 * Math.cos(a1);
                const y1 = 100 + 100 * Math.sin(a1);
                const x2 = 100 + 100 * Math.cos(a2);
                const y2 = 100 + 100 * Math.sin(a2);
                const midDeg = i * 45 - 90;
                const midRad = (midDeg * Math.PI) / 180;
                const tx = 100 + 66 * Math.cos(midRad);
                const ty = 100 + 66 * Math.sin(midRad);
                return (
                  <g key={i}>
                    <path
                      d={`M 100 100 L ${x1} ${y1} A 100 100 0 0 1 ${x2} ${y2} Z`}
                      fill={seg.bg}
                      stroke="#F59E0B"
                      strokeWidth="1.2"
                    />
                    <text
                      x={tx}
                      y={ty}
                      fill={seg.text}
                      fontSize={seg.isJackpot ? '9.5' : '11.5'}
                      fontWeight="900"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      transform={`rotate(${i * 45}, ${tx}, ${ty})`}
                    >
                      {seg.amount}
                    </text>
                  </g>
                );
              })}
              <circle cx="100" cy="100" r="99" fill="none" stroke="rgba(180,83,9,0.4)" strokeWidth="3" />
            </svg>

            {/* Red & Gold Center SPIN xN Button */}
            <button
              type="button"
              disabled={spinning}
              onClick={() => void handleSpin()}
              className="absolute w-20 h-20 rounded-full bg-gradient-to-b from-[#FACC15] via-[#F59E0B] to-[#D97706] border-4 border-[#EF4444] shadow-[0_8px_20px_rgba(0,0,0,0.5)] flex flex-col items-center justify-center cursor-pointer hover:scale-105 active:scale-95 transition-transform disabled:opacity-75 z-20"
            >
              <span className="text-lg font-black leading-none text-[#DC2626] tracking-tight">SPIN</span>
              <span className="text-xs font-mono font-black text-[#78350F] mt-0.5 tabular-nums">
                x{user.inviteSpins || 0}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Feedback Notice */}
      {feedback && (
        <div className="px-4 pb-3">
          <div
            className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-950/70 border border-emerald-400/60 text-emerald-100'
                : 'bg-black/45 border border-amber-300/50 text-amber-100'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        </div>
      )}

      {/* White & Orange Record Panel matching Screenshot 02-08-31 */}
      <div className="p-4">
        <div className="rounded-2xl overflow-hidden bg-[#FFFBEB] text-slate-800 shadow-lg border border-amber-200">
          <div className="bg-gradient-to-r from-[#F97316] to-[#EF4444] text-white py-2.5 text-center font-extrabold text-sm">
            Record
          </div>
          <div className="p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between py-2 border-b border-dashed border-amber-300">
              <span className="font-bold text-slate-700">Reward Box Progress</span>
              <span className="font-mono text-slate-500">UID {user.uidNumber}</span>
              <span className="font-mono font-bold text-amber-700">₹{currentWheelAmount.toFixed(2)}</span>
            </div>

            <div className="flex items-center justify-between py-1 text-[11px] font-bold text-slate-600">
              <span className="inline-flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-red-500" />
                Invited Friends ({referrals.length})
              </span>
              <button
                type="button"
                onClick={() => void handleCopyInvite()}
                className="inline-flex items-center gap-1 text-red-600 underline cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                {copiedLink ? 'Copied' : 'Copy Link'}
              </button>
            </div>

            {referrals.length === 0 ? (
              <div className="py-3 text-center text-slate-500 text-xs">
                Share your invite link — each signup adds +1 Free Spin!
              </div>
            ) : (
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {referrals.slice(0, 15).map((r) => (
                  <div
                    key={r.uid}
                    className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-amber-50 border border-amber-200/70"
                  >
                    <span className="font-semibold text-slate-800 truncate">{r.fullName}</span>
                    <span className="font-mono text-emerald-700 font-bold">
                      {Number(r.bonusEarned || 0) > 0
                        ? `+₹${Number(r.bonusEarned).toFixed(0)} · +1 Spin`
                        : '+1 Spin'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
