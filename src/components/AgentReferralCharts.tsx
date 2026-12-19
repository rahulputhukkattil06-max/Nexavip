import { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Calculator,
  CheckCircle2,
  Crown,
  Download,
  Eye,
  Gift,
  Layers,
  MessageCircle,
  Send,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';

interface ChestTier {
  invites: number;
  reward: number;
}

interface AgentReferralChartsProps {
  referralCode: string;
  shareUrl: string;
  validSubordinates: number;
  referralCount: number;
  chestTiers: ChestTier[];
}

const CHART_HERO_IMG = '/src/assets/images/maharaj_chart_hero_1797668536084.jpg';

interface RebateLevelRow {
  level: string;
  num: number;
  teamSize: number;
  teamBet: number;
  teamDeposit: number;
  lotteryL1: number;
  miniL1: number;
  slotsL1: number;
}

// Standard colour-trading agency rebate ladder (L0 – L10)
const REBATE_LEVELS: RebateLevelRow[] = [
  { level: 'L0', num: 0, teamSize: 0, teamBet: 0, teamDeposit: 0, lotteryL1: 0.6, miniL1: 0.3, slotsL1: 0.6 },
  { level: 'L1', num: 1, teamSize: 5, teamBet: 100000, teamDeposit: 20000, lotteryL1: 0.7, miniL1: 0.35, slotsL1: 0.7 },
  { level: 'L2', num: 2, teamSize: 10, teamBet: 500000, teamDeposit: 100000, lotteryL1: 0.75, miniL1: 0.4, slotsL1: 0.8 },
  { level: 'L3', num: 3, teamSize: 15, teamBet: 1500000, teamDeposit: 300000, lotteryL1: 0.85, miniL1: 0.45, slotsL1: 0.85 },
  { level: 'L4', num: 4, teamSize: 20, teamBet: 3000000, teamDeposit: 600000, lotteryL1: 0.9, miniL1: 0.5, slotsL1: 0.9 },
  { level: 'L5', num: 5, teamSize: 25, teamBet: 5000000, teamDeposit: 1000000, lotteryL1: 1.0, miniL1: 0.55, slotsL1: 1.0 },
  { level: 'L6', num: 6, teamSize: 30, teamBet: 10000000, teamDeposit: 2000000, lotteryL1: 1.1, miniL1: 0.6, slotsL1: 1.1 },
  { level: 'L7', num: 7, teamSize: 50, teamBet: 20000000, teamDeposit: 4000000, lotteryL1: 1.2, miniL1: 0.65, slotsL1: 1.2 },
  { level: 'L8', num: 8, teamSize: 100, teamBet: 50000000, teamDeposit: 10000000, lotteryL1: 1.35, miniL1: 0.7, slotsL1: 1.3 },
  { level: 'L9', num: 9, teamSize: 200, teamBet: 100000000, teamDeposit: 20000000, lotteryL1: 1.5, miniL1: 0.75, slotsL1: 1.45 },
  { level: 'L10', num: 10, teamSize: 500, teamBet: 200000000, teamDeposit: 40000000, lotteryL1: 1.6, miniL1: 0.85, slotsL1: 1.6 },
];

// 6-level downline cascade multipliers (standard ~0.3x step-down per tier)
const DOWNLINE_TIERS = [
  { tier: 'Tier 1 (L1)', label: 'Direct invites', factor: 1 },
  { tier: 'Tier 2 (L2)', label: 'Friends of L1', factor: 0.3 },
  { tier: 'Tier 3 (L3)', label: 'Friends of L2', factor: 0.09 },
  { tier: 'Tier 4 (L4)', label: 'Friends of L3', factor: 0.027 },
  { tier: 'Tier 5 (L5)', label: 'Friends of L4', factor: 0.008 },
  { tier: 'Tier 6 (L6)', label: 'Friends of L5', factor: 0.0024 },
];

interface DailySalaryRow {
  activeMembers: number;
  dailyDeposit: number;
  dailySalary: number;
}

const DAILY_SALARY_TIERS: DailySalaryRow[] = [
  { activeMembers: 5, dailyDeposit: 2000, dailySalary: 150 },
  { activeMembers: 10, dailyDeposit: 5000, dailySalary: 500 },
  { activeMembers: 20, dailyDeposit: 10000, dailySalary: 1200 },
  { activeMembers: 40, dailyDeposit: 20000, dailySalary: 2500 },
  { activeMembers: 70, dailyDeposit: 35000, dailySalary: 4500 },
  { activeMembers: 100, dailyDeposit: 60000, dailySalary: 7000 },
  { activeMembers: 200, dailyDeposit: 120000, dailySalary: 15000 },
  { activeMembers: 350, dailyDeposit: 200000, dailySalary: 30000 },
  { activeMembers: 500, dailyDeposit: 350000, dailySalary: 50000 },
];

function formatCompactInr(val: number): string {
  if (val === 0) return '₹0';
  if (val >= 10000000) return `₹${(val / 10000000).toFixed(val % 10000000 === 0 ? 0 : 1)}Cr`;
  if (val >= 100000) return `₹${(val / 100000).toFixed(val % 100000 === 0 ? 0 : 1)}L`;
  if (val >= 1000) return `₹${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}K`;
  return `₹${val.toLocaleString('en-IN')}`;
}

function formatPct(value: number): string {
  if (value >= 0.1) return `${value.toFixed(2)}%`;
  if (value >= 0.01) return `${value.toFixed(3)}%`;
  return `${value.toFixed(4)}%`;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadImageOptional(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 2500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

async function generateAgentPosterDataUrl({
  referralCode,
  shareUrl,
  chestTiers,
}: {
  referralCode: string;
  shareUrl: string;
  chestTiers: ChestTier[];
}): Promise<string> {
  const W = 1080;
  const H = 1560;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Background gradient (royal navy)
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0B1938');
  bg.addColorStop(0.45, '#102452');
  bg.addColorStop(1, '#081229');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Outer gold frame
  ctx.strokeStyle = 'rgba(245, 197, 66, 0.55)';
  ctx.lineWidth = 4;
  roundRect(ctx, 24, 24, W - 48, H - 48, 28);
  ctx.stroke();

  // Header band with optional hero artwork
  ctx.save();
  roundRect(ctx, 44, 44, W - 88, 236, 22);
  ctx.clip();
  const hdrGrad = ctx.createLinearGradient(44, 44, W - 44, 280);
  hdrGrad.addColorStop(0, '#0F2557');
  hdrGrad.addColorStop(0.55, '#16357A');
  hdrGrad.addColorStop(1, '#0A193A');
  ctx.fillStyle = hdrGrad;
  ctx.fillRect(44, 44, W - 88, 236);

  const heroImg = await loadImageOptional(CHART_HERO_IMG);
  if (heroImg) {
    const imgRatio = heroImg.width / Math.max(1, heroImg.height);
    const drawH = 236;
    const drawW = drawH * imgRatio;
    ctx.globalAlpha = 0.72;
    ctx.drawImage(heroImg, W - 44 - drawW + 40, 44, drawW, drawH);
    ctx.globalAlpha = 1;
    const fade = ctx.createLinearGradient(44, 0, W * 0.72, 0);
    fade.addColorStop(0, 'rgba(11, 25, 56, 0.96)');
    fade.addColorStop(0.55, 'rgba(11, 25, 56, 0.78)');
    fade.addColorStop(1, 'rgba(11, 25, 56, 0.1)');
    ctx.fillStyle = fade;
    ctx.fillRect(44, 44, W - 88, 236);
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(245, 197, 66, 0.6)';
  ctx.lineWidth = 2;
  roundRect(ctx, 44, 44, W - 88, 236, 22);
  ctx.stroke();

  // Header text
  ctx.fillStyle = '#F5C542';
  ctx.font = '800 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('MAHARAJ GAMES OFFICIAL AGENCY PLAN', 80, 102);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 46px system-ui, -apple-system, sans-serif';
  ctx.fillText('Agent Referral &', 80, 160);
  ctx.fillText('Salary Chart', 80, 212);

  ctx.fillStyle = '#BFDBFE';
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Invite Code: ${referralCode || 'MAHARAJ'}  •  6-Level Rebate  •  Daily Salary`, 80, 252);

  // Helper to draw section card
  const drawCard = (x: number, y: number, w: number, h: number, title: string, accent = '#F5C542') => {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    roundRect(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.25)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, w, h, 18);
    ctx.stroke();

    ctx.fillStyle = accent;
    roundRect(ctx, x + 18, y + 18, 6, 24, 3);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(title, x + 34, y + 38);
  };

  // SECTION 1: Rebate Level Table (L0 – L10)
  drawCard(44, 304, W - 88, 398, '1. AGENT REBATE LEVELS (L0 – L10)');
  const s1Cols = [72, 165, 315, 495, 685, 865];
  ctx.fillStyle = 'rgba(245, 197, 66, 0.16)';
  roundRect(ctx, 62, 356, W - 124, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#FCD34D';
  ctx.font = '800 15px system-ui, -apple-system, sans-serif';
  ['LVL', 'TEAM SIZE', 'TEAM BET', 'TEAM DEPOSIT', 'LOTTERY L1', 'MINI / SLOTS'].forEach((h, i) => {
    ctx.fillText(h, s1Cols[i], 379);
  });

  REBATE_LEVELS.forEach((row, idx) => {
    const ry = 414 + idx * 26;
    if (idx % 2 === 1) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.fillRect(62, ry - 18, W - 124, 24);
    }
    ctx.fillStyle = idx >= 8 ? '#FCD34D' : '#E2E8F0';
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(row.level, s1Cols[0], ry);
    ctx.font = '600 15px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`${row.teamSize}`, s1Cols[1], ry);
    ctx.fillText(formatCompactInr(row.teamBet), s1Cols[2], ry);
    ctx.fillText(formatCompactInr(row.teamDeposit), s1Cols[3], ry);
    ctx.fillStyle = '#34D399';
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${row.lotteryL1.toFixed(2)}%`, s1Cols[4], ry);
    ctx.fillStyle = '#93C5FD';
    ctx.fillText(`${row.miniL1.toFixed(2)}% / ${row.slotsL1.toFixed(2)}%`, s1Cols[5], ry);
  });

  // SECTION 2 (LEFT): 6-Level Downline Commission
  const halfW = (W - 108) / 2;
  drawCard(44, 724, halfW, 300, '2. L1 – L6 COMMISSION (%)');
  ctx.fillStyle = 'rgba(59, 130, 246, 0.25)';
  roundRect(ctx, 62, 776, halfW - 36, 32, 8);
  ctx.fill();
  ctx.fillStyle = '#BFDBFE';
  ctx.font = '800 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('TIER', 74, 797);
  ctx.fillText('L0 BASE', 238, 797);
  ctx.fillText('L10 MAX', 376, 797);

  DOWNLINE_TIERS.forEach((dt, idx) => {
    const ry = 838 + idx * 30;
    if (idx % 2 === 1) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.fillRect(62, ry - 20, halfW - 36, 28);
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(dt.tier, 74, ry);
    ctx.fillStyle = '#93C5FD';
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(formatPct(0.6 * dt.factor), 238, ry);
    ctx.fillStyle = '#34D399';
    ctx.fillText(formatPct(1.6 * dt.factor), 376, ry);
  });

  // SECTION 3 (RIGHT): Daily Agent Salary
  const rightX = 44 + halfW + 20;
  drawCard(rightX, 724, halfW, 300, '3. DAILY AGENT SALARY');
  ctx.fillStyle = 'rgba(59, 130, 246, 0.25)';
  roundRect(ctx, rightX + 18, 776, halfW - 36, 32, 8);
  ctx.fill();
  ctx.fillStyle = '#BFDBFE';
  ctx.font = '800 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('ACTIVE', rightX + 30, 797);
  ctx.fillText('DEPOSIT', rightX + 135, 797);
  ctx.fillText('DAILY SALARY', rightX + 278, 797);

  const posterSalaryRows = DAILY_SALARY_TIERS.filter((_, i) => i !== 4 && i !== 7); // 7 crisp rows
  posterSalaryRows.forEach((sr, idx) => {
    const ry = 838 + idx * 27;
    if (idx % 2 === 1) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.fillRect(rightX + 18, ry - 18, halfW - 36, 25);
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${sr.activeMembers}`, rightX + 30, ry);
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(formatCompactInr(sr.dailyDeposit), rightX + 135, ry);
    ctx.fillStyle = '#FCD34D';
    ctx.font = '800 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(`₹${sr.dailySalary.toLocaleString('en-IN')}/day`, rightX + 278, ry);
  });

  // SECTION 4: Invitation Treasure Chest Milestones (synced 1:1 from chestTiers)
  drawCard(44, 1046, W - 88, 304, '4. INVITATION TREASURE CHEST BONUS (ALL 16 TIERS)');
  const cols = 4;
  const cellW = (W - 144) / cols;
  const cellH = 54;
  chestTiers.slice(0, 16).forEach((ct, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx = 64 + col * (cellW + 8);
    const cy = 1102 + row * (cellH + 8);
    const isTop = idx >= 12;
    ctx.fillStyle = isTop ? 'rgba(245, 197, 66, 0.16)' : 'rgba(255, 255, 255, 0.06)';
    roundRect(ctx, cx, cy, cellW, cellH, 10);
    ctx.fill();
    ctx.strokeStyle = isTop ? 'rgba(245, 197, 66, 0.5)' : 'rgba(147, 197, 253, 0.22)';
    ctx.lineWidth = 1;
    roundRect(ctx, cx, cy, cellW, cellH, 10);
    ctx.stroke();

    ctx.fillStyle = '#BFDBFE';
    ctx.font = '700 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${ct.invites.toLocaleString('en-IN')} Valid Invites`, cx + 12, cy + 21);

    ctx.fillStyle = isTop ? '#FCD34D' : '#34D399';
    ctx.font = '900 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(`₹${ct.reward.toLocaleString('en-IN')}`, cx + 12, cy + 44);
  });

  // FOOTER CTA BAR
  const footGrad = ctx.createLinearGradient(44, 1372, W - 44, 1510);
  footGrad.addColorStop(0, '#1D4ED8');
  footGrad.addColorStop(1, '#1E3A8A');
  ctx.fillStyle = footGrad;
  roundRect(ctx, 44, 1372, W - 88, 134, 20);
  ctx.fill();
  ctx.strokeStyle = '#F5C542';
  ctx.lineWidth = 2;
  roundRect(ctx, 44, 1372, W - 88, 134, 20);
  ctx.stroke();

  ctx.fillStyle = '#FCD34D';
  ctx.font = '800 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('JOIN NOW & START EARNING DAILY', 76, 1412);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 32px system-ui, -apple-system, sans-serif';
  ctx.fillText('tinyurl.com/22hgjzvk', 76, 1456);

  ctx.fillStyle = '#DBEAFE';
  ctx.font = '600 16px system-ui, -apple-system, sans-serif';
  const cleanShare = shareUrl.length > 52 ? `${shareUrl.slice(0, 50)}…` : shareUrl;
  ctx.fillText(`Link: ${cleanShare}  •  Support: @maharajgamessupport`, 76, 1486);

  // Right badge: Referral Code
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, W - 310, 1396, 232, 86, 14);
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.font = '700 13px system-ui, -apple-system, sans-serif';
  ctx.fillText('INVITATION CODE', W - 268, 1424);
  ctx.fillStyle = '#1D4ED8';
  ctx.font = '900 28px monospace';
  ctx.fillText(referralCode || 'MAHARAJ', W - 278, 1462);

  return canvas.toDataURL('image/png');
}

export function AgentReferralCharts({
  referralCode,
  shareUrl,
  validSubordinates,
  referralCount,
  chestTiers,
}: AgentReferralChartsProps) {
  const [chartTab, setChartTab] = useState<'rebate' | 'commission' | 'salary' | 'chests'>('rebate');
  const [selectedLevelIdx, setSelectedLevelIdx] = useState<number>(0);
  const [calcInvites, setCalcInvites] = useState<number>(10);
  const [calcAvgBet, setCalcAvgBet] = useState<number>(2000);
  const [posterBusy, setPosterBusy] = useState(false);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);

  // Approximate current level based on valid team size
  const currentLevelIdx = useMemo(() => {
    let idx = 0;
    for (let i = 0; i < REBATE_LEVELS.length; i++) {
      if (validSubordinates >= REBATE_LEVELS[i].teamSize) idx = i;
    }
    return idx;
  }, [validSubordinates]);

  const selectedLevel = REBATE_LEVELS[selectedLevelIdx];
  const totalChestPool = useMemo(
    () => chestTiers.reduce((sum, t) => sum + t.reward, 0),
    [chestTiers]
  );

  // Next daily salary milestone
  const nextSalaryTier = useMemo(
    () => DAILY_SALARY_TIERS.find((t) => t.activeMembers > validSubordinates) || null,
    [validSubordinates]
  );

  // Live Daily & Monthly estimate using 6-level growth model (L1 = invites, L2..L6 assume conservative 1.5x growth)
  const estimate = useMemo(() => {
    let dailyLottery = 0;
    let l1Members = calcInvites;
    let totalNetwork = 0;
    DOWNLINE_TIERS.forEach((dt, idx) => {
      const members = idx === 0 ? l1Members : Math.round(l1Members * Math.pow(1.4, idx));
      totalNetwork += members;
      const tierTurnover = members * calcAvgBet;
      const rate = (selectedLevel.lotteryL1 * dt.factor) / 100;
      dailyLottery += tierTurnover * rate;
    });
    const salaryMatch = [...DAILY_SALARY_TIERS]
      .reverse()
      .find((s) => calcInvites >= s.activeMembers);
    const dailySalary = salaryMatch ? salaryMatch.dailySalary : 0;
    return {
      totalNetwork,
      dailyCommission: dailyLottery,
      dailySalary,
      dailyTotal: dailyLottery + dailySalary,
      monthlyTotal: (dailyLottery + dailySalary) * 30,
    };
  }, [calcInvites, calcAvgBet, selectedLevel]);

  const handleExportPoster = async (mode: 'download' | 'preview') => {
    if (posterBusy) return;
    setPosterBusy(true);
    setDownloadNote(null);
    try {
      const dataUrl = await generateAgentPosterDataUrl({
        referralCode,
        shareUrl,
        chestTiers,
      });
      if (mode === 'preview') {
        setPosterPreviewUrl(dataUrl);
      } else {
        setPosterPreviewUrl(dataUrl);
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `MaharajGames_Agent_Chart_${referralCode || 'Official'}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setDownloadNote('HD Agent Chart saved! You can also preview or long-press below to share.');
      }
    } catch {
      setDownloadNote('Could not generate poster on this device. Try again.');
    } finally {
      setPosterBusy(false);
    }
  };

  const shareText = encodeURIComponent(
    `Join Maharaj Games Agent Team!\n` +
      `• Up to 1.60% 6-Level Rebate Commission\n` +
      `• Daily Agent Salary: ₹150 to ₹50,000/day\n` +
      `• 16 Invitation Chests up to ₹1,66,666\n` +
      `Invite Code: ${referralCode}\n` +
      `Play Now: ${shareUrl}`
  );

  return (
    <div className="space-y-4">
      {/* Hero Banner using clean text-free royal blue & gold artwork */}
      <div className="relative rounded-3xl overflow-hidden border border-amber-300/60 shadow-lg bg-[#0B1938]">
        <img
          src={CHART_HERO_IMG}
          alt="Maharaj Games Agent Referral Chart"
          className="absolute inset-0 w-full h-full object-cover object-right opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B1938] via-[#0B1938]/90 to-[#0B1938]/25" />

        <div className="relative p-5 sm:p-6 space-y-4">
          <div className="max-w-md space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-wider uppercase text-amber-300">
              <Crown className="w-3.5 h-3.5" />
              <span>Maharaj Games Agency Plan</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">
              Agent Referral &amp; Salary Charts
            </h2>
            <p className="text-xs text-blue-100 leading-relaxed">
              6-level rebate ladder, daily agent salary up to ₹50,000/day, and 16 treasure chests worth ₹{totalChestPool.toLocaleString('en-IN')}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/20 text-white">
              Code: <span className="font-mono text-amber-300">{referralCode}</span>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/20 text-blue-100">
              Est. Level: <span className="text-amber-300">{REBATE_LEVELS[currentLevelIdx].level}</span>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/20 text-blue-100">
              Valid: <span className="text-emerald-300">{validSubordinates}</span> / Total: {referralCount}
            </span>
          </div>

          {/* Primary Poster Download + Preview + Social Share */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={posterBusy}
              onClick={() => void handleExportPoster('download')}
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs shadow inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              {posterBusy ? 'Creating HD Chart…' : 'Download HD Chart (PNG)'}
            </button>
            <button
              type="button"
              disabled={posterBusy}
              onClick={() => void handleExportPoster('preview')}
              className="px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Eye className="w-4 h-4" />
              Preview Image
            </button>
            <a
              href={`https://wa.me/?text=${shareText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs inline-flex items-center gap-1.5"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp
            </a>
            <a
              href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${shareText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-bold text-xs inline-flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              Telegram
            </a>
          </div>

          {downloadNote && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{downloadNote}</span>
            </div>
          )}
        </div>
      </div>

      {/* Sub-Tabs for the 4 Charts */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-white border border-blue-200 p-1.5 rounded-2xl shadow-xs">
        {(
          [
            { id: 'rebate', label: 'Rebate L0–L10', icon: BarChart3 },
            { id: 'commission', label: 'L1–L6 Rates', icon: Layers },
            { id: 'salary', label: 'Daily Salary', icon: Wallet },
            { id: 'chests', label: 'Invite Chests', icon: Gift },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = chartTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setChartTab(item.id)}
              className={`py-2 px-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? 'royal-blue-gradient text-white shadow'
                  : 'text-slate-700 hover:bg-blue-50 hover:text-[#1D4ED8]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* ========================================= */}
      {/* CHART 1: REBATE LEVELS (L0 - L10)         */}
      {/* ========================================= */}
      {chartTab === 'rebate' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#1D4ED8]" />
                Agent Rebate Level Chart (L0 – L10)
              </h3>
              <p className="text-[11px] text-slate-500">
                Higher team size &amp; betting turnover unlocks higher direct L1 rebate rates.
              </p>
            </div>
            <span className="text-[11px] font-bold text-[#1D4ED8] bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
              Your Tier: {REBATE_LEVELS[currentLevelIdx].level}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-900 text-amber-300 text-[11px]">
                  <th className="py-2.5 px-3 text-left font-extrabold">Level</th>
                  <th className="py-2.5 px-2 text-right font-extrabold">Team</th>
                  <th className="py-2.5 px-2 text-right font-extrabold">Team Bet</th>
                  <th className="py-2.5 px-2 text-right font-extrabold">Deposit</th>
                  <th className="py-2.5 px-2 text-right font-extrabold">Lottery</th>
                  <th className="py-2.5 px-3 text-right font-extrabold">Mini/Slot</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {REBATE_LEVELS.map((row, idx) => {
                  const isMine = idx === currentLevelIdx;
                  return (
                    <tr
                      key={row.level}
                      className={isMine ? 'bg-amber-50 font-bold' : idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'}
                    >
                      <td className="py-2.5 px-3 font-extrabold text-slate-900 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] ${
                            idx >= 8
                              ? 'bg-amber-100 text-amber-800 border border-amber-300'
                              : isMine
                              ? 'bg-[#1D4ED8] text-white'
                              : 'bg-blue-50 text-[#1D4ED8]'
                          }`}
                        >
                          {row.level}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-slate-800">{row.teamSize}</td>
                      <td className="py-2.5 px-2 text-right font-mono text-slate-700">
                        {formatCompactInr(row.teamBet)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-slate-700">
                        {formatCompactInr(row.teamDeposit)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono font-extrabold text-emerald-600">
                        {row.lotteryL1.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#1D4ED8] whitespace-nowrap">
                        {row.miniL1.toFixed(2)}% / {row.slotsL1.toFixed(2)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================= */}
      {/* CHART 2: L1–L6 COMMISSION + CALCULATOR    */}
      {/* ========================================= */}
      {chartTab === 'commission' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-100 space-y-2.5">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[#1D4ED8]" />
                  6-Level Downline Commission Breakdown
                </h3>
                <p className="text-[11px] text-slate-500">
                  Tap an Agent Level below to inspect exact Tier 1 – Tier 6 commission percentages.
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                {REBATE_LEVELS.map((lv, idx) => (
                  <button
                    key={lv.level}
                    type="button"
                    onClick={() => setSelectedLevelIdx(idx)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer transition-all ${
                      selectedLevelIdx === idx
                        ? 'royal-blue-gradient text-white shadow-sm'
                        : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-[#1D4ED8]'
                    }`}
                  >
                    {lv.level}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-900 text-amber-300 text-[11px]">
                    <th className="py-2.5 px-3 text-left font-extrabold">Downline Tier</th>
                    <th className="py-2.5 px-2 text-right font-extrabold">Lottery</th>
                    <th className="py-2.5 px-2 text-right font-extrabold">Mini Games</th>
                    <th className="py-2.5 px-3 text-right font-extrabold">Slots / Casino</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {DOWNLINE_TIERS.map((dt, idx) => (
                    <tr key={dt.tier} className={idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'}>
                      <td className="py-2.5 px-3">
                        <div className="font-extrabold text-slate-900">{dt.tier}</div>
                        <div className="text-[10px] text-slate-500">{dt.label}</div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono font-extrabold text-emerald-600">
                        {formatPct(selectedLevel.lotteryL1 * dt.factor)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono font-bold text-[#1D4ED8]">
                        {formatPct(selectedLevel.miniL1 * dt.factor)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-600">
                        {formatPct(selectedLevel.slotsL1 * dt.factor)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Interactive Income Estimator */}
          <div className="bg-white border border-blue-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-blue-50 text-[#1D4ED8] flex items-center justify-center">
                  <Calculator className="w-4 h-4" />
                </span>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900">Agent Income Calculator</h4>
                  <p className="text-[11px] text-slate-500">
                    Estimate earnings at <span className="font-bold text-[#1D4ED8]">{selectedLevel.level}</span> rates
                  </p>
                </div>
              </div>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-bold text-slate-700">Direct Active Invites (L1)</span>
                  <span className="font-mono font-extrabold text-[#1D4ED8]">{calcInvites}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={200}
                  value={calcInvites}
                  onChange={(e) => setCalcInvites(Number(e.target.value))}
                  className="w-full accent-[#1D4ED8] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>1</span>
                  <span>50</span>
                  <span>100</span>
                  <span>200</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-bold text-slate-700">Avg Daily Bet / Member</span>
                  <span className="font-mono font-extrabold text-emerald-600">
                    ₹{calcAvgBet.toLocaleString('en-IN')}
                  </span>
                </div>
                <input
                  type="range"
                  min={500}
                  max={20000}
                  step={500}
                  value={calcAvgBet}
                  onChange={(e) => setCalcAvgBet(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>₹500</span>
                  <span>₹5K</span>
                  <span>₹10K</span>
                  <span>₹20K</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center pt-1">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold text-slate-500">Est. Daily Rebate</div>
                <div className="text-sm font-mono font-extrabold text-[#1D4ED8] mt-0.5 tabular-nums">
                  ₹{Math.round(estimate.dailyCommission).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                <div className="text-[10px] font-bold text-amber-800">Daily Salary Tier</div>
                <div className="text-sm font-mono font-extrabold text-amber-700 mt-0.5 tabular-nums">
                  ₹{estimate.dailySalary.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-3 rounded-xl royal-blue-gradient text-white">
                <div className="text-[10px] font-bold text-blue-100">Est. Monthly Total</div>
                <div className="text-sm font-mono font-black mt-0.5 tabular-nums">
                  ₹{Math.round(estimate.monthlyTotal).toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            <p className="text-[10px] text-slate-500">
              * Projection uses a conservative 1.4× team growth across L1–L6 (~{estimate.totalNetwork.toLocaleString('en-IN')} team members) at {selectedLevel.level} Lottery rebate rates. Actual earnings depend on active betting turnover.
            </p>
          </div>
        </div>
      )}

      {/* ========================================= */}
      {/* CHART 3: DAILY AGENT SALARY CHART         */}
      {/* ========================================= */}
      {chartTab === 'salary' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Wallet className="w-4 h-4 text-[#1D4ED8]" />
                Daily Agent Salary Chart
              </h3>
              <p className="text-[11px] text-slate-500">
                Paid daily based on active valid players and total daily team deposit.
              </p>
            </div>
            {nextSalaryTier && (
              <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                +{Math.max(0, nextSalaryTier.activeMembers - validSubordinates)} active for ₹{nextSalaryTier.dailySalary.toLocaleString('en-IN')}/day
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-900 text-amber-300 text-[11px]">
                  <th className="py-2.5 px-3 text-left font-extrabold">Active Valid</th>
                  <th className="py-2.5 px-2 text-right font-extrabold">Daily Deposit</th>
                  <th className="py-2.5 px-2 text-right font-extrabold">Daily Salary</th>
                  <th className="py-2.5 px-3 text-right font-extrabold">Monthly (×30)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {DAILY_SALARY_TIERS.map((row, idx) => {
                  const unlocked = validSubordinates >= row.activeMembers;
                  return (
                    <tr
                      key={row.activeMembers}
                      className={unlocked ? 'bg-emerald-50' : idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'}
                    >
                      <td className="py-2.5 px-3 font-extrabold text-slate-900 inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#1D4ED8]" />
                        <span>{row.activeMembers} members</span>
                        {unlocked && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-slate-700">
                        {formatCompactInr(row.dailyDeposit)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono font-extrabold text-emerald-600">
                        ₹{row.dailySalary.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#1D4ED8]">
                        ₹{(row.dailySalary * 30).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================= */}
      {/* CHART 4: 16 INVITATION TREASURE CHESTS    */}
      {/* ========================================= */}
      {chartTab === 'chests' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Gift className="w-4 h-4 text-[#1D4ED8]" />
                All {chestTiers.length} Invitation Treasure Chests
              </h3>
              <p className="text-[11px] text-slate-500">
                Cumulative pool worth <span className="font-bold text-emerald-600">₹{totalChestPool.toLocaleString('en-IN')}</span>. Claim unlocked chests in the Invite reward tab.
              </p>
            </div>
            <span className="text-[11px] font-bold text-[#1D4ED8] bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
              Valid: {validSubordinates}
            </span>
          </div>

          <div className="p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {chestTiers.map((tier, idx) => {
              const reached = validSubordinates >= tier.invites;
              const pct = Math.min(100, Math.round((validSubordinates / Math.max(1, tier.invites)) * 100));
              const isHigh = idx >= 12;
              return (
                <div
                  key={tier.invites}
                  className={`rounded-xl p-3 border transition-all ${
                    reached
                      ? 'bg-emerald-50 border-emerald-300'
                      : isHigh
                      ? 'bg-amber-50/70 border-amber-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                    <span>Tier {idx + 1}</span>
                    {reached ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <span className="font-mono text-[10px] text-slate-400">{pct}%</span>
                    )}
                  </div>
                  <div className="text-base font-mono font-black text-slate-900 mt-1">
                    ₹{tier.reward.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {tier.invites.toLocaleString('en-IN')} valid invites
                  </div>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        reached ? 'bg-emerald-500' : isHigh ? 'bg-amber-500' : 'bg-[#1D4ED8]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Agent Disclaimer / Activation Footer */}
      <div className="bg-blue-50/80 border border-blue-200 rounded-2xl p-4 text-[11px] text-slate-700 leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="font-extrabold text-[#1D4ED8]">Agent Line Notice: </span>
          Valid subordinates must complete at least ₹100 approved deposit &amp; ₹200 betting turnover. Contact support to activate your daily agent salary line.
        </div>
        <a
          href="https://t.me/maharajgamessupport"
          target="_blank"
          rel="noopener noreferrer"
          className="px-3.5 py-2 rounded-xl bg-[#1D4ED8] text-white font-bold whitespace-nowrap text-center hover:opacity-95 shrink-0"
        >
          @maharajgamessupport
        </a>
      </div>

      {/* HD Poster Preview Modal */}
      {posterPreviewUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-amber-400/50 p-4 space-y-3 shadow-2xl max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between">
              <div className="text-sm font-extrabold text-amber-300">
                HD Agent Referral Chart Poster
              </div>
              <button
                type="button"
                onClick={() => setPosterPreviewUrl(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
                aria-label="Close chart preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto rounded-2xl border border-white/15 bg-slate-950">
              <img
                src={posterPreviewUrl}
                alt="Maharaj Games Agent Referral & Salary Chart Poster"
                className="w-full h-auto block"
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-blue-200 text-[11px]">
                Tip: Long-press image on mobile to save or forward directly.
              </span>
              <a
                href={posterPreviewUrl}
                download={`MaharajGames_Agent_Chart_${referralCode || 'Official'}.png`}
                className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-extrabold inline-flex items-center gap-1.5 shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Save PNG
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
