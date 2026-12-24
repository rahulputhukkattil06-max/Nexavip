import { useMemo, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Gift,
  Headphones,
  Link2,
  MessageCircle,
  ScrollText,
  Send,
  Share2,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { AppPage, ReferralEntry, UserProfile } from '../types';
import { buildReferralUrl, copyToClipboard } from '../utils/appDomain';
import { DEPOSIT_BONUS_TIERS } from '../utils/depositBonus';
import { AgentReferralCharts } from './AgentReferralCharts';

const DEPOSIT_BONUS_POSTER_IMG = '/src/assets/images/maharaj_deposit_bonus_poster_1798082423262.jpg';

interface PromotionPageProps {
  user: UserProfile;
  phoneToken?: string | null;
  referrals: ReferralEntry[];
  onNavigatePage: (page: AppPage) => void;
  onUserUpdated?: (partial: Partial<UserProfile>) => void;
  onSyncAccount?: () => Promise<void>;
  customDomainUrl?: string;
}

const CHEST_CLOSED_IMG = '/src/assets/images/luxury_3d_chest_closed_1797452273806.jpg';
const CHEST_OPEN_IMG = '/src/assets/images/luxury_3d_chest_open_1797452274189.jpg';

const AGENT_CHEST_TIERS: { invites: number; reward: number }[] = [
  { invites: 1, reward: 50 },
  { invites: 3, reward: 150 },
  { invites: 5, reward: 300 },
  { invites: 10, reward: 500 },
  { invites: 20, reward: 666 },
  { invites: 30, reward: 800 },
  { invites: 50, reward: 1000 },
  { invites: 100, reward: 2000 },
  { invites: 200, reward: 2500 },
  { invites: 300, reward: 3000 },
  { invites: 500, reward: 5000 },
  { invites: 1000, reward: 10000 },
  { invites: 3000, reward: 30000 },
  { invites: 5000, reward: 50000 },
  { invites: 8000, reward: 80000 },
  { invites: 10000, reward: 166666 },
];

function DeterministicQrPreview({
  payload,
  size = 148,
  svgRef,
}: {
  payload: string;
  size?: number;
  svgRef?: React.RefObject<SVGSVGElement | null>;
}) {
  const grid = 21;
  const cells = useMemo(() => {
    const matrix: boolean[][] = Array.from({ length: grid }, () => Array(grid).fill(false));
    const drawFinder = (r0: number, c0: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          matrix[r0 + r][c0 + c] = border || inner;
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, grid - 7);
    drawFinder(grid - 7, 0);

    let seed = 2166136261;
    for (let i = 0; i < payload.length; i++) {
      seed ^= payload.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }

    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        if ((r < 8 && c < 8) || (r < 8 && c >= grid - 8) || (r >= grid - 8 && c < 8)) continue;
        if (r === 6 || c === 6) {
          matrix[r][c] = (r + c) % 2 === 0;
          continue;
        }
        seed ^= (r * 31 + c * 17) & 0xff;
        seed = Math.imul(seed, 16777619);
        matrix[r][c] = (seed >>> 31) === 1 || ((seed >>> 16) & 1) === 1;
      }
    }
    return matrix;
  }, [payload]);

  const cellSize = 10;
  const vb = grid * cellSize;
  return (
    <svg
      ref={svgRef}
      width={size}
      height={size}
      viewBox={`0 0 ${vb} ${vb}`}
      className="bg-white p-2.5 rounded-2xl border border-orange-200 shadow-sm shrink-0"
      role="img"
      aria-label="Maharaj Games Invitation QR Code"
    >
      <rect width={vb} height={vb} fill="#FFFFFF" />
      {cells.map((row, r) =>
        row.map((on, c) =>
          on ? (
            <rect
              key={`${r}_${c}`}
              x={c * cellSize}
              y={r * cellSize}
              width={cellSize}
              height={cellSize}
              fill="#9A3412"
            />
          ) : null
        )
      )}
    </svg>
  );
}

export function PromotionPage({
  user,
  phoneToken,
  referrals,
  onNavigatePage,
  onUserUpdated,
  onSyncAccount,
  customDomainUrl,
}: PromotionPageProps) {
  const [activeTab, setActiveTab] = useState<'agency' | 'invite' | 'subordinate' | 'charts'>('agency');
  const [subDateFilter, setSubDateFilter] = useState<'all' | 'today' | 'yesterday' | 'month'>('all');
  const [activeToolModal, setActiveToolModal] = useState<
    null | 'sub_data' | 'commission' | 'rules' | 'rebate'
  >(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [shortReferralUrl, setShortReferralUrl] = useState('');
  const [shorteningUrl, setShorteningUrl] = useState(false);
  const [claimingChest, setClaimingChest] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const qrSvgRef = useRef<SVGSVGElement | null>(null);

  const referralUrl = buildReferralUrl(user.referralCode, user.uidNumber, customDomainUrl);
  const activeShareUrl = shortReferralUrl || referralUrl;
  const validSubordinates = user.validSubordinatesCount || 0;
  const claimedChests = user.claimedAgentInviteTiers || [];

  const handleCopy = async (text: string, type: 'link' | 'code') => {
    const ok = await copyToClipboard(text);
    if (!ok) return;
    if (type === 'link') {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } else {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  const handleCreateShortLink = async () => {
    if (shorteningUrl || !phoneToken) return;
    if (shortReferralUrl) {
      await handleCopy(shortReferralUrl, 'link');
      return;
    }
    setShorteningUrl(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/short-link', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${phoneToken}`,
        },
        body: JSON.stringify({ url: referralUrl }),
      });
      const d = (await resp.json()) as { ok?: boolean; shortUrl?: string; error?: string };
      if (!resp.ok || !d.ok || !d.shortUrl) {
        setFeedback({ type: 'error', text: d.error || 'Could not create short link.' });
        return;
      }
      setShortReferralUrl(d.shortUrl);
      await handleCopy(d.shortUrl, 'link');
      setFeedback({ type: 'success', text: `Short link created & copied: ${d.shortUrl}` });
    } catch {
      setFeedback({ type: 'error', text: 'Network error creating short link.' });
    } finally {
      setShorteningUrl(false);
    }
  };

  const handleDownloadQr = () => {
    const svg = qrSvgRef.current;
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, 400, 400);
      ctx.drawImage(img, 20, 20, 360, 360);
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `MaharajGames_Invite_UID${user.uidNumber}.png`;
      a.click();
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgData)}`;
  };

  const handleClaimChest = async (invitesRequired: number) => {
    if (!phoneToken || claimingChest !== null) return;
    setFeedback(null);
    setClaimingChest(invitesRequired);
    try {
      const resp = await fetch('/api/phone-user/claim-agent-chest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${phoneToken}`,
        },
        body: JSON.stringify({ invitesRequired }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        reward?: number;
        user?: UserProfile;
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.user) {
        setFeedback({ type: 'error', text: data.error || 'Unable to claim chest reward yet.' });
        return;
      }
      onUserUpdated?.(data.user);
      if (onSyncAccount) await onSyncAccount();
      setFeedback({
        type: 'success',
        text: `Treasure Chest unlocked! +₹${Number(data.reward || 0).toLocaleString()} credited to your wallet.`,
      });
    } catch {
      setFeedback({ type: 'error', text: 'Network error while claiming chest reward.' });
    } finally {
      setClaimingChest(null);
    }
  };

  const filteredSubordinates = useMemo(() => {
    if (subDateFilter === 'all') return referrals;
    const now = Date.now();
    const todayStart = new Date(now);
    todayStart.setUTCHours(0, 0, 0, 0);
    const todayMs = todayStart.getTime();
    const yestMs = todayMs - 86400000;
    const monthMs = todayMs - 30 * 86400000;

    return referrals.filter((r) => {
      const ts = r.joinedAtMs || 0;
      if (subDateFilter === 'today') return ts >= todayMs;
      if (subDateFilter === 'yesterday') return ts >= yestMs && ts < todayMs;
      return ts >= monthMs;
    });
  }, [referrals, subDateFilter]);

  const directDepositCount = user.qualifyingInviteDepositsCount || 0;

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* 4-Tab Segmented Header: Agency | Invite reward | Subordinate | Charts */}
      <a
        href="https://github.com/rahulputhukkattil06-max/Nexavip/releases/latest/download/MaharajGames.apk"
        className="flex items-center justify-between gap-3 rounded-2xl border border-orange-300 bg-white p-4 shadow-sm transition-colors hover:bg-orange-50"
      >
        <span className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-100 text-orange-700">
            <Download className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-sm font-bold text-slate-900">Download Maharaj Games for Android</span>
            <span className="block text-[11px] text-slate-500">Test APK · Internet connection required</span>
          </span>
        </span>
        <ExternalLink className="h-4 w-4 shrink-0 text-orange-700" />
      </a>

      <div className="bg-white border border-orange-200 rounded-full p-1 grid grid-cols-4 gap-1 shadow-xs">
        {(
          [
            { id: 'agency', label: 'Agency' },
            { id: 'invite', label: 'Invite' },
            { id: 'subordinate', label: 'Team' },
            { id: 'charts', label: 'Charts' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setActiveTab(t.id);
              setFeedback(null);
            }}
            className={`py-2.5 px-2 sm:px-3 rounded-full text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === t.id
                ? 'royal-blue-gradient text-white shadow'
                : 'text-[#EA580C] hover:bg-orange-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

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
      {/* TAB 1: AGENCY HUB                                       */}
      {/* ======================================================= */}
      {activeTab === 'agency' && (
        <div className="space-y-5">
          {/* Festive Christmas Deposit Bonus Poster */}
          <div className="relative rounded-3xl overflow-hidden border border-amber-400/50 bg-gradient-to-br from-[#3b0c0c] via-[#1c0f0a] to-[#0f261b] text-white shadow-xl">
            <img
              src={DEPOSIT_BONUS_POSTER_IMG}
              alt="Maharaj Games Deposit Bonus Poster"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/45 to-black/75 pointer-events-none" />

            <div className="relative p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-amber-300">
                    <Gift className="w-3.5 h-3.5" />
                    Christmas Special Offer
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white drop-shadow">
                    Deposit Bonus Rewards
                  </h2>
                  <p className="text-xs text-amber-100/90 max-w-md">
                    Earn instant extra cash on qualifying deposits — or toggle <strong className="text-white">Without Bonus</strong> anytime on deposit for lower wager.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigatePage('wallet')}
                  className="px-4 py-2.5 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-slate-950 font-black text-xs shadow-lg hover:brightness-105 cursor-pointer whitespace-nowrap"
                >
                  Deposit Now
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {DEPOSIT_BONUS_TIERS.map((tier) => (
                  <div
                    key={tier.depositAmount}
                    className="rounded-xl bg-black/55 backdrop-blur-[2px] border border-amber-300/35 px-3 py-2.5 text-center space-y-0.5"
                  >
                    <div className="text-[11px] font-semibold text-orange-100/90">
                      Deposit {tier.label}
                    </div>
                    <div className="text-base sm:text-lg font-mono font-black text-amber-300 tabular-nums leading-tight">
                      +₹{tier.bonusAmount.toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-100/80 pt-1 border-t border-amber-300/20">
                <span>1× wager on credited amount (deposit + bonus, or deposit only without bonus).</span>
                <span className="font-mono text-amber-300 font-bold">Up to +₹1,250 Free</span>
              </div>
            </div>
          </div>

          {/* Hero Commission + Direct vs Team Metrics Card */}
          <div className="royal-blue-gradient text-white rounded-3xl p-6 space-y-5 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-orange-100">
                  Maharaj Games Agent Center · UID {user.uidNumber}
                </div>
                <div className="flex items-baseline gap-2.5 mt-1">
                  <span className="text-3xl font-mono font-black tabular-nums">
                    ₹{(user.referralEarnings || 0).toFixed(2)}
                  </span>
                  <span className="text-xs text-orange-100 font-semibold">Total commission</span>
                </div>
                <div className="text-[11px] text-orange-100 mt-0.5">
                  Upgrade your agent level to boost daily rebates &amp; chest rewards
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigatePage('wheel')}
                className="px-4 py-2 rounded-full bg-white text-[#EA580C] font-extrabold text-xs shadow hover:bg-orange-50 cursor-pointer whitespace-nowrap"
              >
                ₹200 Wheel (X{user.inviteSpins || 0})
              </button>
            </div>

            <div className="bg-white text-slate-900 rounded-2xl overflow-hidden grid grid-cols-2 divide-x divide-slate-200 shadow">
              <div className="p-4 space-y-2.5 text-center">
                <div className="py-1.5 rounded-lg bg-orange-50 text-[#EA580C] text-xs font-extrabold">
                  Direct subordinates
                </div>
                <div className="space-y-2 text-xs">
                  <div>
                    <div className="text-base font-mono font-extrabold text-slate-900 tabular-nums">
                      {user.referralCount || 0}
                    </div>
                    <div className="text-[11px] text-slate-500">Number of register</div>
                  </div>
                  <div>
                    <div className="text-base font-mono font-extrabold text-emerald-600 tabular-nums">
                      {directDepositCount}
                    </div>
                    <div className="text-[11px] text-slate-500">Deposit number</div>
                  </div>
                  <div>
                    <div className="text-base font-mono font-extrabold text-amber-600 tabular-nums">
                      {validSubordinates}
                    </div>
                    <div className="text-[11px] text-slate-500">Valid active members</div>
                  </div>
                </div>
              </div>

              <div className="p-4 space-y-2.5 text-center">
                <div className="py-1.5 rounded-lg bg-orange-50 text-[#EA580C] text-xs font-extrabold">
                  Team subordinates
                </div>
                <div className="space-y-2 text-xs">
                  <div>
                    <div className="text-base font-mono font-extrabold text-slate-900 tabular-nums">
                      {user.referralCount || 0}
                    </div>
                    <div className="text-[11px] text-slate-500">Number of register</div>
                  </div>
                  <div>
                    <div className="text-base font-mono font-extrabold text-emerald-600 tabular-nums">
                      ₹{(user.referralEarnings || 0).toFixed(0)}
                    </div>
                    <div className="text-[11px] text-slate-500">Rewards credited</div>
                  </div>
                  <div>
                    <div className="text-base font-mono font-extrabold text-[#EA580C] tabular-nums">
                      {user.inviteSpins || 0}
                    </div>
                    <div className="text-[11px] text-slate-500">Free wheel spins</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Primary Invitation Link & Code */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-sm">
            <button
              type="button"
              onClick={() => void handleCopy(referralUrl, 'link')}
              className="w-full py-3 rounded-full royal-blue-gradient text-white font-extrabold text-sm shadow hover:opacity-95 cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedLink ? 'INVITATION LINK COPIED!' : 'INVITATION LINK'}
            </button>

            <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500">Copy invitation code</div>
                <div className="text-sm font-mono font-extrabold text-[#EA580C]">{user.referralCode}</div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy(user.referralCode, 'code')}
                className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-800 hover:border-[#EA580C] cursor-pointer inline-flex items-center gap-1.5"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCode ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          {/* Agency Action Rows */}
          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 shadow-sm overflow-hidden">
            {[
              {
                label: 'Referral Charts & HD Poster',
                icon: BarChart3,
                onClick: () => setActiveTab('charts'),
              },
              {
                label: 'Subordinate data',
                icon: Users,
                onClick: () => setActiveToolModal('sub_data'),
              },
              {
                label: 'Commission detail',
                icon: Award,
                onClick: () => setActiveToolModal('commission'),
              },
              {
                label: 'Invitation rules',
                icon: ScrollText,
                onClick: () => setActiveToolModal('rules'),
              },
              {
                label: 'Rebate ratio',
                icon: Crown,
                onClick: () => setActiveToolModal('rebate'),
              },
            ].map((row) => {
              const Icon = row.icon;
              return (
                <button
                  key={row.label}
                  type="button"
                  onClick={row.onClick}
                  className="w-full px-5 py-4 flex items-center justify-between hover:bg-orange-50/50 transition-colors cursor-pointer text-left"
                >
                  <span className="inline-flex items-center gap-3 text-sm font-semibold text-slate-900">
                    <span className="w-9 h-9 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </span>
                    {row.label}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>
              );
            })}

            <a
              href="https://t.me/maharajgamessupport"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full px-5 py-4 flex items-center justify-between hover:bg-orange-50/50 transition-colors"
            >
              <span className="inline-flex items-center gap-3 text-sm font-semibold text-slate-900">
                <span className="w-9 h-9 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center">
                  <Headphones className="w-4 h-4" />
                </span>
                Agent line customer service (@maharajgamessupport)
              </span>
              <ExternalLink className="w-4 h-4 text-[#EA580C]" />
            </a>
          </div>

          {/* Promotion Data Summary Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Crown className="w-4 h-4 text-[#EA580C]" />
              <span>Promotion Data</span>
            </div>
            <div className="grid grid-cols-2 gap-4 text-center">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-lg font-mono font-extrabold text-slate-900 tabular-nums">
                  {validSubordinates}
                </div>
                <div className="text-[11px] text-slate-500">Valid Subordinates</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-lg font-mono font-extrabold text-[#EA580C] tabular-nums">
                  ₹{(user.referralEarnings || 0).toFixed(2)}
                </div>
                <div className="text-[11px] text-slate-500">Total Commission</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-lg font-mono font-extrabold text-slate-900 tabular-nums">
                  {user.referralCount || 0}
                </div>
                <div className="text-[11px] text-slate-500">Direct Subordinates</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-lg font-mono font-extrabold text-emerald-600 tabular-nums">
                  {referrals.length}
                </div>
                <div className="text-[11px] text-slate-500">Total Team Members</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 2: INVITE REWARD (QR + 16-TIER CHEST LADDER)        */}
      {/* ======================================================= */}
      {activeTab === 'invite' && (
        <div className="space-y-5">
          {/* Top Stats Banner */}
          <div className="royal-blue-gradient text-white rounded-3xl p-5 flex items-center justify-between gap-4 shadow-lg">
            <div>
              <div className="text-xs text-orange-100 font-medium">
                Valid Subordinates (Deposits ≥ ₹100 · Bets ≥ ₹200 within 30d)
              </div>
              <div className="text-3xl font-mono font-black tabular-nums mt-1">
                {validSubordinates}{' '}
                <span className="text-xs font-sans font-semibold text-orange-100">
                  valid / {user.referralCount || 0} invited
                </span>
              </div>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Gift className="w-6 h-6 text-amber-300" />
            </div>
          </div>

          {/* QR Code + Share Methods */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row items-center gap-5">
              <DeterministicQrPreview payload={referralUrl} svgRef={qrSvgRef} />
              <div className="flex-1 w-full space-y-3">
                <div className="text-xs font-bold text-slate-800">
                  Invite friends &amp; open up to ₹166,666 in 3D Treasure Chests!
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={activeShareUrl}
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-slate-800"
                  />
                  <button
                    type="button"
                    disabled={shorteningUrl}
                    onClick={() => void handleCreateShortLink()}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold cursor-pointer shrink-0 inline-flex items-center gap-1"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    {shorteningUrl ? '...' : shortReferralUrl ? 'Short' : 'Shorten'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(activeShareUrl, 'link')}
                    className="px-3.5 py-2 rounded-xl royal-blue-gradient text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    {copiedLink ? 'Copied' : 'Copy'}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadQr}
                    className="px-3.5 py-2 rounded-xl bg-orange-50 border border-orange-200 text-[#EA580C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-orange-100"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Save QR code
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Join Maharaj Games and claim your ₹30 welcome bonus! Register using my link: ${activeShareUrl}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                  <a
                    href={`https://t.me/share/url?url=${encodeURIComponent(activeShareUrl)}&text=${encodeURIComponent(
                      'Join Maharaj Games & Claim ₹30 Signup Bonus!'
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Telegram
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* 16-Tier 3D Treasure Chest Ladder */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                16-Tier Treasure Chest Rewards (Up to ₹166,666)
              </h2>
              <span className="text-xs font-mono font-bold text-[#EA580C] tabular-nums">
                Valid: {validSubordinates}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {AGENT_CHEST_TIERS.map((tier) => {
                const claimed = claimedChests.includes(tier.invites);
                const ready = !claimed && validSubordinates >= tier.invites;
                return (
                  <button
                    key={tier.invites}
                    type="button"
                    disabled={claimed || claimingChest === tier.invites}
                    onClick={() => void handleClaimChest(tier.invites)}
                    className={`rounded-2xl p-3 border text-center space-y-2 transition-all cursor-pointer ${
                      claimed
                        ? 'bg-emerald-50 border-emerald-200 opacity-80 cursor-default'
                        : ready
                        ? 'bg-orange-50 border-[#EA580C] shadow-md hover:-translate-y-0.5'
                        : 'bg-slate-50 border-slate-200 hover:border-orange-300'
                    }`}
                  >
                    <div className="text-[11px] font-bold text-slate-600 tabular-nums">
                      {tier.invites.toLocaleString()} {tier.invites === 1 ? 'Invite' : 'Invites'}
                    </div>
                    <div className="w-16 h-12 mx-auto rounded-xl overflow-hidden border border-amber-200/60 bg-slate-950">
                      <img
                        src={claimed || ready ? CHEST_OPEN_IMG : CHEST_CLOSED_IMG}
                        alt={`Chest ${tier.invites}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="font-mono font-black text-sm text-[#EA580C] tabular-nums">
                      ₹{tier.reward.toLocaleString()}
                    </div>
                    <div
                      className={`py-1 rounded-full text-[10px] font-extrabold ${
                        claimed
                          ? 'bg-emerald-600 text-white'
                          : ready
                          ? 'royal-blue-gradient text-white'
                          : 'bg-white border border-slate-300 text-slate-600'
                      }`}
                    >
                      {claimed
                        ? 'Opened'
                        : claimingChest === tier.invites
                        ? 'Opening...'
                        : ready
                        ? 'Open Chest'
                        : `${Math.min(validSubordinates, tier.invites)}/${tier.invites}`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Official Telegram Channel Card */}
          <div className="bg-white border border-orange-200 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center shrink-0">
                <Send className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900">Maharaj Games Official Channel</div>
                <div className="text-xs font-mono text-[#EA580C] truncate">@maharajoffical</div>
              </div>
            </div>
            <a
              href="https://t.me/maharajoffical"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 rounded-xl royal-blue-gradient text-white text-xs font-bold shrink-0"
            >
              Join
            </a>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 3: SUBORDINATE LIST (Today | Yesterday | This month) */}
      {/* ======================================================= */}
      {activeTab === 'subordinate' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          <div className="grid grid-cols-4 border-b border-slate-200">
            {(
              [
                { id: 'all', label: `All (${referrals.length})` },
                { id: 'today', label: 'Today' },
                { id: 'yesterday', label: 'Yesterday' },
                { id: 'month', label: '30 Days' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSubDateFilter(f.id)}
                className={`py-3 text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  subDateFilter === f.id
                    ? 'border-[#EA580C] text-[#EA580C]'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredSubordinates.length === 0 ? (
            <div className="py-16 px-4 text-center space-y-2.5">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                <Users className="w-8 h-8" />
              </div>
              <div className="text-sm font-medium text-slate-400">
                {referrals.length === 0 ? 'No invited members yet' : 'No members in this timeframe'}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-4 font-semibold">Member / UID</th>
                    <th className="py-3 px-3 text-right font-semibold">Deposits</th>
                    <th className="py-3 px-3 text-right font-semibold">Wager</th>
                    <th className="py-3 px-3 text-center font-semibold">Status</th>
                    <th className="py-3 px-4 text-right font-semibold">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSubordinates.map((r) => {
                    const isValid = Boolean(r.qualifiedValidSubordinate);
                    return (
                      <tr key={r.uid} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{r.fullName}</div>
                          <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {r.uidNumber ? `UID ${r.uidNumber}` : r.uid.slice(0, 8)}
                            {typeof r.vipLevel === 'number' ? ` · VIP${r.vipLevel}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                          ₹{Number(r.totalApprovedDeposits || 0).toFixed(0)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-slate-700 tabular-nums">
                          ₹{Number(r.totalWagered || 0).toFixed(0)}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`text-[11px] font-bold ${
                              isValid ? 'text-emerald-600' : 'text-amber-600'
                            }`}
                          >
                            {isValid ? 'Valid' : 'Pending'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-500 whitespace-nowrap">
                          {r.joinedAtMs ? new Date(r.joinedAtMs).toLocaleDateString() : 'Active'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ======================================================= */}
      {/* TAB 4: AGENT REFERRAL & SALARY CHARTS                   */}
      {/* ======================================================= */}
      {activeTab === 'charts' && (
        <AgentReferralCharts
          referralCode={user.referralCode}
          shareUrl={activeShareUrl}
          validSubordinates={validSubordinates}
          referralCount={user.referralCount || 0}
          chestTiers={AGENT_CHEST_TIERS}
        />
      )}

      {/* Interactive Tool Drawer / Modal */}
      {activeToolModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-6 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">
                {activeToolModal === 'sub_data'
                  ? `Subordinate Data (${referrals.length})`
                  : activeToolModal === 'commission'
                  ? 'Commission Details'
                  : activeToolModal === 'rules'
                  ? 'Agent Invitation Rules'
                  : 'VIP & Agent Rebate Ratio'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveToolModal(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeToolModal === 'sub_data' && (
              <div className="space-y-2 text-xs">
                {referrals.length === 0 ? (
                  <p className="text-slate-500 py-4 text-center">No invited subordinates recorded yet.</p>
                ) : (
                  referrals.map((r) => (
                    <div
                      key={r.uid}
                      className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{r.fullName}</div>
                        <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {r.uidNumber ? `UID ${r.uidNumber}` : r.uid.slice(0, 8)} · Dep ₹{Number(r.totalApprovedDeposits || 0).toFixed(0)} · Wager ₹{Number(r.totalWagered || 0).toFixed(0)}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`text-[11px] font-bold ${r.qualifiedValidSubordinate ? 'text-emerald-600' : 'text-amber-600'}`}>
                          {r.qualifiedValidSubordinate ? 'Valid' : 'Pending'}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {r.joinedAtMs ? new Date(r.joinedAtMs).toLocaleDateString() : 'Active'}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeToolModal === 'commission' && (
              <div className="space-y-3 text-xs text-slate-700">
                <div className="p-4 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-between">
                  <span className="font-bold text-slate-900">Total Earned Rewards</span>
                  <span className="text-lg font-mono font-black text-[#EA580C]">
                    ₹{(user.referralEarnings || 0).toFixed(2)}
                  </span>
                </div>
                <p>
                  Includes Invite Chest unlocks, ₹200 Invite Wheel completions, and 8-tier Invitation Bonus payouts credited directly to your Maharaj Games balance.
                </p>
              </div>
            )}

            {activeToolModal === 'rules' && (
              <div className="space-y-2 text-xs text-slate-700 leading-relaxed">
                <p>1. Share your personal MG invitation link or QR code with friends.</p>
                <p>2. Your friend receives ₹30 Signup Bonus, and you instantly receive +1 Free Spin on the ₹200 Invite Wheel.</p>
                <p>3. A subordinate becomes Valid once they complete ≥ ₹100 approved deposit and ≥ ₹200 total wager within 30 days.</p>
                <p>4. Unlock all 16 Treasure Chests up to ₹166,666 based on your Valid Subordinate count.</p>
                <p>5. For high-volume Agent Line salary, contact @maharajgamessupport.</p>
              </div>
            )}

            {activeToolModal === 'rebate' && (
              <div className="space-y-2 text-xs">
                {[
                  { lvl: 'VIP 0 – VIP 2', rate: '0.05% – 0.08%' },
                  { lvl: 'VIP 3 – VIP 5', rate: '0.10% – 0.14%' },
                  { lvl: 'VIP 6 – VIP 8', rate: '0.16% – 0.22%' },
                  { lvl: 'VIP 9 – VIP 10', rate: '0.25% – 0.30%' },
                ].map((row) => (
                  <div
                    key={row.lvl}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <span className="font-bold text-slate-900">{row.lvl}</span>
                    <span className="font-mono font-bold text-[#EA580C]">{row.rate} Real-Time Rebate</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
