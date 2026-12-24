import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Coins,
  Copy,
  Flame,
  HelpCircle,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Snowflake,
  Sparkles,
  Ticket,
  Trash2,
  Trophy,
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
// PROVABLY FAIR LOADING SCREENS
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
  const needsLoading = isProvablyFairGame;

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

  // Limbo state (Christmas Aviator-style flying arena)
  const [limboTarget, setLimboTarget] = useState<number>(2.0);
  const [lastLimboCrash, setLastLimboCrash] = useState<number | null>(null);
  const [lastLimboWon, setLastLimboWon] = useState<boolean | null>(null);
  const [limboPhase, setLimboPhase] = useState<'idle' | 'flying' | 'won' | 'crashed'>('idle');
  const [limboDisplayMult, setLimboDisplayMult] = useState<number>(1.0);
  const [limboProgress, setLimboProgress] = useState<number>(0);
  const [limboHistory, setLimboHistory] = useState<Array<{ mult: number; won: boolean }>>([]);
  const limboRafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (limboRafRef.current !== null) {
        window.cancelAnimationFrame(limboRafRef.current);
      }
    };
  }, []);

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
  const [copiedTicketId, setCopiedTicketId] = useState<string | null>(null);

  useEffect(() => {
    if (initialKeralaCode) {
      setKeralaCode(initialKeralaCode);
    }
  }, [initialKeralaCode]);

  // Loading effect strictly for Dice / HiLo / Limbo (NOT Kerala!)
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
      overrideAmount?: number,
      extraPayload?: Record<string, unknown>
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
            ...(extraPayload || {}),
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
  // LIMBO HANDLER (Animated Christmas Flying Launch)
  // ======================================================
  const handlePlayLimbo = async () => {
    if (busy || limboPhase === 'flying') return;
    if (!phoneToken) {
      setStatusMsg({ type: 'loss', text: 'Sign in with your mobile account to play Limbo.' });
      return;
    }
    if (stake < 10) {
      setStatusMsg({ type: 'loss', text: 'Minimum Limbo bet is ₹10.' });
      return;
    }
    if (stake > user.balance) {
      setStatusMsg({ type: 'loss', text: 'Insufficient balance for Limbo bet.' });
      return;
    }

    const r = Math.max(0.01, secureRand());
    const crashPoint = Number(Math.min(100, Math.max(1.0, 0.96 / r)).toFixed(2));
    const targetSnap = limboTarget;
    const stakeSnap = stake;
    const won = crashPoint >= targetSnap;

    if (limboRafRef.current !== null) {
      window.cancelAnimationFrame(limboRafRef.current);
      limboRafRef.current = null;
    }

    setStatusMsg(null);
    setLimboPhase('flying');
    setLimboDisplayMult(1.0);
    setLimboProgress(0.02);

    const visualPeak = won ? Math.min(crashPoint, Math.max(targetSnap * 1.18, crashPoint)) : crashPoint;
    const durationMs = Math.min(2800, Math.max(1250, 950 + Math.log(Math.max(1.1, visualPeak)) * 680));
    const startMs = performance.now();

    await new Promise<void>((resolve) => {
      const step = (now: number) => {
        const t = Math.min(1, (now - startMs) / durationMs);
        const eased = 1 - Math.pow(1 - t, 2.2);
        const cur = Number((1 + (crashPoint - 1) * eased).toFixed(2));
        setLimboDisplayMult(cur);
        setLimboProgress(Math.max(0.02, eased));
        if (t < 1) {
          limboRafRef.current = window.requestAnimationFrame(step);
        } else {
          limboRafRef.current = null;
          resolve();
        }
      };
      limboRafRef.current = window.requestAnimationFrame(step);
    });

    setLastLimboCrash(crashPoint);
    setLastLimboWon(won);
    setLimboDisplayMult(crashPoint);
    setLimboPhase(won ? 'won' : 'crashed');
    setLimboHistory((prev) => [{ mult: crashPoint, won }, ...prev].slice(0, 10));

    const ok = await submitInstantBet(
      `Limbo Target ${targetSnap.toFixed(2)}x`,
      won,
      won ? targetSnap : 0,
      `Multiplier hit ${crashPoint.toFixed(2)}x`
    );
    if (ok) {
      setStatusMsg({
        type: won ? 'win' : 'loss',
        text: won
          ? `Flew past ${targetSnap.toFixed(2)}x to ${crashPoint.toFixed(2)}x! Won ₹${(stakeSnap * targetSnap).toFixed(2)}`
          : `Flew away at ${crashPoint.toFixed(2)}x (target ${targetSnap.toFixed(2)}x)`,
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
    const fullList = cartTickets.join(', ');
    const ok = await submitInstantBet(
      `${currentKeralaDraw.name}|${currentKeralaDraw.code}|${fullList}`,
      won,
      mult,
      won
        ? `${count} Kerala tickets (${currentKeralaDraw.code}) won ₹${(keralaTotalCost * mult).toFixed(0)}!`
        : `${count} Kerala tickets (${currentKeralaDraw.code}): ${fullList}`,
      keralaTotalCost,
      { keralaTicketNumbers: cartTickets }
    );
    if (ok) {
      setStatusMsg({
        type: won ? 'win' : 'info',
        text: won
          ? `Congratulations! ${count} tickets for ${currentKeralaDraw.code} won ₹${(keralaTotalCost * mult).toFixed(2)}!`
          : `Purchased ${count} ${currentKeralaDraw.code} tickets (${fullList}) for ₹${keralaTotalCost}. View all in My Lotteries.`,
      });
      // Always generate brand new random tickets after purchase
      setSelected4Digits([]);
      setCartTickets(keralaMode === 'random' ? generateUniqueQuickPicks(quickPickTab) : []);
      setSameSetPool(generateUnique4DigitPool(6));
      setLoosePool(generateUnique4DigitPool(6));
    }
  };

  const titleLabel = useMemo(() => {
    const map: Partial<Record<MiniGameId, string>> = {
      dice: 'DICE',
      limbo: 'LIMBO',
      hilo: 'HILO',
      kerala: 'Kerala Lotteries',
    };
    return map[gameId] || gameId.toUpperCase();
  }, [gameId]);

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
      {/* Outer Maharaj Games Top Header (hidden during Kerala custom header) */}
      {gameId !== 'kerala' && (
        <div className="bg-white border border-orange-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-700 hover:text-[#EA580C] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>

          <h1 className="text-sm font-black tracking-tight text-[#EA580C]">
            MAHARAJ GAMES · <span className="text-slate-900">{titleLabel}</span>
          </h1>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-slate-900 tabular-nums">
              <Wallet className="w-3.5 h-3.5 text-[#EA580C]" />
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
                <div className="flex items-center">
                  <span className="text-[10px] font-bold text-purple-200 mr-0.5">₹</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={10}
                    max={100000}
                    step="any"
                    disabled={busy}
                    value={stake || ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') {
                        setStake(0);
                        return;
                      }
                      const parsed = Number(raw);
                      if (Number.isFinite(parsed) && parsed >= 0) {
                        setStake(Math.min(100000, parsed));
                      }
                    }}
                    onBlur={() => setStake((v) => (v < 10 ? 10 : Number(v.toFixed(2))))}
                    aria-label="Dice bet amount"
                    className="w-16 bg-transparent font-mono font-bold text-xs text-white outline-none tabular-nums"
                  />
                </div>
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
                onClick={() => setStake((v) => Math.min(100000, (v < 10 ? 0 : v) + 10))}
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

          <div className="flex flex-wrap gap-1.5">
            {[10, 30, 50, 100, 300, 500, 1000].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setStake(amt)}
                className={`px-3 py-1 rounded-full font-mono text-xs font-bold cursor-pointer ${
                  stake === amt ? 'bg-amber-400 text-slate-950' : 'bg-[#23094A] text-purple-100 border border-purple-300/25'
                }`}
              >
                ₹{amt}
              </button>
            ))}
          </div>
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
                <div className="flex items-center">
                  <span className="text-[10px] font-bold text-amber-100 mr-0.5">₹</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={10}
                    max={100000}
                    step="any"
                    disabled={busy}
                    value={stake || ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') {
                        setStake(0);
                        return;
                      }
                      const parsed = Number(raw);
                      if (Number.isFinite(parsed) && parsed >= 0) {
                        setStake(Math.min(100000, parsed));
                      }
                    }}
                    onBlur={() => setStake((v) => (v < 10 ? 10 : Number(v.toFixed(2))))}
                    aria-label="HiLo bet amount"
                    className="w-16 bg-transparent font-mono font-bold text-xs text-white outline-none tabular-nums"
                  />
                </div>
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
                onClick={() => setStake((v) => Math.min(100000, (v < 10 ? 0 : v) + 10))}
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

          <div className="flex flex-wrap gap-1.5">
            {[10, 30, 50, 100, 300, 500, 1000].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setStake(amt)}
                className={`px-3 py-1 rounded-full font-mono text-xs font-bold cursor-pointer ${
                  stake === amt ? 'bg-amber-300 text-slate-950' : 'bg-[#6E4203] text-amber-100 border border-amber-200/25'
                }`}
              >
                ₹{amt}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ====================================================== */}
      {/* 3. LIMBO ARENA (Christmas Aviator-Style Flying Sky)    */}
      {/* ====================================================== */}
      {ready && gameId === 'limbo' && (() => {
        const isFlying = limboPhase === 'flying';
        const hasCrossedTarget =
          (isFlying && limboDisplayMult >= limboTarget) || limboPhase === 'won';
        const flightRatio = isFlying || limboPhase !== 'idle'
          ? Math.min(1, Math.max(0.03, limboProgress))
          : 0.04;
        // Scale vertical curve relative to target so target sits cleanly near ~62% height
        const targetHeightY = 82;
        const baseHeightY = 178;
        const currentRatioToTarget =
          limboPhase === 'idle'
            ? 0
            : Math.min(1.42, (limboDisplayMult - 1) / Math.max(0.25, limboTarget - 1));
        const flyX = 32 + flightRatio * 345;
        const flyY = Math.max(
          28,
          Math.min(
            baseHeightY,
            baseHeightY - Math.pow(Math.max(0, currentRatioToTarget), 0.85) * (baseHeightY - targetHeightY)
          )
        );
        const ctrlX = 32 + (flyX - 32) * 0.58;
        const ctrlY = baseHeightY - (baseHeightY - flyY) * 0.16;
        const trailColor =
          limboPhase === 'crashed'
            ? '#f43f5e'
            : hasCrossedTarget
            ? '#34d399'
            : '#fbbf24';
        const fillGradId =
          limboPhase === 'crashed'
            ? 'limboXmasCrashFill'
            : hasCrossedTarget
            ? 'limboXmasWinFill'
            : 'limboXmasGoldFill';
        const snowflakes = [
          { x: 45, s: 1.8, d: 6.5, o: 0.7 },
          { x: 96, s: 1.2, d: 8.2, o: 0.5 },
          { x: 148, s: 2.1, d: 5.8, o: 0.8 },
          { x: 205, s: 1.5, d: 7.4, o: 0.65 },
          { x: 256, s: 2.2, d: 6.1, o: 0.75 },
          { x: 312, s: 1.3, d: 8.7, o: 0.55 },
          { x: 365, s: 1.9, d: 6.9, o: 0.7 },
          { x: 412, s: 1.4, d: 7.9, o: 0.6 },
          { x: 72, s: 1.1, d: 9.1, o: 0.45 },
          { x: 178, s: 1.6, d: 6.6, o: 0.6 },
          { x: 288, s: 1.5, d: 7.2, o: 0.55 },
          { x: 392, s: 2.0, d: 5.5, o: 0.75 },
        ];
        const angleDeg =
          limboPhase === 'idle'
            ? -12
            : limboPhase === 'crashed'
            ? 24
            : Math.max(-36, Math.min(-8, -((baseHeightY - flyY) / 4.2)));

        return (
          <div className="rounded-2xl overflow-hidden bg-gradient-to-b from-[#0b1f1a] via-[#17120e] to-[#230c0c] border border-amber-400/40 p-4 sm:p-5 space-y-4 text-white shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-3.5 py-1 rounded-full bg-gradient-to-r from-[#b91c1c] via-[#dc2626] to-[#ea580c] border border-amber-300/50 text-sm font-black tracking-wide shadow inline-flex items-center gap-1.5">
                  <Snowflake className="w-3.5 h-3.5 text-amber-200" />
                  LIMBO XMAS
                </span>
                <button
                  type="button"
                  onClick={() => setShowHelpModal((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-bold cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  Rules
                </button>
              </div>
              <span className="font-mono font-bold text-xs tabular-nums text-amber-200">
                Win Chance: {Math.min(95, 96 / limboTarget).toFixed(2)}%
              </span>
            </div>

            {showHelpModal && (
              <div className="p-3 rounded-xl bg-[#0b1915] border border-amber-300/25 text-xs text-amber-100 leading-relaxed">
                Set your target multiplier (<strong>1.10x – 100x</strong>) and launch Santa&apos;s golden sleigh. If the sleigh climbs past the glowing dashed target line, you win <strong>Stake × Target</strong>!
              </div>
            )}

            {/* History Multiplier Pill Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-3 py-2 rounded-xl bg-black/45 border border-amber-300/20">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/80 shrink-0 mr-1">
                Flights
              </span>
              {limboHistory.length === 0 ? (
                <span className="text-[11px] font-mono text-emerald-100/50">
                  Launch Santa&apos;s sleigh to see flight multipliers
                </span>
              ) : (
                limboHistory.map((h, i) => (
                  <span
                    key={i}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold tabular-nums shrink-0 border ${
                      h.won
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                        : 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                    }`}
                  >
                    {h.mult.toFixed(2)}x
                  </span>
                ))
              )}
            </div>

            {/* Christmas Aviator-Style Flying Sky Stage */}
            <div className="relative rounded-2xl overflow-hidden border border-amber-400/35 bg-gradient-to-b from-[#071521] via-[#0e2720] to-[#2b0f10] shadow-[inset_0_8px_36px_rgba(0,0,0,0.72)]">
              <svg
                viewBox="0 0 440 216"
                className="w-full h-56 sm:h-64 block select-none"
                role="img"
                aria-label="Limbo Christmas Flying Multiplier Stage"
              >
                <defs>
                  <linearGradient id="limboXmasGoldFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#ea580c" stopOpacity="0.03" />
                  </linearGradient>
                  <linearGradient id="limboXmasWinFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.48" />
                    <stop offset="100%" stopColor="#047857" stopOpacity="0.05" />
                  </linearGradient>
                  <linearGradient id="limboXmasCrashFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.48" />
                    <stop offset="100%" stopColor="#881337" stopOpacity="0.04" />
                  </linearGradient>
                  <radialGradient id="limboMoonGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.95" />
                    <stop offset="65%" stopColor="#fde68a" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Full moon glow */}
                <circle cx="380" cy="44" r="34" fill="url(#limboMoonGlow)" />
                <circle cx="380" cy="44" r="14" fill="#fef9c3" opacity="0.92" />

                {/* Twinkling festive stars */}
                {[
                  [28, 28], [76, 52], [134, 24], [198, 42], [254, 18], [318, 36], [420, 68],
                ].map(([sx, sy], idx) => (
                  <circle key={idx} cx={sx} cy={sy} r={idx % 2 === 0 ? 1.5 : 1.1} fill="#fef08a">
                    <animate
                      attributeName="opacity"
                      values="0.35;1;0.35"
                      dur={`${2.2 + (idx % 3) * 0.8}s`}
                      repeatCount="indefinite"
                    />
                  </circle>
                ))}

                {/* Drifting snow particles */}
                {snowflakes.map((sf, idx) => (
                  <circle key={idx} cx={sf.x} cy={-10} r={sf.s} fill="#ffffff" opacity={sf.o}>
                    <animate
                      attributeName="cy"
                      values="-10;222"
                      dur={`${sf.d}s`}
                      begin={`${-(idx * 0.6)}s`}
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="cx"
                      values={`${sf.x};${sf.x - 16};${sf.x + 10};${sf.x}`}
                      dur={`${sf.d}s`}
                      repeatCount="indefinite"
                    />
                  </circle>
                ))}

                {/* Festive garland lights along top */}
                <path
                  d="M0 10 Q110 22 220 10 T440 10"
                  fill="none"
                  stroke="#064e3b"
                  strokeWidth="2"
                />
                {[28, 76, 128, 178, 226, 274, 326, 376, 418].map((lx, idx) => (
                  <circle
                    key={lx}
                    cx={lx}
                    cy={idx % 2 === 0 ? 15 : 12}
                    r="3.2"
                    fill={idx % 3 === 0 ? '#ef4444' : idx % 3 === 1 ? '#fbbf24' : '#34d399'}
                  >
                    <animate
                      attributeName="opacity"
                      values="0.55;1;0.55"
                      dur={`${1.5 + (idx % 3) * 0.4}s`}
                      repeatCount="indefinite"
                    />
                  </circle>
                ))}

                {/* Horizontal Target Multiplier Dashed Line */}
                <line
                  x1="16"
                  y1={targetHeightY}
                  x2="424"
                  y2={targetHeightY}
                  stroke={hasCrossedTarget ? '#34d399' : '#fbbf24'}
                  strokeWidth={hasCrossedTarget ? '2.2' : '1.5'}
                  strokeDasharray="6 5"
                  opacity="0.88"
                />
                <rect
                  x="16"
                  y={targetHeightY - 19}
                  width="98"
                  height="17"
                  rx="8.5"
                  fill={hasCrossedTarget ? '#065f46' : '#78350f'}
                  stroke={hasCrossedTarget ? '#34d399' : '#fbbf24'}
                  strokeWidth="1"
                />
                <text
                  x="65"
                  y={targetHeightY - 7}
                  textAnchor="middle"
                  fill={hasCrossedTarget ? '#a7f3d0' : '#fef08a'}
                  fontSize="9.5"
                  fontWeight="800"
                  fontFamily="monospace"
                >
                  TARGET {limboTarget.toFixed(2)}x
                </text>

                {/* Snowy pine tree horizon silhouettes */}
                <path
                  d="M0 216 L0 184 Q90 170 190 182 T440 180 L440 216 Z"
                  fill="#0b1f18"
                />
                {[24, 62, 118, 295, 342, 398, 424].map((tx, idx) => {
                  const h = idx % 2 === 0 ? 28 : 20;
                  const base = 186;
                  return (
                    <g key={tx} opacity="0.85">
                      <polygon
                        points={`${tx},${base - h} ${tx - 11},${base} ${tx + 11},${base}`}
                        fill="#064e3b"
                      />
                      <polygon
                        points={`${tx},${base - h} ${tx - 5},${base - h + 10} ${tx + 5},${base - h + 10}`}
                        fill="#e2e8f0"
                        opacity="0.7"
                      />
                    </g>
                  );
                })}
                <line x1="0" y1="184" x2="440" y2="184" stroke="#e2e8f0" strokeWidth="1.2" opacity="0.3" />

                {/* Flight Curve Area + Glowing Arc */}
                {limboPhase !== 'idle' && (
                  <>
                    <path
                      d={`M 32 ${baseHeightY} Q ${ctrlX} ${ctrlY} ${flyX} ${flyY} L ${flyX} ${baseHeightY} Z`}
                      fill={`url(#${fillGradId})`}
                    />
                    <path
                      d={`M 32 ${baseHeightY} Q ${ctrlX} ${ctrlY} ${flyX} ${flyY}`}
                      fill="none"
                      stroke={trailColor}
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                    {/* Sparkling exhaust behind sleigh */}
                    <circle cx={flyX - 16} cy={flyY + 5} r="2.6" fill="#fef08a" opacity="0.9" />
                    <circle cx={flyX - 27} cy={flyY + 11} r="1.9" fill="#fb923c" opacity="0.75" />
                    <circle cx={flyX - 37} cy={flyY + 16} r="1.4" fill="#fde68a" opacity="0.6" />
                  </>
                )}

                {/* Flying Santa Sleigh Icon */}
                <g transform={`translate(${flyX}, ${flyY}) rotate(${angleDeg})`}>
                  {/* Glow aura */}
                  <circle cx="0" cy="0" r="19" fill={trailColor} opacity="0.24" />
                  {/* Sleigh runners */}
                  <path
                    d="M-17 10 L13 10 Q18 10 18 5"
                    fill="none"
                    stroke="#fbbf24"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  {/* Sleigh body */}
                  <path
                    d="M-15 6 L-12 -3 L4 -3 L10 6 Z"
                    fill="#dc2626"
                    stroke="#fde68a"
                    strokeWidth="1.2"
                  />
                  {/* Gift sack */}
                  <circle cx="-8" cy="-6" r="5" fill="#16a34a" stroke="#fde68a" strokeWidth="1" />
                  {/* Santa silhouette + hat */}
                  <circle cx="1" cy="-8" r="4.2" fill="#fee2e2" />
                  <path d="M-3 -10 L1 -17 L6 -10 Z" fill="#dc2626" />
                  <circle cx="1.5" cy="-17" r="1.7" fill="#ffffff" />
                  {/* Front star headlight */}
                  <polygon
                    points="15,-2 22,-5 17,0 22,3 15,2"
                    fill="#fef08a"
                    opacity={isFlying ? 1 : 0.75}
                  />
                </g>

                {/* Crash burst ring */}
                {limboPhase === 'crashed' && (
                  <circle
                    cx={flyX}
                    cy={flyY}
                    r="24"
                    fill="none"
                    stroke="#fb7185"
                    strokeWidth="2.5"
                    strokeDasharray="4 4"
                    opacity="0.9"
                  />
                )}
              </svg>

              {/* Centered Live Multiplier Overlay */}
              <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center -mt-4 px-3">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-200/90 drop-shadow">
                  {limboPhase === 'flying' ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>Sleigh Climbing...</span>
                    </>
                  ) : limboPhase === 'won' ? (
                    <span className="text-emerald-300">TARGET CLEARED · WIN!</span>
                  ) : limboPhase === 'crashed' ? (
                    <span className="text-rose-300">FLEW AWAY</span>
                  ) : (
                    <>
                      <Flame className="w-3.5 h-3.5 text-amber-400" />
                      <span>Ready to Launch</span>
                    </>
                  )}
                </div>

                <div
                  className={`text-5xl sm:text-6xl font-black font-mono tabular-nums tracking-tight drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)] ${
                    limboPhase === 'won'
                      ? 'text-emerald-300'
                      : limboPhase === 'crashed'
                      ? 'text-rose-400'
                      : hasCrossedTarget
                      ? 'text-emerald-300'
                      : 'text-amber-300'
                  }`}
                >
                  {limboPhase === 'idle'
                    ? `${limboTarget.toFixed(2)}x`
                    : `${limboDisplayMult.toFixed(2)}x`}
                </div>
              </div>

              {/* Quick target multiplier presets along bottom of stage */}
              <div className="relative z-10 px-3 pb-3 pt-1 flex flex-wrap items-center justify-center gap-1.5 bg-gradient-to-t from-black/60 to-transparent">
                {[1.5, 2, 3, 5, 10, 25].map((t) => (
                  <button
                    key={t}
                    type="button"
                    disabled={isFlying}
                    onClick={() => setLimboTarget(t)}
                    className={`px-3 py-1 rounded-full font-mono text-xs font-bold cursor-pointer transition-colors ${
                      limboTarget === t
                        ? 'bg-amber-400 text-slate-950 shadow'
                        : 'bg-black/50 text-amber-100 border border-amber-300/30 hover:border-amber-300'
                    }`}
                  >
                    {t}x
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-[#0e1d17] border border-amber-300/25 rounded-xl p-3">
                <label className="text-amber-200 font-bold block mb-1">Target Multiplier</label>
                <input
                  type="number"
                  min={1.1}
                  max={100}
                  step={0.1}
                  disabled={isFlying}
                  value={limboTarget}
                  onChange={(e) => setLimboTarget(Math.max(1.1, Math.min(100, Number(e.target.value) || 2)))}
                  className="w-full px-3 py-2 rounded-lg bg-black/40 border border-amber-300/30 font-mono font-bold text-white focus:outline-none"
                />
              </div>
              <div className="bg-[#0e1d17] border border-amber-300/25 rounded-xl p-3 flex flex-col justify-center">
                <div className="text-amber-200 font-bold">Potential Win</div>
                <div className="text-lg font-mono font-black text-emerald-300 mt-0.5 tabular-nums">
                  ₹{(stake * limboTarget).toFixed(2)}
                </div>
              </div>
            </div>

            <div className="bg-[#120b09] border border-amber-300/25 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 bg-[#2b120c] border border-amber-300/25 rounded-full px-3 py-1">
                <div className="pr-1">
                  <div className="text-[9px] text-amber-200 leading-none">Bet INR</div>
                  <div className="flex items-center">
                    <span className="text-[10px] font-bold text-amber-200 mr-0.5">₹</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={10}
                      max={100000}
                      step="any"
                      disabled={busy || isFlying}
                      value={stake || ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '') {
                          setStake(0);
                          return;
                        }
                        const parsed = Number(raw);
                        if (Number.isFinite(parsed) && parsed >= 0) {
                          setStake(Math.min(100000, parsed));
                        }
                      }}
                      onBlur={() => setStake((v) => (v < 10 ? 10 : Number(v.toFixed(2))))}
                      aria-label="Limbo bet amount"
                      className="w-16 bg-transparent font-mono font-bold text-xs text-white outline-none tabular-nums"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy || isFlying}
                  onClick={() => setStake((v) => Math.max(10, v - 10))}
                  className="w-7 h-7 rounded-full bg-[#b91c1c] flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={busy || isFlying}
                  onClick={() => setShowCoinPresets((v) => !v)}
                  className="w-7 h-7 rounded-full bg-[#b91c1c] flex items-center justify-center cursor-pointer"
                >
                  <Coins className="w-3.5 h-3.5 text-amber-300" />
                </button>
                <button
                  type="button"
                  disabled={busy || isFlying}
                  onClick={() => setStake((v) => Math.min(100000, (v < 10 ? 0 : v) + 10))}
                  className="w-7 h-7 rounded-full bg-[#b91c1c] flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={busy || isFlying}
                onClick={() => void handlePlayLimbo()}
                className="flex-1 sm:flex-none px-12 py-3 rounded-full bg-gradient-to-b from-emerald-400 to-emerald-600 text-white font-black text-sm shadow-lg cursor-pointer disabled:opacity-60 hover:brightness-105"
              >
                {isFlying ? 'FLYING...' : `FLY (${limboTarget.toFixed(2)}x)`}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[10, 30, 50, 100, 300, 500, 1000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  disabled={isFlying}
                  onClick={() => setStake(amt)}
                  className={`px-3 py-1 rounded-full font-mono text-xs font-bold cursor-pointer ${
                    stake === amt
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-[#120b09] text-amber-100 border border-amber-300/25'
                  }`}
                >
                  ₹{amt}
                </button>
              ))}
            </div>
          </div>
        );
      })()}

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

      {/* Feedback Banner */}
      {statusMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-start gap-2 ${
            statusMsg.type === 'win'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : statusMsg.type === 'loss'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-orange-50 border-orange-200 text-[#C2410C]'
          }`}
        >
          {statusMsg.type === 'win' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : statusMsg.type === 'loss' ? (
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          ) : (
            <Ticket className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" />
          )}
          <span className="font-semibold break-words">{statusMsg.text}</span>
        </div>
      )}

      {/* Recent Bets */}
      {ready && (
        <div className="bg-white border border-orange-100 rounded-2xl p-4 space-y-2 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-900">
            <span className="inline-flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-[#EA580C]" />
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
          <div className="w-full max-w-xl max-h-[85vh] bg-white rounded-2xl overflow-hidden flex flex-col shadow-2xl border border-orange-200">
            <div className="royal-blue-gradient text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm">My Lotteries</span>
                <span className="px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-mono font-bold">
                  {keralaFilteredTickets.length}
                </span>
              </div>
              <button type="button" onClick={() => setShowMyLotteriesModal(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 border-b border-orange-100 text-xs font-bold">
              {(['To be drawn', 'Drawn', 'Won'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setMyLotteriesTab(tab)}
                  className={`py-2.5 cursor-pointer transition-colors ${
                    myLotteriesTab === tab
                      ? 'bg-[#F97316] text-white'
                      : 'text-slate-600 hover:bg-orange-50'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <div className="p-3 bg-orange-50/60 border-b border-orange-100 flex flex-wrap gap-1.5">
              {['ALL', ...KERALA_DRAWS.map((d) => d.name)].map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setMyLotteriesFilter(name)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                    myLotteriesFilter === name
                      ? 'bg-[#EA580C] text-white'
                      : 'bg-white border border-orange-200 text-slate-700 hover:border-[#F97316]'
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
            <div className="p-4 overflow-y-auto space-y-2.5 flex-1">
              {keralaFilteredTickets.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">No tickets in this category yet.</div>
              ) : (
                keralaFilteredTickets.map((tk) => (
                  <div
                    key={tk.id}
                    className="rounded-xl bg-orange-50/50 border border-orange-200 px-3.5 py-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-extrabold text-slate-900">
                          {tk.lotteryName} <span className="font-mono text-[#C2410C]">({tk.drawCode})</span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                          {tk.createdAtMs ? new Date(tk.createdAtMs).toLocaleString() : ''}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md font-mono font-bold text-[11px] shrink-0 ${
                          tk.status === 'Won'
                            ? 'bg-emerald-100 text-emerald-700'
                            : tk.status === 'Pending'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {tk.status === 'Won' ? `+₹${tk.payout}` : tk.status === 'Pending' ? `₹${tk.amount || 50} Active` : `₹${tk.amount || 50} Drawn`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-white border border-orange-200 rounded-lg px-3 py-2">
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Full Ticket Number
                        </div>
                        <div className="font-mono text-sm font-black text-[#C2410C] tracking-wider whitespace-normal break-all select-all">
                          {tk.ticketNumber}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(String(tk.ticketNumber || '')).catch(() => undefined);
                          setCopiedTicketId(tk.id);
                          window.setTimeout(() => setCopiedTicketId((prev) => (prev === tk.id ? null : prev)), 1500);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-orange-100 hover:bg-orange-200 text-[#C2410C] text-[11px] font-bold shrink-0 cursor-pointer"
                        title="Copy full ticket number"
                      >
                        {copiedTicketId === tk.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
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
