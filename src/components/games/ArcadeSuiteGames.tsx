import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Coins,
  Copy,
  ExternalLink,
  Flame,
  HelpCircle,
  Home,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Ticket,
  Trash2,
  Trophy,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { GameBetRecord, UserProfile } from '../../types';
import { MiniGameId } from '../../utils/periodEngine';

interface ArcadeSuiteGamesProps {
  gameId: MiniGameId;
  initialKeralaCode?: string;
  user: UserProfile;
  phoneToken: string | null;
  gameBets: GameBetRecord[];
  onBack: () => void;
  onUserUpdated: (partial: Partial<UserProfile>) => void;
  onGameBetsUpdated: (bets: GameBetRecord[]) => void;
  onSyncAccount: () => Promise<void>;
  onNavigateWallet: (tab: 'deposit' | 'withdraw') => void;
}

function secureRand(): number {
  const arr = new Uint32Array(1);
  window.crypto.getRandomValues(arr);
  return arr[0] / 4294967296;
}

function secureInt(min: number, maxInclusive: number): number {
  return min + Math.floor(secureRand() * (maxInclusive - min + 1));
}

function generateHashHex(seedStr: string): string {
  const bytes = new Uint8Array(24);
  window.crypto.getRandomValues(bytes);
  const tail = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${seedStr.slice(0, 6)}${tail}`.slice(0, 40);
}

// ======================================================
// KERALA DAILY LOTTERY DATA & CRYPTO RANDOM GENERATORS
// ======================================================
export interface KeralaDrawConfig {
  code: string;
  name: string;
  timeLabel: string;
  cardGradient: string;
  ticketHeaderBg: string;
}

export const KERALA_DRAWS: KeralaDrawConfig[] = [
  {
    code: 'KN-654',
    name: 'KARUNYA PLUS',
    timeLabel: 'Thu 3:00 PM',
    cardGradient: 'from-[#65A30D] via-[#4D7C0F] to-[#3F6212]',
    ticketHeaderBg: 'from-[#16A34A] to-[#15803D]',
  },
  {
    code: 'SK-82',
    name: 'SUVARANA KERALAM',
    timeLabel: 'Fri 3:00 PM',
    cardGradient: 'from-[#0284C7] via-[#0369A1] to-[#1D4ED8]',
    ticketHeaderBg: 'from-[#0284C7] to-[#1D4ED8]',
  },
  {
    code: 'KR-780',
    name: 'KARUNYA',
    timeLabel: 'Sat 3:00 PM',
    cardGradient: 'from-[#9333EA] via-[#7E22CE] to-[#6B21A8]',
    ticketHeaderBg: 'from-[#9333EA] to-[#6B21A8]',
  },
  {
    code: 'SM-86',
    name: 'SAMRUDHI',
    timeLabel: 'Sun 3:00 PM',
    cardGradient: 'from-[#14B8A6] via-[#0D9488] to-[#0F766E]',
    ticketHeaderBg: 'from-[#0D9488] to-[#0F766E]',
  },
  {
    code: 'BT-85',
    name: 'BHAGYAMITHRA',
    timeLabel: 'Mon 3:00 PM',
    cardGradient: 'from-[#EAB308] via-[#CA8A04] to-[#A16207]',
    ticketHeaderBg: 'from-[#CA8A04] to-[#A16207]',
  },
  {
    code: 'SS-551',
    name: 'STHREE SAKTHI',
    timeLabel: 'Tue 3:00 PM',
    cardGradient: 'from-[#F97316] via-[#EA580C] to-[#C2410C]',
    ticketHeaderBg: 'from-[#EA580C] to-[#C2410C]',
  },
  {
    code: 'DL-83',
    name: 'DHANALEKSHMI',
    timeLabel: 'Wed 3:00 PM',
    cardGradient: 'from-[#C0A018] via-[#A1820B] to-[#856A07]',
    ticketHeaderBg: 'from-[#A1820B] to-[#785C05]',
  },
];

const KERALA_SERIES = ['RN', 'RO', 'RP', 'RR', 'RS', 'RT', 'RU', 'RV', 'RW', 'RX', 'RY', 'RZ'];

function generateRandomKeralaTicket(seriesOverride?: string): string {
  const prefix = seriesOverride || KERALA_SERIES[secureInt(0, KERALA_SERIES.length - 1)];
  const num = String(secureInt(100000, 999999));
  return `${prefix}${num}`;
}

function generateUniqueQuickPicks(count: number): string[] {
  const set = new Set<string>();
  while (set.size < count) {
    set.add(generateRandomKeralaTicket());
  }
  return Array.from(set);
}

function generateUnique4DigitPool(count: number): string[] {
  const set = new Set<string>();
  while (set.size < count) {
    set.add(String(secureInt(0, 9999)).padStart(4, '0'));
  }
  return Array.from(set);
}

function generateKeralaReceiptHash(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < 16; i++) {
    out += chars[secureInt(0, chars.length - 1)];
  }
  return out;
}

const PAST_KERALA_RESULTS = [
  { code: 'SS-550', name: 'STHREE SAKTHI', date: '15-12-2026 3:00 PM', win: 'RO492817' },
  { code: 'BT-84', name: 'BHAGYAMITHRA', date: '14-12-2026 3:00 PM', win: 'RN810234' },
  { code: 'SM-85', name: 'SAMRUDHI', date: '13-12-2026 3:00 PM', win: 'RV673920' },
  { code: 'KR-779', name: 'KARUNYA', date: '12-12-2026 3:00 PM', win: 'RT334819' },
  { code: 'SK-81', name: 'SUVARANA KERALAM', date: '11-12-2026 3:00 PM', win: 'RU915622' },
];

// ======================================================
// SABA SPORTS LIVE FIXTURES & DAILY FALLBACK DATA
// ======================================================
export type SabaSportCategory =
  | 'All'
  | 'Cricket'
  | 'Kabaddi'
  | 'Soccer'
  | 'E-Sports'
  | 'Basketball'
  | 'Tennis'
  | 'Baseball'
  | 'Table Tennis';

interface SabaLiveFixture {
  id: string;
  sport: string;
  league: string;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  clock: string;
  phase: 'Live' | 'Today' | 'Early';
  marketsCount: number;
  odds: { home: number; draw?: number; away: number };
  spread: { homeLine: string; homeOdds: number; awayLine: string; awayOdds: number };
  ou: { line: string; overOdds: number; underOdds: number };
}

interface SabaSlipPick {
  matchId: string;
  pickKey: string;
  label: string;
  pickName: string;
  odds: number;
}

const SABA_FALLBACK_FIXTURES: SabaLiveFixture[] = [
  {
    id: 'saba_fb_cricket_1',
    sport: 'Cricket',
    league: 'INTERNATIONAL CRICKET SERIES',
    home: 'India',
    away: 'Australia',
    homeScore: 184,
    awayScore: 142,
    clock: 'Live · 16.4 Ov',
    phase: 'Live',
    marketsCount: 28,
    odds: { home: 1.54, away: 2.48 },
    spread: { homeLine: '-12.5 Runs', homeOdds: 1.9, awayLine: '+12.5 Runs', awayOdds: 1.9 },
    ou: { line: '325.5 Runs', overOdds: 1.88, underOdds: 1.92 },
  },
  {
    id: 'saba_fb_cricket_2',
    sport: 'Cricket',
    league: 'T20 PREMIER LEAGUE',
    home: 'Mumbai Indians',
    away: 'Chennai Super Kings',
    homeScore: 0,
    awayScore: 0,
    clock: 'Today 19:30 IST',
    phase: 'Today',
    marketsCount: 34,
    odds: { home: 1.86, away: 1.96 },
    spread: { homeLine: '-1.5 Wkts', homeOdds: 1.92, awayLine: '+1.5 Wkts', awayOdds: 1.88 },
    ou: { line: '348.5 Runs', overOdds: 1.9, underOdds: 1.9 },
  },
  {
    id: 'saba_fb_soccer_1',
    sport: 'Soccer',
    league: 'ENGLISH LEAGUE CUP',
    home: 'Liverpool',
    away: 'AFC Bournemouth',
    homeScore: 2,
    awayScore: 1,
    clock: "2H 64'",
    phase: 'Live',
    marketsCount: 23,
    odds: { home: 1.38, draw: 4.85, away: 7.4 },
    spread: { homeLine: '-0.75', homeOdds: 1.85, awayLine: '+0.75', awayOdds: 2.02 },
    ou: { line: '3.5', overOdds: 1.94, underOdds: 1.86 },
  },
  {
    id: 'saba_fb_soccer_2',
    sport: 'Soccer',
    league: 'ITALY CUP',
    home: 'Napoli',
    away: 'Fiorentina',
    homeScore: 1,
    awayScore: 1,
    clock: "2H 52'",
    phase: 'Live',
    marketsCount: 21,
    odds: { home: 2.18, draw: 3.15, away: 3.65 },
    spread: { homeLine: '-0.25', homeOdds: 1.92, awayLine: '+0.25', awayOdds: 1.95 },
    ou: { line: '2.5', overOdds: 1.87, underOdds: 1.93 },
  },
  {
    id: 'saba_fb_nba_1',
    sport: 'Basketball',
    league: 'NBA',
    home: 'Boston Celtics',
    away: 'Los Angeles Lakers',
    homeScore: 78,
    awayScore: 73,
    clock: 'Q3 06:42',
    phase: 'Live',
    marketsCount: 19,
    odds: { home: 1.62, away: 2.32 },
    spread: { homeLine: '-4.5', homeOdds: 1.9, awayLine: '+4.5', awayOdds: 1.9 },
    ou: { line: '224.5', overOdds: 1.91, underOdds: 1.89 },
  },
  {
    id: 'saba_fb_kabaddi_1',
    sport: 'Kabaddi',
    league: 'PRO KABADDI LEAGUE',
    home: 'Puneri Paltan',
    away: 'Jaipur Pink Panthers',
    homeScore: 26,
    awayScore: 22,
    clock: "2H 11'",
    phase: 'Live',
    marketsCount: 14,
    odds: { home: 1.68, away: 2.18 },
    spread: { homeLine: '-3.5', homeOdds: 1.88, awayLine: '+3.5', awayOdds: 1.92 },
    ou: { line: '64.5', overOdds: 1.9, underOdds: 1.9 },
  },
  {
    id: 'saba_fb_tennis_1',
    sport: 'Tennis',
    league: 'ATP TOUR SINGLES',
    home: 'Carlos Alcaraz',
    away: 'Jannik Sinner',
    homeScore: 0,
    awayScore: 0,
    clock: 'Today 21:00 IST',
    phase: 'Today',
    marketsCount: 16,
    odds: { home: 1.92, away: 1.88 },
    spread: { homeLine: '-1.5 Games', homeOdds: 1.95, awayLine: '+1.5 Games', awayOdds: 1.85 },
    ou: { line: '22.5 Games', overOdds: 1.9, underOdds: 1.9 },
  },
  {
    id: 'saba_fb_esports_1',
    sport: 'E-Sports',
    league: 'VALORANT CHAMPIONS TOUR',
    home: '9z Team',
    away: 'Leones',
    homeScore: 1,
    awayScore: 0,
    clock: 'Map 2 Live',
    phase: 'Live',
    marketsCount: 12,
    odds: { home: 1.35, away: 3.1 },
    spread: { homeLine: '-1.5 Maps', homeOdds: 1.95, awayLine: '+1.5 Maps', awayOdds: 1.85 },
    ou: { line: '2.5 Maps', overOdds: 2.05, underOdds: 1.75 },
  },
  {
    id: 'saba_fb_soccer_early',
    sport: 'Soccer',
    league: 'UEFA CHAMPIONS LEAGUE',
    home: 'Real Madrid',
    away: 'Arsenal',
    homeScore: 0,
    awayScore: 0,
    clock: 'Early · Tomorrow',
    phase: 'Early',
    marketsCount: 32,
    odds: { home: 2.05, draw: 3.4, away: 3.55 },
    spread: { homeLine: '-0.5', homeOdds: 2.02, awayLine: '+0.5', awayOdds: 1.84 },
    ou: { line: '2.5', overOdds: 1.85, underOdds: 1.95 },
  },
];

// ======================================================
// HI-LO CARD HELPERS
// ======================================================
const CARD_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
const CARD_SUITS = ['♥', '♠', '♦', '♣'] as const;

interface HiloCardObj {
  val: number; // 1..13
  rank: string;
  suit: string;
  isRed: boolean;
}

function drawRandomCard(): HiloCardObj {
  const idx = secureInt(0, 12);
  const suit = CARD_SUITS[secureInt(0, 3)];
  return {
    val: idx + 1,
    rank: CARD_RANKS[idx],
    suit,
    isRed: suit === '♥' || suit === '♦',
  };
}

// ======================================================
// PROBABLY FAIR & SABA LOADING SCREENS
// ======================================================
function SuiteProvablyFairLoading({
  gameId,
  progress,
}: {
  gameId: 'dice' | 'hilo' | 'limbo';
  progress: number;
}) {
  const cfg = {
    dice: { title: 'DICE', accentHex: '#7C3AED', barClass: 'bg-[#7C3AED]' },
    hilo: { title: 'HILO', accentHex: '#D97706', barClass: 'bg-[#D97706]' },
    limbo: { title: 'LIMBO', accentHex: '#F97316', barClass: 'bg-[#F97316]' },
  }[gameId];

  return (
    <div className="min-h-[460px] rounded-2xl bg-black text-white flex flex-col items-center justify-center p-6 text-center select-none border border-slate-900 shadow-2xl">
      <div className="space-y-4 max-w-md w-full flex flex-col items-center">
        <div className="w-16 h-16 flex items-center justify-center">
          {gameId === 'dice' && (
            <svg viewBox="0 0 64 64" className="w-16 h-16">
              <rect
                x="14"
                y="18"
                width="28"
                height="28"
                rx="6"
                transform="rotate(-18 28 32)"
                fill="none"
                stroke={cfg.accentHex}
                strokeWidth="3.5"
              />
              <rect
                x="28"
                y="20"
                width="24"
                height="24"
                rx="5"
                fill="black"
                stroke={cfg.accentHex}
                strokeWidth="3"
              />
              <circle cx="24" cy="28" r="2.6" fill={cfg.accentHex} />
              <circle cx="33" cy="36" r="2.6" fill={cfg.accentHex} />
              <circle cx="40" cy="29" r="2.6" fill={cfg.accentHex} />
              <circle cx="40" cy="37" r="2.6" fill={cfg.accentHex} />
            </svg>
          )}
          {gameId === 'hilo' && (
            <svg viewBox="0 0 64 64" className="w-16 h-16">
              <rect
                x="16"
                y="16"
                width="32"
                height="32"
                rx="6"
                transform="rotate(45 32 32)"
                fill="none"
                stroke={cfg.accentHex}
                strokeWidth="3.5"
              />
              <text x="27" y="29" textAnchor="middle" fill={cfg.accentHex} fontSize="11" fontWeight="bold">
                ♣
              </text>
              <text x="38" y="34" textAnchor="middle" fill={cfg.accentHex} fontSize="11" fontWeight="bold">
                ♠
              </text>
              <text x="32" y="42" textAnchor="middle" fill={cfg.accentHex} fontSize="12" fontWeight="bold">
                ♥
              </text>
            </svg>
          )}
          {gameId === 'limbo' && (
            <svg viewBox="0 0 64 64" className="w-16 h-16">
              <path
                d="M32 10 L46 38 L37 38 L37 52 L27 52 L27 38 L18 38 Z"
                fill="none"
                stroke={cfg.accentHex}
                strokeWidth="3.5"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </div>

        <div className="text-3xl font-black tracking-wider uppercase" style={{ color: cfg.accentHex }}>
          {cfg.title}
        </div>

        <div className="w-56 flex items-center gap-3">
          <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div
              className={`h-full ${cfg.barClass} transition-all duration-100 rounded-full`}
              style={{ width: `${Math.min(100, progress)}%` }}
            />
          </div>
          <span
            className="text-xs font-mono font-bold tabular-nums w-9 text-right"
            style={{ color: cfg.accentHex }}
          >
            {Math.min(100, Math.round(progress))}%
          </span>
        </div>

        <div className="pt-2 space-y-1.5 text-center">
          <div className="text-xs sm:text-sm font-bold text-white">
            <span style={{ color: cfg.accentHex }}>{cfg.title}™</span> is a 100% provably fair game.
          </div>
          <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
            If you find that the game has modified the game results and submit relevant evidence to customer service, you can receive a maximum compensation of 100000 USDT
          </p>
        </div>
      </div>
    </div>
  );
}

function SabaPitchLoading({ progress, onBack }: { progress: number; onBack: () => void }) {
  const rotDeg = (progress * 3.6) % 360;
  return (
    <div className="min-h-[520px] rounded-2xl overflow-hidden bg-[#1D2027] text-white flex flex-col select-none border border-slate-800 shadow-2xl">
      {/* Maroon Top Bar matching Screenshot 03-04-31 */}
      <div className="bg-[#5B1D1D] px-4 py-2.5 flex items-center justify-between border-b border-black/25">
        <button
          type="button"
          onClick={onBack}
          className="text-white/90 hover:text-white p-1 cursor-pointer"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <span className="text-sm font-bold tracking-wide text-white">SaBa</span>
        <span className="w-6" />
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-8">
        {/* SABA Love the Game Logo */}
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-[#D91E18] border-2 border-white flex flex-col items-center justify-center font-black leading-none shadow-lg">
            <span className="text-[10px] tracking-tight">SA</span>
            <span className="text-[10px] tracking-tight">BA</span>
            <span className="text-[6px] opacity-85">1998</span>
          </div>
          <div className="text-left">
            <div className="text-3xl font-black tracking-wide text-[#EF4444] leading-none italic">
              SABA
            </div>
            <div className="text-[11px] font-bold text-slate-200 tracking-wide mt-0.5">
              Love the Game
            </div>
          </div>
        </div>

        {/* Orange-Amber Circular Footballer Ring matching Screenshot 03-04-31 */}
        <div className="relative w-44 h-44 rounded-full flex items-center justify-center">
          <div
            className="absolute inset-0 rounded-full"
            style={{
              background: `conic-gradient(from ${rotDeg}deg, #EA7D4B 0deg 145deg, rgba(255,255,255,0.08) 145deg 360deg)`,
              WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 8px), #000 calc(100% - 7px))',
              mask: 'radial-gradient(farthest-side, transparent calc(100% - 8px), #000 calc(100% - 7px))',
            }}
          />
          <div className="w-36 h-36 rounded-full overflow-hidden bg-gradient-to-b from-[#7B92F8] via-[#8B9EFB] to-[#34D399] flex flex-col items-center justify-end relative shadow-inner">
            <div className="w-full h-11 bg-gradient-to-b from-[#34D399] to-[#059669] border-t border-white/25" />
            <svg viewBox="0 0 80 80" className="w-24 h-24 absolute bottom-2 right-2">
              <circle cx="46" cy="20" r="7" fill="#CBD5E1" />
              <path d="M36 28 L56 28 L60 50 L40 50 Z" fill="#E87A48" />
              <path d="M40 50 L36 68 M54 50 L58 68" stroke="#1E3A8A" strokeWidth="6" strokeLinecap="round" />
              <circle cx="38" cy="36" r="7.5" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
              <polygon points="38,32 41,35 39,39 36,39 35,35" fill="#0F172A" />
            </svg>
          </div>
        </div>

        <div className="text-xs sm:text-sm font-medium tracking-[0.35em] text-slate-300">
          L o a d i n g .
        </div>
      </div>
    </div>
  );
}

// Crisp deterministic SVG QR Matrix for Kerala Printed Ticket
function MiniTicketQr({ seed }: { seed: string }) {
  const cells: boolean[] = [];
  for (let i = 0; i < 49; i++) {
    const ch = seed.charCodeAt(i % seed.length) || 49;
    const r = Math.floor(i / 7);
    const c = i % 7;
    const isCorner = (r < 2 && c < 2) || (r < 2 && c > 4) || (r > 4 && c < 2);
    cells.push(isCorner || ((ch + i * 13) % 3 !== 0));
  }
  return (
    <div className="w-20 h-20 bg-white p-1.5 rounded border border-slate-300 grid grid-cols-7 gap-0.5 mx-auto">
      {cells.map((on, i) => (
        <span key={i} className={on ? 'bg-slate-900 rounded-[0.5px]' : 'bg-white'} />
      ))}
    </div>
  );
}

export function ArcadeSuiteGames({
  gameId,
  initialKeralaCode,
  user,
  phoneToken,
  gameBets,
  onBack,
  onUserUpdated,
  onGameBetsUpdated,
  onSyncAccount,
  onNavigateWallet,
}: ArcadeSuiteGamesProps) {
  const isProvablyFairGame = gameId === 'dice' || gameId === 'hilo' || gameId === 'limbo';
  const isSabaGame = gameId === 'sabasports';
  const needsLoading = isProvablyFairGame || isSabaGame;

  const [ready, setReady] = useState<boolean>(!needsLoading);
  const [loadingProgress, setLoadingProgress] = useState<number>(0);

  const [stake, setStake] = useState<number>(10);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'win' | 'loss' | 'info'; text: string } | null>(null);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showCoinPresets, setShowCoinPresets] = useState(false);
  const [pfHash, setPfHash] = useState<string>(() => generateHashHex(gameId));
  const [copiedHash, setCopiedHash] = useState(false);

  // Dice state (Screenshot 02-13-06)
  const [diceTarget, setDiceTarget] = useState<number>(50);
  const [lastDiceRoll, setLastDiceRoll] = useState<number | null>(null);
  const [lastDiceWon, setLastDiceWon] = useState<boolean | null>(null);

  // Limbo state
  const [limboTarget, setLimboTarget] = useState<number>(2.0);
  const [lastLimboCrash, setLastLimboCrash] = useState<number | null>(null);
  const [lastLimboWon, setLastLimboWon] = useState<boolean | null>(null);

  // HiLo state (Screenshot 02-13-43)
  const [hiloCard, setHiloCard] = useState<HiloCardObj>(() => drawRandomCard());
  const [hiloHistory, setHiloHistory] = useState<HiloCardObj[]>([]);
  const [hiloPeriodSeed, setHiloPeriodSeed] = useState<string>(() =>
    `${new Date().toISOString().slice(0, 10).replace(/-/g, '')}${secureInt(1000, 9999)}`
  );

  // Kerala State (Exact screenshots 02-07-54 .. 02-09-18)
  const [keralaCode, setKeralaCode] = useState<string>(initialKeralaCode || KERALA_DRAWS[0].code);
  const [keralaMode, setKeralaMode] = useState<'random' | 'same12' | 'loose'>('random');
  const [quickPickTab, setQuickPickTab] = useState<10 | 25>(10);
  const [cartTickets, setCartTickets] = useState<string[]>(() => generateUniqueQuickPicks(10));
  const [sameSetPool, setSameSetPool] = useState<string[]>(() => generateUnique4DigitPool(6));
  const [looseSubTab, setLooseSubTab] = useState<'select' | 'lucky'>('select');
  const [loosePool, setLoosePool] = useState<string[]>(() => generateUnique4DigitPool(6));
  const [luckyCustomNumbers, setLuckyCustomNumbers] = useState<string[]>(() => generateUnique4DigitPool(3));
  const [selected4Digits, setSelected4Digits] = useState<string[]>([]);
  const [showLuckyInputModal, setShowLuckyInputModal] = useState(false);
  const [custom4Input, setCustom4Input] = useState('');
  const [showViewTicketsModal, setShowViewTicketsModal] = useState(false);
  const [showMyLotteriesModal, setShowMyLotteriesModal] = useState(false);
  const [myLotteriesTab, setMyLotteriesTab] = useState<'To be drawn' | 'Drawn' | 'Won'>('Drawn');
  const [myLotteriesFilter, setMyLotteriesFilter] = useState<string>('ALL');
  const [showResultsModal, setShowResultsModal] = useState(false);
  const [resultsTab, setResultsTab] = useState<'List' | 'Search' | 'Tendency'>('List');
  const [resultsFilter, setResultsFilter] = useState<string>('ALL');
  const [ticketSearchQuery, setTicketSearchQuery] = useState('');
  const [keralaFaqOpen, setKeralaFaqOpen] = useState<'about' | 'faq' | null>(null);

  // SaBa Sportsbook State (SPORTS Only — Google Search Daily Live Tracker)
  const [sabaView, setSabaView] = useState<'home' | 'lines'>('home');
  const [sabaBetType, setSabaBetType] = useState<'sports' | 'parlay'>('sports');
  const [sabaSportFilter, setSabaSportFilter] = useState<SabaSportCategory>('All');
  const [sabaTimeFilter, setSabaTimeFilter] = useState<'Live' | 'Today' | 'Early' | 'Parlay'>('Live');
  const [sabaMarketTab, setSabaMarketTab] = useState<'moneyline' | 'hdp' | 'ou'>('moneyline');
  const [showSabaTutorialBanner, setShowSabaTutorialBanner] = useState(true);
  const [sabaSearchOpen, setSabaSearchOpen] = useState(false);
  const [sabaSearchQuery, setSabaSearchQuery] = useState('');
  const [sabaAccountMenuOpen, setSabaAccountMenuOpen] = useState(false);
  const [sabaFixtures, setSabaFixtures] = useState<SabaLiveFixture[]>(SABA_FALLBACK_FIXTURES);
  const [sabaSources, setSabaSources] = useState<Array<{ title: string; url: string }>>([]);
  const [sabaGrounded, setSabaGrounded] = useState<boolean>(false);
  const [sabaFeedLoading, setSabaFeedLoading] = useState<boolean>(false);
  const [selectedSlips, setSelectedSlips] = useState<SabaSlipPick[]>([]);

  useEffect(() => {
    if (initialKeralaCode) {
      setKeralaCode(initialKeralaCode);
    }
  }, [initialKeralaCode]);

  const fetchSabaLiveFeed = useCallback(async () => {
    setSabaFeedLoading(true);
    try {
      const resp = await fetch('/api/saba/live-feed');
      if (resp.ok) {
        const data = (await resp.json()) as {
          ok?: boolean;
          grounded?: boolean;
          fixtures?: SabaLiveFixture[];
          sources?: Array<{ title: string; url: string }>;
        };
        if (data.ok && Array.isArray(data.fixtures) && data.fixtures.length > 0) {
          setSabaFixtures(data.fixtures);
          setSabaSources(data.sources || []);
          setSabaGrounded(Boolean(data.grounded));
        }
      }
    } catch {
      // Keep fallback/last known fixtures silently
    } finally {
      setSabaFeedLoading(false);
    }
  }, []);

  useEffect(() => {
    if (gameId !== 'sabasports') return;
    void fetchSabaLiveFeed();
    const timer = window.setInterval(() => {
      void fetchSabaLiveFeed();
    }, 60000);
    return () => window.clearInterval(timer);
  }, [gameId, fetchSabaLiveFeed]);

  // Loading effect strictly for Dice / HiLo / Limbo / SaBa (NOT Kerala!)
  useEffect(() => {
    setShowHelpModal(false);
    setShowCoinPresets(false);
    setStatusMsg(null);
    setStake(10);
    setPfHash(generateHashHex(gameId));

    if (!needsLoading) {
      setReady(true);
      setLoadingProgress(100);
      return;
    }

    setReady(false);
    setLoadingProgress(10);
    let cur = 10;
    const iv = window.setInterval(() => {
      cur = Math.min(100, cur + 15);
      setLoadingProgress(cur);
      if (cur >= 100) {
        window.clearInterval(iv);
        window.setTimeout(() => setReady(true), 140);
      }
    }, 115);

    return () => window.clearInterval(iv);
  }, [gameId, needsLoading]);

  const handleCopyHash = async () => {
    try {
      await navigator.clipboard.writeText(pfHash);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1500);
    } catch {
      // ignore
    }
  };

  const submitInstantBet = useCallback(
    async (
      selection: string,
      won: boolean,
      multiplier: number,
      summary: string,
      overrideAmount?: number
    ) => {
      if (!phoneToken) {
        setStatusMsg({ type: 'loss', text: 'Please sign in to place bets.' });
        return false;
      }
      const betAmt = overrideAmount ?? stake;
      const minBet = gameId === 'kerala' ? 50 : 10;
      if (!Number.isFinite(betAmt) || betAmt < minBet) {
        setStatusMsg({ type: 'loss', text: `Minimum bet amount is ₹${minBet}.` });
        return false;
      }
      if (betAmt > user.balance) {
        setStatusMsg({ type: 'loss', text: 'Insufficient balance. Deposit funds to play.' });
        return false;
      }
      setBusy(true);
      try {
        const resp = await fetch('/api/games/bet', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${phoneToken}`,
          },
          body: JSON.stringify({
            gameId,
            selection,
            amount: betAmt,
            instantResult: { won, multiplier, summary },
          }),
        });
        const data = (await resp.json()) as {
          ok?: boolean;
          user?: UserProfile;
          gameBets?: GameBetRecord[];
          error?: string;
        };
        if (!resp.ok || !data.ok || !data.user) {
          setStatusMsg({ type: 'loss', text: data.error || 'Unable to place bet.' });
          return false;
        }
        onUserUpdated(data.user);
        if (data.gameBets) onGameBetsUpdated(data.gameBets);
        await onSyncAccount();
        setPfHash(generateHashHex(gameId));
        return true;
      } catch {
        setStatusMsg({ type: 'loss', text: 'Network error communicating with game server.' });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [gameId, onGameBetsUpdated, onSyncAccount, onUserUpdated, phoneToken, stake, user.balance]
  );

  // ======================================================
  // DICE HANDLER
  // ======================================================
  const underChance = Math.max(1.5, Math.min(97, diceTarget - 1.5));
  const overChance = Math.max(1.5, Math.min(97, 100 - diceTarget + 1.49));
  const underMult = Number((98 / underChance).toFixed(2));
  const overMult = Number((98 / overChance).toFixed(2));

  const handleRollDice = async (dir: 'under' | 'over') => {
    if (busy) return;
    const roll = Number((secureRand() * 100).toFixed(2));
    const won = dir === 'under' ? roll < diceTarget : roll > diceTarget;
    const mult = dir === 'under' ? underMult : overMult;
    setLastDiceRoll(roll);
    setLastDiceWon(won);
    const ok = await submitInstantBet(
      `Dice ${dir === 'under' ? 'Under' : 'Over'} ${diceTarget} (${mult}x)`,
      won,
      won ? mult : 0,
      `Rolled ${roll.toFixed(2)}`
    );
    if (ok) {
      setStatusMsg({
        type: won ? 'win' : 'loss',
        text: won
          ? `Rolled ${roll.toFixed(2)}! Won ₹${(stake * mult).toFixed(2)} (${mult}x)`
          : `Rolled ${roll.toFixed(2)} · Missed target`,
      });
    }
  };

  // ======================================================
  // LIMBO HANDLER
  // ======================================================
  const handlePlayLimbo = async () => {
    if (busy) return;
    const r = Math.max(0.01, secureRand());
    const crashPoint = Number(Math.min(100, Math.max(1.0, 0.96 / r)).toFixed(2));
    const won = crashPoint >= limboTarget;
    setLastLimboCrash(crashPoint);
    setLastLimboWon(won);
    const ok = await submitInstantBet(
      `Limbo Target ${limboTarget.toFixed(2)}x`,
      won,
      won ? limboTarget : 0,
      `Multiplier hit ${crashPoint.toFixed(2)}x`
    );
    if (ok) {
      setStatusMsg({
        type: won ? 'win' : 'loss',
        text: won
          ? `Hit ${crashPoint.toFixed(2)}x! Won ₹${(stake * limboTarget).toFixed(2)}`
          : `Stopped at ${crashPoint.toFixed(2)}x (target ${limboTarget.toFixed(2)}x)`,
      });
    }
  };

  // ======================================================
  // HILO HANDLER
  // ======================================================
  const hiloHighMult = Number(Math.max(1.08, (13 / Math.max(1, 14 - hiloCard.val)) * 0.96).toFixed(2));
  const hiloLowMult = Number(Math.max(1.08, (13 / Math.max(1, hiloCard.val)) * 0.96).toFixed(2));

  const handlePlayHilo = async (dir: 'hi' | 'lo') => {
    if (busy) return;
    const nextCard = drawRandomCard();
    const won = dir === 'hi' ? nextCard.val >= hiloCard.val : nextCard.val <= hiloCard.val;
    const mult = dir === 'hi' ? hiloHighMult : hiloLowMult;
    const prevLabel = `${hiloCard.rank}${hiloCard.suit}`;
    const nextLabel = `${nextCard.rank}${nextCard.suit}`;

    const ok = await submitInstantBet(
      `HiLo ${dir === 'hi' ? 'Higher/Same' : 'Lower/Same'} than ${prevLabel}`,
      won,
      won ? mult : 0,
      `Next card ${nextLabel}`
    );
    if (ok) {
      setHiloHistory((prev) => [hiloCard, ...prev].slice(0, 8));
      setHiloCard(nextCard);
      setHiloPeriodSeed(`${new Date().toISOString().slice(0, 10).replace(/-/g, '')}${secureInt(1000, 9999)}`);
      setStatusMsg({
        type: won ? 'win' : 'loss',
        text: won
          ? `Card ${nextLabel} won ${mult}x! +₹${(stake * mult).toFixed(2)}`
          : `Card ${nextLabel} missed (${prevLabel})`,
      });
    }
  };

  const handleSkipHiloCard = () => {
    setHiloHistory((prev) => [hiloCard, ...prev].slice(0, 8));
    setHiloCard(drawRandomCard());
  };

  // ======================================================
  // KERALA HANDLERS (Always crypto random + ₹50 per ticket)
  // ======================================================
  const currentKeralaDraw = useMemo(
    () => KERALA_DRAWS.find((d) => d.code === keralaCode) || KERALA_DRAWS[0],
    [keralaCode]
  );

  const handleSwitchKeralaMode = (mode: 'random' | 'same12' | 'loose') => {
    setKeralaMode(mode);
    setSelected4Digits([]);
    if (mode === 'random') {
      setCartTickets(generateUniqueQuickPicks(quickPickTab));
    } else if (mode === 'same12') {
      setSameSetPool(generateUnique4DigitPool(6));
      setCartTickets([]);
    } else {
      setLoosePool(generateUnique4DigitPool(6));
      setLuckyCustomNumbers(generateUnique4DigitPool(3));
      setCartTickets([]);
    }
  };

  const handleQuickPickCountChange = (count: 10 | 25) => {
    setQuickPickTab(count);
    setCartTickets(generateUniqueQuickPicks(count));
  };

  const toggleSame12Card = (tail4: string) => {
    if (selected4Digits.includes(tail4)) {
      setSelected4Digits((prev) => prev.filter((d) => d !== tail4));
      setCartTickets((prev) => prev.filter((tk) => !tk.endsWith(tail4)));
    } else {
      setSelected4Digits((prev) => [...prev, tail4]);
      const set12 = KERALA_SERIES.map((pref) => `${pref}${tail4}`);
      setCartTickets((prev) => [...prev, ...set12]);
    }
  };

  const toggleLooseCard = (tail4: string) => {
    if (selected4Digits.includes(tail4)) {
      setSelected4Digits((prev) => prev.filter((d) => d !== tail4));
      setCartTickets((prev) => prev.filter((tk) => !tk.endsWith(tail4)));
    } else {
      const pref = KERALA_SERIES[secureInt(0, KERALA_SERIES.length - 1)];
      setSelected4Digits((prev) => [...prev, tail4]);
      setCartTickets((prev) => [...prev, `${pref}${tail4}`]);
    }
  };

  const keralaTotalCost = cartTickets.length * 50;

  const handleBuyKeralaCart = async () => {
    if (busy || cartTickets.length === 0) return;
    if (keralaTotalCost > user.balance) {
      onNavigateWallet('deposit');
      return;
    }

    const count = cartTickets.length;
    const roll = secureRand();
    // Realistic Kerala prize odds for batch
    const won = roll < Math.min(0.32, count * 0.04);
    const mult = won ? (roll < 0.005 ? 20 : 2) : 0;
    const sampleTicket = cartTickets[0];
    const ok = await submitInstantBet(
      `${currentKeralaDraw.name}|${currentKeralaDraw.code}|${sampleTicket} (${count} tickets)`,
      won,
      mult,
      won
        ? `${count} Kerala tickets (${currentKeralaDraw.code}) won ₹${(keralaTotalCost * mult).toFixed(0)}!`
        : `${count} Kerala tickets (${currentKeralaDraw.code}) recorded`,
      keralaTotalCost
    );
    if (ok) {
      setStatusMsg({
        type: won ? 'win' : 'info',
        text: won
          ? `Congratulations! ${count} tickets for ${currentKeralaDraw.code} won ₹${(keralaTotalCost * mult).toFixed(2)}!`
          : `Purchased ${count} official ${currentKeralaDraw.code} tickets (${cartTickets.slice(0, 3).join(', ')}${count > 3 ? '...' : ''}) for ₹${keralaTotalCost}.`,
      });
      // Always generate brand new random tickets after purchase
      setSelected4Digits([]);
      setCartTickets(keralaMode === 'random' ? generateUniqueQuickPicks(quickPickTab) : []);
      setSameSetPool(generateUnique4DigitPool(6));
      setLoosePool(generateUnique4DigitPool(6));
    }
  };

  // ======================================================
  // SABA SPORTS BET HANDLERS (SINGLE + PARLAY, MIN ₹10)
  // ======================================================
  const toggleSabaPick = (pick: SabaSlipPick) => {
    if (sabaBetType === 'parlay' || sabaTimeFilter === 'Parlay') {
      setSelectedSlips((prev) => {
        const existsExact = prev.some((p) => p.matchId === pick.matchId && p.pickKey === pick.pickKey);
        if (existsExact) {
          return prev.filter((p) => p.matchId !== pick.matchId);
        }
        const withoutMatch = prev.filter((p) => p.matchId !== pick.matchId);
        return [...withoutMatch, pick].slice(0, 8);
      });
    } else {
      setSelectedSlips((prev) =>
        prev.length === 1 && prev[0].matchId === pick.matchId && prev[0].pickKey === pick.pickKey
          ? []
          : [pick]
      );
    }
  };

  const combinedSabaOdds = useMemo(() => {
    if (selectedSlips.length === 0) return 1;
    const raw = selectedSlips.reduce((acc, p) => acc * p.odds, 1);
    return Number(raw.toFixed(2));
  }, [selectedSlips]);

  const handlePlaceSabaSlip = async () => {
    if (selectedSlips.length === 0 || busy) return;
    if (stake < 10) {
      setStatusMsg({ type: 'loss', text: 'Minimum SaBa Sports stake is ₹10.' });
      return;
    }
    const isParlay = selectedSlips.length > 1;
    const totalOdds = combinedSabaOdds;
    const winProb = Math.min(0.75, 0.92 / Math.max(1.1, totalOdds));
    const won = secureRand() < winProb;
    const labelStr = selectedSlips.map((p) => `${p.pickName} @ ${p.odds.toFixed(2)}`).join(' + ');
    const ok = await submitInstantBet(
      isParlay ? `Parlay (${selectedSlips.length}x): ${labelStr}` : `${selectedSlips[0].label} (${labelStr})`,
      won,
      won ? totalOdds : 0,
      won ? 'SaBa Sports Slip WON' : 'SaBa Sports Slip Settled'
    );
    if (ok) {
      setStatusMsg({
        type: won ? 'win' : 'loss',
        text: won
          ? `Match Slip WON @ ${totalOdds}x! +₹${(stake * totalOdds).toFixed(2)}`
          : `Slip settled (${selectedSlips.map((p) => p.pickName).join(' + ')}) — Better luck on the next fixture.`,
      });
      setSelectedSlips([]);
    }
  };

  const titleLabel = useMemo(() => {
    const map: Partial<Record<MiniGameId, string>> = {
      dice: 'DICE',
      limbo: 'LIMBO',
      hilo: 'HILO',
      sabasports: 'SaBa Sportsbook',
      kerala: 'Kerala Lotteries',
    };
    return map[gameId] || gameId.toUpperCase();
  }, [gameId]);

  const sabaCounts = useMemo(() => {
    const bySport: Record<string, number> = {
      Cricket: 0,
      Kabaddi: 0,
      Soccer: 0,
      'E-Sports': 0,
      Basketball: 0,
      Tennis: 0,
      Baseball: 0,
      'Table Tennis': 0,
    };
    let live = 0;
    let today = 0;
    let early = 0;
    for (const f of sabaFixtures) {
      if (f.phase === 'Live') live += 1;
      else if (f.phase === 'Today') today += 1;
      else if (f.phase === 'Early') early += 1;
      if (typeof bySport[f.sport] === 'number') {
        bySport[f.sport] += 1;
      }
    }
    return { bySport, live, today, early, total: sabaFixtures.length };
  }, [sabaFixtures]);

  const filteredSabaMatches = useMemo(() => {
    const q = sabaSearchQuery.trim().toLowerCase();
    return sabaFixtures.filter((m) => {
      if (sabaSportFilter !== 'All' && m.sport.toLowerCase() !== sabaSportFilter.toLowerCase()) {
        return false;
      }
      if (sabaTimeFilter !== 'Parlay' && m.phase !== sabaTimeFilter) {
        return false;
      }
      if (q) {
        const hay = `${m.home} ${m.away} ${m.league} ${m.sport}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sabaFixtures, sabaSportFilter, sabaTimeFilter, sabaSearchQuery]);

  const keralaFilteredTickets = useMemo(() => {
    const list = user.keralaTickets || [];
    return list.filter((tk) => {
      if (myLotteriesFilter !== 'ALL' && !tk.drawCode.includes(myLotteriesFilter) && tk.lotteryName.toUpperCase() !== myLotteriesFilter) {
        return false;
      }
      if (myLotteriesTab === 'Won') return tk.status === 'Won';
      if (myLotteriesTab === 'To be drawn') return tk.status === 'Pending';
      return true;
    });
  }, [myLotteriesFilter, myLotteriesTab, user.keralaTickets]);

  const todayDrawStr = useMemo(() => {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
  }, []);

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Outer Maharaj Games Top Header (hidden during Kerala & SaBa custom headers) */}
      {gameId !== 'kerala' && gameId !== 'sabasports' && (
        <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-700 hover:text-[#1D4ED8] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>

          <h1 className="text-sm font-black tracking-tight text-[#1D4ED8]">
            MAHARAJ GAMES · <span className="text-slate-900">{titleLabel}</span>
          </h1>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-slate-900 tabular-nums">
              <Wallet className="w-3.5 h-3.5 text-[#1D4ED8]" />
              ₹{user.balance.toFixed(2)}
            </span>
            <button
              type="button"
              onClick={() => onNavigateWallet('deposit')}
              className="px-3 py-1 rounded-full royal-blue-gradient text-white text-[11px] font-bold cursor-pointer"
            >
              Deposit
            </button>
          </div>
        </div>
      )}

      {/* LOADING SCREEN */}
      {!ready && isProvablyFairGame && (
        <SuiteProvablyFairLoading gameId={gameId as 'dice' | 'hilo' | 'limbo'} progress={loadingProgress} />
      )}
      {!ready && isSabaGame && <SabaPitchLoading progress={loadingProgress} onBack={onBack} />}

      {/* ====================================================== */}
      {/* 1. EXACT DICE ARENA (Purple-Indigo 02-13-06 Theme)     */}
      {/* ====================================================== */}
      {ready && gameId === 'dice' && (
        <div className="rounded-2xl overflow-hidden bg-gradient-to-b from-[#3E137D] via-[#4C1D95] to-[#260B54] border border-purple-400/25 p-4 sm:p-5 space-y-4 text-white shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-4 py-1 rounded-full bg-[#5B21B6] border border-purple-300/30 text-sm font-black tracking-wide">
                DICE
              </span>
              <button
                type="button"
                onClick={() => setShowHelpModal((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-bold cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                How to Play?
              </button>
            </div>
            <span className="font-mono font-bold text-xs tabular-nums text-purple-100">
              {user.balance.toFixed(2)} INR
            </span>
          </div>

          {showHelpModal && (
            <div className="p-3 rounded-xl bg-[#260B54] border border-purple-300/25 text-xs text-purple-100 leading-relaxed">
              Drag the target marker from <strong>5</strong> to <strong>95</strong>, set your stake below, and press the green <strong>Under</strong> button or blue <strong>Over</strong> button to roll (0.00–99.99).
            </div>
          )}

          {/* Encrypted Hash Strip */}
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#2A0E5C] border border-purple-300/20 text-[11px]">
            <span className="text-purple-200 truncate font-mono">
              Encrypted Result: <span className="text-white">{pfHash.slice(0, 26)}...</span>
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyHash()}
                className="w-6 h-6 rounded-md bg-[#5B21B6] border border-purple-300/30 flex items-center justify-center cursor-pointer"
              >
                {copiedHash ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={() => setPfHash(generateHashHex(gameId))}
                className="w-6 h-6 rounded-md bg-[#5B21B6] border border-purple-300/30 flex items-center justify-center cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Giant Target & Last Roll Stage + Dual Ruler Bars */}
          <div className="bg-[#23094A] border border-purple-300/20 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-baseline justify-center gap-4">
              <div className="text-4xl sm:text-5xl font-black font-mono tabular-nums text-white tracking-tight">
                {diceTarget.toFixed(2)}
              </div>
              {lastDiceRoll !== null && (
                <span
                  className={`px-3 py-1 rounded-full font-mono text-xs font-black tabular-nums ${
                    lastDiceWon ? 'bg-emerald-500 text-white' : 'bg-rose-600 text-white'
                  }`}
                >
                  Roll: {lastDiceRoll.toFixed(2)}
                </span>
              )}
            </div>

            {/* Dual Segmented Over/Under Ruler matching 02-13-06 */}
            <div className="relative space-y-1.5 py-2">
              <div className="h-5 rounded overflow-hidden flex border border-white/10">
                <div className="h-full bg-[#991B3A]" style={{ width: `${diceTarget}%` }} />
                <div className="h-full bg-[#06B6D4]" style={{ width: `${100 - diceTarget}%` }} />
              </div>
              <div className="h-5 rounded overflow-hidden flex border border-white/10">
                <div className="h-full bg-[#34D399]" style={{ width: `${diceTarget}%` }} />
                <div className="h-full bg-[#991B3A]" style={{ width: `${100 - diceTarget}%` }} />
              </div>
              {/* Yellow Target Circle Marker */}
              <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-amber-300 border-4 border-slate-900 shadow-lg pointer-events-none"
                style={{ left: `${diceTarget}%` }}
              />
              <div className="flex justify-between text-[10px] font-mono text-purple-300 pt-1">
                <span>0</span>
                <span>25</span>
                <span>50</span>
                <span>75</span>
                <span>100</span>
              </div>
            </div>

            {/* Payout / Potential Win / Chance Card + Interactive Range */}
            <div className="bg-[#1A0638] border border-purple-300/20 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="space-y-1 text-center sm:text-left">
                <div className="text-[11px] text-purple-200">
                  Payout: <strong className="font-mono text-white">{underMult.toFixed(2)}x</strong> /{' '}
                  <strong className="font-mono text-cyan-300">{overMult.toFixed(2)}x</strong>
                </div>
                <div className="text-xs font-mono font-bold text-amber-300 tabular-nums">
                  Potential win: {(stake * Math.max(underMult, overMult)).toFixed(2)} INR
                </div>
              </div>
              <div className="space-y-1.5">
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={diceTarget}
                  onChange={(e) => setDiceTarget(Number(e.target.value))}
                  className="w-full accent-purple-400 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] font-mono text-purple-200">
                  <span>Under Chance: {underChance.toFixed(1)}%</span>
                  <span>Over Chance: {overChance.toFixed(1)}%</span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Control Strip matching 02-13-06 */}
          <div className="bg-[#23094A] border border-purple-300/20 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 bg-[#3A1278] border border-purple-300/25 rounded-full px-3 py-1">
              <div className="pr-1">
                <div className="text-[9px] text-purple-200 leading-none">Bet INR</div>
                <div className="font-mono font-bold text-xs tabular-nums">{stake.toFixed(2)}</div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setStake((v) => Math.max(10, v - 10))}
                className="w-7 h-7 rounded-full bg-[#5B21B6] flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowCoinPresets((v) => !v)}
                className="w-7 h-7 rounded-full bg-[#5B21B6] flex items-center justify-center cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5 text-amber-300" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setStake((v) => Math.min(50000, v + 10))}
                className="w-7 h-7 rounded-full bg-[#5B21B6] flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-1 sm:flex-none items-center gap-2 justify-end">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRollDice('under')}
                className="flex-1 sm:flex-none px-6 py-2.5 rounded-full bg-gradient-to-b from-emerald-400 to-emerald-600 text-white font-black text-xs shadow-lg cursor-pointer"
              >
                ▼ Under {underChance.toFixed(1)}%
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRollDice('over')}
                className="flex-1 sm:flex-none px-6 py-2.5 rounded-full bg-gradient-to-b from-cyan-400 to-blue-600 text-white font-black text-xs shadow-lg cursor-pointer"
              >
                ▲ Over {overChance.toFixed(1)}%
              </button>
            </div>
          </div>

          {showCoinPresets && (
            <div className="flex flex-wrap gap-2">
              {[10, 50, 100, 500, 1000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    setStake(amt);
                    setShowCoinPresets(false);
                  }}
                  className={`px-3 py-1 rounded-full font-mono text-xs font-bold cursor-pointer ${
                    stake === amt ? 'bg-amber-400 text-slate-950' : 'bg-[#23094A] text-purple-100 border border-purple-300/25'
                  }`}
                >
                  ₹{amt}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ====================================================== */}
      {/* 2. EXACT HILO ARENA (Gold/Amber 02-13-43 Theme)        */}
      {/* ====================================================== */}
      {ready && gameId === 'hilo' && (
        <div className="rounded-2xl overflow-hidden bg-gradient-to-b from-[#B47409] via-[#CC880F] to-[#855204] border border-amber-300/35 p-4 sm:p-5 space-y-4 text-white shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-4 py-1 rounded-full bg-[#8A5404] border border-amber-200/30 text-sm font-black tracking-wide">
                HILO
              </span>
              <button
                type="button"
                onClick={() => setShowHelpModal((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-300 text-slate-950 text-[11px] font-bold cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                How to Play?
              </button>
            </div>
            <span className="font-mono font-bold text-xs tabular-nums text-white">
              {user.balance.toFixed(2)} INR
            </span>
          </div>

          {showHelpModal && (
            <div className="p-3 rounded-xl bg-[#6E4203] border border-amber-200/25 text-xs text-amber-50 leading-relaxed">
              Predict whether the next card drawn from the blue deck is <strong>Higher or Same</strong> or <strong>Lower or Same</strong> than the open card. Ace is lowest (1), King is highest (13). Tap the swap button below the card anytime to draw a fresh starting card.
            </div>
          )}

          {/* Game ID Bar */}
          <div className="px-3.5 py-1.5 rounded-xl bg-[#8F5905] border border-amber-200/20 flex items-center justify-between text-[11px]">
            <span className="text-amber-100 font-semibold">Game ID: {hiloPeriodSeed}</span>
            <span className="font-mono text-amber-200">Provably Fair</span>
          </div>

          {/* Drawn Card History Strip */}
          <div className="h-14 rounded-xl bg-[#7A4A03]/70 border border-amber-200/20 px-3 flex items-center gap-2 overflow-x-auto">
            <span className="text-[11px] text-amber-100/80 shrink-0 mr-1">History:</span>
            {hiloHistory.length === 0 ? (
              <span className="text-[11px] text-amber-200/70">Draw next card to see card trail</span>
            ) : (
              hiloHistory.map((c, idx) => (
                <div
                  key={idx}
                  className={`w-9 h-11 rounded-md bg-white flex flex-col items-center justify-center font-black text-xs shrink-0 shadow ${
                    c.isRed ? 'text-rose-600' : 'text-slate-900'
                  }`}
                >
                  <span>{c.rank}</span>
                  <span className="text-[10px] leading-none">{c.suit}</span>
                </div>
              ))
            )}
          </div>

          {/* Center White Face Card + Blue Back Deck + Swap Button */}
          <div className="py-4 flex flex-col items-center justify-center gap-4">
            <div className="flex items-center justify-center gap-5">
              <div className="hidden sm:flex flex-col items-center text-[11px] font-bold text-amber-100/90 space-y-1">
                <span className="px-2 py-0.5 rounded bg-black/20">K Highest</span>
                <span>▲ / ▼</span>
                <span className="px-2 py-0.5 rounded bg-black/20">A Lowest</span>
              </div>

              {/* Active Playing Card */}
              <div
                className={`w-28 h-40 sm:w-32 sm:h-44 rounded-2xl bg-white border-2 border-amber-100 shadow-2xl p-3 flex flex-col justify-between select-none ${
                  hiloCard.isRed ? 'text-[#E11D48]' : 'text-slate-900'
                }`}
              >
                <div className="text-left leading-none">
                  <div className="text-3xl font-black">{hiloCard.rank}</div>
                  <div className="text-xl mt-0.5">{hiloCard.suit}</div>
                </div>
                <div className="text-right text-5xl leading-none">{hiloCard.suit}</div>
              </div>

              {/* Blue Back Deck Stack */}
              <div className="w-28 h-40 sm:w-32 sm:h-44 rounded-2xl bg-white p-1.5 shadow-2xl">
                <div
                  className="w-full h-full rounded-xl border-2 border-blue-400"
                  style={{
                    background:
                      'repeating-linear-gradient(45deg, #1D4ED8, #1D4ED8 6px, #2563EB 6px, #2563EB 12px)',
                  }}
                />
              </div>
            </div>

            {/* Swap Card Pill Button */}
            <button
              type="button"
              disabled={busy}
              onClick={handleSkipHiloCard}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#8A5404] border border-amber-200/40 hover:bg-[#9C6106] text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Skip / New Card
            </button>
          </div>

          {/* Bottom Action Strip: Bet INR + Higher / Lower Buttons */}
          <div className="bg-[#6E4203] border border-amber-200/20 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 bg-[#8F5905] border border-amber-200/25 rounded-full px-3 py-1">
              <div className="pr-1">
                <div className="text-[9px] text-amber-100 leading-none">Bet INR</div>
                <div className="font-mono font-bold text-xs tabular-nums">{stake.toFixed(2)}</div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setStake((v) => Math.max(10, v - 10))}
                className="w-7 h-7 rounded-full bg-[#B47409] flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowCoinPresets((v) => !v)}
                className="w-7 h-7 rounded-full bg-[#B47409] flex items-center justify-center cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5 text-amber-200" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setStake((v) => Math.min(50000, v + 10))}
                className="w-7 h-7 rounded-full bg-[#B47409] flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-1 sm:flex-none items-center gap-2 justify-end">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePlayHilo('hi')}
                className="flex-1 sm:flex-none px-5 py-2.5 rounded-full bg-gradient-to-b from-emerald-400 to-emerald-600 text-white font-black text-xs shadow-lg cursor-pointer"
              >
                ▲ Higher ({hiloHighMult}x)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePlayHilo('lo')}
                className="flex-1 sm:flex-none px-5 py-2.5 rounded-full bg-gradient-to-b from-rose-500 to-red-700 text-white font-black text-xs shadow-lg cursor-pointer"
              >
                ▼ Lower ({hiloLowMult}x)
              </button>
            </div>
          </div>

          {showCoinPresets && (
            <div className="flex flex-wrap gap-2">
              {[10, 50, 100, 500, 1000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    setStake(amt);
                    setShowCoinPresets(false);
                  }}
                  className={`px-3 py-1 rounded-full font-mono text-xs font-bold cursor-pointer ${
                    stake === amt ? 'bg-amber-300 text-slate-950' : 'bg-[#6E4203] text-amber-100 border border-amber-200/25'
                  }`}
                >
                  ₹{amt}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ====================================================== */}
      {/* 3. LIMBO ARENA (Upgraded Studio Rocket Stage + ₹10 Min)*/}
      {/* ====================================================== */}
      {ready && gameId === 'limbo' && (
        <div className="rounded-2xl overflow-hidden bg-gradient-to-b from-[#0B1120] via-[#2B1209] to-[#1A0904] border border-orange-400/30 p-4 sm:p-5 space-y-4 text-white shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-4 py-1 rounded-full bg-gradient-to-r from-[#EA580C] to-[#C2410C] border border-orange-300/35 text-sm font-black tracking-wide shadow">
                LIMBO
              </span>
              <button
                type="button"
                onClick={() => setShowHelpModal((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-bold cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                How to Play?
              </button>
            </div>
            <span className="font-mono font-bold text-xs tabular-nums text-amber-200">
              Win Chance: {Math.min(95, 96 / limboTarget).toFixed(2)}%
            </span>
          </div>

          {showHelpModal && (
            <div className="p-3 rounded-xl bg-[#270E06] border border-orange-300/25 text-xs text-orange-100 leading-relaxed">
              Minimum bet is ₹10. Set any target multiplier from <strong>1.10x</strong> up to <strong>100x</strong> and press <strong>BET</strong>. If the Limbo outcome equals or exceeds your target multiplier, you win instantly!
            </div>
          )}

          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#180803]/90 border border-orange-300/20 text-[11px]">
            <span className="text-orange-200 truncate font-mono">
              Encrypted Result: <span className="text-white">{pfHash.slice(0, 26)}...</span>
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyHash()}
                className="w-6 h-6 rounded-md bg-[#C2410C] border border-orange-300/30 flex items-center justify-center cursor-pointer"
              >
                {copiedHash ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={() => setPfHash(generateHashHex(gameId))}
                className="w-6 h-6 rounded-md bg-[#C2410C] border border-orange-300/30 flex items-center justify-center cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Studio Dark Rocket Spotlight Stage */}
          <div className="relative rounded-2xl overflow-hidden border border-orange-400/25 bg-[radial-gradient(circle_at_50%_40%,rgba(234,88,12,0.28)_0%,rgba(15,10,8,0.92)_68%,#070505_100%)] py-8 px-4 text-center space-y-4 shadow-[inset_0_8px_30px_rgba(0,0,0,0.75)]">
            <div className="flex items-center justify-center gap-2 text-[11px] font-bold uppercase tracking-widest text-orange-300">
              <Flame className="w-4 h-4 text-orange-400" />
              <span>{lastLimboCrash !== null ? `Last Multiplier Result · Target ${limboTarget.toFixed(2)}x` : 'Ready to Launch'}</span>
            </div>

            <div
              className={`text-5xl sm:text-6xl font-black font-mono tabular-nums tracking-tight drop-shadow ${
                lastLimboWon === true
                  ? 'text-emerald-400'
                  : lastLimboWon === false
                  ? 'text-rose-500'
                  : 'text-amber-300'
              }`}
            >
              {lastLimboCrash !== null ? `${lastLimboCrash.toFixed(2)}x` : `${limboTarget.toFixed(2)}x`}
            </div>

            {/* Target Progress Bar */}
            <div className="max-w-sm mx-auto space-y-1.5">
              <div className="h-2 rounded-full bg-white/10 overflow-hidden border border-white/10">
                <div
                  className={`h-full transition-all duration-300 ${
                    lastLimboWon === true
                      ? 'bg-emerald-400'
                      : lastLimboWon === false
                      ? 'bg-rose-500'
                      : 'bg-gradient-to-r from-amber-400 to-orange-500'
                  }`}
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(8, Math.round(((lastLimboCrash ?? limboTarget) / Math.max(limboTarget, 1.1)) * 65))
                    )}%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-mono text-orange-200/75">
                <span>1.00x</span>
                <span>Target: {limboTarget.toFixed(2)}x</span>
                <span>100.00x</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {[1.5, 2, 3, 5, 10, 25].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setLimboTarget(t)}
                  className={`px-3 py-1 rounded-full font-mono text-xs font-bold cursor-pointer ${
                    limboTarget === t ? 'bg-amber-400 text-slate-950' : 'bg-[#2B1209] text-orange-100 border border-orange-300/25'
                  }`}
                >
                  {t}x
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="bg-[#1C0B05] border border-orange-300/20 rounded-xl p-3">
              <label className="text-orange-200 font-bold block mb-1">Target Multiplier</label>
              <input
                type="number"
                min={1.1}
                max={100}
                step={0.1}
                value={limboTarget}
                onChange={(e) => setLimboTarget(Math.max(1.1, Math.min(100, Number(e.target.value) || 2)))}
                className="w-full px-3 py-2 rounded-lg bg-[#2B1209] border border-orange-300/30 font-mono font-bold text-white focus:outline-none"
              />
            </div>
            <div className="bg-[#1C0B05] border border-orange-300/20 rounded-xl p-3 flex flex-col justify-center">
              <div className="text-orange-200 font-bold">Potential Win</div>
              <div className="text-lg font-mono font-black text-amber-300 mt-0.5 tabular-nums">
                ₹{(stake * limboTarget).toFixed(2)}
              </div>
            </div>
          </div>

          <div className="bg-[#1C0B05] border border-orange-300/20 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 bg-[#33140A] border border-orange-300/25 rounded-full px-3 py-1">
              <div className="pr-1">
                <div className="text-[9px] text-orange-200 leading-none">Bet INR</div>
                <div className="font-mono font-bold text-xs tabular-nums">{stake.toFixed(2)}</div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setStake((v) => Math.max(10, v - 10))}
                className="w-7 h-7 rounded-full bg-[#C2410C] flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowCoinPresets((v) => !v)}
                className="w-7 h-7 rounded-full bg-[#C2410C] flex items-center justify-center cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5 text-amber-300" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setStake((v) => Math.min(50000, v + 10))}
                className="w-7 h-7 rounded-full bg-[#C2410C] flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handlePlayLimbo()}
              className="flex-1 sm:flex-none px-12 py-3 rounded-full bg-gradient-to-b from-emerald-400 to-emerald-600 text-white font-black text-sm shadow-lg cursor-pointer"
            >
              BET ({limboTarget.toFixed(2)}x)
            </button>
          </div>

          {showCoinPresets && (
            <div className="flex flex-wrap gap-2">
              {[10, 50, 100, 500, 1000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    setStake(amt);
                    setShowCoinPresets(false);
                  }}
                  className={`px-3 py-1 rounded-full font-mono text-xs font-bold cursor-pointer ${
                    stake === amt ? 'bg-amber-400 text-slate-950' : 'bg-[#1C0B05] text-orange-100 border border-orange-300/25'
                  }`}
                >
                  ₹{amt}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ====================================================== */}
      {/* 4. EXACT KERALA LOTTERY (Screenshots 02-07-54..02-09-18)*/}
      {/* ====================================================== */}
      {gameId === 'kerala' && (
        <div className="rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-lg">
          {/* Top White Title Bar matching Screenshot 02-08-00 */}
          <div className="px-4 py-3 bg-white border-b border-slate-100 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBack}
              className="p-1.5 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Back to Lobby"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="text-sm sm:text-base font-extrabold text-slate-800 tracking-wide text-center truncate">
              {currentKeralaDraw.name} {currentKeralaDraw.code}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowMyLotteriesModal(true)}
                title="My Lotteries"
                className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-[#059669] flex items-center justify-center cursor-pointer"
              >
                <Ticket className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowResultsModal(true)}
                title="Kerala Results & Tendency"
                className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-[#059669] flex items-center justify-center cursor-pointer"
              >
                <Trophy className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Draw Switcher Chips (all 7 draws) */}
          <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto">
            {KERALA_DRAWS.map((d) => (
              <button
                key={d.code}
                type="button"
                onClick={() => {
                  setKeralaCode(d.code);
                  setSelected4Digits([]);
                  setCartTickets(keralaMode === 'random' ? generateUniqueQuickPicks(quickPickTab) : []);
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                  keralaCode === d.code
                    ? 'bg-[#059669] text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:border-emerald-500'
                }`}
              >
                {d.name} {d.code}
              </button>
            ))}
          </div>

          {/* Emerald Draw Time Banner */}
          <div className="bg-gradient-to-r from-[#22C55E] via-[#10B981] to-[#16A34A] text-white py-2 px-4 text-center text-xs sm:text-sm font-bold">
            Draw Time: {todayDrawStr} · {currentKeralaDraw.timeLabel}
          </div>

          {/* 3 Mode Tabs: Random pick / 12 Same set (HOT) / Loose ticket */}
          <div className="p-3 sm:p-4 space-y-4">
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => handleSwitchKeralaMode('random')}
                className={`py-2.5 px-2 rounded-lg text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
                  keralaMode === 'random'
                    ? 'bg-[#00A83F] text-white border-[#00A83F] shadow-sm'
                    : 'bg-white text-[#00A83F] border-[#00A83F]/60'
                }`}
              >
                Random pick
              </button>

              <button
                type="button"
                onClick={() => handleSwitchKeralaMode('same12')}
                className={`relative py-2.5 px-2 rounded-lg text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
                  keralaMode === 'same12'
                    ? 'bg-[#00A83F] text-white border-[#00A83F] shadow-sm'
                    : 'bg-white text-[#00A83F] border-[#00A83F]/60'
                }`}
              >
                <span className="absolute -top-2 right-1 px-1.5 py-0.5 rounded bg-gradient-to-r from-red-600 to-orange-500 text-white text-[9px] font-black italic shadow">
                  HOT
                </span>
                12 Same set
              </button>

              <button
                type="button"
                onClick={() => handleSwitchKeralaMode('loose')}
                className={`py-2.5 px-2 rounded-lg text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
                  keralaMode === 'loose'
                    ? 'bg-[#00A83F] text-white border-[#00A83F] shadow-sm'
                    : 'bg-white text-[#00A83F] border-[#00A83F]/60'
                }`}
              >
                Loose ticket
              </button>
            </div>

            {/* MODE A: RANDOM PICK (10 QuickPicks | 25 QuickPicks + Green Shopping Cart) */}
            {keralaMode === 'random' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 border-b border-slate-200 text-xs sm:text-sm font-bold">
                  {([10, 25] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => handleQuickPickCountChange(cnt)}
                      className={`py-2.5 text-center border-b-2 transition-colors cursor-pointer ${
                        quickPickTab === cnt
                          ? 'border-rose-500 text-rose-600'
                          : 'border-transparent text-slate-600'
                      }`}
                    >
                      {cnt} QuickPicks
                    </button>
                  ))}
                </div>

                {/* Green Shopping Cart Container matching Screenshot 02-08-00 */}
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                  <div className="bg-gradient-to-r from-[#22C55E] to-[#16A34A] px-4 py-2.5 text-white flex items-center justify-between">
                    <span className="font-bold text-sm">Shopping Cart ({cartTickets.length})</span>
                    <button
                      type="button"
                      onClick={() => setCartTickets([])}
                      title="Clear cart"
                      className="p-1 rounded hover:bg-white/20 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {cartTickets.map((tk) => (
                      <div
                        key={tk}
                        className="bg-white border border-slate-200 rounded-lg px-2.5 py-2 flex items-center justify-between shadow-2xs"
                      >
                        <span className="font-mono font-bold text-xs text-slate-800">{tk}</span>
                        <button
                          type="button"
                          onClick={() => setCartTickets((prev) => prev.filter((item) => item !== tk))}
                          className="w-5 h-5 rounded-full bg-[#16A34A] text-white flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        let candidate = generateRandomKeralaTicket();
                        while (cartTickets.includes(candidate)) {
                          candidate = generateRandomKeralaTicket();
                        }
                        setCartTickets((prev) => [...prev, candidate]);
                      }}
                      className="bg-white border border-slate-200 hover:border-emerald-500 rounded-lg px-2.5 py-2 flex items-center justify-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      <span className="w-5 h-5 rounded-full bg-[#16A34A] text-white flex items-center justify-center">
                        <Plus className="w-3 h-3" />
                      </span>
                      <span>Add one</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* MODE B: 12 SAME SET (Stamp Cards matching Screenshot 02-09-02) */}
            {keralaMode === 'same12' && (
              <div className="space-y-3">
                <div className="text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                  Same Number set of {currentKeralaDraw.name} Ticket · 12 series per 4-digit ending
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-extrabold text-slate-900">Number select</div>
                    <div className="text-xs text-slate-500">12 tickets per set (₹600/set)</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSameSetPool(generateUnique4DigitPool(6));
                      setSelected4Digits([]);
                      setCartTickets([]);
                    }}
                    className="p-2 rounded-lg text-[#00A83F] hover:bg-emerald-50 cursor-pointer"
                    title="Generate new random numbers"
                  >
                    <RefreshCw className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {sameSetPool.map((tail4) => {
                    const checked = selected4Digits.includes(tail4);
                    return (
                      <button
                        key={tail4}
                        type="button"
                        onClick={() => toggleSame12Card(tail4)}
                        className={`rounded-xl overflow-hidden border-2 text-center transition-all cursor-pointer shadow-xs ${
                          checked ? 'border-[#00A83F] ring-2 ring-emerald-200' : 'border-[#84CC16] hover:border-[#00A83F]'
                        }`}
                      >
                        <div className="bg-gradient-to-r from-[#38BDF8] to-[#0284C7] px-2.5 py-2 flex items-center justify-between text-white">
                          <span className="px-1.5 py-0.5 rounded bg-white text-[#0284C7] font-black text-xs">12</span>
                          <span className="text-[8px] font-extrabold leading-tight">
                            KERALA LOTTERIES
                            <span className="block text-[10px]">SAME</span>
                          </span>
                          <span
                            className={`w-5 h-5 rounded border flex items-center justify-center ${
                              checked ? 'bg-emerald-500 border-white text-white' : 'bg-white border-white/80'
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                          </span>
                        </div>
                        <div className="bg-white py-2.5 px-2">
                          <div className="text-2xl font-black font-mono text-[#EF4444] tracking-wider">{tail4}</div>
                          <div className="text-xs font-bold text-[#0284C7] mt-0.5">{currentKeralaDraw.code}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* MODE C: LOOSE TICKET (Number select | Lucky number matching 02-09-05 / 02-08-53) */}
            {keralaMode === 'loose' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 border-b border-slate-200 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setLooseSubTab('select')}
                    className={`py-2 border-b-2 cursor-pointer ${
                      looseSubTab === 'select' ? 'border-rose-500 text-rose-600' : 'border-transparent text-slate-600'
                    }`}
                  >
                    Number select
                  </button>
                  <button
                    type="button"
                    onClick={() => setLooseSubTab('lucky')}
                    className={`py-2 border-b-2 cursor-pointer ${
                      looseSubTab === 'lucky' ? 'border-rose-500 text-rose-600' : 'border-transparent text-slate-600'
                    }`}
                  >
                    Lucky number
                  </button>
                </div>

                {looseSubTab === 'select' ? (
                  <>
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-extrabold text-slate-900">Number select</div>
                        <div className="text-xs text-slate-500">Choose your 4-digit ending (₹50 each)</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setLoosePool(generateUnique4DigitPool(6));
                          setSelected4Digits([]);
                          setCartTickets([]);
                        }}
                        className="p-2 rounded-lg text-[#00A83F] hover:bg-emerald-50 cursor-pointer"
                      >
                        <RefreshCw className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {loosePool.map((tail4) => {
                        const checked = selected4Digits.includes(tail4);
                        return (
                          <button
                            key={tail4}
                            type="button"
                            onClick={() => toggleLooseCard(tail4)}
                            className={`rounded-xl overflow-hidden border-2 text-center transition-all cursor-pointer shadow-xs ${
                              checked ? 'border-[#00A83F] ring-2 ring-emerald-200' : 'border-[#84CC16]'
                            }`}
                          >
                            <div className="bg-gradient-to-r from-[#38BDF8] to-[#0284C7] px-2.5 py-2 flex items-center justify-between text-white">
                              <span className="text-[9px] font-extrabold">KERALA</span>
                              <span
                                className={`w-5 h-5 rounded border flex items-center justify-center ${
                                  checked ? 'bg-emerald-500 border-white text-white' : 'bg-white border-white/80'
                                }`}
                              >
                                {checked && <Check className="w-3.5 h-3.5" />}
                              </span>
                            </div>
                            <div className="bg-white py-2.5 px-2">
                              <div className="text-2xl font-black font-mono text-[#EF4444] tracking-wider">{tail4}</div>
                              <div className="text-xs font-bold text-[#0284C7] mt-0.5">{currentKeralaDraw.code}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-extrabold text-slate-900">Lucky number select</div>
                        <div className="text-xs text-slate-500">Pick a HOT! number or tap + to enter your own</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLuckyCustomNumbers(generateUnique4DigitPool(3))}
                        className="text-xs font-bold text-[#0284C7] underline cursor-pointer"
                      >
                        Refresh Hot
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {luckyCustomNumbers.map((tail4) => {
                        const checked = selected4Digits.includes(tail4);
                        return (
                          <button
                            key={tail4}
                            type="button"
                            onClick={() => toggleLooseCard(tail4)}
                            className={`relative rounded-xl overflow-hidden border-2 text-center transition-all cursor-pointer shadow-xs ${
                              checked ? 'border-[#00A83F] ring-2 ring-emerald-200' : 'border-[#84CC16]'
                            }`}
                          >
                            <span className="absolute top-0 left-0 px-1.5 py-0.5 bg-gradient-to-r from-red-600 to-orange-500 text-white text-[9px] font-black italic rounded-br">
                              HOT!
                            </span>
                            <div className="bg-gradient-to-r from-[#38BDF8] to-[#0284C7] px-2.5 py-2 flex items-center justify-end text-white">
                              <span
                                className={`w-5 h-5 rounded border flex items-center justify-center ${
                                  checked ? 'bg-emerald-500 border-white text-white' : 'bg-white border-white/80'
                                }`}
                              >
                                {checked && <Check className="w-3.5 h-3.5" />}
                              </span>
                            </div>
                            <div className="bg-white py-2.5 px-2">
                              <div className="text-xl font-black font-mono text-[#EF4444] tracking-wider">{tail4}</div>
                              <div className="text-xs font-bold text-[#0284C7] mt-0.5">{currentKeralaDraw.code}</div>
                            </div>
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => {
                          setCustom4Input('');
                          setShowLuckyInputModal(true);
                        }}
                        className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 hover:border-emerald-500 flex flex-col items-center justify-center py-6 text-slate-500 hover:text-emerald-600 cursor-pointer"
                      >
                        <Plus className="w-8 h-8" />
                        <span className="text-[11px] font-bold mt-1">Custom 4-Digit</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Collapsible About & Help & FAQ Accordions */}
            <div className="divide-y divide-slate-200 border-t border-slate-200 text-xs">
              <div>
                <button
                  type="button"
                  onClick={() => setKeralaFaqOpen((v) => (v === 'about' ? null : 'about'))}
                  className="w-full py-2.5 flex items-center justify-between text-slate-700 font-semibold cursor-pointer"
                >
                  <span>About Kerala State Lotteries Online</span>
                  <ChevronDown className="w-4 h-4" />
                </button>
                {keralaFaqOpen === 'about' && (
                  <p className="pb-3 text-slate-500 leading-relaxed">
                    Daily draws include Karunya Plus (Thu), Suvarana Keralam (Fri), Karunya (Sat), Samrudhi (Sun), Bhagyamithra (Mon), Sthree Sakthi (Tue), and Dhanalekshmi (Wed) at 3:00 PM. First prize is ₹1 Crore and ticket face value is ₹50.
                  </p>
                )}
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => setKeralaFaqOpen((v) => (v === 'faq' ? null : 'faq'))}
                  className="w-full py-2.5 flex items-center justify-between text-slate-700 font-semibold cursor-pointer"
                >
                  <span>Help &amp; FAQ</span>
                  <ChevronDown className="w-4 h-4" />
                </button>
                {keralaFaqOpen === 'faq' && (
                  <p className="pb-3 text-slate-500 leading-relaxed">
                    Every QuickPick and Loose ticket generates a cryptographically unique series number. Winning prizes credit straight to your Maharaj Games main wallet.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Sticky Bottom Purchase Summary Bar matching Screenshot 02-08-00 */}
          <div className="bg-slate-50 border-t border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <div className="flex items-center gap-2.5">
                <span className="font-bold text-slate-800">Tickets: {cartTickets.length}</span>
                <button
                  type="button"
                  disabled={cartTickets.length === 0}
                  onClick={() => setShowViewTicketsModal(true)}
                  className="px-3.5 py-1 rounded-full bg-[#94A3B8] hover:bg-[#0284C7] disabled:opacity-45 text-white font-bold text-xs cursor-pointer"
                >
                  View Tickets
                </button>
              </div>
              <span className="font-mono font-bold text-slate-900">₹{keralaTotalCost}</span>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Wallet className="w-4 h-4 text-rose-500" />
                Wallet balance: ₹{user.balance.toFixed(2)}
              </span>
            </div>

            <button
              type="button"
              disabled={busy || cartTickets.length === 0}
              onClick={() => void handleBuyKeralaCart()}
              className="w-full py-3.5 rounded-full bg-[#00C88C] hover:bg-[#00B27C] disabled:opacity-50 text-white font-extrabold text-sm shadow cursor-pointer"
            >
              {busy
                ? 'Processing...'
                : keralaTotalCost > user.balance
                ? `Recharge ₹${keralaTotalCost}`
                : `BUY (₹${keralaTotalCost})`}
            </button>
          </div>
        </div>
      )}

      {/* ====================================================== */}
      {/* 5. SABA SPORTSBOOK (SPORTS ONLY + GOOGLE LIVE FEED)    */}
      {/* ====================================================== */}
      {ready && gameId === 'sabasports' && (
        <div className="rounded-2xl overflow-hidden bg-[#161920] border border-slate-800 text-white shadow-2xl relative">
          {/* Maroon Top Bar matching Screenshots */}
          <div className="bg-[#5B1D1D] px-4 py-2.5 flex items-center justify-between border-b border-black/30">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 text-xs font-bold text-white/90 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Lobby</span>
            </button>
            <span className="text-sm font-bold tracking-wide text-white">SaBa</span>
            <span className="w-12" />
          </div>

          {/* Dark SABA Bar: Logo, Search, Tutorial, Sync, User Funds */}
          <div className="px-4 py-2.5 bg-[#20242C] border-b border-white/10 flex flex-wrap items-center justify-between gap-2 relative">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[#D91E18] border border-white/85 flex flex-col items-center justify-center font-black leading-none text-[8px]">
                <span>SA</span>
                <span>BA</span>
                <span className="text-[5px] opacity-80">1998</span>
              </div>
              <div>
                <div className="text-lg font-black italic text-[#EF4444] leading-none">SABA</div>
                <div className="text-[10px] text-slate-300 leading-none">Love the Game</div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSabaSearchOpen((v) => !v)}
                className="w-8 h-8 rounded-full bg-[#2A2E39] border border-white/10 flex items-center justify-center text-slate-200 hover:text-white cursor-pointer"
                title="Search matches"
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowHelpModal((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#2A2E39] border border-white/10 text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Betting Tutorial</span>
              </button>
              <button
                type="button"
                disabled={sabaFeedLoading}
                onClick={() => void fetchSabaLiveFeed()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#2A2E39] border border-white/10 text-[11px] font-semibold text-sky-300 hover:text-white cursor-pointer disabled:opacity-50"
                title="Refresh daily Google live scores"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${sabaFeedLoading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{sabaGrounded ? 'Live' : 'Sync'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSabaAccountMenuOpen((v) => !v)}
                className="w-8 h-8 rounded-full bg-[#1C2E4A] border-2 border-[#38BDF8] flex items-center justify-center text-[#38BDF8] cursor-pointer"
                title="Available Funds"
              >
                <User className="w-4 h-4" />
              </button>
            </div>

            {/* User Funds Dropdown matching Screenshot 03-08-19 */}
            {sabaAccountMenuOpen && (
              <div className="absolute right-3 top-14 z-40 w-72 rounded-xl bg-[#343944] border border-white/15 shadow-2xl overflow-hidden text-xs">
                <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-full bg-[#1C2E4A] border border-[#38BDF8] flex items-center justify-center text-[#38BDF8] shrink-0">
                      <User className="w-3.5 h-3.5" />
                    </div>
                    <span className="font-mono font-bold text-slate-100 truncate">
                      {user.fullName || `UID_${user.uidNumber}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSabaAccountMenuOpen(false)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-4 space-y-2.5 bg-[#2B303A]">
                  <div>
                    <div className="text-[11px] text-slate-400">Available Funds</div>
                    <div className="text-sm font-mono font-black text-white tabular-nums">
                      INR {user.balance.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Pending Funds</div>
                    <div className="text-sm font-mono font-black text-slate-200 tabular-nums">
                      INR {selectedSlips.length > 0 ? stake.toFixed(2) : '0.00'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {sabaSearchOpen && (
            <div className="px-4 py-2.5 bg-[#1B1F27] border-b border-white/10 flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={sabaSearchQuery}
                onChange={(e) => {
                  setSabaSearchQuery(e.target.value);
                  setSabaView('lines');
                }}
                placeholder="Search team, league, or sport..."
                className="flex-1 bg-transparent text-xs text-white placeholder-slate-400 focus:outline-none"
              />
              {sabaSearchQuery && (
                <button
                  type="button"
                  onClick={() => setSabaSearchQuery('')}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {showHelpModal && (
            <div className="px-4 py-3 bg-[#242934] border-b border-white/10 text-xs text-slate-200">
              Select <strong>Sports</strong> for Single bets or <strong>Parlay</strong> for multi-match combos. Tap any team or odds box to add to your Bet Slip (minimum ₹10). Daily live scores and upcoming fixtures sync automatically via Google Search.
            </div>
          )}

          {/* Left Navigation + Right Sports Grid (SPORTS ONLY — NO GAMES) */}
          <div className="grid grid-cols-1 md:grid-cols-12 min-h-[460px]">
            {/* Left Sidebar matching Screenshot 03-04-51 / 03-05-24 */}
            <aside className="md:col-span-4 lg:col-span-3 bg-[#1B1F27] border-b md:border-b-0 md:border-r border-white/10 p-3 space-y-3">
              {/* SPORTS Header Badge (GAMES removed) */}
              <button
                type="button"
                onClick={() => {
                  setSabaView('home');
                  setSabaSportFilter('All');
                }}
                className="w-full py-2 px-3 rounded-lg text-xs font-bold border border-[#38BDF8] bg-[#1D4ED8]/25 text-white flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>SPORTS</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSabaView('home');
                  setSabaSportFilter('All');
                }}
                className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  sabaView === 'home' ? 'text-[#38BDF8] bg-[#242936]' : 'text-slate-300 hover:bg-[#242936]'
                }`}
              >
                <Home className="w-3.5 h-3.5" />
                <span>Home</span>
              </button>

              <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                <div className="text-[11px] font-bold text-slate-400 px-1">Hot Events</div>
                <button
                  type="button"
                  onClick={() => {
                    setSabaSportFilter('Basketball');
                    setSabaView('lines');
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-slate-200 hover:bg-[#262B38] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    NBA
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#2B3140] text-slate-200 text-[10px] font-mono">
                    {sabaCounts.bySport.Basketball}
                  </span>
                </button>
              </div>

              {/* Sports | Parlay Switch */}
              <div className="bg-[#12151B] rounded-lg p-1 grid grid-cols-2 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setSabaBetType('sports')}
                  className={`py-1.5 rounded cursor-pointer ${
                    sabaBetType === 'sports' ? 'bg-[#2B303D] text-white' : 'text-slate-400'
                  }`}
                >
                  Sports
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSabaBetType('parlay');
                    setSabaTimeFilter('Parlay');
                    setSabaView('lines');
                  }}
                  className={`py-1.5 rounded cursor-pointer ${
                    sabaBetType === 'parlay' ? 'bg-[#2B303D] text-white' : 'text-slate-400'
                  }`}
                >
                  Parlay
                </button>
              </div>

              {/* Sport Category List */}
              <div className="flex md:flex-col gap-1 overflow-x-auto md:overflow-x-visible pb-1">
                {(
                  [
                    { id: 'Cricket', count: sabaCounts.bySport.Cricket },
                    { id: 'Kabaddi', count: sabaCounts.bySport.Kabaddi },
                    { id: 'Soccer', count: sabaCounts.bySport.Soccer },
                    { id: 'E-Sports', count: sabaCounts.bySport['E-Sports'] },
                    { id: 'Basketball', count: sabaCounts.bySport.Basketball },
                    { id: 'Tennis', count: sabaCounts.bySport.Tennis },
                    { id: 'Baseball', count: sabaCounts.bySport.Baseball },
                    { id: 'Table Tennis', count: sabaCounts.bySport['Table Tennis'] },
                    { id: 'All', count: sabaCounts.total },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSabaSportFilter(item.id);
                      setSabaView('lines');
                    }}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-semibold shrink-0 cursor-pointer ${
                      sabaSportFilter === item.id && sabaView === 'lines'
                        ? 'bg-[#2A2F3D] text-white border border-[#38BDF8]/40'
                        : 'text-slate-300 hover:bg-[#252A36]'
                    }`}
                  >
                    <span>{item.id === 'All' ? 'All Sports' : item.id}</span>
                    <span className="px-1.5 py-0.5 rounded bg-[#2B3140] text-slate-200 text-[10px] font-mono">
                      {item.count}
                    </span>
                  </button>
                ))}
              </div>
            </aside>

            {/* Right Column: Home Category View OR Live/Upcoming Match Lines View */}
            <div className="md:col-span-8 lg:col-span-9 p-3 sm:p-4 space-y-3 bg-[#14171D]">
              {/* Top Phase Tabs matching Screenshot 03-04-51 & 03-05-24 */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {(
                    [
                      { id: 'Live', count: sabaCounts.live },
                      { id: 'Today', count: sabaCounts.today },
                      { id: 'Early', count: sabaCounts.early },
                      { id: 'Parlay', count: sabaCounts.total },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSabaTimeFilter(t.id);
                        if (t.id === 'Parlay') setSabaBetType('parlay');
                        setSabaView('lines');
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer border shrink-0 flex items-center gap-1.5 ${
                        sabaTimeFilter === t.id && sabaView === 'lines'
                          ? 'bg-[#1D4E89] border-[#38BDF8] text-white'
                          : 'bg-[#222631] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <span>{t.id}</span>
                      <span className="text-[11px] font-mono text-sky-300">{t.count}</span>
                    </button>
                  ))}
                </div>
              </div>

              {sabaView === 'home' ? (
                /* Category Banner List matching Screenshots 03-04-51 / 03-04-53 / 03-04-56 */
                <div className="space-y-2.5">
                  {(
                    [
                      { sport: 'Cricket' as const, label: 'Cricket', tag: 'CRICKET', accent: 'from-[#2A2E38] to-[#1D212A]' },
                      { sport: 'Kabaddi' as const, label: 'Kabaddi', tag: 'KABADDI', accent: 'from-[#2A2E38] to-[#1D212A]' },
                      { sport: 'Soccer' as const, label: 'Soccer', tag: 'SOCCER', accent: 'from-[#2A2E38] to-[#1D212A]' },
                      { sport: 'E-Sports' as const, label: 'E-Sports', tag: 'E-SPORTS', accent: 'from-[#2A2E38] to-[#1D212A]' },
                      { sport: 'Basketball' as const, label: 'Basketball', tag: 'BASKETBALL', accent: 'from-[#2A2E38] to-[#1D212A]' },
                      { sport: 'Tennis' as const, label: 'Tennis', tag: 'TENNIS', accent: 'from-[#2A2E38] to-[#1D212A]' },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.sport}
                      type="button"
                      onClick={() => {
                        setSabaSportFilter(cat.sport);
                        const hasLive = sabaFixtures.some((f) => f.sport === cat.sport && f.phase === 'Live');
                        const hasToday = sabaFixtures.some((f) => f.sport === cat.sport && f.phase === 'Today');
                        setSabaTimeFilter(hasLive ? 'Live' : hasToday ? 'Today' : 'Parlay');
                        setSabaView('lines');
                      }}
                      className={`w-full rounded-xl bg-gradient-to-r ${cat.accent} border border-white/10 hover:border-[#38BDF8]/60 px-4 py-3.5 flex items-center justify-between text-left relative overflow-hidden cursor-pointer transition-colors`}
                    >
                      <div className="z-10">
                        <div className="text-xs font-semibold text-slate-300">{cat.label}</div>
                        <div className="text-2xl font-black font-mono text-white tabular-nums mt-0.5">
                          {sabaCounts.bySport[cat.sport] || 0}
                        </div>
                      </div>
                      <span className="text-xl sm:text-2xl font-black tracking-wider text-white/10 select-none">
                        {cat.tag}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                /* Match Lines View matching Screenshots 03-05-24 & 03-08-19 */
                <>
                  {/* FT. 1X2 / FT. HDP / FT. O/U Tabs */}
                  <div className="grid grid-cols-3 bg-[#232732] rounded-lg overflow-hidden text-xs font-bold border border-white/10">
                    {(
                      [
                        { id: 'moneyline', label: 'FT. 1X2' },
                        { id: 'hdp', label: 'FT. HDP' },
                        { id: 'ou', label: 'FT. O/U' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSabaMarketTab(m.id)}
                        className={`py-2 cursor-pointer ${
                          sabaMarketTab === m.id ? 'bg-[#1D9BF0] text-white' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {/* Yellow Tutorial Strip matching Screenshot 03-05-24 */}
                  {showSabaTutorialBanner && (
                    <div className="bg-[#FEF9C3] text-slate-900 rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-semibold">
                        <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 font-black flex items-center justify-center shrink-0">
                          ?
                        </span>
                        <span>Predict the winning team — Tap any odds box below to bet!</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowSabaTutorialBanner(false)}
                        className="text-slate-600 hover:text-slate-900 cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {/* Fixtures List */}
                  <div className="space-y-2.5">
                    {filteredSabaMatches.length === 0 ? (
                      <div className="rounded-xl bg-[#20242E] border border-white/10 p-6 text-center space-y-2">
                        <div className="text-xs text-slate-300">
                          No {sabaTimeFilter} matches currently listed for {sabaSportFilter === 'All' ? 'this filter' : sabaSportFilter}.
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSabaSportFilter('All');
                            setSabaTimeFilter('Parlay');
                          }}
                          className="px-4 py-1.5 rounded-full bg-[#1D9BF0] text-white text-xs font-bold cursor-pointer"
                        >
                          Show All Matches
                        </button>
                      </div>
                    ) : (
                      filteredSabaMatches.map((m) => {
                        const isHomeSelected = selectedSlips.some(
                          (p) => p.matchId === m.id && p.pickKey.endsWith(':home')
                        );
                        const isAwaySelected = selectedSlips.some(
                          (p) => p.matchId === m.id && p.pickKey.endsWith(':away')
                        );
                        const isDrawSelected = selectedSlips.some(
                          (p) => p.matchId === m.id && p.pickKey.endsWith(':draw')
                        );

                        const homeDisplay =
                          sabaMarketTab === 'moneyline'
                            ? m.odds.home.toFixed(2)
                            : sabaMarketTab === 'hdp'
                            ? `${m.spread.homeLine} (${m.spread.homeOdds.toFixed(2)})`
                            : `O ${m.ou.line} (${m.ou.overOdds.toFixed(2)})`;

                        const awayDisplay =
                          sabaMarketTab === 'moneyline'
                            ? m.odds.away.toFixed(2)
                            : sabaMarketTab === 'hdp'
                            ? `${m.spread.awayLine} (${m.spread.awayOdds.toFixed(2)})`
                            : `U ${m.ou.line} (${m.ou.underOdds.toFixed(2)})`;

                        const homeOddsVal =
                          sabaMarketTab === 'moneyline'
                            ? m.odds.home
                            : sabaMarketTab === 'hdp'
                            ? m.spread.homeOdds
                            : m.ou.overOdds;

                        const awayOddsVal =
                          sabaMarketTab === 'moneyline'
                            ? m.odds.away
                            : sabaMarketTab === 'hdp'
                            ? m.spread.awayOdds
                            : m.ou.underOdds;

                        return (
                          <div
                            key={m.id}
                            className="rounded-xl bg-[#20242E] border border-white/10 overflow-hidden"
                          >
                            {/* League Bar */}
                            <div className="px-3 py-2 bg-[#262B37] border-b border-white/5 flex items-center justify-between text-[11px]">
                              <span className="font-bold text-slate-200 uppercase truncate">{m.league}</span>
                              <span className="text-sky-300 font-semibold shrink-0">{m.sport}</span>
                            </div>

                            <div className="p-3 space-y-2">
                              {/* Home Row */}
                              <div className="grid grid-cols-12 gap-2 items-center">
                                <div className="col-span-6 text-xs sm:text-sm font-bold text-[#FB7185] truncate">
                                  {m.home}
                                </div>
                                <div className="col-span-1 text-right font-mono font-black text-sm text-[#F59E0B] tabular-nums">
                                  {m.phase === 'Live' ? m.homeScore : ''}
                                </div>
                                <div className="col-span-5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleSabaPick({
                                        matchId: m.id,
                                        pickKey: `${sabaMarketTab}:home`,
                                        label: `${m.home} vs ${m.away}`,
                                        pickName:
                                          sabaMarketTab === 'ou'
                                            ? `Over ${m.ou.line} (${m.home} vs ${m.away})`
                                            : m.home,
                                        odds: homeOddsVal,
                                      })
                                    }
                                    className={`w-full py-2 px-2 rounded-lg font-mono text-xs font-bold border cursor-pointer transition-colors ${
                                      isHomeSelected
                                        ? 'bg-[#1D9BF0] border-sky-300 text-white'
                                        : 'bg-[#2C313F] border-white/10 text-white hover:border-sky-400'
                                    }`}
                                  >
                                    {homeDisplay}
                                  </button>
                                </div>
                              </div>

                              {/* Away Row */}
                              <div className="grid grid-cols-12 gap-2 items-center">
                                <div className="col-span-6 text-xs sm:text-sm font-semibold text-white truncate">
                                  {m.away}
                                </div>
                                <div className="col-span-1 text-right font-mono font-black text-sm text-[#F59E0B] tabular-nums">
                                  {m.phase === 'Live' ? m.awayScore : ''}
                                </div>
                                <div className="col-span-5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleSabaPick({
                                        matchId: m.id,
                                        pickKey: `${sabaMarketTab}:away`,
                                        label: `${m.home} vs ${m.away}`,
                                        pickName:
                                          sabaMarketTab === 'ou'
                                            ? `Under ${m.ou.line} (${m.home} vs ${m.away})`
                                            : m.away,
                                        odds: awayOddsVal,
                                      })
                                    }
                                    className={`w-full py-2 px-2 rounded-lg font-mono text-xs font-bold border cursor-pointer transition-colors ${
                                      isAwaySelected
                                        ? 'bg-[#1D9BF0] border-sky-300 text-white'
                                        : 'bg-[#2C313F] border-white/10 text-white hover:border-sky-400'
                                    }`}
                                  >
                                    {awayDisplay}
                                  </button>
                                </div>
                              </div>

                              {/* Draw Row for Soccer FT. 1X2 */}
                              {sabaMarketTab === 'moneyline' && typeof m.odds.draw === 'number' && (
                                <div className="grid grid-cols-12 gap-2 items-center">
                                  <div className="col-span-7 text-xs font-semibold text-slate-300">Draw</div>
                                  <div className="col-span-5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        toggleSabaPick({
                                          matchId: m.id,
                                          pickKey: 'moneyline:draw',
                                          label: `${m.home} vs ${m.away}`,
                                          pickName: `Draw (${m.home} vs ${m.away})`,
                                          odds: m.odds.draw as number,
                                        })
                                      }
                                      className={`w-full py-2 px-2 rounded-lg font-mono text-xs font-bold border cursor-pointer transition-colors ${
                                        isDrawSelected
                                          ? 'bg-[#1D9BF0] border-sky-300 text-white'
                                          : 'bg-[#2C313F] border-white/10 text-white hover:border-sky-400'
                                      }`}
                                    >
                                      {m.odds.draw.toFixed(2)}
                                    </button>
                                  </div>
                                </div>
                              )}

                              {/* Bottom Match Clock + Market Count Pill */}
                              <div className="flex items-center justify-between pt-1 text-[11px]">
                                <span className="text-slate-400 font-medium">{m.clock}</span>
                                <span className="px-2 py-0.5 rounded bg-[#1D9BF0] text-white font-mono font-bold text-[10px]">
                                  {m.marketsCount}+
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}

              {/* Active Single / Parlay Bet Slip Drawer (Minimum ₹10) */}
              {selectedSlips.length > 0 && (
                <div className="rounded-xl bg-[#0F172A] border border-sky-400/60 p-3.5 space-y-3 shadow-lg">
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <div className="text-sky-300 font-bold">
                        {selectedSlips.length > 1
                          ? `Parlay (${selectedSlips.length} Legs) @ ${combinedSabaOdds.toFixed(2)}x`
                          : `${selectedSlips[0].pickName} @ ${selectedSlips[0].odds.toFixed(2)}`}
                      </div>
                      <div className="text-slate-400">
                        {selectedSlips.map((s) => s.pickName).join(' · ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedSlips([])}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setStake((v) => Math.max(10, v - 10))}
                        className="w-7 h-7 rounded bg-slate-800 text-white flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono font-bold text-xs text-white px-2">₹{stake}</span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setStake((v) => Math.min(50000, v + 10))}
                        className="w-7 h-7 rounded bg-slate-800 text-white flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {[10, 50, 100, 500, 1000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setStake(amt)}
                          className={`px-2.5 py-1 rounded-md font-mono text-xs font-bold cursor-pointer ${
                            stake === amt ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-200'
                          }`}
                        >
                          ₹{amt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handlePlaceSabaSlip()}
                    className="w-full py-2.5 rounded-lg bg-[#0284C7] hover:bg-sky-500 text-white font-extrabold text-xs cursor-pointer"
                  >
                    {busy
                      ? 'Placing Slip...'
                      : `Place Bet ₹${stake} · Win ₹${(stake * combinedSabaOdds).toFixed(2)}`}
                  </button>
                </div>
              )}

              {/* Grounded Google Search Live Sources Footer */}
              {sabaSources.length > 0 && (
                <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                  <span className="font-semibold text-slate-300">Live Score Sources:</span>
                  {sabaSources.map((src, i) => (
                    <a
                      key={`${src.url}_${i}`}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 underline"
                    >
                      <span>{src.title}</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {statusMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            statusMsg.type === 'win'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : statusMsg.type === 'loss'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-blue-50 border-blue-200 text-[#1D4ED8]'
          }`}
        >
          {statusMsg.type === 'win' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : statusMsg.type === 'loss' ? (
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
          ) : (
            <Ticket className="w-4 h-4 text-[#1D4ED8] shrink-0" />
          )}
          <span className="font-semibold">{statusMsg.text}</span>
        </div>
      )}

      {/* Recent Bets */}
      {ready && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-900">
            <span className="inline-flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-[#1D4ED8]" />
              Recent Plays
            </span>
            <span className="font-mono text-slate-500">
              {gameBets.filter((b) => b.gameId === gameId).length} rounds
            </span>
          </div>
          <div className="divide-y divide-slate-100 text-xs max-h-48 overflow-y-auto">
            {gameBets
              .filter((b) => b.gameId === gameId)
              .slice(0, 10)
              .map((b) => (
                <div key={b.id} className="py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-700 truncate">{b.selection}</span>
                  <span
                    className={`font-mono font-bold tabular-nums shrink-0 ${
                      b.status === 'Won' ? 'text-emerald-600' : 'text-slate-500'
                    }`}
                  >
                    {b.status === 'Won' ? `+₹${b.payout}` : `-₹${b.amount}`}
                  </span>
                </div>
              ))}
            {gameBets.filter((b) => b.gameId === gameId).length === 0 && (
              <div className="py-4 text-center text-slate-400">Place your first bet above to start playing!</div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================== */}
      {/* KERALA MODALS (Printed Tickets, My Lotteries, Results) */}
      {/* ====================================================== */}
      {showViewTicketsModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl overflow-hidden flex flex-col shadow-2xl">
            <div className="bg-[#059669] text-white px-4 py-3 flex items-center justify-between">
              <span className="font-extrabold text-sm">Tickets ({cartTickets.length})</span>
              <button type="button" onClick={() => setShowViewTicketsModal(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 sm:p-4 overflow-y-auto space-y-3 bg-slate-100">
              {cartTickets.map((tk) => (
                <div
                  key={tk}
                  className="rounded-xl overflow-hidden border border-amber-300 bg-gradient-to-r from-[#FFFBEB] via-[#FEF3C7] to-[#FFFFFF] shadow-sm grid grid-cols-12"
                >
                  {/* Left Prize Showcase */}
                  <div className="col-span-7 p-3 space-y-2 border-r border-dashed border-amber-400">
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span className={`px-2 py-0.5 rounded text-white bg-gradient-to-r ${currentKeralaDraw.ticketHeaderBg}`}>
                        {currentKeralaDraw.name}
                      </span>
                      <span className="text-slate-600">{todayDrawStr} 3:00PM</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="px-3 py-2 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 border-2 border-white shadow text-center">
                        <div className="text-[8px] font-black text-rose-700 uppercase">First Prize</div>
                        <div className="text-xl font-black text-slate-900 leading-none">₹100</div>
                        <div className="text-[9px] font-bold text-slate-800">Lakhs</div>
                      </div>
                      <div className="space-y-1 text-[10px] text-slate-700">
                        <div className="inline-block px-2 py-0.5 rounded-full bg-amber-300 font-black text-slate-950">
                          ₹50 PRICE
                        </div>
                        <div className="font-semibold">3rd ₹5L · 2nd ₹30L</div>
                        <div className="text-[9px] text-slate-500 font-mono">{generateKeralaReceiptHash()}</div>
                      </div>
                    </div>
                    {/* Deterministic crisp barcode bars */}
                    <div className="h-5 w-44 bg-white border border-slate-300 px-1 flex items-center gap-0.5">
                      {Array.from({ length: 24 }).map((_, i) => (
                        <span
                          key={i}
                          className="h-3.5 bg-slate-900"
                          style={{ width: i % 3 === 0 ? '3px' : '1.5px', opacity: i % 4 === 0 ? 0.65 : 1 }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Right QR & Ticket Number Stub matching Screenshot 02-09-18 */}
                  <div className="col-span-5 p-3 flex flex-col justify-between text-center bg-white">
                    <div className="text-base font-black text-rose-600">{currentKeralaDraw.code}</div>
                    <div className="text-[9px] font-bold text-slate-500 uppercase">Ticket Number</div>
                    <div className="text-sm font-mono font-black text-slate-900 tracking-wider">{tk}</div>
                    <MiniTicketQr seed={tk} />
                    <div className="text-[8px] font-bold text-slate-500 uppercase mt-1">
                      Kerala State Lotteries Online
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {showMyLotteriesModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-xl max-h-[85vh] bg-white rounded-2xl overflow-hidden flex flex-col shadow-2xl">
            <div className="bg-[#059669] text-white px-4 py-3 flex items-center justify-between">
              <span className="font-extrabold text-sm">My Lotteries</span>
              <button type="button" onClick={() => setShowMyLotteriesModal(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 border-b border-slate-200 text-xs font-bold">
              {(['To be drawn', 'Drawn', 'Won'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setMyLotteriesTab(tab)}
                  className={`py-2.5 cursor-pointer ${
                    myLotteriesTab === tab ? 'bg-[#10B981] text-white' : 'text-slate-600'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-1.5">
              {['ALL', ...KERALA_DRAWS.map((d) => d.name)].map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setMyLotteriesFilter(name)}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                    myLotteriesFilter === name ? 'bg-[#059669] text-white' : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
            <div className="p-4 overflow-y-auto space-y-2 flex-1">
              {keralaFilteredTickets.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">No tickets in this category yet.</div>
              ) : (
                keralaFilteredTickets.map((tk) => (
                  <div
                    key={tk.id}
                    className="flex items-center justify-between text-xs px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <div>
                      <div className="font-bold text-slate-900">
                        {tk.lotteryName} ({tk.drawCode})
                      </div>
                      <div className="font-mono text-emerald-700 font-bold">#{tk.ticketNumber}</div>
                    </div>
                    <span className={`font-mono font-bold ${tk.status === 'Won' ? 'text-emerald-600' : 'text-slate-500'}`}>
                      {tk.status === 'Won' ? `+₹${tk.payout}` : '₹50 Drawn'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {showResultsModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-xl max-h-[85vh] bg-white rounded-2xl overflow-hidden flex flex-col shadow-2xl">
            <div className="bg-[#059669] text-white px-4 py-3 flex items-center justify-between">
              <span className="font-extrabold text-sm">KERALA RESULTS</span>
              <button type="button" onClick={() => setShowResultsModal(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 border-b border-slate-200 text-xs font-bold">
              {(['List', 'Search', 'Tendency'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setResultsTab(tab)}
                  className={`py-2.5 cursor-pointer ${
                    resultsTab === tab ? 'bg-[#10B981] text-white' : 'text-slate-600'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <div className="p-4 overflow-y-auto space-y-3 flex-1">
              {resultsTab === 'List' && (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {['ALL', ...KERALA_DRAWS.map((d) => d.name)].map((name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => setResultsFilter(name)}
                        className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                          resultsFilter === name ? 'bg-[#059669] text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-2">
                    {PAST_KERALA_RESULTS.filter((r) => resultsFilter === 'ALL' || r.name === resultsFilter).map((r) => (
                      <div
                        key={r.code}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-white"
                      >
                        <div className="flex items-center gap-3">
                          <span className="px-3 py-2 rounded-lg bg-[#059669] text-white font-mono font-black text-xs">
                            {r.code}
                          </span>
                          <div className="text-xs">
                            <div className="font-bold text-slate-900">{r.name}</div>
                            <div className="text-slate-500">{r.date}</div>
                          </div>
                        </div>
                        <span className="font-mono font-bold text-xs text-rose-600">{r.win}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {resultsTab === 'Search' && (
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={ticketSearchQuery}
                      onChange={(e) => setTicketSearchQuery(e.target.value.toUpperCase())}
                      placeholder="Enter ticket number or draw code (e.g. SK-81)"
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                    />
                    <span className="px-3 py-2 rounded-lg bg-[#059669] text-white flex items-center">
                      <Search className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="space-y-2">
                    {PAST_KERALA_RESULTS.filter(
                      (r) =>
                        !ticketSearchQuery ||
                        r.code.includes(ticketSearchQuery) ||
                        r.win.includes(ticketSearchQuery) ||
                        r.name.includes(ticketSearchQuery)
                    ).map((r) => (
                      <div key={r.code} className="p-3 rounded-xl border border-slate-200 text-xs flex justify-between">
                        <span className="font-bold">{r.name} ({r.code})</span>
                        <span className="font-mono font-bold text-emerald-700">1st Prize: {r.win}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {resultsTab === 'Tendency' && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-700">Last-Digit Frequency Across Recent Kerala Draws</div>
                  <div className="grid grid-cols-5 gap-2">
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                      <div key={d} className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                        <div className="text-lg font-black text-[#059669]">{d}</div>
                        <div className="text-[10px] font-mono text-slate-600">{10 + ((d * 3) % 9)}% hit</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showLuckyInputModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-white rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-sm text-slate-900">Add 4-Digit Lucky Number</span>
              <button type="button" onClick={() => setShowLuckyInputModal(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <input
              type="text"
              maxLength={4}
              value={custom4Input}
              onChange={(e) => setCustom4Input(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="e.g. 4829"
              className="w-full px-4 py-3 rounded-xl border border-slate-300 text-center text-2xl font-mono font-black tracking-[0.35em]"
            />
            <button
              type="button"
              disabled={custom4Input.length !== 4}
              onClick={() => {
                if (custom4Input.length === 4) {
                  setLuckyCustomNumbers((prev) => Array.from(new Set([...prev, custom4Input])));
                  toggleLooseCard(custom4Input);
                  setShowLuckyInputModal(false);
                }
              }}
              className="w-full py-2.5 rounded-full bg-[#059669] disabled:opacity-45 text-white font-bold text-xs cursor-pointer"
            >
              Add to Cart (+₹50)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
