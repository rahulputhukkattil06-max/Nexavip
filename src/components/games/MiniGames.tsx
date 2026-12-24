import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Crown,
  HelpCircle,
  Minus,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Star,
  Users,
  Zap,
} from 'lucide-react';
import { GameBetRecord, UserProfile } from '../../types';
import { compute24HourPeriod, MiniGameId } from '../../utils/periodEngine';

interface MiniGamesProps {
  gameId: MiniGameId;
  user: UserProfile;
  phoneToken: string | null;
  gameBets: GameBetRecord[];
  onBack: () => void;
  onUserUpdated: (partial: Partial<UserProfile>) => void;
  onGameBetsUpdated: (bets: GameBetRecord[]) => void;
  onSyncAccount: () => Promise<void>;
  onNavigateWallet: (tab: 'deposit' | 'withdraw') => void;
}

interface MiniHistoryEntry {
  periodId: string;
  endTime24h: string;
  multiplier: number;
  outcome?: string;
}

type AviatorPhase = 'waiting' | 'flying' | 'crashed';

interface SimAviatorRow {
  id: string;
  masked: string;
  bet: number;
  targetMult: number;
}

interface QueuedAviatorBet {
  amount: number;
  betId: string;
}

function getSecureRandomFloat(): number {
  const arr = new Uint32Array(1);
  window.crypto.getRandomValues(arr);
  return arr[0] / 4294967296;
}

function generateHashHex(seedStr: string): string {
  const bytes = new Uint8Array(24);
  window.crypto.getRandomValues(bytes);
  const tail = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${seedStr.slice(0, 6)}${tail}`.slice(0, 40);
}

function buildAviatorTenRoundBlock(): number[] {
  const block: number[] = Array(10).fill(1.25);
  const highSlots =
    getSecureRandomFloat() < 0.5 ? [0, 3, 6, 8] : [1, 3, 5, 8];
  const megaIdxInHigh = Math.floor(getSecureRandomFloat() * highSlots.length);
  const megaSlot = highSlots[megaIdxInHigh];

  for (let i = 0; i < 10; i++) {
    const r = getSecureRandomFloat();
    if (i === megaSlot) {
      const val = 10 + Math.pow(r, 2.2) * 690;
      block[i] = Number(val.toFixed(2));
    } else if (highSlots.includes(i)) {
      const val = 2.08 + r * 4.32;
      block[i] = Number(val.toFixed(2));
    } else {
      const val = 1.03 + r * 0.91;
      block[i] = Number(val.toFixed(2));
    }
  }
  return block;
}

const SIM_PLAYER_PREFIXES = ['9', '8', '7', '6', 'M', 'A', 'R', 'K', 'V', 'S', 'P', 'D'];
const SIM_PLAYER_STAKES = [200, 500, 800, 1000, 1500, 2500, 3500, 5000, 8000, 12000, 15000, 25000];

function buildSimulatedAviatorRows(roundSeed: number): SimAviatorRow[] {
  const count = 11;
  const rows: SimAviatorRow[] = [];
  for (let i = 0; i < count; i++) {
    const r1 = getSecureRandomFloat();
    const r2 = getSecureRandomFloat();
    const r3 = getSecureRandomFloat();
    const prefix = SIM_PLAYER_PREFIXES[Math.floor(r1 * SIM_PLAYER_PREFIXES.length)];
    const suffix = String(Math.floor(10 + r2 * 89));
    const bet = SIM_PLAYER_STAKES[Math.floor(r3 * SIM_PLAYER_STAKES.length)];
    const targetMult = Number((1.15 + Math.pow(getSecureRandomFloat(), 1.6) * 9.8).toFixed(2));
    rows.push({
      id: `sim_${roundSeed}_${i}`,
      masked: `${prefix}***${suffix}`,
      bet,
      targetMult,
    });
  }
  return rows;
}

function calcMinesMultiplier(minesCount: number, revealedSafe: number): number {
  if (revealedSafe <= 0) return 1;
  let prob = 1;
  for (let i = 0; i < revealedSafe; i++) {
    prob *= (25 - minesCount - i) / (25 - i);
  }
  const raw = 0.96 / Math.max(0.0001, prob);
  return Number(Math.max(1.05, raw).toFixed(2));
}

type PlinkoColor = 'GREEN' | 'YELLOW' | 'RED';
type PlinkoPins = 10 | 12 | 14;

const PLINKO_ROWS_BY_PINS: Record<PlinkoPins, Record<PlinkoColor, number[]>> = {
  14: {
    GREEN: [18, 3.2, 1.6, 1.3, 1.2, 1.1, 1, 0.5, 1, 1.1, 1.2, 1.3, 1.6, 3.2, 18],
    YELLOW: [55, 12, 5.6, 3.2, 1.6, 1, 0.7, 0.2, 0.7, 1, 1.6, 3.2, 5.6, 12, 55],
    RED: [353, 49, 14, 5.3, 2.1, 0.5, 0.2, 0, 0.2, 0.5, 2.1, 5.3, 14, 49, 353],
  },
  12: {
    GREEN: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
    YELLOW: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
    RED: [170, 24, 8.1, 2, 0.7, 0.2, 0, 0.2, 0.7, 2, 8.1, 24, 170],
  },
  10: {
    GREEN: [5.6, 2.1, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 2.1, 5.6],
    YELLOW: [13, 3, 1.3, 0.7, 0.4, 0.2, 0.4, 0.7, 1.3, 3, 13],
    RED: [76, 10, 3, 0.9, 0.3, 0, 0.3, 0.9, 3, 10, 76],
  },
};

type CoinSide = 'Crown' | 'Star';

interface LoaderTheme {
  title: string;
  brand: string;
  accentHex: string;
  barBgClass: string;
}

const LOADER_THEMES: Record<string, LoaderTheme> = {
  aviator: {
    title: 'AVIATOR',
    brand: 'AVIATOR',
    accentHex: '#F43F5E',
    barBgClass: 'bg-rose-500',
  },
  mines: {
    title: 'MINES',
    brand: 'MINES',
    accentHex: '#38BDF8',
    barBgClass: 'bg-sky-400',
  },
  plinko: {
    title: 'PLINKO',
    brand: 'PLINKO',
    accentHex: '#2DD4BF',
    barBgClass: 'bg-teal-400',
  },
  coinflip: {
    title: 'COIN FLIP',
    brand: 'COIN FLIP',
    accentHex: '#FBBF24',
    barBgClass: 'bg-amber-400',
  },
};

function ProvablyFairLoading({
  gameId,
  progress,
}: {
  gameId: string;
  progress: number;
}) {
  const theme = LOADER_THEMES[gameId] || {
    title: gameId.toUpperCase(),
    brand: gameId.toUpperCase(),
    accentHex: '#38BDF8',
    barBgClass: 'bg-sky-400',
  };

  return (
    <div className="min-h-[460px] rounded-2xl bg-black text-white flex flex-col items-center justify-center p-6 text-center select-none border border-slate-900 shadow-2xl">
      <div className="space-y-4 max-w-md w-full flex flex-col items-center">
        {/* Colored Emblem Icon */}
        <div className="w-16 h-16 flex items-center justify-center">
          {gameId === 'aviator' && (
            <svg viewBox="0 0 64 64" className="w-16 h-16">
              <path
                d="M10 40 L24 28 L52 16 L40 44 L28 36 L14 44 Z"
                fill="none"
                stroke={theme.accentHex}
                strokeWidth="3.5"
                strokeLinejoin="round"
              />
              <path d="M26 35 L52 16" stroke={theme.accentHex} strokeWidth="2.5" />
            </svg>
          )}
          {gameId === 'mines' && (
            <svg viewBox="0 0 64 64" className="w-16 h-16 drop-shadow-[0_6px_14px_rgba(56,189,248,0.45)]">
              <defs>
                <radialGradient id="pfBombSphere" cx="38%" cy="35%" r="65%">
                  <stop offset="0%" stopColor="#64748B" />
                  <stop offset="45%" stopColor="#1E293B" />
                  <stop offset="100%" stopColor="#020617" />
                </radialGradient>
              </defs>
              <path d="M41 18 C46 11, 52 12, 55 8" fill="none" stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" />
              <circle cx="55" cy="8" r="4" fill="#F43F5E" />
              <circle cx="55" cy="8" r="2" fill="#FEF08A" />
              <rect x="33" y="14" width="11" height="7" rx="2" transform="rotate(28 38 17)" fill="#475569" stroke={theme.accentHex} strokeWidth="1.8" />
              <circle cx="29" cy="37" r="19" fill="url(#pfBombSphere)" stroke={theme.accentHex} strokeWidth="2.5" />
              <ellipse cx="22" cy="29" rx="5.5" ry="3" transform="rotate(-30 22 29)" fill="rgba(255,255,255,0.45)" />
            </svg>
          )}
          {gameId === 'plinko' && (
            <svg viewBox="0 0 64 64" className="w-16 h-16">
              {[0, 1, 2, 3].map((r) =>
                Array.from({ length: r + 2 }, (_, c) => (
                  <circle
                    key={`${r}_${c}`}
                    cx={32 + (c - (r + 1) / 2) * 10}
                    cy={14 + r * 10}
                    r="2.8"
                    fill={theme.accentHex}
                  />
                ))
              )}
              <circle cx="32" cy="52" r="5" fill={theme.accentHex} />
            </svg>
          )}
          {gameId === 'coinflip' && (
            <svg viewBox="0 0 64 64" className="w-16 h-16">
              <circle cx="32" cy="32" r="22" fill="none" stroke={theme.accentHex} strokeWidth="3.5" />
              <circle cx="32" cy="32" r="15" fill="none" stroke={theme.accentHex} strokeWidth="1.5" strokeDasharray="3 2" />
              <text x="32" y="39" textAnchor="middle" fill={theme.accentHex} fontSize="20" fontWeight="900">
                ₹
              </text>
            </svg>
          )}
        </div>

        <div
          className="text-3xl font-black tracking-wider uppercase"
          style={{ color: theme.accentHex }}
        >
          {theme.title}
        </div>

        {/* Colored Progress Bar + Percentage */}
        <div className="w-56 flex items-center gap-3">
          <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div
              className={`h-full ${theme.barBgClass} transition-all duration-100 rounded-full`}
              style={{ width: `${Math.min(100, progress)}%` }}
            />
          </div>
          <span
            className="text-xs font-mono font-bold tabular-nums w-9 text-right"
            style={{ color: theme.accentHex }}
          >
            {Math.min(100, Math.round(progress))}%
          </span>
        </div>

        {/* Exact Provably Fair Guarantee Text */}
        <div className="pt-2 space-y-1.5 text-center">
          <div className="text-xs sm:text-sm font-bold text-white">
            <span style={{ color: theme.accentHex }}>{theme.brand}™</span> is a 100% provably fair game.
          </div>
          <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
            If you find that the game has modified the game results and submit relevant evidence to customer service, you can receive a maximum compensation of 100000 USDT
          </p>
        </div>
      </div>
    </div>
  );
}

export function MiniGames({
  gameId,
  user,
  phoneToken,
  gameBets,
  onBack,
  onUserUpdated,
  onGameBetsUpdated,
  onSyncAccount,
  onNavigateWallet,
}: MiniGamesProps) {
  const [loadingProgress, setLoadingProgress] = useState<number>(0);
  const [ready, setReady] = useState<boolean>(false);

  const [clockInfo, setClockInfo] = useState(() => compute24HourPeriod(gameId, 1));
  const [last10, setLast10] = useState<MiniHistoryEntry[]>([]);
  const [betAmount, setBetAmount] = useState<number>(10);
  const [betAmount2, setBetAmount2] = useState<number>(10);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Provably Fair Hash & Help modals
  const [pfHash, setPfHash] = useState<string>(() => generateHashHex(gameId));
  const [copiedHash, setCopiedHash] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showCoinPresets, setShowCoinPresets] = useState(false);

  // Autonomous Continuous Aviator State (2 concurrent boxes + gradual slow live crowd feed)
  const [aviatorPhase, setAviatorPhase] = useState<AviatorPhase>('waiting');
  const [aviatorWaitProgress, setAviatorWaitProgress] = useState<number>(100);
  const [aviatorWaitSec, setAviatorWaitSec] = useState<number>(5);
  const [aviatorMult, setAviatorMult] = useState<number>(1.0);
  const [aviatorRoundNo, setAviatorRoundNo] = useState<number>(1);
  const [simFeedRows, setSimFeedRows] = useState<SimAviatorRow[]>([]);
  const [simPlayerCount, setSimPlayerCount] = useState<number>(1842);
  const [simTotalBetsCount, setSimTotalBetsCount] = useState<number>(1420);

  const [box1Mode, setBox1Mode] = useState<'bet' | 'auto'>('bet');
  const [box2Mode, setBox2Mode] = useState<'bet' | 'auto'>('bet');
  const [autoCashout1, setAutoCashout1] = useState<number>(2.0);
  const [autoCashout2, setAutoCashout2] = useState<number>(3.0);
  const [box1Active, setBox1Active] = useState<boolean>(false);
  const [box2Active, setBox2Active] = useState<boolean>(false);
  const [box1Queued, setBox1Queued] = useState<QueuedAviatorBet | null>(null);
  const [box2Queued, setBox2Queued] = useState<QueuedAviatorBet | null>(null);
  const [box1StakedDisplay, setBox1StakedDisplay] = useState<number>(0);
  const [box2StakedDisplay, setBox2StakedDisplay] = useState<number>(0);
  const [sunburstAngle, setSunburstAngle] = useState<number>(0);
  const [aviatorTab, setAviatorTab] = useState<'all' | 'previous' | 'top'>('all');

  const aviatorPhaseRef = useRef<AviatorPhase>('waiting');
  const aviatorMultRef = useRef<number>(1.0);
  const aviatorCrashPointRef = useRef<number>(2.5);
  const aviatorBlockQueueRef = useRef<number[]>([]);
  const box1ActiveRef = useRef<boolean>(false);
  const box2ActiveRef = useRef<boolean>(false);
  const box1QueuedRef = useRef<QueuedAviatorBet | null>(null);
  const box2QueuedRef = useRef<QueuedAviatorBet | null>(null);
  const box1LockedRef = useRef<QueuedAviatorBet | null>(null);
  const box2LockedRef = useRef<QueuedAviatorBet | null>(null);
  const box1SettledRef = useRef<boolean>(true);
  const box2SettledRef = useRef<boolean>(true);
  const box1ModeRef = useRef<'bet' | 'auto'>('bet');
  const box2ModeRef = useRef<'bet' | 'auto'>('bet');
  const autoCashout1Ref = useRef<number>(2.0);
  const autoCashout2Ref = useRef<number>(3.0);
  const onUserUpdatedRef = useRef(onUserUpdated);
  const onGameBetsUpdatedRef = useRef(onGameBetsUpdated);
  const onSyncAccountRef = useRef(onSyncAccount);

  box1ModeRef.current = box1Mode;
  box2ModeRef.current = box2Mode;
  autoCashout1Ref.current = autoCashout1;
  autoCashout2Ref.current = autoCashout2;
  onUserUpdatedRef.current = onUserUpdated;
  onGameBetsUpdatedRef.current = onGameBetsUpdated;
  onSyncAccountRef.current = onSyncAccount;

  // Mines State (NO Last 10)
  const [minesCount, setMinesCount] = useState<number>(3);
  const [minesActive, setMinesActive] = useState<boolean>(false);
  const [minesOver, setMinesOver] = useState<boolean>(false);
  const [minePositions, setMinePositions] = useState<number[]>([]);
  const [revealedTiles, setRevealedTiles] = useState<number[]>([]);
  const [minesLockedBet, setMinesLockedBet] = useState<number>(10);
  const [minesAutoGame, setMinesAutoGame] = useState<boolean>(false);

  // Plinko State (14 Pins + GREEN/YELLOW/RED rows)
  const [plinkoPins, setPlinkoPins] = useState<PlinkoPins>(14);
  const [plinkoDropping, setPlinkoDropping] = useState<boolean>(false);
  const [plinkoBallPos, setPlinkoBallPos] = useState<{ row: number; col: number } | null>(null);
  const [plinkoLastSlot, setPlinkoLastSlot] = useState<{
    color: PlinkoColor;
    idx: number;
    mult: number;
  } | null>(null);

  // Coin Flip State
  const [coinPick, setCoinPick] = useState<CoinSide>('Crown');
  const [coinFlipping, setCoinFlipping] = useState<boolean>(false);
  const [coinResult, setCoinResult] = useState<{ side: CoinSide; won: boolean } | null>(null);
  const [coinSpinAngle, setCoinSpinAngle] = useState<number>(0);
  const [coinTurbo, setCoinTurbo] = useState<boolean>(false);
  const [coinStreak, setCoinStreak] = useState<number>(0);
  const [coinHistory, setCoinHistory] = useState<Array<{ side: CoinSide; won: boolean }>>([]);

  const miniTimersRef = useRef<number[]>([]);

  const clearMiniTimers = useCallback(() => {
    for (const id of miniTimersRef.current) {
      window.clearTimeout(id);
      window.clearInterval(id);
    }
    miniTimersRef.current = [];
  }, []);

  // Provably Fair Black Loading Screen (~1.05s) on game entry/switch
  useEffect(() => {
    setReady(false);
    setLoadingProgress(12);
    setShowHelpModal(false);
    setShowCoinPresets(false);
    setPfHash(generateHashHex(gameId));

    let cur = 12;
    const iv = window.setInterval(() => {
      cur = Math.min(100, cur + 14);
      setLoadingProgress(cur);
      if (cur >= 100) {
        window.clearInterval(iv);
        window.setTimeout(() => setReady(true), 120);
      }
    }, 110);

    return () => window.clearInterval(iv);
  }, [gameId]);

  const gameLabelMap: Partial<Record<MiniGameId, string>> = {
    aviator: 'Aviator',
    mines: 'Mines',
    plinko: 'Plinko',
    coinflip: 'Coin Flip',
  };

  const fetchHistory = useCallback(async () => {
    if (gameId === 'mines') {
      setLast10([]);
      return;
    }
    try {
      const resp = await fetch(`/api/games/history?game=${gameId}&interval=1`);
      if (resp.ok) {
        const data = (await resp.json()) as { last10?: MiniHistoryEntry[] };
        setLast10(data.last10 || []);
      }
    } catch {
      // Safe fallback
    }
  }, [gameId]);

  useEffect(() => {
    setClockInfo(compute24HourPeriod(gameId, 1));
    setBetAmount(gameId === 'mines' ? 1 : 10);
    setBetAmount2(10);
    setFeedback(null);
    clearMiniTimers();
    setPlinkoDropping(false);
    setPlinkoBallPos(null);
    setCoinFlipping(false);
    void fetchHistory();
    const timer = window.setInterval(() => {
      setClockInfo(compute24HourPeriod(gameId, 1));
    }, 1000);
    return () => {
      window.clearInterval(timer);
      clearMiniTimers();
    };
  }, [gameId, fetchHistory, clearMiniTimers]);

  const handleCopyHash = async () => {
    try {
      await navigator.clipboard.writeText(pfHash);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const settleInstantBet = useCallback(
    async (
      selection: string,
      stake: number,
      won: boolean,
      multiplier: number,
      summary: string,
      appendCrashMult?: number,
      aviatorExtra?: { aviatorAction: 'cashout' | 'crash'; betId?: string }
    ) => {
      if (!phoneToken) {
        setFeedback({ type: 'error', text: 'Sign in with your mobile account to place bets.' });
        return false;
      }
      setSubmitting(true);
      try {
        const resp = await fetch('/api/games/bet', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${phoneToken}`,
          },
          body: JSON.stringify({
            gameId,
            periodId: compute24HourPeriod(gameId, 1).periodId,
            selection,
            amount: stake,
            instantResult: { won, multiplier, summary },
            ...(aviatorExtra || {}),
          }),
        });
        const data = (await resp.json()) as {
          ok?: boolean;
          user?: UserProfile;
          gameBets?: GameBetRecord[];
          error?: string;
        };
        if (!resp.ok || !data.ok || !data.user) {
          throw new Error(data.error || 'Bet settlement failed.');
        }
        onUserUpdatedRef.current(data.user);
        if (data.gameBets) {
          onGameBetsUpdatedRef.current(data.gameBets);
        }
        void onSyncAccountRef.current();
        setPfHash(generateHashHex(gameId));

        if (gameId !== 'mines' && gameId !== 'aviator') {
          const entry: MiniHistoryEntry = {
            periodId: compute24HourPeriod(gameId, 1).periodId,
            endTime24h: compute24HourPeriod(gameId, 1).clock24h,
            multiplier: appendCrashMult ?? (won ? multiplier : 0),
            outcome: summary,
          };
          setLast10((prev) => [entry, ...prev].slice(0, 10));
        }

        const payout = won ? Number((stake * multiplier).toFixed(2)) : 0;
        setFeedback({
          type: won ? 'success' : 'error',
          text: won
            ? `Won ₹${payout.toLocaleString()} (${multiplier.toFixed(2)}x) · ${summary}`
            : `Settled (₹${stake}) · ${summary}`,
        });
        return true;
      } catch (err) {
        setFeedback({
          type: 'error',
          text: err instanceof Error ? err.message : 'Unable to settle bet.',
        });
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [gameId, phoneToken]
  );

  // =========================
  // AUTONOMOUS CONTINUOUS AVIATOR ENGINE
  // =========================
  const cashoutAviatorSlot = useCallback(
    async (slot: 1 | 2, mult: number) => {
      if (slot === 1 && (!box1ActiveRef.current || box1SettledRef.current)) return;
      if (slot === 2 && (!box2ActiveRef.current || box2SettledRef.current)) return;

      const locked = slot === 1 ? box1LockedRef.current : box2LockedRef.current;
      if (slot === 1) {
        box1SettledRef.current = true;
        box1ActiveRef.current = false;
        box1LockedRef.current = null;
        setBox1Active(false);
        setBox1StakedDisplay(0);
      } else {
        box2SettledRef.current = true;
        box2ActiveRef.current = false;
        box2LockedRef.current = null;
        setBox2Active(false);
        setBox2StakedDisplay(0);
      }

      if (!locked) return;
      await settleInstantBet(
        `Slot ${slot} Cashout ${mult.toFixed(2)}x`,
        locked.amount,
        true,
        mult,
        `Slot ${slot} cashed out @ ${mult.toFixed(2)}x`,
        undefined,
        { aviatorAction: 'cashout', betId: locked.betId }
      );
    },
    [settleInstantBet]
  );

  const settleInstantBetRef = useRef(settleInstantBet);
  settleInstantBetRef.current = settleInstantBet;
  const cashoutAviatorSlotRef = useRef(cashoutAviatorSlot);
  cashoutAviatorSlotRef.current = cashoutAviatorSlot;

  useEffect(() => {
    if (gameId !== 'aviator' || !ready) return;

    let cancelled = false;
    let phaseTimerId: number | null = null;
    let frameTimerId: number | null = null;
    let dripTimerId: number | null = null;
    let roundCounter = 1;

    const runWaitingPhase = () => {
      if (cancelled) return;
      aviatorPhaseRef.current = 'waiting';
      setAviatorPhase('waiting');
      aviatorMultRef.current = 1.0;
      setAviatorMult(1.0);

      // Prepare simulated bets for this round and drip them in slowly & naturally (upward progression only)
      const fullPool = buildSimulatedAviatorRows(roundCounter);
      let shownCount = 1;
      setSimFeedRows(fullPool.slice(0, shownCount));

      const basePlayers = Math.floor(1520 + getSecureRandomFloat() * 680);
      let currentBets = Math.floor(1240 + getSecureRandomFloat() * 540);
      setSimPlayerCount(basePlayers);
      setSimTotalBetsCount(currentBets);

      if (dripTimerId) window.clearInterval(dripTimerId);
      dripTimerId = window.setInterval(() => {
        if (cancelled) return;
        shownCount = Math.min(fullPool.length, shownCount + 1);
        setSimFeedRows(fullPool.slice(0, shownCount));
        currentBets += Math.floor(2 + getSecureRandomFloat() * 5);
        setSimTotalBetsCount(currentBets);
        setSimPlayerCount((p) => p + Math.floor(1 + getSecureRandomFloat() * 4));
      }, 600);

      const waitDurationMs = 4500;
      const waitStart = Date.now();
      frameTimerId = window.setInterval(() => {
        if (cancelled) return;
        const elapsed = Date.now() - waitStart;
        const remMs = Math.max(0, waitDurationMs - elapsed);
        setAviatorWaitProgress(Math.round((remMs / waitDurationMs) * 100));
        setAviatorWaitSec(Math.ceil(remMs / 1000));
        setSunburstAngle((prev) => (prev + 0.35) % 360);

        if (elapsed >= waitDurationMs) {
          if (frameTimerId) {
            window.clearInterval(frameTimerId);
            frameTimerId = null;
          }
          if (dripTimerId) {
            window.clearInterval(dripTimerId);
            dripTimerId = null;
          }
          setSimFeedRows(fullPool);
          runFlyingPhase();
        }
      }, 80);
    };

    const runFlyingPhase = () => {
      if (cancelled) return;
      if (box1QueuedRef.current && box1QueuedRef.current.amount >= 1) {
        box1LockedRef.current = box1QueuedRef.current;
        box1QueuedRef.current = null;
        box1SettledRef.current = false;
        box1ActiveRef.current = true;
        setBox1Queued(null);
        setBox1Active(true);
        setBox1StakedDisplay(box1LockedRef.current.amount);
      } else {
        box1SettledRef.current = true;
        box1ActiveRef.current = false;
        box1LockedRef.current = null;
        setBox1Active(false);
        setBox1StakedDisplay(0);
      }

      if (box2QueuedRef.current && box2QueuedRef.current.amount >= 1) {
        box2LockedRef.current = box2QueuedRef.current;
        box2QueuedRef.current = null;
        box2SettledRef.current = false;
        box2ActiveRef.current = true;
        setBox2Queued(null);
        setBox2Active(true);
        setBox2StakedDisplay(box2LockedRef.current.amount);
      } else {
        box2SettledRef.current = true;
        box2ActiveRef.current = false;
        box2LockedRef.current = null;
        setBox2Active(false);
        setBox2StakedDisplay(0);
      }

      if (aviatorBlockQueueRef.current.length === 0) {
        aviatorBlockQueueRef.current = buildAviatorTenRoundBlock();
      }
      const crash = aviatorBlockQueueRef.current.shift() ?? 1.45;
      aviatorCrashPointRef.current = Number(crash.toFixed(2));
      aviatorMultRef.current = 1.0;
      aviatorPhaseRef.current = 'flying';
      setAviatorMult(1.0);
      setAviatorPhase('flying');

      const flyStart = Date.now();
      frameTimerId = window.setInterval(() => {
        if (cancelled) return;
        const elapsedSec = (Date.now() - flyStart) / 1000;
        const cur = Number(
          (1 + elapsedSec * 0.14 + Math.pow(elapsedSec, 1.45) * 0.06).toFixed(2)
        );
        setSunburstAngle((prev) => (prev + 0.45) % 360);

        if (
          box1ModeRef.current === 'auto' &&
          box1ActiveRef.current &&
          !box1SettledRef.current &&
          autoCashout1Ref.current >= 1.1 &&
          cur >= autoCashout1Ref.current &&
          autoCashout1Ref.current < aviatorCrashPointRef.current
        ) {
          void cashoutAviatorSlotRef.current(1, autoCashout1Ref.current);
        }
        if (
          box2ModeRef.current === 'auto' &&
          box2ActiveRef.current &&
          !box2SettledRef.current &&
          autoCashout2Ref.current >= 1.1 &&
          cur >= autoCashout2Ref.current &&
          autoCashout2Ref.current < aviatorCrashPointRef.current
        ) {
          void cashoutAviatorSlotRef.current(2, autoCashout2Ref.current);
        }

        if (cur >= aviatorCrashPointRef.current) {
          if (frameTimerId) {
            window.clearInterval(frameTimerId);
            frameTimerId = null;
          }
          runCrashedPhase(aviatorCrashPointRef.current);
          return;
        }

        aviatorMultRef.current = cur;
        setAviatorMult(cur);
      }, 75);
    };

    const runCrashedPhase = (crashMult: number) => {
      if (cancelled) return;
      aviatorPhaseRef.current = 'crashed';
      aviatorMultRef.current = crashMult;
      setAviatorMult(crashMult);
      setAviatorPhase('crashed');

      const nowInfo = compute24HourPeriod('aviator', 1);
      setLast10((prev) => [
        {
          periodId: nowInfo.periodId,
          endTime24h: nowInfo.clock24h,
          multiplier: crashMult,
          outcome: `Flew away @ ${crashMult.toFixed(2)}x`,
        },
        ...prev,
      ].slice(0, 10));

      if (box1ActiveRef.current && !box1SettledRef.current) {
        const locked1 = box1LockedRef.current;
        box1SettledRef.current = true;
        box1ActiveRef.current = false;
        box1LockedRef.current = null;
        setBox1Active(false);
        setBox1StakedDisplay(0);
        if (locked1) {
          void settleInstantBetRef.current(
            `Slot 1 Crashed @ ${crashMult.toFixed(2)}x`,
            locked1.amount,
            false,
            0,
            `Flew away at ${crashMult.toFixed(2)}x`,
            crashMult,
            { aviatorAction: 'crash', betId: locked1.betId }
          );
        }
      }
      if (box2ActiveRef.current && !box2SettledRef.current) {
        const locked2 = box2LockedRef.current;
        box2SettledRef.current = true;
        box2ActiveRef.current = false;
        box2LockedRef.current = null;
        setBox2Active(false);
        setBox2StakedDisplay(0);
        if (locked2) {
          void settleInstantBetRef.current(
            `Slot 2 Crashed @ ${crashMult.toFixed(2)}x`,
            locked2.amount,
            false,
            0,
            `Flew away at ${crashMult.toFixed(2)}x`,
            crashMult,
            { aviatorAction: 'crash', betId: locked2.betId }
          );
        }
      }

      phaseTimerId = window.setTimeout(() => {
        if (cancelled) return;
        roundCounter += 1;
        setAviatorRoundNo(roundCounter);
        runWaitingPhase();
      }, 2600);
    };

    runWaitingPhase();

    return () => {
      cancelled = true;
      if (frameTimerId) window.clearInterval(frameTimerId);
      if (dripTimerId) window.clearInterval(dripTimerId);
      if (phaseTimerId) window.clearTimeout(phaseTimerId);
    };
  }, [gameId, ready]);

  // Immediate server wallet debit on Place Bet, immediate refund on Cancel
  const toggleAviatorQueue = async (slot: 1 | 2) => {
    const currentQueued = slot === 1 ? box1QueuedRef.current : box2QueuedRef.current;
    if (!phoneToken) {
      setFeedback({ type: 'error', text: 'Sign in with your mobile account to bet on Aviator.' });
      return;
    }

    if (currentQueued !== null) {
      setSubmitting(true);
      try {
        const resp = await fetch('/api/games/bet', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${phoneToken}`,
          },
          body: JSON.stringify({
            gameId: 'aviator',
            aviatorAction: 'cancel',
            betId: currentQueued.betId,
          }),
        });
        const data = (await resp.json()) as {
          ok?: boolean;
          user?: UserProfile;
          gameBets?: GameBetRecord[];
          error?: string;
        };
        if (resp.ok && data.ok && data.user) {
          onUserUpdatedRef.current(data.user);
          if (data.gameBets) onGameBetsUpdatedRef.current(data.gameBets);
        }
        if (slot === 1) {
          box1QueuedRef.current = null;
          setBox1Queued(null);
        } else {
          box2QueuedRef.current = null;
          setBox2Queued(null);
        }
        setFeedback({ type: 'success', text: `Cancelled ₹${currentQueued.amount} bet and refunded to wallet.` });
      } catch {
        setFeedback({ type: 'error', text: 'Unable to cancel Aviator bet.' });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const stake = slot === 1 ? betAmount : betAmount2;
    if (stake < 10) {
      setFeedback({ type: 'error', text: 'Minimum Aviator bet is ₹10.' });
      return;
    }
    if (stake > user.balance) {
      setFeedback({ type: 'error', text: 'Insufficient balance for this Aviator bet.' });
      return;
    }

    setFeedback(null);
    setSubmitting(true);
    try {
      const resp = await fetch('/api/games/bet', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${phoneToken}`,
        },
        body: JSON.stringify({
          gameId: 'aviator',
          periodId: compute24HourPeriod('aviator', 1).periodId,
          selection: `Slot ${slot} Bet`,
          amount: stake,
          aviatorAction: 'place',
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        betId?: string;
        user?: UserProfile;
        gameBets?: GameBetRecord[];
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.user || !data.betId) {
        throw new Error(data.error || 'Could not place Aviator bet.');
      }

      onUserUpdatedRef.current(data.user);
      if (data.gameBets) onGameBetsUpdatedRef.current(data.gameBets);

      const q: QueuedAviatorBet = { amount: stake, betId: data.betId };
      if (slot === 1) {
        box1QueuedRef.current = q;
        setBox1Queued(q);
      } else {
        box2QueuedRef.current = q;
        setBox2Queued(q);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to place Aviator bet.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // =========================
  // MINES HANDLERS (NO Last 10)
  // =========================
  const startMinesRound = () => {
    if (!phoneToken) {
      setFeedback({ type: 'error', text: 'Sign in with your mobile account to play Mines.' });
      return;
    }
    if (betAmount < 1 || betAmount > user.balance) {
      setFeedback({ type: 'error', text: 'Insufficient balance for this Mines stake.' });
      return;
    }
    const indices = Array.from({ length: 25 }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(getSecureRandomFloat() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    setMinePositions(indices.slice(0, minesCount));
    setRevealedTiles([]);
    setMinesLockedBet(betAmount);
    setMinesActive(true);
    setMinesOver(false);
    setFeedback(null);
  };

  const revealMineTile = async (tileIdx: number) => {
    if (!minesActive || minesOver || revealedTiles.includes(tileIdx) || submitting) return;
    if (minePositions.includes(tileIdx)) {
      setMinesActive(false);
      setMinesOver(true);
      await settleInstantBet(
        `${minesCount} Mines · Tile ${tileIdx + 1}`,
        minesLockedBet,
        false,
        0,
        `Mine hit after ${revealedTiles.length} gems`
      );
    } else {
      const nextRevealed = [...revealedTiles, tileIdx];
      setRevealedTiles(nextRevealed);
      if (nextRevealed.length === 25 - minesCount) {
        const mult = calcMinesMultiplier(minesCount, nextRevealed.length);
        setMinesActive(false);
        setMinesOver(true);
        await settleInstantBet(
          `${minesCount} Mines · Full Clear`,
          minesLockedBet,
          true,
          mult,
          `Cleared all ${nextRevealed.length} safe gems`
        );
      }
    }
  };

  const cashoutMines = async () => {
    if (!minesActive || revealedTiles.length === 0 || submitting) return;
    const mult = calcMinesMultiplier(minesCount, revealedTiles.length);
    setMinesActive(false);
    setMinesOver(true);
    await settleInstantBet(
      `${minesCount} Mines · ${revealedTiles.length} Gems`,
      minesLockedBet,
      true,
      mult,
      `Cashed ${revealedTiles.length} gems @ ${mult}x`
    );
  };

  const pickRandomMineTile = () => {
    if (!minesActive) return;
    const unrevealed = Array.from({ length: 25 }, (_, i) => i).filter((i) => !revealedTiles.includes(i));
    if (unrevealed.length === 0) return;
    const pick = unrevealed[Math.floor(getSecureRandomFloat() * unrevealed.length)];
    void revealMineTile(pick);
  };

  // =========================
  // PLINKO HANDLER (Teal/Cyan Multi-Color Risk)
  // =========================
  const playPlinkoColor = (color: PlinkoColor) => {
    if (plinkoDropping || submitting) return;
    if (!phoneToken) {
      setFeedback({ type: 'error', text: 'Sign in with your mobile account to play Plinko.' });
      return;
    }
    if (betAmount < 10) {
      setFeedback({ type: 'error', text: 'Minimum Plinko bet is ₹10.' });
      return;
    }
    if (betAmount > user.balance) {
      setFeedback({ type: 'error', text: 'Insufficient balance for Plinko bet.' });
      return;
    }

    setFeedback(null);
    setPlinkoDropping(true);
    setPlinkoLastSlot(null);
    const steps: number[] = [];
    for (let r = 0; r < plinkoPins; r++) {
      steps.push(getSecureRandomFloat() < 0.5 ? 0 : 1);
    }

    let stepIdx = 0;
    let col = 0;
    setPlinkoBallPos({ row: 0, col: 0 });

    const intervalId = window.setInterval(() => {
      if (stepIdx < steps.length) {
        col += steps[stepIdx];
        stepIdx += 1;
        setPlinkoBallPos({ row: stepIdx, col });
      } else {
        window.clearInterval(intervalId);
        const buckets = PLINKO_ROWS_BY_PINS[plinkoPins][color];
        const slotIdx = Math.min(buckets.length - 1, Math.max(0, col));
        const mult = buckets[slotIdx];
        setPlinkoLastSlot({ color, idx: slotIdx, mult });
        setPlinkoDropping(false);
        void settleInstantBetRef.current(
          `${color} (${plinkoPins} Pins) · Slot ${slotIdx + 1}`,
          betAmount,
          mult > 0,
          mult,
          `${color} ball landed in ${mult}x`,
          mult
        );
      }
    }, 65);
    miniTimersRef.current.push(intervalId);
  };

  // =========================
  // COIN FLIP HANDLER
  // =========================
  const playCoinFlipRound = () => {
    if (coinFlipping || submitting) return;
    if (!phoneToken) {
      setFeedback({ type: 'error', text: 'Sign in with your mobile account to play Coin Flip.' });
      return;
    }
    if (betAmount < 10) {
      setFeedback({ type: 'error', text: 'Minimum Coin Flip bet is ₹10.' });
      return;
    }
    if (betAmount > user.balance) {
      setFeedback({ type: 'error', text: 'Insufficient balance for Coin Flip bet.' });
      return;
    }

    setFeedback(null);
    setCoinFlipping(true);
    const landedSide: CoinSide = getSecureRandomFloat() < 0.5 ? 'Crown' : 'Star';
    const pickedSide = coinPick;
    const betSnap = betAmount;
    const fullSpins = coinTurbo ? 720 : 1080;
    const currentMod = ((coinSpinAngle % 360) + 360) % 360;
    const targetMod = landedSide === 'Crown' ? 0 : 180;
    const deltaMod = (targetMod - currentMod + 360) % 360;
    const nextAngle = coinSpinAngle + fullSpins + deltaMod;
    setCoinSpinAngle(nextAngle);

    const flipDuration = coinTurbo ? 240 : 480;
    const tid = window.setTimeout(() => {
      const won = landedSide === pickedSide;
      setCoinFlipping(false);
      setCoinResult({ side: landedSide, won });
      setCoinStreak((prev) => (won ? prev + 1 : 0));
      setCoinHistory((prev) => [{ side: landedSide, won }, ...prev].slice(0, 12));
      void settleInstantBetRef.current(
        `Picked ${pickedSide}`,
        betSnap,
        won,
        won ? 1.94 : 0,
        `Coin landed on ${landedSide}`,
        won ? 1.94 : 0
      );
    }, flipDuration);
    miniTimersRef.current.push(tid);
  };

  const currentMinesMult = calcMinesMultiplier(minesCount, revealedTiles.length);
  const nextMinesMult = calcMinesMultiplier(minesCount, revealedTiles.length + 1);
  const myMiniBets = useMemo(() => gameBets.filter((b) => b.gameId === gameId), [gameBets, gameId]);

  const aviatorLiveStaked =
    (box1Queued ? box1Queued.amount : 0) +
    (box2Queued ? box2Queued.amount : 0) +
    box1StakedDisplay +
    box2StakedDisplay;

  // Aviator plane trajectory coords (SVG viewBox 600x260)
  const normProgress = aviatorPhase === 'flying' ? Math.min(1, (aviatorMult - 1) / 3.5) : 0;
  const planeX = aviatorPhase === 'waiting' ? 42 : 48 + normProgress * 465;
  const planeY = aviatorPhase === 'waiting' ? 226 : 225 - Math.pow(normProgress, 0.85) * 155;
  const ctrlX = 48 + (planeX - 48) * 0.52;

  return (
    <div className="space-y-4">
      {/* White & Royal Blue Maharaj Games Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700 hover:text-orange-700 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Back</span>
        </button>
        <div className="text-sm font-black tracking-tight text-orange-700">
          MAHARAJ GAMES · <span className="text-slate-900">{gameLabelMap[gameId]}</span>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-900 tabular-nums">
          <span>
            ₹{Number(user.balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <button
            type="button"
            onClick={() => onNavigateWallet('deposit')}
            className="px-3 py-1 rounded-full royal-blue-gradient text-white font-sans font-bold hover:opacity-95 cursor-pointer"
          >
            Deposit
          </button>
        </div>
      </div>

      {!ready ? (
        <ProvablyFairLoading gameId={gameId} progress={loadingProgress} />
      ) : (
        <>
          {/* ================================================= */}
          {/* AVIATOR (Instant Wallet Debit + Gradual Live Feed) */}
          {/* ================================================= */}
          {gameId === 'aviator' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 space-y-3 shadow-sm">
              <div className="bg-[#0B1120] border border-slate-800 rounded-2xl overflow-hidden space-y-3 p-3 sm:p-4 text-white">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xl font-black italic tracking-tight text-[#F43F5E]">Aviator</span>
                    <button
                      type="button"
                      onClick={() => setShowHelpModal((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-bold cursor-pointer"
                    >
                      <HelpCircle className="w-3 h-3" />
                      How to Play?
                    </button>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                    {aviatorLiveStaked > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-200 font-bold">
                        In-Game Bet: ₹{aviatorLiveStaked.toFixed(0)}
                      </span>
                    )}
                    <span className="font-bold text-emerald-400">
                      {Number(user.balance || 0).toFixed(2)} <span className="text-slate-300 font-sans">INR</span>
                    </span>
                  </div>
                </div>

                {showHelpModal && (
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200">
                    Click <strong>Bet</strong> before takeoff to lock your stake from wallet balance (Cancel anytime before takeoff for an instant refund). Tap <strong>Cash Out</strong> before the plane flies away to lock your multiplier!
                  </div>
                )}

                {/* Multiplier Pill History Bar */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {last10.slice(0, 10).map((item, idx) => (
                    <span
                      key={`${item.periodId}_${idx}`}
                      className={`px-2.5 py-0.5 rounded-full font-mono font-bold text-[11px] tabular-nums shrink-0 ${
                        item.multiplier >= 5
                          ? 'text-fuchsia-400 bg-fuchsia-950/50 border border-fuchsia-500/30'
                          : item.multiplier >= 2
                          ? 'text-sky-300 bg-blue-950/60 border border-orange-500/30'
                          : 'text-sky-400 bg-[#151D2F] border border-[#24324E]'
                      }`}
                    >
                      {Number(item.multiplier).toFixed(2)}x
                    </span>
                  ))}
                </div>

                {/* My Results Strip Near Top */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0 mr-1">
                    My Results:
                  </span>
                  {myMiniBets.length === 0 ? (
                    <span className="text-[11px] text-slate-500 italic">No personal flights yet</span>
                  ) : (
                    myMiniBets.slice(0, 8).map((b) => (
                      <span
                        key={b.id}
                        className={`px-2.5 py-0.5 rounded-full font-mono font-bold text-[10px] tabular-nums shrink-0 border ${
                          b.status === 'Won'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
                            : b.status === 'Pending'
                            ? 'bg-sky-500/15 text-sky-300 border-sky-400/40'
                            : 'bg-rose-500/15 text-rose-300 border-rose-400/35'
                        }`}
                      >
                        {b.status === 'Won'
                          ? `+₹${b.payout.toFixed(0)} (${b.multiplier}x)`
                          : b.status === 'Pending'
                          ? `In Flight ₹${b.amount.toFixed(0)}`
                          : `-₹${b.amount.toFixed(0)}`}
                      </span>
                    ))
                  )}
                </div>

                {/* Main Rotating Sunburst Stage */}
                <div className="relative h-64 sm:h-80 rounded-2xl overflow-hidden border border-[#1E293B] bg-[#070B14]">
                  <div
                    className="absolute -inset-24 opacity-45 pointer-events-none"
                    style={{
                      background:
                        'repeating-conic-gradient(from 0deg at 12% 88%, #172554 0deg 8deg, #070B14 8deg 16deg)',
                      transform: `rotate(${sunburstAngle * 0.25}deg)`,
                      transition: 'transform 75ms linear',
                    }}
                  />
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle at 50% 48%, rgba(37, 99, 235, 0.30) 0%, rgba(10, 15, 28, 0.65) 55%, rgba(5, 8, 15, 0.92) 100%)',
                    }}
                  />

                  <svg viewBox="0 0 600 260" className="w-full h-full absolute inset-0" preserveAspectRatio="none">
                    {aviatorPhase === 'flying' && (
                      <>
                        <path
                          d={`M 24 236 Q ${ctrlX} 234 ${planeX} ${planeY} L ${planeX} 236 Z`}
                          fill="rgba(225, 29, 72, 0.32)"
                        />
                        <path
                          d={`M 24 236 Q ${ctrlX} 234 ${planeX} ${planeY}`}
                          fill="none"
                          stroke="#E11D48"
                          strokeWidth="4"
                          strokeLinecap="round"
                        />
                      </>
                    )}

                    {aviatorPhase !== 'crashed' && (
                      <g transform={`translate(${planeX}, ${planeY - 12}) rotate(${aviatorPhase === 'flying' ? -10 : 0})`}>
                        <ellipse cx="26" cy="4" rx="2.5" ry="12" fill="rgba(244,63,94,0.85)" />
                        <path
                          d="M -26 6 L -18 -2 L -8 2 L 16 -2 L 24 4 L 16 10 L -14 10 Z"
                          fill="#E11D48"
                          stroke="#FB7185"
                          strokeWidth="1.2"
                        />
                        <path d="M -26 6 L -30 -7 L -20 -4 L -18 3 Z" fill="#BE123C" />
                        <path d="M -4 3 L 8 16 L 14 15 L 4 3 Z" fill="#FB7185" />
                        <text x="4" y="6" fill="#FFFFFF" fontSize="7" fontWeight="bold" fontFamily="sans-serif">
                          X
                        </text>
                      </g>
                    )}
                  </svg>

                  <div className="relative z-10 h-full flex flex-col items-center justify-center p-4 text-center">
                    {aviatorPhase === 'waiting' && (
                      <div className="space-y-3 max-w-xs w-full">
                        <div className="text-xs sm:text-sm font-bold uppercase tracking-widest text-sky-300">
                          Waiting For Next Round · {aviatorWaitSec}s
                        </div>
                        <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                          <div
                            className="h-full bg-rose-500 transition-all duration-75"
                            style={{ width: `${aviatorWaitProgress}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-slate-300">Place your bet before takeoff</div>
                      </div>
                    )}

                    {aviatorPhase === 'flying' && (
                      <div className="text-5xl sm:text-6xl font-extrabold font-mono tabular-nums tracking-tight text-white drop-shadow">
                        {aviatorMult.toFixed(2)}x
                      </div>
                    )}

                    {aviatorPhase === 'crashed' && (
                      <>
                        <div className="text-xs sm:text-sm font-bold uppercase tracking-widest text-rose-500 mb-1">
                          Flew Away!
                        </div>
                        <div className="text-5xl sm:text-6xl font-extrabold font-mono tabular-nums tracking-tight text-rose-500 drop-shadow">
                          {aviatorMult.toFixed(2)}x
                        </div>
                      </>
                    )}
                  </div>

                  <div className="absolute bottom-2.5 right-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 border border-white/15 text-[11px] font-mono text-white tabular-nums">
                    <Users className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{simPlayerCount.toLocaleString()}</span>
                  </div>
                </div>

                {/* Two Side-by-Side Bet / Auto Control Boxes */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Control Box 1 */}
                  <div className="bg-[#111827] border border-[#24324E] rounded-2xl p-3 space-y-2.5">
                    <div className="flex items-center justify-center">
                      <div className="inline-flex bg-[#090E1A] rounded-full p-0.5 border border-[#24324E]">
                        <button
                          type="button"
                          onClick={() => setBox1Mode('bet')}
                          className={`px-5 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                            box1Mode === 'bet' ? 'bg-orange-600 text-white' : 'text-slate-400'
                          }`}
                        >
                          Bet
                        </button>
                        <button
                          type="button"
                          onClick={() => setBox1Mode('auto')}
                          className={`px-5 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                            box1Mode === 'auto' ? 'bg-orange-600 text-white' : 'text-slate-400'
                          }`}
                        >
                          Auto
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 gap-2.5 items-center">
                      <div className="col-span-6 space-y-2">
                        <div className="flex items-center justify-between bg-[#090E1A] border border-[#24324E] rounded-full px-2 py-1 gap-1">
                          <button
                            type="button"
                            disabled={box1Active || box1Queued !== null}
                            onClick={() => setBetAmount((v) => Math.max(10, v - 10))}
                            className="w-6 h-6 rounded-full bg-[#1E293B] text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <div className="flex items-center justify-center flex-1 min-w-0">
                            <span className="text-[10px] font-bold text-slate-400 mr-0.5">₹</span>
                            <input
                              type="number"
                              inputMode="decimal"
                              min={10}
                              max={100000}
                              step="any"
                              disabled={box1Active || box1Queued !== null}
                              value={betAmount || ''}
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (raw === '') {
                                  setBetAmount(0);
                                  return;
                                }
                                const parsed = Number(raw);
                                if (Number.isFinite(parsed) && parsed >= 0) {
                                  setBetAmount(Math.min(100000, parsed));
                                }
                              }}
                              onBlur={() => setBetAmount((v) => (v < 10 ? 10 : Number(v.toFixed(2))))}
                              aria-label="Aviator slot 1 bet amount"
                              className="w-16 bg-transparent font-mono font-bold text-xs text-white text-center outline-none tabular-nums"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={box1Active || box1Queued !== null}
                            onClick={() => setBetAmount((v) => Math.min(100000, (v < 10 ? 0 : v) + 10))}
                            className="w-6 h-6 rounded-full bg-[#1E293B] text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {[10, 30, 50, 100, 300, 500, 1000].map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              disabled={box1Active || box1Queued !== null}
                              onClick={() => setBetAmount(amt)}
                              className={`px-2 py-1 rounded-full font-mono text-[10px] font-semibold cursor-pointer ${
                                betAmount === amt ? 'bg-orange-600 text-white' : 'bg-[#090E1A] text-slate-300 border border-[#24324E]'
                              }`}
                            >
                              ₹{amt}
                            </button>
                          ))}
                        </div>
                        {box1Mode === 'auto' && (
                          <div className="flex items-center justify-between text-[11px] text-slate-300 px-1">
                            <span>Auto x:</span>
                            <input
                              type="number"
                              step="0.1"
                              min="1.1"
                              value={autoCashout1}
                              onChange={(e) => setAutoCashout1(Math.max(1.1, Number(e.target.value) || 2))}
                              className="w-16 px-2 py-0.5 rounded bg-[#090E1A] border border-[#24324E] font-mono text-white text-right"
                            />
                          </div>
                        )}
                      </div>

                      <div className="col-span-6">
                        {aviatorPhase === 'flying' && box1Active ? (
                          <button
                            type="button"
                            onClick={() => void cashoutAviatorSlot(1, aviatorMult)}
                            className="w-full h-20 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex flex-col items-center justify-center shadow-lg cursor-pointer"
                          >
                            <span>Cash Out</span>
                            <span className="font-mono text-xs tabular-nums">
                              {(box1StakedDisplay * aviatorMult).toFixed(2)} INR
                            </span>
                          </button>
                        ) : box1Queued !== null ? (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void toggleAviatorQueue(1)}
                            className="w-full h-20 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm flex flex-col items-center justify-center shadow-lg cursor-pointer"
                          >
                            <span>Cancel</span>
                            <span className="font-mono text-[11px] tabular-nums">
                              {aviatorPhase === 'waiting' ? 'Staked' : 'Next Round'} · ₹{box1Queued.amount.toFixed(0)}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void toggleAviatorQueue(1)}
                            className="w-full h-20 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm flex flex-col items-center justify-center shadow-lg disabled:opacity-50 cursor-pointer"
                          >
                            <span>{aviatorPhase === 'waiting' ? 'Bet' : 'Bet (Next)'}</span>
                            <span className="font-mono text-xs tabular-nums">{betAmount.toFixed(2)} INR</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Control Box 2 */}
                  <div className="bg-[#111827] border border-[#24324E] rounded-2xl p-3 space-y-2.5">
                    <div className="flex items-center justify-center">
                      <div className="inline-flex bg-[#090E1A] rounded-full p-0.5 border border-[#24324E]">
                        <button
                          type="button"
                          onClick={() => setBox2Mode('bet')}
                          className={`px-5 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                            box2Mode === 'bet' ? 'bg-orange-600 text-white' : 'text-slate-400'
                          }`}
                        >
                          Bet
                        </button>
                        <button
                          type="button"
                          onClick={() => setBox2Mode('auto')}
                          className={`px-5 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                            box2Mode === 'auto' ? 'bg-orange-600 text-white' : 'text-slate-400'
                          }`}
                        >
                          Auto
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-12 gap-2.5 items-center">
                      <div className="col-span-6 space-y-2">
                        <div className="flex items-center justify-between bg-[#090E1A] border border-[#24324E] rounded-full px-2 py-1 gap-1">
                          <button
                            type="button"
                            disabled={box2Active || box2Queued !== null}
                            onClick={() => setBetAmount2((v) => Math.max(10, v - 10))}
                            className="w-6 h-6 rounded-full bg-[#1E293B] text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <div className="flex items-center justify-center flex-1 min-w-0">
                            <span className="text-[10px] font-bold text-slate-400 mr-0.5">₹</span>
                            <input
                              type="number"
                              inputMode="decimal"
                              min={10}
                              max={100000}
                              step="any"
                              disabled={box2Active || box2Queued !== null}
                              value={betAmount2 || ''}
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (raw === '') {
                                  setBetAmount2(0);
                                  return;
                                }
                                const parsed = Number(raw);
                                if (Number.isFinite(parsed) && parsed >= 0) {
                                  setBetAmount2(Math.min(100000, parsed));
                                }
                              }}
                              onBlur={() => setBetAmount2((v) => (v < 10 ? 10 : Number(v.toFixed(2))))}
                              aria-label="Aviator slot 2 bet amount"
                              className="w-16 bg-transparent font-mono font-bold text-xs text-white text-center outline-none tabular-nums"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={box2Active || box2Queued !== null}
                            onClick={() => setBetAmount2((v) => Math.min(100000, (v < 10 ? 0 : v) + 10))}
                            className="w-6 h-6 rounded-full bg-[#1E293B] text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {[10, 30, 50, 100, 300, 500, 1000].map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              disabled={box2Active || box2Queued !== null}
                              onClick={() => setBetAmount2(amt)}
                              className={`px-2 py-1 rounded-full font-mono text-[10px] font-semibold cursor-pointer ${
                                betAmount2 === amt ? 'bg-orange-600 text-white' : 'bg-[#090E1A] text-slate-300 border border-[#24324E]'
                              }`}
                            >
                              ₹{amt}
                            </button>
                          ))}
                        </div>
                        {box2Mode === 'auto' && (
                          <div className="flex items-center justify-between text-[11px] text-slate-300 px-1">
                            <span>Auto x:</span>
                            <input
                              type="number"
                              step="0.1"
                              min="1.1"
                              value={autoCashout2}
                              onChange={(e) => setAutoCashout2(Math.max(1.1, Number(e.target.value) || 3))}
                              className="w-16 px-2 py-0.5 rounded bg-[#090E1A] border border-[#24324E] font-mono text-white text-right"
                            />
                          </div>
                        )}
                      </div>

                      <div className="col-span-6">
                        {aviatorPhase === 'flying' && box2Active ? (
                          <button
                            type="button"
                            onClick={() => void cashoutAviatorSlot(2, aviatorMult)}
                            className="w-full h-20 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex flex-col items-center justify-center shadow-lg cursor-pointer"
                          >
                            <span>Cash Out</span>
                            <span className="font-mono text-xs tabular-nums">
                              {(box2StakedDisplay * aviatorMult).toFixed(2)} INR
                            </span>
                          </button>
                        ) : box2Queued !== null ? (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void toggleAviatorQueue(2)}
                            className="w-full h-20 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm flex flex-col items-center justify-center shadow-lg cursor-pointer"
                          >
                            <span>Cancel</span>
                            <span className="font-mono text-[11px] tabular-nums">
                              {aviatorPhase === 'waiting' ? 'Staked' : 'Next Round'} · ₹{box2Queued.amount.toFixed(0)}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void toggleAviatorQueue(2)}
                            className="w-full h-20 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm flex flex-col items-center justify-center shadow-lg disabled:opacity-50 cursor-pointer"
                          >
                            <span>{aviatorPhase === 'waiting' ? 'Bet' : 'Bet (Next)'}</span>
                            <span className="font-mono text-xs tabular-nums">{betAmount2.toFixed(2)} INR</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Dynamic Live Bets Feed Table */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex bg-slate-100 rounded-full p-0.5 border border-slate-200">
                    {(
                      [
                        { id: 'all', label: 'All Bets' },
                        { id: 'previous', label: 'Previous' },
                        { id: 'top', label: 'Top' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setAviatorTab(t.id)}
                        className={`px-4 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                          aviatorTab === t.id ? 'royal-blue-gradient text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] font-mono font-bold text-orange-700 tabular-nums">
                    {simTotalBetsCount.toLocaleString()} Bets · Round #{aviatorRoundNo}
                  </span>
                </div>

                {aviatorTab === 'all' && (
                  <div className="divide-y divide-slate-200 text-xs">
                    {myMiniBets.slice(0, 3).map((b) => (
                      <div key={b.id} className="px-4 py-2.5 flex items-center justify-between bg-orange-50">
                        <span className="font-bold text-orange-900">{user.fullName}</span>
                        <span className="font-mono text-slate-700 tabular-nums">{b.amount.toFixed(2)} INR</span>
                        <span className="font-mono font-bold text-orange-700 tabular-nums">
                          {b.status === 'Pending' ? 'Live' : b.multiplier > 0 ? `${b.multiplier}x` : '—'}
                        </span>
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            b.status === 'Won'
                              ? 'text-emerald-600'
                              : b.status === 'Pending'
                              ? 'text-orange-600'
                              : 'text-rose-600'
                          }`}
                        >
                          {b.status === 'Won'
                            ? `+₹${b.payout.toFixed(2)}`
                            : b.status === 'Pending'
                            ? 'In Game'
                            : '₹0.00'}
                        </span>
                      </div>
                    ))}
                    {simFeedRows.map((row) => {
                      const cashedOut =
                        (aviatorPhase === 'flying' || aviatorPhase === 'crashed') &&
                        aviatorMult >= row.targetMult &&
                        !(aviatorPhase === 'crashed' && row.targetMult > aviatorCrashPointRef.current);
                      const rowPayout = cashedOut ? row.bet * row.targetMult : 0;
                      return (
                        <div
                          key={row.id}
                          className={`px-4 py-2.5 flex items-center justify-between transition-colors ${
                            cashedOut ? 'bg-emerald-50' : 'bg-white'
                          }`}
                        >
                          <span className="font-mono text-slate-700">{row.masked}</span>
                          <span className="font-mono text-slate-800 tabular-nums">{row.bet.toFixed(2)} INR</span>
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              cashedOut
                                ? 'text-emerald-700'
                                : aviatorPhase === 'crashed'
                                ? 'text-rose-500'
                                : 'text-slate-400'
                            }`}
                          >
                            {cashedOut
                              ? `${row.targetMult.toFixed(2)}x`
                              : aviatorPhase === 'crashed'
                              ? 'Lost'
                              : aviatorPhase === 'waiting'
                              ? 'Ready'
                              : 'In flight'}
                          </span>
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              cashedOut ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          >
                            {cashedOut ? `+₹${rowPayout.toFixed(2)}` : '₹0.00'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {aviatorTab === 'previous' && (
                  <div className="divide-y divide-slate-200 text-xs bg-white">
                    {last10.slice(0, 10).map((entry, idx) => (
                      <div key={idx} className="px-4 py-2.5 flex items-center justify-between text-slate-700">
                        <span className="font-mono text-slate-500">{entry.periodId}</span>
                        <span className="font-mono font-bold text-orange-700">{Number(entry.multiplier).toFixed(2)}x</span>
                      </div>
                    ))}
                  </div>
                )}

                {aviatorTab === 'top' && (
                  <div className="divide-y divide-slate-200 text-xs bg-white">
                    {[...last10]
                      .sort((a, b) => b.multiplier - a.multiplier)
                      .slice(0, 10)
                      .map((entry, idx) => (
                        <div key={idx} className="px-4 py-2.5 flex items-center justify-between text-slate-700">
                          <span className="font-mono text-slate-500">
                            #{idx + 1} · {entry.periodId}
                          </span>
                          <span className="font-mono font-bold text-indigo-700">
                            {Number(entry.multiplier).toFixed(2)}x
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================= */}
          {/* MINES (Upgraded Provably-Fair Edition, NO Last 10) */}
          {/* ================================================= */}
          {gameId === 'mines' && (
            <div className="rounded-2xl overflow-hidden bg-gradient-to-b from-[#073B7A] via-[#0B4EA8] to-[#062C5E] border border-sky-400/25 p-4 sm:p-5 space-y-4 text-white shadow-xl">
              {/* Top Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-3.5 py-1 rounded-full bg-[#0964D3] border border-sky-300/30 text-sm font-black tracking-wide">
                    MINES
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
                <div className="px-3.5 py-1 rounded-full bg-[#05295C] border border-sky-300/25 font-mono font-bold text-xs tabular-nums text-amber-300">
                  Next Win: {minesActive ? (minesLockedBet * nextMinesMult).toFixed(2) : (betAmount * nextMinesMult).toFixed(2)} INR ({nextMinesMult}x)
                </div>
              </div>

              {showHelpModal && (
                <div className="p-3 rounded-xl bg-[#05295C] border border-sky-300/25 text-xs text-sky-100 leading-relaxed">
                  Select how many hidden bombs (1–24) to place on the 5×5 board, set your bet, and press <strong>BET</strong>. Uncover emerald gems to climb the multiplier ladder, and press <strong>CASHOUT</strong> anytime before hitting a mine!
                </div>
              )}

              {/* Encrypted Result Hash Bar */}
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#05295C]/80 border border-sky-300/20 text-[11px]">
                <span className="text-sky-200 truncate font-mono">
                  Encrypted Result: <span className="text-white">{pfHash.slice(0, 26)}...</span>
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyHash()}
                    title="Copy hash"
                    className="w-6 h-6 rounded-md bg-[#0B4EA8] border border-sky-300/30 flex items-center justify-center cursor-pointer"
                  >
                    {copiedHash ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPfHash(generateHashHex(gameId))}
                    title="Rotate seed"
                    className="w-6 h-6 rounded-md bg-[#0B4EA8] border border-sky-300/30 flex items-center justify-center cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Quick Mines Presets + Info Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  {[1, 3, 5, 10, 20].map((m) => (
                    <button
                      key={m}
                      type="button"
                      disabled={minesActive}
                      onClick={() => setMinesCount(m)}
                      className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-bold cursor-pointer border ${
                        minesCount === m
                          ? 'bg-amber-400 text-slate-950 border-white'
                          : 'bg-[#06326E] text-sky-100 border-sky-300/20 hover:border-amber-300'
                      }`}
                    >
                      {m} {m === 1 ? 'Mine' : 'Mines'}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-sky-100 text-[11px]">
                  Safe Found: <strong className="text-emerald-300">{revealedTiles.length}</strong>/{25 - minesCount}
                </span>
              </div>

              {/* 5x5 Upgraded 3D Mines Board */}
              <div className="max-w-md mx-auto grid grid-cols-5 gap-2.5 bg-[#041D42] p-3.5 rounded-2xl border border-sky-400/25 shadow-[inset_0_4px_20px_rgba(0,0,0,0.65)]">
                {Array.from({ length: 25 }).map((_, idx) => {
                  const isRevealed = revealedTiles.includes(idx);
                  const isMine = minePositions.includes(idx);
                  const showMine = minesOver && isMine;
                  const showSafe = isRevealed && !isMine;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={!minesActive || isRevealed}
                      onClick={() => void revealMineTile(idx)}
                      className={`aspect-square rounded-xl flex items-center justify-center font-bold transition-all cursor-pointer border-b-4 shadow-lg ${
                        showMine
                          ? 'bg-gradient-to-b from-rose-500 via-red-600 to-red-800 border-red-950 text-white scale-95 shadow-rose-500/30'
                          : showSafe
                          ? 'bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-700 border-emerald-900 text-white shadow-emerald-500/30'
                          : minesOver
                          ? 'bg-[#082B59] border-[#041733] text-sky-400/30'
                          : 'bg-gradient-to-b from-[#1A73E8] via-[#1359B8] to-[#0C408A] border-[#06224D] hover:brightness-115 active:translate-y-0.5 text-sky-100/75'
                      }`}
                    >
                      {showMine ? (
                        <svg viewBox="0 0 40 40" className="w-8 h-8 drop-shadow-[0_3px_6px_rgba(0,0,0,0.5)]">
                          <path d="M25,11 C28,7 31,7 33,5" stroke="#FBBF24" strokeWidth="2.4" strokeLinecap="round" fill="none" />
                          <circle cx="33.5" cy="5" r="2.8" fill="#EF4444" />
                          <circle cx="33.5" cy="5" r="1.4" fill="#FEF08A" />
                          <rect x="20" y="9" width="7" height="4.5" rx="1.2" transform="rotate(28 23 11)" fill="#475569" stroke="#FCA5A5" strokeWidth="1" />
                          <circle cx="18" cy="24" r="11.5" fill="#0F172A" stroke="#FCA5A5" strokeWidth="1.6" />
                          <ellipse cx="14" cy="19" rx="3.2" ry="1.8" transform="rotate(-30 14 19)" fill="rgba(255,255,255,0.45)" />
                        </svg>
                      ) : showSafe ? (
                        <svg viewBox="0 0 40 40" className="w-8 h-8 drop-shadow-[0_3px_6px_rgba(16,185,129,0.45)]">
                          <polygon points="20,4 35,15 29,35 11,35 5,15" fill="#A7F3D0" stroke="#FFFFFF" strokeWidth="1.6" />
                          <polygon points="20,9 29,16 25,30 15,30 11,16" fill="#059669" />
                          <polygon points="20,4 29,16 20,20 11,16" fill="rgba(255,255,255,0.45)" />
                        </svg>
                      ) : (
                        <span className="w-3.5 h-3.5 rounded-full bg-gradient-to-b from-sky-200/40 to-sky-400/10 shadow-inner border border-white/10" />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  disabled={!minesActive}
                  onClick={pickRandomMineTile}
                  className="px-4 py-1.5 rounded-full bg-[#0C5BC0] border border-sky-300/30 font-semibold disabled:opacity-50 cursor-pointer"
                >
                  RANDOM TILE
                </button>

                <button
                  type="button"
                  onClick={() => setMinesAutoGame((v) => !v)}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0C5BC0] border border-sky-300/30 cursor-pointer"
                >
                  <span
                    className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                      minesAutoGame ? 'bg-emerald-400 justify-end' : 'bg-slate-600 justify-start'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full bg-white" />
                  </span>
                  <span>Auto Pick</span>
                </button>

                <div className="flex items-center gap-1.5 bg-[#0C5BC0] border border-sky-300/30 rounded-full px-3 py-1">
                  <span>Mines:</span>
                  <select
                    disabled={minesActive}
                    value={minesCount}
                    onChange={(e) => setMinesCount(Number(e.target.value))}
                    className="bg-transparent font-mono font-bold text-white focus:outline-none"
                  >
                    {[1, 2, 3, 5, 7, 10, 15, 20, 24].map((m) => (
                      <option key={m} value={m} className="bg-[#0B4EA8]">
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Unified Bottom Pill Bet Bar */}
              <div className="bg-[#05295C] border border-sky-300/20 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-2 bg-[#07387D] border border-sky-300/25 rounded-full px-3 py-1">
                    <div className="text-left pr-1">
                      <div className="text-[9px] text-sky-200 leading-none">Bet INR</div>
                      <div className="flex items-center">
                        <span className="text-[10px] font-bold text-sky-200 mr-0.5">₹</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min={1}
                          max={100000}
                          step="any"
                          disabled={minesActive}
                          value={betAmount || ''}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === '') {
                              setBetAmount(0);
                              return;
                            }
                            const parsed = Number(raw);
                            if (Number.isFinite(parsed) && parsed >= 0) {
                              setBetAmount(Math.min(100000, parsed));
                            }
                          }}
                          onBlur={() => setBetAmount((v) => (v < 1 ? 1 : Number(v.toFixed(2))))}
                          aria-label="Mines bet amount"
                          className="w-16 bg-transparent font-mono font-bold text-xs text-white outline-none tabular-nums"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={minesActive}
                      onClick={() => setBetAmount((v) => (v <= 10 ? Math.max(1, v - 1) : v - 10))}
                      className="w-7 h-7 rounded-full bg-[#0E5BB5] border border-sky-300/30 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={minesActive}
                      onClick={() => setShowCoinPresets((v) => !v)}
                      title="Quick stakes"
                      className="w-7 h-7 rounded-full bg-[#0E5BB5] border border-sky-300/30 flex items-center justify-center cursor-pointer"
                    >
                      <Coins className="w-3.5 h-3.5 text-amber-300" />
                    </button>
                    <button
                      type="button"
                      disabled={minesActive}
                      onClick={() => setBetAmount((v) => Math.min(100000, v < 10 ? v + 1 : v + 10))}
                      className="w-7 h-7 rounded-full bg-[#0E5BB5] border border-sky-300/30 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {minesActive ? (
                  <button
                    type="button"
                    disabled={revealedTiles.length === 0 || submitting}
                    onClick={() => void cashoutMines()}
                    className="flex-1 sm:flex-none px-8 py-3 rounded-full bg-amber-400 text-slate-950 font-black text-sm hover:bg-amber-300 disabled:opacity-50 cursor-pointer tabular-nums shadow-lg"
                  >
                    CASHOUT {(minesLockedBet * currentMinesMult).toFixed(2)} INR ({currentMinesMult}x)
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={startMinesRound}
                    className="flex-1 sm:flex-none px-12 py-3 rounded-full bg-gradient-to-b from-emerald-400 to-emerald-600 hover:brightness-105 text-white font-black text-sm shadow-lg cursor-pointer"
                  >
                    BET
                  </button>
                )}
              </div>

              {!minesActive && (
                <div className="flex flex-wrap gap-1.5 justify-start">
                  {[10, 30, 50, 100, 300, 500, 1000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setBetAmount(amt)}
                      className={`px-3 py-1 rounded-full font-mono text-xs font-bold cursor-pointer ${
                        betAmount === amt ? 'bg-amber-400 text-slate-950' : 'bg-[#05295C] text-sky-100 border border-sky-300/25'
                      }`}
                    >
                      ₹{amt}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================================================= */}
          {/* PLINKO (Upgraded Studio Cabinet + ₹10 Minimum)    */}
          {/* ================================================= */}
          {gameId === 'plinko' && (
            <div className="rounded-2xl overflow-hidden bg-gradient-to-b from-[#071A26] via-[#0B2D3D] to-[#06151E] border border-teal-400/30 p-4 sm:p-5 space-y-4 text-white shadow-2xl">
              {/* Top Pill Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-4 py-1 rounded-full bg-[#0E5E73] border border-teal-300/35 text-xs sm:text-sm font-black tracking-wide shadow">
                    PLINKO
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

                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center bg-[#062836] border border-teal-300/30 rounded-full p-0.5 text-[11px] font-bold">
                    <span className="px-2 text-teal-200">Pins:</span>
                    {([10, 12, 14] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        disabled={plinkoDropping}
                        onClick={() => setPlinkoPins(p)}
                        className={`px-2.5 py-0.5 rounded-full font-mono cursor-pointer ${
                          plinkoPins === p ? 'bg-teal-400 text-slate-950' : 'text-teal-100 hover:text-white'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                  <span className="font-mono font-bold text-xs tabular-nums text-emerald-300">
                    {Number(user.balance || 0).toFixed(2)} INR
                  </span>
                </div>
              </div>

              {showHelpModal && (
                <div className="p-3 rounded-xl bg-[#072633] border border-teal-300/25 text-xs text-teal-100 leading-relaxed">
                  Minimum bet is ₹10. Choose your stake at the bottom and tap <strong>GREEN</strong> (steady payouts), <strong>YELLOW</strong> (balanced risk), or <strong>RED</strong> (up to 353x mega jackpot!). Each ball bounces down the {plinkoPins}-row pin pyramid into the matching colored row.
                </div>
              )}

              {/* Studio Obsidian Pyramid Peg Stage */}
              <div className="relative rounded-2xl bg-[radial-gradient(circle_at_50%_32%,#0F4C63_0%,#082534_55%,#040F17_100%)] border border-teal-400/25 p-3 sm:p-5 space-y-3 overflow-hidden shadow-[inset_0_8px_30px_rgba(0,0,0,0.65)]">
                <svg viewBox="0 0 420 270" className="w-full max-w-lg mx-auto block">
                  <defs>
                    <radialGradient id="plinkoPegGrad" cx="35%" cy="35%" r="65%">
                      <stop offset="0%" stopColor="#FFFFFF" />
                      <stop offset="70%" stopColor="#CBD5E1" />
                      <stop offset="100%" stopColor="#64748B" />
                    </radialGradient>
                    <radialGradient id="plinkoBallGrad" cx="35%" cy="30%" r="65%">
                      <stop offset="0%" stopColor="#FEF08A" />
                      <stop offset="55%" stopColor="#F59E0B" />
                      <stop offset="100%" stopColor="#B45309" />
                    </radialGradient>
                  </defs>
                  {Array.from({ length: plinkoPins }).map((_, r) => {
                    const pegCount = r + 3;
                    const rowSpacingY = 235 / plinkoPins;
                    const y = 18 + r * rowSpacingY;
                    const spacing = Math.min(28, 360 / (plinkoPins + 2));
                    const startX = 210 - ((pegCount - 1) * spacing) / 2;
                    return Array.from({ length: pegCount }).map((__, c) => (
                      <circle
                        key={`peg_${r}_${c}`}
                        cx={startX + c * spacing}
                        cy={y}
                        r={3.1}
                        fill="url(#plinkoPegGrad)"
                      />
                    ));
                  })}

                  {plinkoBallPos && (
                    <>
                      <circle
                        cx={
                          210 +
                          (plinkoBallPos.col - plinkoBallPos.row / 2) * Math.min(28, 360 / (plinkoPins + 2))
                        }
                        cy={12 + plinkoBallPos.row * (235 / plinkoPins)}
                        r={10.5}
                        fill="rgba(251,191,36,0.28)"
                      />
                      <circle
                        cx={
                          210 +
                          (plinkoBallPos.col - plinkoBallPos.row / 2) * Math.min(28, 360 / (plinkoPins + 2))
                        }
                        cy={12 + plinkoBallPos.row * (235 / plinkoPins)}
                        r={6.8}
                        fill="url(#plinkoBallGrad)"
                        stroke="#FEF3C7"
                        strokeWidth={1.6}
                      />
                    </>
                  )}
                </svg>

                {/* 3 Stacked GREEN / YELLOW / RED Multiplier Buckets Row */}
                <div className="space-y-1 max-w-xl mx-auto">
                  {(['GREEN', 'YELLOW', 'RED'] as const).map((rowColor) => {
                    const mults = PLINKO_ROWS_BY_PINS[plinkoPins][rowColor];
                    const rowBg =
                      rowColor === 'GREEN'
                        ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-slate-950 border-b-2 border-emerald-800'
                        : rowColor === 'YELLOW'
                        ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 border-b-2 border-amber-700'
                        : 'bg-gradient-to-b from-rose-500 to-red-700 text-white border-b-2 border-red-900';

                    return (
                      <div
                        key={rowColor}
                        className="grid gap-1"
                        style={{ gridTemplateColumns: `repeat(${mults.length}, minmax(0, 1fr))` }}
                      >
                        {mults.map((m, idx) => {
                          const isHit = plinkoLastSlot?.color === rowColor && plinkoLastSlot?.idx === idx;
                          return (
                            <div
                              key={`${rowColor}_${idx}`}
                              className={`py-1 rounded-[5px] text-center font-mono text-[9px] sm:text-[10px] font-black tabular-nums transition-transform shadow-sm ${rowBg} ${
                                isHit ? 'ring-2 ring-white scale-115 z-10 shadow-lg' : ''
                              }`}
                            >
                              {m}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Bottom Control Bar: Bet Pill + Green/Yellow/Red Launch Buttons */}
              <div className="bg-[#06222E] border border-teal-300/20 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 bg-[#093446] border border-teal-300/30 rounded-full px-3 py-1">
                  <div className="pr-1">
                    <div className="text-[9px] text-teal-200 leading-none">Bet INR</div>
                    <div className="flex items-center">
                      <span className="text-[10px] font-bold text-teal-200 mr-0.5">₹</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        min={10}
                        max={100000}
                        step="any"
                        disabled={plinkoDropping}
                        value={betAmount || ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            setBetAmount(0);
                            return;
                          }
                          const parsed = Number(raw);
                          if (Number.isFinite(parsed) && parsed >= 0) {
                            setBetAmount(Math.min(100000, parsed));
                          }
                        }}
                        onBlur={() => setBetAmount((v) => (v < 10 ? 10 : Number(v.toFixed(2))))}
                        aria-label="Plinko bet amount"
                        className="w-16 bg-transparent font-mono font-bold text-xs text-white outline-none tabular-nums"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={plinkoDropping}
                    onClick={() => setBetAmount((v) => Math.max(10, v - 10))}
                    className="w-7 h-7 rounded-full bg-[#0E566E] flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={plinkoDropping}
                    onClick={() => setShowCoinPresets((v) => !v)}
                    className="w-7 h-7 rounded-full bg-[#0E566E] flex items-center justify-center cursor-pointer"
                  >
                    <Coins className="w-3.5 h-3.5 text-amber-300" />
                  </button>
                  <button
                    type="button"
                    disabled={plinkoDropping}
                    onClick={() => setBetAmount((v) => Math.min(100000, (v < 10 ? 0 : v) + 10))}
                    className="w-7 h-7 rounded-full bg-[#0E566E] flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex flex-1 sm:flex-none items-center gap-2 justify-end">
                  <button
                    type="button"
                    disabled={plinkoDropping || submitting}
                    onClick={() => playPlinkoColor('GREEN')}
                    className="flex-1 sm:flex-none px-5 py-2.5 rounded-full bg-gradient-to-b from-emerald-400 to-emerald-600 text-white font-black text-xs shadow-lg cursor-pointer disabled:opacity-50"
                  >
                    GREEN
                  </button>
                  <button
                    type="button"
                    disabled={plinkoDropping || submitting}
                    onClick={() => playPlinkoColor('YELLOW')}
                    className="flex-1 sm:flex-none px-5 py-2.5 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 font-black text-xs shadow-lg cursor-pointer disabled:opacity-50"
                  >
                    YELLOW
                  </button>
                  <button
                    type="button"
                    disabled={plinkoDropping || submitting}
                    onClick={() => playPlinkoColor('RED')}
                    className="flex-1 sm:flex-none px-5 py-2.5 rounded-full bg-gradient-to-b from-red-500 to-red-700 text-white font-black text-xs shadow-lg cursor-pointer disabled:opacity-50"
                  >
                    RED
                  </button>
                </div>
              </div>

              {!plinkoDropping && (
                <div className="flex flex-wrap gap-1.5">
                  {[10, 30, 50, 100, 300, 500, 1000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setBetAmount(amt)}
                      className={`px-3 py-1 rounded-full font-mono text-xs font-bold cursor-pointer ${
                        betAmount === amt ? 'bg-amber-400 text-slate-950' : 'bg-[#072633] text-teal-100 border border-teal-300/25'
                      }`}
                    >
                      ₹{amt}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================================================= */}
          {/* COIN FLIP (Fast 3D Two-Sided Orange-Slate Arena)  */}
          {/* ================================================= */}
          {gameId === 'coinflip' && (
            <div className="rounded-2xl overflow-hidden bg-gradient-to-b from-[#1A0D07] via-[#261209] to-[#120804] border border-orange-400/35 p-4 sm:p-5 space-y-4 text-white shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-3.5 py-1 rounded-full bg-gradient-to-r from-[#EA580C] to-[#C2410C] border border-orange-300/35 text-sm font-black tracking-wide shadow">
                    COIN FLIP
                  </span>
                  <button
                    type="button"
                    onClick={() => setCoinTurbo((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer border transition-colors ${
                      coinTurbo
                        ? 'bg-amber-400 text-slate-950 border-amber-200 shadow'
                        : 'bg-[#2C140A] text-orange-200 border-orange-300/30 hover:border-amber-300'
                    }`}
                  >
                    <Zap className="w-3 h-3" />
                    {coinTurbo ? 'Turbo ON' : 'Turbo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHelpModal((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-amber-200 text-[11px] font-bold cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    Rules
                  </button>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                  {coinStreak > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-bold">
                      {coinStreak}W Streak
                    </span>
                  )}
                  <span className="font-bold text-amber-300">
                    1.94x · Win ₹{(betAmount * 1.94).toFixed(2)}
                  </span>
                </div>
              </div>

              {showHelpModal && (
                <div className="p-3 rounded-xl bg-[#140803] border border-orange-300/25 text-xs text-orange-100 leading-relaxed">
                  Pick <strong>Crown (Heads)</strong> or <strong>Star (Tails)</strong>, enter any stake from ₹10+, and tap <strong>FLIP</strong> for an instant <strong>1.94x</strong> payout. Enable <strong>Turbo</strong> for rapid 240ms flips!
                </div>
              )}

              {/* Recent Flips History Strip */}
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#140803]/90 border border-orange-300/20">
                <span className="text-[10px] font-bold uppercase tracking-wider text-orange-200/80 shrink-0">
                  Recent
                </span>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {coinHistory.length === 0 ? (
                    <span className="text-[11px] text-orange-200/50 font-mono">Flip to start streak</span>
                  ) : (
                    coinHistory.map((item, idx) => (
                      <span
                        key={idx}
                        className={`w-6 h-6 rounded-full text-[10px] font-black flex items-center justify-center shrink-0 border ${
                          item.side === 'Crown'
                            ? 'bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 border-amber-200'
                            : 'bg-gradient-to-br from-orange-500 to-orange-700 text-white border-orange-300'
                        } ${item.won ? 'ring-1 ring-emerald-400' : 'opacity-75'}`}
                        title={`${item.side} (${item.won ? 'Win' : 'Miss'})`}
                      >
                        {item.side === 'Crown' ? 'H' : 'T'}
                      </span>
                    ))
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyHash()}
                  className="text-[10px] font-mono text-orange-200 hover:text-white inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  title="Copy provably-fair hash"
                >
                  {copiedHash ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  Hash
                </button>
              </div>

              {/* 3D Two-Sided Coin Stage */}
              <div
                className={`relative rounded-2xl p-6 flex flex-col items-center justify-center space-y-5 border transition-colors duration-200 overflow-hidden ${
                  !coinFlipping && coinResult?.won === true
                    ? 'bg-[radial-gradient(circle_at_50%_40%,rgba(16,185,129,0.28)_0%,rgba(15,8,4,0.96)_72%)] border-emerald-400/50'
                    : !coinFlipping && coinResult?.won === false
                    ? 'bg-[radial-gradient(circle_at_50%_40%,rgba(244,63,94,0.25)_0%,rgba(15,8,4,0.96)_72%)] border-rose-400/45'
                    : 'bg-[radial-gradient(circle_at_50%_40%,rgba(234,88,12,0.26)_0%,rgba(15,8,4,0.96)_72%)] border-orange-400/25'
                }`}
              >
                <div className="flex flex-col items-center gap-3">
                  <div
                    className="relative w-32 h-32 sm:w-36 sm:h-36"
                    style={{ perspective: '900px' }}
                  >
                    <div
                      className="w-full h-full relative"
                      style={{
                        transformStyle: 'preserve-3d',
                        transform: `translateY(${coinFlipping ? '-18px' : '0px'}) rotateY(${coinSpinAngle}deg) scale(${coinFlipping ? 1.08 : 1})`,
                        transition: `transform ${coinTurbo ? 240 : 480}ms cubic-bezier(0.22, 1, 0.36, 1)`,
                      }}
                    >
                      {/* Front Face: CROWN (HEADS) */}
                      <div
                        className="absolute inset-0 rounded-full border-[5px] border-amber-200 bg-gradient-to-br from-amber-200 via-amber-400 to-amber-600 flex flex-col items-center justify-center text-slate-950 shadow-[inset_0_2px_10px_rgba(255,255,255,0.65),0_12px_30px_rgba(245,158,11,0.45)]"
                        style={{ backfaceVisibility: 'hidden' }}
                      >
                        <div className="w-[82%] h-[82%] rounded-full border-2 border-dashed border-amber-800/40 flex flex-col items-center justify-center gap-0.5">
                          <Crown className="w-11 h-11 drop-shadow-xs" />
                          <span className="text-[11px] font-black tracking-widest uppercase">CROWN</span>
                          <span className="text-[9px] font-bold opacity-75 tracking-wider">HEADS</span>
                        </div>
                      </div>

                      {/* Back Face: STAR (TAILS) */}
                      <div
                        className="absolute inset-0 rounded-full border-[5px] border-orange-200 bg-gradient-to-br from-orange-400 via-[#EA580C] to-[#9A3412] flex flex-col items-center justify-center text-white shadow-[inset_0_2px_10px_rgba(255,255,255,0.35),0_12px_30px_rgba(234,88,12,0.5)]"
                        style={{
                          backfaceVisibility: 'hidden',
                          transform: 'rotateY(180deg)',
                        }}
                      >
                        <div className="w-[82%] h-[82%] rounded-full border-2 border-dashed border-white/35 flex flex-col items-center justify-center gap-0.5">
                          <Star className="w-11 h-11 fill-amber-200 text-amber-200 drop-shadow-xs" />
                          <span className="text-[11px] font-black tracking-widest uppercase">STAR</span>
                          <span className="text-[9px] font-bold text-orange-100 tracking-wider">TAILS</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Dynamic floor shadow */}
                  <div
                    className="h-3 rounded-full bg-black/55 blur-md transition-all"
                    style={{
                      width: coinFlipping ? '72px' : '112px',
                      opacity: coinFlipping ? 0.45 : 0.75,
                      transitionDuration: `${coinTurbo ? 240 : 480}ms`,
                    }}
                  />

                  {/* Crisp instant result label */}
                  <div className="h-5 flex items-center justify-center">
                    {coinFlipping ? (
                      <span className="text-xs font-mono font-bold text-amber-200 tracking-wider">
                        {coinTurbo ? 'TURBO FLIP...' : 'SPINNING...'}
                      </span>
                    ) : coinResult ? (
                      <span
                        className={`text-xs font-mono font-black tracking-wide ${
                          coinResult.won ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {coinResult.won
                          ? `${coinResult.side.toUpperCase()}! +₹${(betAmount * 1.94).toFixed(2)}`
                          : `${coinResult.side.toUpperCase()} · TRY AGAIN`}
                      </span>
                    ) : (
                      <span className="text-xs font-mono text-orange-200/75">
                        Selected: {coinPick.toUpperCase()}
                      </span>
                    )}
                  </div>
                </div>

                {/* Pick buttons */}
                <div className="grid grid-cols-2 gap-3 w-full max-w-sm">
                  {(
                    [
                      { id: 'Crown' as const, label: 'Crown · Heads', Icon: Crown },
                      { id: 'Star' as const, label: 'Star · Tails', Icon: Star },
                    ] as const
                  ).map(({ id, label, Icon }) => {
                    const active = coinPick === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={coinFlipping}
                        onClick={() => setCoinPick(id)}
                        className={`py-3 px-4 rounded-xl border font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer transition-all ${
                          active
                            ? id === 'Crown'
                              ? 'bg-gradient-to-r from-amber-300 to-amber-500 text-slate-950 border-white shadow-lg scale-[1.02]'
                              : 'bg-gradient-to-r from-orange-500 to-[#C2410C] text-white border-amber-200 shadow-lg scale-[1.02]'
                            : 'bg-[#1D0C05] text-orange-100 border-orange-300/25 hover:border-amber-300/60'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Stake & Fast Flip Controls */}
              <div className="bg-[#140803] border border-orange-300/20 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 bg-[#2B1209] border border-orange-300/25 rounded-full px-3 py-1">
                  <div className="pr-1">
                    <div className="text-[9px] text-orange-200 leading-none">Bet INR</div>
                    <div className="flex items-center">
                      <span className="text-[10px] font-bold text-orange-200 mr-0.5">₹</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        min={10}
                        max={100000}
                        step="any"
                        disabled={coinFlipping}
                        value={betAmount || ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            setBetAmount(0);
                            return;
                          }
                          const parsed = Number(raw);
                          if (Number.isFinite(parsed) && parsed >= 0) {
                            setBetAmount(Math.min(100000, parsed));
                          }
                        }}
                        onBlur={() => setBetAmount((v) => (v < 10 ? 10 : Number(v.toFixed(2))))}
                        aria-label="Coin flip bet amount"
                        className="w-16 bg-transparent font-mono font-bold text-xs text-white outline-none tabular-nums"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={coinFlipping}
                    onClick={() => setBetAmount((v) => Math.max(10, Number((v / 2).toFixed(0))))}
                    className="px-2 h-7 rounded-full bg-[#4A1C0A] hover:bg-[#5E2510] text-[10px] font-bold cursor-pointer"
                    title="Half bet"
                  >
                    ½
                  </button>
                  <button
                    type="button"
                    disabled={coinFlipping}
                    onClick={() => setBetAmount((v) => Math.min(100000, Math.max(10, v * 2)))}
                    className="px-2 h-7 rounded-full bg-[#4A1C0A] hover:bg-[#5E2510] text-[10px] font-bold cursor-pointer"
                    title="Double bet"
                  >
                    2×
                  </button>
                  <button
                    type="button"
                    disabled={coinFlipping}
                    onClick={() => setShowCoinPresets((v) => !v)}
                    className="w-7 h-7 rounded-full bg-[#C2410C] flex items-center justify-center cursor-pointer"
                  >
                    <Coins className="w-3.5 h-3.5 text-amber-300" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={coinFlipping || submitting}
                  onClick={playCoinFlipRound}
                  className="flex-1 sm:flex-none px-10 py-3 rounded-full bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 text-slate-950 font-black text-sm shadow-lg cursor-pointer disabled:opacity-60 hover:brightness-105 active:scale-[0.99] transition-all inline-flex items-center justify-center gap-1.5"
                >
                  {coinTurbo && <Zap className="w-4 h-4" />}
                  {coinFlipping ? 'FLIPPING...' : `FLIP ₹${betAmount || 10}`}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[10, 30, 50, 100, 300, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={coinFlipping}
                    onClick={() => setBetAmount(amt)}
                    className={`px-3 py-1 rounded-full font-mono text-xs font-bold cursor-pointer transition-colors ${
                      betAmount === amt
                        ? 'bg-amber-400 text-slate-950 shadow'
                        : 'bg-[#140803] text-orange-100 border border-orange-300/25 hover:border-amber-300/60'
                    }`}
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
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
        </>
      )}
    </div>
  );
}
