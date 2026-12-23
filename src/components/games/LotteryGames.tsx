import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Minus,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import { GameBetRecord, UserProfile } from '../../types';
import {
  compute24HourPeriod,
  IntervalMinutes,
  PredictionGameId,
} from '../../utils/periodEngine';

interface LotteryGamesProps {
  gameId: PredictionGameId;
  user: UserProfile;
  phoneToken: string | null;
  gameBets: GameBetRecord[];
  onBack: () => void;
  onUserUpdated: (partial: Partial<UserProfile>) => void;
  onGameBetsUpdated: (bets: GameBetRecord[]) => void;
  onSyncAccount: () => Promise<void>;
  onNavigateWallet: (tab: 'deposit' | 'withdraw') => void;
  onNavigateNotifications?: () => void;
}

interface WingoHistoryItem {
  periodId: string;
  endTime24h: string;
  number: number;
  color: string;
  primaryColor: 'Green' | 'Red';
  hasViolet: boolean;
  size: 'Big' | 'Small';
  blockHeight: number;
  hashValue: string;
  hashBalls: string[];
}

interface K3HistoryItem {
  periodId: string;
  endTime24h: string;
  dice: [number, number, number];
  sum: number;
  size: 'Big' | 'Small';
  parity: 'Even' | 'Odd';
}

interface FiveDHistoryItem {
  periodId: string;
  endTime24h: string;
  digits: [number, number, number, number, number];
  sum: number;
  size: 'Big' | 'Small';
  parity: 'Even' | 'Odd';
}

const K3_TOTAL_ODDS: { num: number; odds: string; green: boolean }[] = [
  { num: 3, odds: '207.36X', green: false },
  { num: 4, odds: '69.12X', green: true },
  { num: 5, odds: '34.56X', green: false },
  { num: 6, odds: '20.74X', green: true },
  { num: 7, odds: '13.83X', green: false },
  { num: 8, odds: '9.88X', green: true },
  { num: 9, odds: '8.3X', green: false },
  { num: 10, odds: '7.68X', green: true },
  { num: 11, odds: '7.68X', green: false },
  { num: 12, odds: '8.3X', green: true },
  { num: 13, odds: '9.88X', green: false },
  { num: 14, odds: '13.83X', green: true },
  { num: 15, odds: '20.74X', green: false },
  { num: 16, odds: '34.56X', green: true },
  { num: 17, odds: '69.12X', green: false },
  { num: 18, odds: '207.36X', green: true },
];

function getWingoBallGradient(num: number): string {
  if (num === 0) return 'from-rose-400 via-red-600 to-violet-700 ring-violet-300/60';
  if (num === 5) return 'from-emerald-300 via-emerald-600 to-violet-700 ring-violet-300/60';
  if (num % 2 === 1) return 'from-emerald-300 via-emerald-500 to-emerald-700 ring-emerald-200/60';
  return 'from-rose-300 via-red-500 to-red-700 ring-rose-200/60';
}

function getWingoNumAccentColor(num: number): string {
  if (num === 0) return 'text-red-600';
  if (num === 5) return 'text-emerald-600';
  return num % 2 === 1 ? 'text-emerald-600' : 'text-red-600';
}

function WingoBall({
  num,
  size = 'md',
}: {
  num: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const outer =
    size === 'xs'
      ? 'w-7 h-7'
      : size === 'sm'
      ? 'w-8 h-8'
      : size === 'lg'
      ? 'w-14 h-14'
      : 'w-12 h-12 sm:w-14 sm:h-14';
  const inner =
    size === 'xs'
      ? 'w-4 h-4 text-[11px]'
      : size === 'sm'
      ? 'w-5 h-5 text-xs'
      : size === 'lg'
      ? 'w-9 h-9 text-xl'
      : 'w-8 h-8 sm:w-9 sm:h-9 text-lg sm:text-xl';

  return (
    <span
      className={`relative ${outer} rounded-full bg-gradient-to-br ${getWingoBallGradient(
        num
      )} inline-flex items-center justify-center ring-2 shadow-md select-none shrink-0`}
    >
      <span className="pointer-events-none absolute top-1 left-1.5 w-1/3 h-1/4 rounded-full bg-white/40 blur-[1px]" />
      <span
        className={`${inner} rounded-full bg-white/95 font-mono font-black ${getWingoNumAccentColor(
          num
        )} flex items-center justify-center shadow-inner leading-none`}
      >
        {num}
      </span>
    </span>
  );
}

function getWingoChartCircleBg(num: number): string {
  if (num === 0) return 'bg-gradient-to-br from-red-500 to-violet-600 text-white border-violet-300';
  if (num === 5) return 'bg-gradient-to-br from-emerald-500 to-violet-600 text-white border-violet-300';
  if (num % 2 === 1) return 'bg-emerald-500 text-white border-emerald-300';
  return 'bg-red-500 text-white border-red-300';
}

function DiceFace({ value }: { value: number }) {
  const dots: Record<number, number[]> = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  const active = dots[value] || [4];
  return (
    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-gradient-to-br from-red-500 to-red-700 border border-red-300/40 p-2 grid grid-cols-3 grid-rows-3 gap-1 shadow-md">
      {Array.from({ length: 9 }).map((_, idx) => (
        <div key={idx} className="flex items-center justify-center">
          {active.includes(idx) && <span className="w-2.5 h-2.5 rounded-full bg-white" />}
        </div>
      ))}
    </div>
  );
}

function MiniDiceIcon({ value }: { value: number }) {
  const dots: Record<number, number[]> = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  const active = dots[value] || [4];
  return (
    <div className="w-6 h-6 rounded bg-red-600 border border-red-400/50 p-0.5 grid grid-cols-3 grid-rows-3 gap-0.5">
      {Array.from({ length: 9 }).map((_, idx) => (
        <div key={idx} className="flex items-center justify-center">
          {active.includes(idx) && <span className="w-1 h-1 rounded-full bg-amber-200" />}
        </div>
      ))}
    </div>
  );
}

function formatSelectionLabel(sel: string): string {
  if (!sel) return 'None';
  if (sel.startsWith('Color:')) return sel.replace('Color:', '');
  if (sel.startsWith('Size:')) return sel.replace('Size:', '');
  if (sel.startsWith('Num:')) return `Number ${sel.replace('Num:', '')}`;
  if (sel.startsWith('Sum:')) return `Sum ${sel.replace('Sum:', '')}`;
  if (sel.startsWith('Parity:')) return sel.replace('Parity:', '');
  if (sel.startsWith('Mode:')) return sel.replace('Mode:', '');
  return sel;
}

function getSelectionBadgeColor(sel: string): string {
  if (sel === 'Color:Green' || sel === 'Parity:Even') return 'bg-emerald-600 text-white';
  if (sel === 'Color:Violet') return 'bg-violet-600 text-white';
  if (sel === 'Color:Red' || sel === 'Parity:Odd') return 'bg-red-600 text-white';
  if (sel === 'Size:Big' || sel.endsWith(':Big')) return 'bg-amber-500 text-slate-950';
  if (sel === 'Size:Small' || sel.endsWith(':Small')) return 'bg-sky-500 text-white';
  return 'bg-[#EA580C] text-white';
}

export function LotteryGames({
  gameId,
  user,
  phoneToken,
  gameBets,
  onBack,
  onUserUpdated,
  onGameBetsUpdated,
  onSyncAccount,
  onNavigateWallet,
  onNavigateNotifications,
}: LotteryGamesProps) {
  const [intervalMinutes, setIntervalMinutes] = useState<IntervalMinutes>(1);
  const [clockInfo, setClockInfo] = useState(() => compute24HourPeriod(gameId, 1));
  const [historyRows, setHistoryRows] = useState<unknown[]>([]);
  const [historyTab, setHistoryTab] = useState<'history' | 'chart' | 'my'>('history');
  const [historyPage, setHistoryPage] = useState<number>(1);
  const [myHistoryPage, setMyHistoryPage] = useState<number>(1);
  const [showHowToPlay, setShowHowToPlay] = useState<boolean>(false);

  // Betting UI state (₹1 minimum stake)
  const [selection, setSelection] = useState<string>('');
  const [betSheetOpen, setBetSheetOpen] = useState<boolean>(false);
  const [multiplierChip, setMultiplierChip] = useState<number>(1);
  const [betAmount, setBetAmount] = useState<number>(1);
  const [k3SubTab, setK3SubTab] = useState<'total' | '2same' | '3same' | 'diff'>('total');
  const [fiveDPosition, setFiveDPosition] = useState<'A' | 'B' | 'C' | 'D' | 'E' | 'SUM'>('A');

  const [placing, setPlacing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [resultModal, setResultModal] = useState<{
    won: boolean;
    periodId: string;
    totalWon: number;
    totalBet: number;
    resultSummary: string;
    selectionsLabel: string;
    winBall?: number;
  } | null>(null);

  const serverOffsetRef = useRef<number>(0);
  const shownResultPeriodRef = useRef<string>('');
  const prevPendingIdsRef = useRef<Set<string>>(new Set());
  const onUserUpdatedRef = useRef(onUserUpdated);
  const onGameBetsUpdatedRef = useRef(onGameBetsUpdated);
  const onSyncAccountRef = useRef(onSyncAccount);
  onUserUpdatedRef.current = onUserUpdated;
  onGameBetsUpdatedRef.current = onGameBetsUpdated;
  onSyncAccountRef.current = onSyncAccount;

  const lockThresholdSec = intervalMinutes === 0.5 ? 5 : 10;
  const isBetLocked = clockInfo.secondsRemaining <= lockThresholdSec;

  const gameLabelMap: Record<PredictionGameId, string> = {
    wingo: 'WinGo',
    trxwingo: 'TrxWinGo',
    k3: 'K3 Lottery',
    '5d': '5D Lottery',
  };

  const isWingoStyle = gameId === 'wingo' || gameId === 'trxwingo';

  const fetchHistoryAndSettle = useCallback(async () => {
    try {
      const limit = gameId === 'wingo' || gameId === 'trxwingo' ? 500 : 10;
      const resp = await fetch(`/api/games/history?game=${gameId}&interval=${intervalMinutes}&limit=${limit}`);
      if (resp.ok) {
        const data = (await resp.json()) as { serverNowMs?: number; last10?: unknown[] };
        if (typeof data.serverNowMs === 'number') {
          serverOffsetRef.current = data.serverNowMs - Date.now();
          setClockInfo(compute24HourPeriod(gameId, intervalMinutes, Date.now() + serverOffsetRef.current));
        }
        setHistoryRows(data.last10 || []);
      }
      if (phoneToken) {
        const settleResp = await fetch('/api/games/settle', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${phoneToken}`,
          },
          body: JSON.stringify({ gameId, intervalMinutes }),
        });
        if (settleResp.ok) {
          const sData = (await settleResp.json()) as {
            settledCount?: number;
            settledBets?: GameBetRecord[];
            user?: UserProfile;
            gameBets?: GameBetRecord[];
          };
          if (sData.user) onUserUpdatedRef.current(sData.user);
          if (sData.gameBets) onGameBetsUpdatedRef.current(sData.gameBets);
          if ((sData.settledCount || 0) > 0 && (sData.settledBets || []).length > 0) {
            const settledList = (sData.settledBets || []).filter((b) => b.gameId === gameId);
            if (settledList.length > 0) {
              const totalWon = settledList.reduce((acc, b) => acc + (b.payout || 0), 0);
              const totalBet = settledList.reduce((acc, b) => acc + (b.amount || 0), 0);
              const firstBet = settledList[0];
              const ballMatch = String(firstBet.resultSummary || '').match(/^#(\d)/);
              const winBall = ballMatch ? Number(ballMatch[1]) : undefined;
              shownResultPeriodRef.current = firstBet.periodId;
              setResultModal({
                won: totalWon > 0,
                periodId: firstBet.periodId,
                totalWon,
                totalBet,
                resultSummary: firstBet.resultSummary || 'Settled',
                selectionsLabel: settledList.map((b) => formatSelectionLabel(b.selection)).join(', '),
                winBall,
              });
              setFeedback({
                type: totalWon > 0 ? 'success' : 'error',
                text:
                  totalWon > 0
                    ? `Congratulations! You won +₹${totalWon.toFixed(2)} — credited instantly to your wallet.`
                    : `Period ${firstBet.periodId}: ₹${totalBet.toFixed(2)} Lose. View details in My history.`,
              });
              void onSyncAccountRef.current();
            }
          }
        }
      }
    } catch {
      // Safe fallback
    }
  }, [gameId, intervalMinutes, phoneToken]);

  // Auto-dismiss win/loss popup after 4 seconds
  useEffect(() => {
    if (!resultModal) return;
    const t = window.setTimeout(() => setResultModal(null), 4000);
    return () => window.clearTimeout(t);
  }, [resultModal]);

  // Reset picks ONLY when switching between distinct games
  useEffect(() => {
    setSelection('');
    setBetSheetOpen(false);
    setFeedback(null);
    setResultModal(null);
    setHistoryPage(1);
    setMyHistoryPage(1);
    setHistoryTab('history');
    setIntervalMinutes(gameId === 'wingo' ? 0.5 : gameId === 'trxwingo' ? 1 : 0.5);
  }, [gameId]);

  // Auto-close bet sheet when entering countdown lock window
  useEffect(() => {
    if (isBetLocked && betSheetOpen) {
      setBetSheetOpen(false);
    }
  }, [isBetLocked, betSheetOpen]);

  // Watch gameBets transitions from Pending -> Won/Lost so background poll settlements also show Result modal
  useEffect(() => {
    const curGameBets = gameBets.filter((b) => b.gameId === gameId);
    const prevPending = prevPendingIdsRef.current;
    const newlyResolved = curGameBets.filter(
      (b) => b.status !== 'Pending' && prevPending.has(b.id)
    );
    prevPendingIdsRef.current = new Set(
      curGameBets.filter((b) => b.status === 'Pending').map((b) => b.id)
    );

    if (newlyResolved.length > 0) {
      const targetPeriod = newlyResolved[0].periodId;
      if (shownResultPeriodRef.current !== targetPeriod) {
        shownResultPeriodRef.current = targetPeriod;
        const periodGroup = newlyResolved.filter((b) => b.periodId === targetPeriod);
        const totalWon = periodGroup.reduce((acc, b) => acc + (b.payout || 0), 0);
        const totalBet = periodGroup.reduce((acc, b) => acc + (b.amount || 0), 0);
        const summary = periodGroup[0].resultSummary || 'Settled';
        const ballMatch = String(summary).match(/^#(\d)/);
        setResultModal({
          won: totalWon > 0,
          periodId: targetPeriod,
          totalWon,
          totalBet,
          resultSummary: summary,
          selectionsLabel: periodGroup.map((b) => formatSelectionLabel(b.selection)).join(', '),
          winBall: ballMatch ? Number(ballMatch[1]) : undefined,
        });
      }
    }
  }, [gameBets, gameId]);

  useEffect(() => {
    const updated = compute24HourPeriod(gameId, intervalMinutes, Date.now() + serverOffsetRef.current);
    setClockInfo(updated);
    void fetchHistoryAndSettle();

    let lastPeriodId = updated.periodId;
    let safetyTimerId: number | null = null;
    const timer = window.setInterval(() => {
      const next = compute24HourPeriod(gameId, intervalMinutes, Date.now() + serverOffsetRef.current);
      setClockInfo(next);
      if (next.periodId !== lastPeriodId) {
        lastPeriodId = next.periodId;
        if (document.visibilityState === 'visible') {
          void fetchHistoryAndSettle();
          if (safetyTimerId) window.clearTimeout(safetyTimerId);
          safetyTimerId = window.setTimeout(() => {
            if (document.visibilityState === 'visible') {
              void fetchHistoryAndSettle();
            }
          }, 900);
        }
      }
    }, 250);
    return () => {
      window.clearInterval(timer);
      if (safetyTimerId) window.clearTimeout(safetyTimerId);
    };
  }, [gameId, intervalMinutes, fetchHistoryAndSettle]);

  const selectPick = (val: string, openSheet = true) => {
    if (isBetLocked) return;
    setSelection(val);
    setFeedback(null);
    if (openSheet) {
      setBetSheetOpen(true);
    }
  };

  const placeBet = async (overrideSelection?: string) => {
    if (isBetLocked) return;
    const finalSelection = overrideSelection || selection;
    if (!finalSelection) {
      setFeedback({ type: 'error', text: 'Select a color, number, or Big/Small option before betting.' });
      return;
    }
    if (!phoneToken) {
      setFeedback({ type: 'error', text: 'Sign in with your mobile number to place live bets.' });
      return;
    }
    const stake = Number((betAmount * multiplierChip).toFixed(2));
    if (!Number.isFinite(stake) || stake < 1) {
      setFeedback({ type: 'error', text: 'Minimum bet amount is ₹1.' });
      return;
    }
    if (stake > user.balance) {
      setFeedback({ type: 'error', text: 'Insufficient wallet balance. Deposit to place this bet.' });
      return;
    }

    setPlacing(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/games/bet', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${phoneToken}`,
        },
        body: JSON.stringify({
          gameId,
          periodId: clockInfo.periodId,
          selection: finalSelection,
          amount: stake,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        user?: UserProfile;
        gameBets?: GameBetRecord[];
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.user) {
        throw new Error(data.error || 'Unable to place bet.');
      }
      onUserUpdatedRef.current(data.user);
      if (data.gameBets) {
        onGameBetsUpdatedRef.current(data.gameBets);
      }
      void onSyncAccountRef.current();
      setBetSheetOpen(false);
      setFeedback({
        type: 'success',
        text: `Bet ₹${stake} placed on ${formatSelectionLabel(finalSelection)} for Period ${clockInfo.periodId}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to place bet.',
      });
    } finally {
      setPlacing(false);
    }
  };

  const mm = String(Math.floor(clockInfo.secondsRemaining / 60)).padStart(2, '0');
  const ss = String(clockInfo.secondsRemaining % 60).padStart(2, '0');
  const timerDigits = [mm[0], mm[1], ss[0], ss[1]];

  const wingoRows = historyRows as WingoHistoryItem[];
  const k3Rows = historyRows as K3HistoryItem[];
  const fiveDRows = historyRows as FiveDHistoryItem[];
  const myGameBets = useMemo(() => gameBets.filter((b) => b.gameId === gameId), [gameBets, gameId]);

  const latestWingo = wingoRows[0];
  const latestK3 = k3Rows[0];
  const latestFiveD = fiveDRows[0];

  // 50 pages (10 rows per page = 500 periods) for WinGo / TrxWinGo
  const totalPages = isWingoStyle ? Math.max(1, Math.min(50, Math.ceil(wingoRows.length / 10))) : 1;
  const safePage = Math.min(historyPage, totalPages);
  const pagedWingoRows = useMemo(
    () => wingoRows.slice((safePage - 1) * 10, safePage * 10),
    [wingoRows, safePage]
  );

  // Chart statistics across last 100 periods for 0..9
  const wingoStats = useMemo(() => {
    const sample = wingoRows.slice(0, 100);
    return Array.from({ length: 10 }, (_, digit) => {
      let missing = sample.findIndex((r) => r.number === digit);
      if (missing === -1) missing = sample.length;
      const frequency = sample.filter((r) => r.number === digit).length;
      const avgMissing = frequency > 0 ? Math.round((sample.length - frequency) / frequency) : sample.length;
      let maxConsecutive = 0;
      let curConsecutive = 0;
      for (const r of sample) {
        if (r.number === digit) {
          curConsecutive += 1;
          if (curConsecutive > maxConsecutive) maxConsecutive = curConsecutive;
        } else {
          curConsecutive = 0;
        }
      }
      return { digit, missing, avgMissing, frequency, maxConsecutive };
    });
  }, [wingoRows]);

  const myTotalPages = Math.max(1, Math.ceil(myGameBets.length / 10));
  const safeMyPage = Math.min(myHistoryPage, myTotalPages);
  const pagedMyBets = useMemo(
    () => myGameBets.slice((safeMyPage - 1) * 10, safeMyPage * 10),
    [myGameBets, safeMyPage]
  );

  const currentIntervalLabel =
    intervalMinutes === 0.5 ? `${gameLabelMap[gameId]} 30sec` : `${gameLabelMap[gameId]} ${intervalMinutes} Min`;

  return (
    <div className="space-y-4">
      {/* Top Game Header */}
      <div className="flex items-center justify-between gap-4 royal-blue-gradient text-white rounded-2xl px-4 py-3 shadow-md">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-white hover:opacity-85 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Back</span>
        </button>
        <div className="text-base font-black tracking-tight text-white">
          MAHARAJ GAMES · <span className="text-orange-100">{gameLabelMap[gameId]}</span>
        </div>
        <button
          type="button"
          onClick={() => void onSyncAccountRef.current()}
          className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          title="Sync balance"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Wallet Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm">
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-center space-y-3">
          <div className="flex items-center justify-center gap-2">
            <span className="text-2xl sm:text-3xl font-mono font-extrabold text-slate-900 tabular-nums">
              ₹{user.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <button
              type="button"
              onClick={() => void onSyncAccountRef.current()}
              className="p-1.5 rounded-full bg-white border border-slate-200 hover:border-[#EA580C] text-[#EA580C] cursor-pointer"
              title="Refresh balance"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="text-xs text-slate-500 font-medium">Wallet balance</div>
          <div className="grid grid-cols-2 gap-3 max-w-md mx-auto">
            <button
              type="button"
              onClick={() => onNavigateWallet('withdraw')}
              className="py-2.5 px-4 rounded-full bg-orange-600 text-white font-bold text-xs hover:bg-orange-700 transition-colors cursor-pointer shadow-sm"
            >
              Withdraw
            </button>
            <button
              type="button"
              onClick={() => onNavigateWallet('deposit')}
              className="py-2.5 px-4 rounded-full bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-500 transition-colors cursor-pointer shadow-sm"
            >
              Deposit
            </button>
          </div>
        </div>
      </div>

      {/* Top Announcement Bar */}
      <div className="bg-white border border-slate-200 rounded-full px-3.5 py-2 flex items-center justify-between gap-2.5 shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <Volume2 className="w-4 h-4 text-[#EA580C] shrink-0" />
          <span className="text-xs text-slate-700 truncate">
            Welcome to Maharaj Games! Instant settlement &amp; 24/7 support @maharajgamessupport
          </span>
        </div>
        <button
          type="button"
          onClick={() => (onNavigateNotifications ? onNavigateNotifications() : onBack())}
          className="px-4 py-1 rounded-full royal-blue-gradient text-white text-xs font-bold shrink-0 cursor-pointer"
        >
          Detail
        </button>
      </div>

      {/* Curved Royal Blue Header + Timer Tabs + Split Ticket Card */}
      <div
        className="rounded-3xl p-3 sm:p-5 space-y-4 border border-orange-200 shadow-lg"
        style={{
          background:
            'linear-gradient(180deg, #EA580C 0%, #F97316 45%, #FFF7ED 100%)',
        }}
      >
        {/* Interval Tabs */}
        <div
          className={`grid gap-1.5 sm:gap-2 rounded-2xl p-1 bg-[#1C1917]/25 backdrop-blur-sm ${
            isWingoStyle ? 'grid-cols-4' : 'grid-cols-5'
          }`}
        >
          {(isWingoStyle
            ? ([0.5, 1, 3, 5] as IntervalMinutes[])
            : ([0.5, 1, 3, 5, 10] as IntervalMinutes[])
          ).map((min) => {
            const active = intervalMinutes === min;
            const topLabel = isWingoStyle ? gameLabelMap[gameId] : '';
            const label = min === 0.5 ? '30sec' : `${min} Min`;
            return (
              <button
                key={min}
                type="button"
                onClick={() => {
                  setIntervalMinutes(min);
                  setHistoryPage(1);
                }}
                className={`py-2.5 px-1 rounded-xl text-[11px] sm:text-xs font-bold flex flex-col items-center gap-1 transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-[#EA580C] shadow-md'
                    : 'text-orange-100 hover:text-white'
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center ${
                    active ? 'bg-[#EA580C] text-white' : 'bg-white/15 text-orange-100'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                </div>
                {topLabel && <span className="leading-none">{topLabel}</span>}
                <span className="whitespace-nowrap leading-none">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Split Ticket Period Card with Left & Right Cutout Notches */}
        <div className="relative bg-white text-slate-900 border border-orange-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center shadow-md overflow-hidden">
          <span className="hidden sm:block absolute left-1/2 -top-2.5 -translate-x-1/2 w-5 h-5 rounded-full bg-[#F97316]" />
          <span className="hidden sm:block absolute left-1/2 -bottom-2.5 -translate-x-1/2 w-5 h-5 rounded-full bg-[#FFEDD5]" />

          <div className="space-y-2.5 sm:border-r sm:border-dashed sm:border-orange-200 sm:pr-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowHowToPlay((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-orange-200 bg-orange-50 text-xs font-bold text-[#EA580C] hover:bg-orange-100 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                How to play
              </button>
              <span className="text-xs font-bold text-[#EA580C]">{currentIntervalLabel}</span>
            </div>

            {isWingoStyle ? (
              <div className="flex items-center gap-2 pt-0.5">
                {(wingoRows.slice(0, 5).length > 0
                  ? wingoRows.slice(0, 5)
                  : [
                      { number: 5 },
                      { number: 5 },
                      { number: 4 },
                      { number: 7 },
                      { number: 1 },
                    ]
                ).map((item, idx) => (
                  <WingoBall key={idx} num={item.number} size="sm" />
                ))}
              </div>
            ) : (
              <div className="text-xs font-semibold text-slate-600">
                Period synchronized live · Starts at ₹1
              </div>
            )}
          </div>

          <div className="flex flex-col items-start sm:items-end justify-center gap-1.5">
            <div className="text-xs font-bold text-slate-500">
              {gameId === 'trxwingo' ? 'Draw time' : 'Time remaining'}
            </div>
            <div className="inline-flex items-center gap-1 font-mono font-extrabold text-lg tabular-nums">
              <span className="w-7 h-8 rounded bg-[#1C1917] text-white flex items-center justify-center shadow-inner">
                {timerDigits[0]}
              </span>
              <span className="w-7 h-8 rounded bg-[#1C1917] text-white flex items-center justify-center shadow-inner">
                {timerDigits[1]}
              </span>
              <span className="text-[#EA580C] font-black">:</span>
              <span className="w-7 h-8 rounded bg-[#1C1917] text-white flex items-center justify-center shadow-inner">
                {timerDigits[2]}
              </span>
              <span className="w-7 h-8 rounded bg-[#1C1917] text-white flex items-center justify-center shadow-inner">
                {timerDigits[3]}
              </span>
            </div>
            <div className="text-sm font-mono font-extrabold text-slate-900 tabular-nums tracking-tight">
              {clockInfo.periodId}
            </div>
          </div>
        </div>

        {showHowToPlay && (
          <div className="p-3.5 rounded-xl bg-white border border-orange-200 text-xs text-slate-700 leading-relaxed shadow-sm">
            Pick a Color (Green/Red 2X, Violet 4.5X), a Number (0–9 for 9X), or Big (5–9) / Small (0–4) for 2X.
            Minimum stake is ₹1. Bets settle automatically as soon as the countdown finishes.
          </div>
        )}
      </div>

      {/* LIVE BETTING STAGE (with countdown lock overlay in last 5s/10s) */}
      <div className="relative">
        {isBetLocked && (
          <div className="absolute inset-0 z-20 rounded-2xl bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center gap-3 pointer-events-auto select-none">
            <span className="w-20 h-24 rounded-2xl bg-[#EA580C] border-2 border-white/60 text-white font-mono font-black text-5xl flex items-center justify-center shadow-2xl tabular-nums">
              {String(clockInfo.secondsRemaining).padStart(2, '0')[0]}
            </span>
            <span className="w-20 h-24 rounded-2xl bg-[#EA580C] border-2 border-white/60 text-white font-mono font-black text-5xl flex items-center justify-center shadow-2xl tabular-nums">
              {String(clockInfo.secondsRemaining).padStart(2, '0')[1]}
            </span>
          </div>
        )}
      {(gameId === 'wingo' || gameId === 'trxwingo') && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
          {gameId === 'trxwingo' && latestWingo && (
            <div className="royal-blue-gradient rounded-xl p-3.5 flex items-center justify-around gap-2">
              {(latestWingo.hashBalls || ['D', '8', '5', 'A', 'C']).map((ch, idx) => (
                <div
                  key={idx}
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white text-[#EA580C] border-4 border-orange-200 font-mono font-bold text-lg flex items-center justify-center shadow"
                >
                  {ch}
                </div>
              ))}
            </div>
          )}

          {/* Green / Violet / Red */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => selectPick('Color:Green')}
              className={`py-2.5 sm:py-3 rounded-xl font-bold text-sm text-white bg-emerald-500 hover:bg-emerald-400 transition-all cursor-pointer shadow ${
                selection === 'Color:Green' ? 'ring-2 ring-amber-400 scale-[1.02]' : ''
              }`}
            >
              Green
            </button>
            <button
              type="button"
              onClick={() => selectPick('Color:Violet')}
              className={`py-2.5 sm:py-3 rounded-xl font-bold text-sm text-white bg-violet-500 hover:bg-violet-400 transition-all cursor-pointer shadow ${
                selection === 'Color:Violet' ? 'ring-2 ring-amber-400 scale-[1.02]' : ''
              }`}
            >
              Violet
            </button>
            <button
              type="button"
              onClick={() => selectPick('Color:Red')}
              className={`py-2.5 sm:py-3 rounded-xl font-bold text-sm text-white bg-red-500 hover:bg-red-400 transition-all cursor-pointer shadow ${
                selection === 'Color:Red' ? 'ring-2 ring-amber-400 scale-[1.02]' : ''
              }`}
            >
              Red
            </button>
          </div>

          {/* 0 - 9 Shiny Lottery Balls */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 sm:p-4 grid grid-cols-5 gap-3 justify-items-center">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
              const isSelected = selection === `Num:${num}`;
              return (
                <button
                  key={num}
                  type="button"
                  disabled={isBetLocked}
                  onClick={() => selectPick(`Num:${num}`)}
                  className={`rounded-full transition-transform cursor-pointer ${
                    isSelected ? 'ring-4 ring-amber-400 scale-110' : 'hover:scale-105'
                  }`}
                >
                  <WingoBall num={num} size="md" />
                </button>
              );
            })}
          </div>

          {/* Random + Multiplier Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                const randNum = Math.floor(Math.random() * 10);
                selectPick(`Num:${randNum}`);
              }}
              className="px-3.5 py-2 rounded-lg border border-orange-200 bg-orange-50 text-xs font-bold text-[#EA580C] hover:bg-orange-100 cursor-pointer"
            >
              Random
            </button>
            <div className="flex flex-wrap items-center gap-1.5">
              {[1, 5, 10, 20, 50, 100].map((mult) => (
                <button
                  key={mult}
                  type="button"
                  onClick={() => setMultiplierChip(mult)}
                  className={`px-3 py-2 rounded-lg font-mono text-xs font-bold cursor-pointer ${
                    multiplierChip === mult
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-50 border border-slate-200 text-slate-700'
                  }`}
                >
                  X{mult}
                </button>
              ))}
            </div>
          </div>

          {/* Split Pill Big / Small */}
          <div className="grid grid-cols-2 rounded-full overflow-hidden shadow-md border border-slate-200">
            <button
              type="button"
              onClick={() => selectPick('Size:Big')}
              className={`py-3 font-bold text-sm bg-gradient-to-r from-amber-400 to-amber-500 text-white hover:brightness-105 cursor-pointer ${
                selection === 'Size:Big' ? 'ring-2 ring-inset ring-white' : ''
              }`}
            >
              Big
            </button>
            <button
              type="button"
              onClick={() => selectPick('Size:Small')}
              className={`py-3 font-bold text-sm bg-gradient-to-r from-sky-500 to-[#EA580C] text-white hover:brightness-105 cursor-pointer ${
                selection === 'Size:Small' ? 'ring-2 ring-inset ring-white' : ''
              }`}
            >
              Small
            </button>
          </div>
        </div>
      )}

      {gameId === 'k3' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm">
          <div className="bg-[#0B5C36] border-4 border-emerald-500/70 rounded-xl p-5 flex items-center justify-center gap-5 sm:gap-8">
            {(latestK3?.dice || [3, 5, 3]).map((d, i) => (
              <DiceFace key={i} value={d} />
            ))}
          </div>

          <div className="grid grid-cols-4 gap-2 p-1 bg-slate-100 border border-slate-200 rounded-xl">
            {(
              [
                { id: 'total', label: 'Total' },
                { id: '2same', label: '2 same' },
                { id: '3same', label: '3 same' },
                { id: 'diff', label: 'Different' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setK3SubTab(t.id)}
                className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  k3SubTab === t.id ? 'royal-blue-gradient text-white shadow-sm' : 'text-slate-600'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {k3SubTab === 'total' && (
            <div className="space-y-4">
              <div className="grid grid-cols-4 gap-3">
                {K3_TOTAL_ODDS.map((item) => (
                  <button
                    key={item.num}
                    type="button"
                    onClick={() => selectPick(`Sum:${item.num}`)}
                    className={`p-2 rounded-xl bg-slate-50 border flex flex-col items-center gap-1 cursor-pointer ${
                      selection === `Sum:${item.num}` ? 'border-[#EA580C] ring-2 ring-blue-300' : 'border-slate-200'
                    }`}
                  >
                    <span
                      className={`w-10 h-10 rounded-full font-mono font-bold text-base flex items-center justify-center border-2 ${
                        item.green
                          ? 'bg-emerald-600 border-emerald-300 text-white'
                          : 'bg-red-600 border-red-300 text-white'
                      }`}
                    >
                      {item.num}
                    </span>
                    <span className="text-[11px] font-mono text-slate-600">{item.odds}</span>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-2.5">
                {[
                  { key: 'Size:Small', label: 'Small 2X', cls: 'bg-sky-500 text-white' },
                  { key: 'Size:Big', label: 'Big 2X', cls: 'bg-amber-500 text-slate-950' },
                  { key: 'Parity:Even', label: 'Even 2X', cls: 'bg-emerald-500 text-white' },
                  { key: 'Parity:Odd', label: 'Odd 2X', cls: 'bg-red-500 text-white' },
                ].map((b) => (
                  <button
                    key={b.key}
                    type="button"
                    onClick={() => selectPick(b.key)}
                    className={`py-2.5 rounded-lg font-bold text-xs cursor-pointer ${b.cls} ${
                      selection === b.key ? 'ring-2 ring-slate-900' : ''
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {k3SubTab !== 'total' && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-xs text-slate-700">
                {k3SubTab === '2same' && 'Win 12.8X when any 2 of the 3 rolled dice match.'}
                {k3SubTab === '3same' && 'Win 34.5X when all 3 dice show identical faces.'}
                {k3SubTab === 'diff' && 'Win 1.4X when all 3 dice show 3 different numbers.'}
              </div>
              <button
                type="button"
                onClick={() =>
                  selectPick(
                    k3SubTab === '2same' ? 'Mode:2Same' : k3SubTab === '3same' ? 'Mode:3Same' : 'Mode:Different'
                  )
                }
                className="px-4 py-2 rounded-lg royal-blue-gradient text-white font-bold text-xs cursor-pointer whitespace-nowrap shadow-sm"
              >
                Select {k3SubTab === '2same' ? '2 Same (12.8X)' : k3SubTab === '3same' ? '3 Same (34.5X)' : '3 Different (1.4X)'}
              </button>
            </div>
          )}
        </div>
      )}

      {gameId === '5d' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
            <span className="text-xs text-slate-600 font-medium">Latest Result</span>
            <div className="flex items-center gap-2">
              {(latestFiveD?.digits || [8, 9, 7, 8, 4]).map((d, idx) => (
                <div key={idx} className="flex flex-col items-center gap-0.5">
                  <span className="w-8 h-8 rounded-full bg-[#EA580C] text-white font-mono font-bold text-sm flex items-center justify-center">
                    {d}
                  </span>
                  <span className="text-[10px] text-slate-500 font-semibold">{'ABCDE'[idx]}</span>
                </div>
              ))}
              <span className="text-sm text-slate-400 mx-1">=</span>
              <span className="w-9 h-9 rounded-full bg-amber-500 text-slate-950 font-mono font-bold text-sm flex items-center justify-center">
                {latestFiveD?.sum ?? 36}
              </span>
            </div>
          </div>

          <div className="bg-[#0B5C36] border-4 border-emerald-500/70 rounded-xl p-4 grid grid-cols-5 gap-3">
            {(latestFiveD?.digits || [8, 9, 7, 8, 4]).map((d, idx) => (
              <div
                key={idx}
                className="h-16 rounded-lg bg-[#E2E8F0] flex items-center justify-center font-mono font-bold text-2xl text-slate-900"
              >
                <span
                  className={`w-11 h-11 rounded-full flex items-center justify-center ${
                    idx === 0 ? 'bg-emerald-600 text-white' : 'bg-white text-slate-900'
                  }`}
                >
                  {d}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['A', 'B', 'C', 'D', 'E', 'SUM'] as const).map((pos) => (
              <button
                key={pos}
                type="button"
                onClick={() => setFiveDPosition(pos)}
                className={`px-4 py-2 rounded-t-xl font-bold text-xs cursor-pointer ${
                  fiveDPosition === pos ? 'royal-blue-gradient text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {pos}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-4 gap-2.5">
            {(['Big', 'Small', 'Odd', 'Even'] as const).map((opt) => {
              const key = `${fiveDPosition}:${opt}`;
              const cls =
                opt === 'Big'
                  ? 'bg-amber-500 text-slate-950'
                  : opt === 'Small'
                  ? 'bg-sky-600 text-white'
                  : opt === 'Odd'
                  ? 'bg-red-600 text-white'
                  : 'bg-emerald-600 text-white';
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => selectPick(key)}
                  className={`py-2.5 rounded-lg font-bold text-xs cursor-pointer ${cls} ${
                    selection === key ? 'ring-2 ring-slate-900' : ''
                  }`}
                >
                  {opt} 2X
                </button>
              );
            })}
          </div>

          {fiveDPosition !== 'SUM' && (
            <div className="grid grid-cols-5 gap-3 justify-items-center">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
                const key = `${fiveDPosition}:${num}`;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => selectPick(key)}
                    className={`flex flex-col items-center gap-1 cursor-pointer ${
                      selection === key ? 'scale-110' : ''
                    }`}
                  >
                    <span
                      className={`w-11 h-11 rounded-full font-mono font-bold text-base flex items-center justify-center border ${
                        selection === key
                          ? 'bg-[#EA580C] text-white border-[#EA580C]'
                          : 'bg-slate-50 text-slate-900 border-slate-300'
                      }`}
                    >
                      {num}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">9X</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Inline Quick Bet Bar (₹1 minimum) */}
      <div
        className={`rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 border transition-colors shadow-sm ${
          selection
            ? 'bg-orange-50 border-[#EA580C]'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span>Selected:</span>
            <span
              className={`px-2.5 py-1 rounded-lg font-mono font-bold ${
                selection ? getSelectionBadgeColor(selection) : 'bg-slate-100 text-slate-600'
              }`}
            >
              {selection ? formatSelectionLabel(selection) : 'Tap any option above'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-500 mr-1">Qty:</span>
            <button
              type="button"
              onClick={() => setMultiplierChip((m) => Math.max(1, m - 1))}
              className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-300 text-slate-900 flex items-center justify-center cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono font-bold text-xs text-slate-900 px-2">x{multiplierChip}</span>
            <button
              type="button"
              onClick={() => setMultiplierChip((m) => Math.min(100, m + 1))}
              className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-300 text-slate-900 flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[1, 10, 30, 50, 100, 300, 500, 1000].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setBetAmount(amt)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold cursor-pointer ${
                  betAmount === amt
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 border border-slate-200 text-slate-700'
                }`}
              >
                ₹{amt}
              </button>
            ))}
            <div className="inline-flex items-center bg-slate-50 border border-slate-300 rounded-lg px-2 py-1">
              <span className="text-[11px] font-bold text-slate-500 mr-1">₹</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={100000}
                value={betAmount || ''}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === '') {
                    setBetAmount(0);
                    return;
                  }
                  const val = Math.floor(Number(raw));
                  if (Number.isFinite(val) && val >= 0) {
                    setBetAmount(Math.min(100000, val));
                  }
                }}
                onBlur={() => setBetAmount((v) => (v < 1 ? 1 : v))}
                aria-label="Custom bet amount starting from Rs 1"
                className="w-16 bg-transparent text-xs font-mono font-bold text-slate-900 outline-none"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={placing || isBetLocked}
            onClick={() => void placeBet()}
            className="px-6 py-3 rounded-xl royal-blue-gradient text-white font-extrabold text-sm hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shadow-sm"
          >
            {placing ? 'Placing Bet...' : `Total amount ₹${betAmount * multiplierChip}`}
          </button>
        </div>
      </div>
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

      {/* History Tabs: Game history | Chart | My history */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-3 sm:p-4 border-b border-slate-200 grid grid-cols-3 gap-2">
          {(
            [
              { id: 'history', label: isWingoStyle ? 'Game history' : 'Game history (Last 10)' },
              { id: 'chart', label: 'Chart' },
              { id: 'my', label: 'My history' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setHistoryTab(t.id)}
              className={`py-2.5 px-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                historyTab === t.id
                  ? 'royal-blue-gradient text-white shadow-sm'
                  : 'bg-slate-50 text-slate-600 border border-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* GAME HISTORY */}
        {historyTab === 'history' && (
          <div>
            <div className="overflow-x-auto">
              {(gameId === 'wingo' || gameId === 'trxwingo') && (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="royal-blue-gradient text-white">
                      <th className="py-3 px-4 font-bold">Period</th>
                      <th className="py-3 px-4 font-bold text-center">Big Small</th>
                      <th className="py-3 px-4 font-bold text-center">Number</th>
                      {gameId === 'trxwingo' && <th className="py-3 px-4 font-bold text-center">Hash</th>}
                      <th className="py-3 px-4 font-bold text-right">Color</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedWingoRows.map((row) => (
                      <tr key={row.periodId} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900">{row.periodId}</td>
                        <td className="py-2.5 px-4 text-center font-semibold text-slate-700">{row.size}</td>
                        <td className="py-2.5 px-4 text-center">
                          <div className="flex justify-center">
                            <WingoBall num={row.number} size="xs" />
                          </div>
                        </td>
                        {gameId === 'trxwingo' && (
                          <td className="py-3 px-4 text-center font-mono text-[#EA580C]">{row.hashValue}</td>
                        )}
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <span
                              className={`w-3 h-3 rounded-full inline-block ${
                                row.primaryColor === 'Green' ? 'bg-emerald-500' : 'bg-red-500'
                              }`}
                            />
                            {row.hasViolet && (
                              <span className="w-3 h-3 rounded-full inline-block bg-violet-500" />
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {gameId === 'k3' && (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="royal-blue-gradient text-white">
                      <th className="py-3 px-4 font-semibold">Period</th>
                      <th className="py-3 px-4 font-semibold">Sum</th>
                      <th className="py-3 px-4 font-semibold">Big / Small</th>
                      <th className="py-3 px-4 font-semibold text-right">Results</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {k3Rows.slice(0, 10).map((row) => (
                      <tr key={row.periodId} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-900">{row.periodId}</td>
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{row.sum}</td>
                        <td className="py-3 px-4 text-slate-700">
                          {row.size} · {row.parity}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {row.dice.map((d, idx) => (
                              <MiniDiceIcon key={idx} value={d} />
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {gameId === '5d' && (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="royal-blue-gradient text-white">
                      <th className="py-3 px-4 font-semibold">Period</th>
                      <th className="py-3 px-4 font-semibold">Result</th>
                      <th className="py-3 px-4 font-semibold text-right">Sum</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {fiveDRows.slice(0, 10).map((row) => (
                      <tr key={row.periodId} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-900">{row.periodId}</td>
                        <td className="py-3 px-4">
                          <div className="inline-flex items-center gap-1.5">
                            {row.digits.map((d, idx) => (
                              <span
                                key={idx}
                                className="w-6 h-6 rounded-full border border-orange-200 bg-orange-50 text-[#EA580C] font-mono font-bold flex items-center justify-center"
                              >
                                {d}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <span className="w-6 h-6 rounded-full bg-amber-500 text-slate-950 font-bold flex items-center justify-center">
                              {row.size[0]}
                            </span>
                            <span className="w-6 h-6 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center">
                              {row.parity[0]}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* 50-Page Pagination Footer */}
            {isWingoStyle && (
              <div className="p-4 border-t border-slate-200 flex items-center justify-center gap-6 bg-slate-50">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                  className="w-9 h-9 rounded-lg bg-white border border-slate-300 text-slate-800 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-mono text-xs font-bold text-slate-700 tabular-nums">
                  {safePage}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setHistoryPage((p) => Math.min(totalPages, p + 1))}
                  className="w-9 h-9 rounded-lg royal-blue-gradient text-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* CHART TAB */}
        {historyTab === 'chart' && (
          <div>
            {isWingoStyle ? (
              <div className="overflow-x-auto">
                <div className="royal-blue-gradient text-white px-4 py-2.5 grid grid-cols-12 text-xs font-bold">
                  <div className="col-span-5">Period</div>
                  <div className="col-span-7 text-center">Number</div>
                </div>

                {/* Statistic (last 100 Periods) */}
                <div className="p-4 border-b border-slate-200 space-y-2 text-[11px] bg-slate-50">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-900 mb-2">
                    <span>Statistic</span>
                    <span className="text-slate-500">(last 100 Periods)</span>
                  </div>
                  <div className="grid grid-cols-12 items-center gap-1">
                    <span className="col-span-4 text-slate-600">Winning Numbers</span>
                    <div className="col-span-8 grid grid-cols-10 gap-1 justify-items-center">
                      {wingoStats.map((s) => (
                        <span
                          key={s.digit}
                          className="w-5 h-5 rounded-full border border-orange-300 bg-white text-[#EA580C] font-mono font-bold flex items-center justify-center text-[10px]"
                        >
                          {s.digit}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-12 items-center gap-1">
                    <span className="col-span-4 text-slate-600">Missing</span>
                    <div className="col-span-8 grid grid-cols-10 gap-1 text-center font-mono text-slate-800 tabular-nums">
                      {wingoStats.map((s) => (
                        <span key={s.digit}>{s.missing}</span>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-12 items-center gap-1">
                    <span className="col-span-4 text-slate-600">Avg missing</span>
                    <div className="col-span-8 grid grid-cols-10 gap-1 text-center font-mono text-slate-800 tabular-nums">
                      {wingoStats.map((s) => (
                        <span key={s.digit}>{s.avgMissing}</span>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-12 items-center gap-1">
                    <span className="col-span-4 text-slate-600">Frequency</span>
                    <div className="col-span-8 grid grid-cols-10 gap-1 text-center font-mono text-slate-800 tabular-nums">
                      {wingoStats.map((s) => (
                        <span key={s.digit}>{s.frequency}</span>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-12 items-center gap-1">
                    <span className="col-span-4 text-slate-600">Max consecutive</span>
                    <div className="col-span-8 grid grid-cols-10 gap-1 text-center font-mono text-slate-800 tabular-nums">
                      {wingoStats.map((s) => (
                        <span key={s.digit}>{s.maxConsecutive}</span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Trend rows with royal blue SVG polyline across digits 0..9 */}
                <div className="relative divide-y divide-slate-100">
                  {pagedWingoRows.length > 1 && (
                    <svg
                      viewBox={`0 0 1000 ${pagedWingoRows.length * 44}`}
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute top-0 right-10 bottom-0 h-full"
                      style={{ width: 'calc(58% - 2.5rem)' }}
                    >
                      <polyline
                        fill="none"
                        stroke="#F97316"
                        strokeWidth="2.5"
                        points={pagedWingoRows
                          .map((r, i) => `${r.number * 100 + 50},${i * 44 + 22}`)
                          .join(' ')}
                      />
                    </svg>
                  )}

                  {pagedWingoRows.map((row) => (
                    <div
                      key={row.periodId}
                      className="h-[44px] px-3 sm:px-4 grid grid-cols-12 items-center text-[11px] relative z-10"
                    >
                      <span className="col-span-5 font-mono text-slate-800 tabular-nums truncate">
                        {row.periodId}
                      </span>
                      <div className="col-span-7 flex items-center gap-2">
                        <div className="flex-1 grid grid-cols-10 gap-0.5 justify-items-center">
                          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
                            const hit = row.number === d;
                            return (
                              <span
                                key={d}
                                className={`w-5 h-5 rounded-full font-mono text-[10px] font-bold flex items-center justify-center border ${
                                  hit
                                    ? getWingoChartCircleBg(d)
                                    : 'border-slate-200 text-slate-400 bg-white'
                                }`}
                              >
                                {d}
                              </span>
                            );
                          })}
                        </div>
                        <span
                          className={`w-5 h-5 rounded-full font-bold text-[10px] flex items-center justify-center shrink-0 ${
                            row.size === 'Big' ? 'bg-amber-500 text-slate-950' : 'bg-sky-500 text-white'
                          }`}
                        >
                          {row.size === 'Big' ? 'B' : 'S'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* 50-Page Pagination Footer */}
                <div className="p-4 border-t border-slate-200 flex items-center justify-center gap-6 bg-slate-50">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                    className="w-9 h-9 rounded-lg bg-white border border-slate-300 text-slate-800 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-mono text-xs font-bold text-slate-700 tabular-nums">
                    {safePage}/{totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setHistoryPage((p) => Math.min(totalPages, p + 1))}
                    className="w-9 h-9 rounded-lg royal-blue-gradient text-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-6 space-y-4">
                <div className="text-xs text-slate-600 font-medium">Last 10 Period Value Trend</div>
                <div className="grid grid-cols-10 gap-2 items-end h-36 pt-4">
                  {historyRows
                    .slice(0, 10)
                    .reverse()
                    .map((item, idx) => {
                      const rec = item as Record<string, unknown>;
                      const val =
                        typeof rec.sum === 'number'
                          ? rec.sum
                          : Array.isArray(rec.podium)
                          ? Number(rec.podium[0])
                          : 5;
                      const maxVal = gameId === '5d' ? 45 : gameId === 'k3' ? 18 : 10;
                      const heightPct = Math.max(15, Math.min(100, Math.round((val / maxVal) * 100)));
                      return (
                        <div key={idx} className="flex flex-col items-center gap-1 h-full justify-end">
                          <span className="text-[11px] font-mono text-slate-800 font-bold tabular-nums">
                            {typeof rec.sum === 'number'
                              ? rec.sum
                              : Array.isArray(rec.podium)
                              ? rec.podium[0]
                              : ''}
                          </span>
                          <div
                            className="w-full rounded-t royal-blue-gradient"
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* MY HISTORY TAB */}
        {historyTab === 'my' && (
          <div>
            <div className="px-4 pt-3 pb-1 flex justify-end">
              <button
                type="button"
                onClick={() => void onSyncAccountRef.current()}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-orange-200 text-xs font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer"
              >
                <span>Detail</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {pagedMyBets.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No bets placed in {gameLabelMap[gameId]} yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {pagedMyBets.map((b) => (
                  <div key={b.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {b.selection.startsWith('Num:') ? (
                        <WingoBall num={Number(b.selection.replace('Num:', ''))} size="sm" />
                      ) : (
                        <div
                          className={`w-11 h-11 rounded-xl font-bold text-xs flex items-center justify-center shrink-0 ${getSelectionBadgeColor(
                            b.selection
                          )}`}
                        >
                          {formatSelectionLabel(b.selection)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-bold text-slate-900 truncate">{b.periodId}</div>
                        <div className="text-[11px] text-slate-500">
                          {new Date(b.createdAtMs).toLocaleString()}
                        </div>
                        {b.resultSummary && (
                          <div className="text-[10px] text-[#EA580C] truncate">{b.resultSummary}</div>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-1">
                      <span
                        className={`inline-block min-w-[78px] text-center px-2.5 py-0.5 rounded text-[11px] font-bold border ${
                          b.status === 'Won'
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                            : b.status === 'Pending'
                            ? 'border-amber-300 bg-amber-50 text-amber-700'
                            : 'border-red-300 bg-red-50 text-red-700'
                        }`}
                      >
                        {b.status === 'Won' ? 'Succeed' : b.status === 'Lost' ? 'Lose' : 'Pending'}
                      </span>
                      <div
                        className={`font-mono text-xs font-bold tabular-nums ${
                          b.status === 'Won'
                            ? 'text-emerald-600'
                            : b.status === 'Pending'
                            ? 'text-amber-600'
                            : 'text-red-600'
                        }`}
                      >
                        {b.status === 'Won' ? `+₹${b.payout.toFixed(2)}` : `-₹${b.amount.toFixed(2)}`}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="p-4 border-t border-slate-200 flex items-center justify-center gap-6 bg-slate-50">
              <button
                type="button"
                disabled={safeMyPage <= 1}
                onClick={() => setMyHistoryPage((p) => Math.max(1, p - 1))}
                className="w-9 h-9 rounded-lg bg-white border border-slate-300 text-slate-800 flex items-center justify-center disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-mono text-xs font-bold text-slate-700 tabular-nums">
                {safeMyPage}/{myTotalPages}
              </span>
              <button
                type="button"
                disabled={safeMyPage >= myTotalPages}
                onClick={() => setMyHistoryPage((p) => Math.min(myTotalPages, p + 1))}
                className="w-9 h-9 rounded-lg royal-blue-gradient text-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Interactive Bet Confirmation Sheet */}
      {betSheetOpen && selection && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl">
            <div className={`px-5 py-4 flex items-center justify-between ${getSelectionBadgeColor(selection)}`}>
              <div>
                <div className="text-[11px] uppercase tracking-wider opacity-90">{currentIntervalLabel}</div>
                <div className="text-lg font-black">Select {formatSelectionLabel(selection)}</div>
              </div>
              <button
                type="button"
                onClick={() => setBetSheetOpen(false)}
                className="p-1.5 rounded-full bg-black/15 hover:bg-black/25 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 font-semibold">Balance</span>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {[1, 10, 30, 50, 100, 300, 500, 1000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setBetAmount(amt)}
                      className={`px-2.5 py-1.5 rounded-lg font-mono font-bold cursor-pointer ${
                        betAmount === amt
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 border border-slate-200 text-slate-800'
                      }`}
                    >
                      ₹{amt}
                    </button>
                  ))}
                  <div className="inline-flex items-center bg-slate-50 border border-slate-300 rounded-lg px-2 py-1">
                    <span className="text-[11px] font-bold text-slate-500 mr-1">₹</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={100000}
                      value={betAmount || ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '') {
                          setBetAmount(0);
                          return;
                        }
                        const val = Math.floor(Number(raw));
                        if (Number.isFinite(val) && val >= 0) {
                          setBetAmount(Math.min(100000, val));
                        }
                      }}
                      onBlur={() => setBetAmount((v) => (v < 1 ? 1 : v))}
                      className="w-14 bg-transparent font-mono font-bold text-slate-900 outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-600 font-semibold">Quantity</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMultiplierChip((m) => Math.max(1, m - 1))}
                    className="w-8 h-8 rounded-lg bg-slate-200 text-slate-900 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-12 text-center font-mono font-bold text-sm text-slate-900">
                    {multiplierChip}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMultiplierChip((m) => Math.min(100, m + 1))}
                    className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5">
                {[1, 5, 10, 20, 50, 100].map((mult) => (
                  <button
                    key={mult}
                    type="button"
                    onClick={() => setMultiplierChip(mult)}
                    className={`px-3 py-1.5 rounded-lg font-mono font-bold cursor-pointer ${
                      multiplierChip === mult
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 border border-slate-200 text-slate-800'
                    }`}
                  >
                    X{mult}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-12 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setBetSheetOpen(false)}
                className="col-span-4 py-3.5 bg-slate-100 text-slate-700 font-bold text-sm hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={placing}
                onClick={() => void placeBet()}
                className="col-span-8 py-3.5 royal-blue-gradient text-white font-black text-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {placing ? 'Placing...' : `Total amount ₹${betAmount * multiplierChip}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WIN / LOSS RESULT CELEBRATION POPUP MODAL */}
      {resultModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="relative max-w-sm w-full rounded-3xl overflow-hidden shadow-2xl border border-orange-200 bg-white">
            <div
              className={`px-6 py-6 text-center space-y-2 ${
                resultModal.won
                  ? 'royal-blue-gradient'
                  : 'bg-gradient-to-b from-slate-800 to-slate-900'
              }`}
            >
              <button
                type="button"
                onClick={() => setResultModal(null)}
                aria-label="Close result popup"
                className="absolute right-3.5 top-3.5 p-1.5 rounded-full bg-black/25 text-white hover:bg-black/45 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="w-16 h-16 rounded-full mx-auto bg-amber-300 text-slate-950 flex items-center justify-center shadow-xl border-4 border-white/80">
                {resultModal.won ? <Trophy className="w-8 h-8" /> : <Sparkles className="w-8 h-8" />}
              </div>

              <div className="text-2xl font-black tracking-tight text-white drop-shadow">
                {resultModal.won ? 'Congratulations!' : 'Sorry, Try Again'}
              </div>
              <div className="text-xs font-semibold text-white/90">
                {currentIntervalLabel} · Period {resultModal.periodId}
              </div>
            </div>

            <div className="p-5 space-y-3 text-center">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-[11px] text-slate-500">Lottery Result</div>
                <div className="flex items-center justify-center gap-2.5">
                  {typeof resultModal.winBall === 'number' && !Number.isNaN(resultModal.winBall) && (
                    <WingoBall num={resultModal.winBall} size="sm" />
                  )}
                  <span className="text-sm font-bold text-[#EA580C]">{resultModal.resultSummary}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Your Pick: <span className="text-slate-900 font-semibold">{resultModal.selectionsLabel}</span>
                </div>
              </div>

              <div
                className={`py-3 px-4 rounded-2xl border ${
                  resultModal.won
                    ? 'bg-emerald-50 border-emerald-200'
                    : 'bg-red-50 border-red-200'
                }`}
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {resultModal.won ? 'Winning Bonus Credited' : 'Round Stake'}
                </div>
                <div
                  className={`text-3xl font-mono font-black tabular-nums mt-0.5 ${
                    resultModal.won ? 'text-emerald-600' : 'text-red-600'
                  }`}
                >
                  {resultModal.won
                    ? `+₹${resultModal.totalWon.toFixed(2)}`
                    : `-₹${resultModal.totalBet.toFixed(2)}`}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setResultModal(null)}
                className="w-full py-3 rounded-full royal-blue-gradient text-white font-extrabold text-sm hover:opacity-95 cursor-pointer shadow-sm"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
