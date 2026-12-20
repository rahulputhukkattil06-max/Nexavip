import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  RefreshCw,
  Send,
  ShieldAlert,
  Target,
  TrendingUp,
} from 'lucide-react';
import { copyToClipboard } from '../utils/appDomain';

export interface WinGoRoundEntry {
  periodId: string;
  periodIndex: number;
  endTime24h: string;
  endMs: number;
  startsInSeconds?: number;
  number: number;
  color: string;
  primaryColor: 'Green' | 'Red';
  hasViolet: boolean;
  size: 'Big' | 'Small';
}

export interface WinGoLiveBetEntry {
  id: string;
  userId: string;
  uidNumber: string;
  userName: string;
  mobile: string;
  periodId: string;
  selection: string;
  amount: number;
  status: 'Pending' | 'Won' | 'Lost';
  payout: number;
  projectedPayout: number;
  projectedWin: boolean;
  createdAtMs: number;
}

export interface WinGoTrackerPayload {
  ok: boolean;
  serverNowMs: number;
  currentPeriod: WinGoRoundEntry & {
    secondsRemaining: number;
    isLocked: boolean;
  };
  upcomingPeriods: WinGoRoundEntry[];
  recentHistory: Array<{
    periodId: string;
    endTime24h: string;
    number: number;
    color: string;
    primaryColor: 'Green' | 'Red';
    hasViolet: boolean;
    size: 'Big' | 'Small';
  }>;
  liveBets: WinGoLiveBetEntry[];
  currentExposure: {
    totalBetCount: number;
    totalStake: number;
    projectedPayout: number;
    ownerNet: number;
    bySelection: {
      Green: number;
      Red: number;
      Violet: number;
      Big: number;
      Small: number;
      Numbers: number[];
    };
  };
  recentStats: {
    sampleCount: number;
    greenCount: number;
    redCount: number;
    violetCount: number;
    bigCount: number;
    smallCount: number;
    digitCounts: number[];
  };
}

interface WinGoTrackerTabProps {
  adminToken: string;
}

function getBallGradient(num: number): string {
  if (num === 0) return 'bg-gradient-to-br from-rose-500 via-rose-500 to-purple-600 text-white';
  if (num === 5) return 'bg-gradient-to-br from-emerald-500 via-emerald-500 to-purple-600 text-white';
  if (num % 2 === 1) return 'bg-gradient-to-br from-emerald-500 to-emerald-700 text-white';
  return 'bg-gradient-to-br from-rose-500 to-rose-700 text-white';
}

function formatSelectionLabel(selection: string): string {
  if (selection.startsWith('Num:')) return `Number ${selection.slice(4)}`;
  if (selection.startsWith('Color:')) return selection.slice(6);
  if (selection.startsWith('Size:')) return selection.slice(5);
  return selection;
}

function formatPredictionText(round: WinGoRoundEntry, label: string): string {
  return [
    `👑 MAHARAJ GAMES — WINGO 1 MIN`,
    `📌 ${label}`,
    `🔢 Period: ${round.periodId}`,
    `⏰ Time (IST): ${round.endTime24h}`,
    `🎯 Size: ${round.size.toUpperCase()}`,
    `🎨 Color: ${round.color.toUpperCase()}`,
    `💎 Number: ${round.number}`,
    `🔗 Play: https://tinyurl.com/29wvkhdy`,
  ].join('\n');
}

function formatMmSs(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const WinGoTrackerTab: React.FC<WinGoTrackerTabProps> = ({ adminToken }) => {
  const [data, setData] = useState<WinGoTrackerPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());
  const [betFilter, setBetFilter] = useState<'current' | 'all'>('current');
  const [historySearch, setHistorySearch] = useState('');
  const lastRolloverFetchPeriodRef = useRef<string>('');
  const fetchingRef = useRef(false);

  const fetchTracker = useCallback(
    async (silent = false) => {
      if (!adminToken || fetchingRef.current) return;
      fetchingRef.current = true;
      if (!silent) setLoading(true);
      try {
        const resp = await fetch('/api/admin/wingo-tracker', {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        const json = (await resp.json().catch(() => ({}))) as Partial<WinGoTrackerPayload> & {
          error?: string;
        };
        if (!resp.ok || !json.ok || !json.currentPeriod) {
          setError(json.error || 'Could not load WinGo 1 Min tracker.');
          return;
        }
        const payload = json as WinGoTrackerPayload;
        setData(payload);
        setClockOffsetMs(payload.serverNowMs - Date.now());
        setNowMs(Date.now());
        setError(null);
      } catch {
        setError('Network error loading WinGo 1 Min tracker.');
      } finally {
        fetchingRef.current = false;
        if (!silent) setLoading(false);
      }
    },
    [adminToken]
  );

  useEffect(() => {
    void fetchTracker(false);
  }, [fetchTracker]);

  // Smooth 1-second local countdown synced to server clock + auto-refresh when period rolls over
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const serverNowEstMs = nowMs + clockOffsetMs;
  const remainingSeconds = useMemo(() => {
    if (!data?.currentPeriod?.endMs) return 0;
    return Math.max(0, Math.ceil((data.currentPeriod.endMs - serverNowEstMs) / 1000));
  }, [data?.currentPeriod?.endMs, serverNowEstMs]);

  useEffect(() => {
    if (!data?.currentPeriod?.periodId) return;
    if (remainingSeconds <= 0 && lastRolloverFetchPeriodRef.current !== data.currentPeriod.periodId) {
      lastRolloverFetchPeriodRef.current = data.currentPeriod.periodId;
      void fetchTracker(true);
    }
  }, [data?.currentPeriod?.periodId, fetchTracker, remainingSeconds]);

  // Calm 15s background refresh while visible so new live player bets appear promptly
  useEffect(() => {
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchTracker(true);
      }
    }, 15000);
    return () => window.clearInterval(poll);
  }, [fetchTracker]);

  const handleCopy = async (id: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    }
  };

  const filteredBets = useMemo(() => {
    if (!data) return [];
    if (betFilter === 'all') return data.liveBets;
    return data.liveBets.filter((b) => b.periodId === data.currentPeriod.periodId);
  }, [betFilter, data]);

  const filteredHistory = useMemo(() => {
    if (!data) return [];
    const q = historySearch.trim().toLowerCase();
    if (!q) return data.recentHistory;
    return data.recentHistory.filter(
      (r) =>
        r.periodId.toLowerCase().includes(q) ||
        r.color.toLowerCase().includes(q) ||
        r.size.toLowerCase().includes(q) ||
        String(r.number) === q
    );
  }, [data, historySearch]);

  if (loading && !data) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600 shadow-sm">
        Loading WinGo 1 Min live period tracker...
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center space-y-3">
        <div className="text-sm font-bold text-rose-800">{error}</div>
        <button
          type="button"
          onClick={() => void fetchTracker(false)}
          className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
        >
          Retry Tracker
        </button>
      </div>
    );
  }

  if (!data) return null;

  const cur = data.currentPeriod;
  const nextRound = data.upcomingPeriods[0] || null;
  const isLocked = remainingSeconds <= 10;
  const exp = data.currentExposure;
  const stats = data.recentStats;
  const maxDigitCount = Math.max(1, ...stats.digitCounts);

  return (
    <div className="space-y-5">
      {/* Header / Refresh */}
      <div className="bg-gradient-to-br from-[#1E3A8A] via-[#1D4ED8] to-[#0F172A] rounded-2xl p-5 text-white shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center">
              <Target className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
                WinGo 1 Min · Owner Prediction Tracker
              </h2>
              <p className="text-[11px] text-blue-100">
                Exact period numbers, upcoming round outcomes, and live player bets (Admin-Only)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void fetchTracker(false)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Active Round + Next Upcoming Bet Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {/* CURRENT ACTIVE ROUND */}
          <div className="bg-white/10 backdrop-blur border border-white/20 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Current Active Period
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                  isLocked
                    ? 'bg-rose-500 text-white'
                    : 'bg-emerald-400 text-slate-950'
                }`}
              >
                {isLocked ? 'BETTING LOCKED' : 'OPEN FOR BETS'}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-blue-100">Period Number</div>
                <div className="text-lg sm:text-xl font-mono font-black tracking-wide">
                  {cur.periodId}
                </div>
                <div className="text-[11px] text-blue-100 mt-0.5 flex items-center gap-1.5 font-mono">
                  <Clock className="w-3 h-3" />
                  <span>Result Time: {cur.endTime24h} IST</span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-[10px] uppercase text-blue-200 font-bold">Countdown</div>
                  <div
                    className={`text-2xl font-mono font-black ${
                      isLocked ? 'text-rose-300' : 'text-amber-300'
                    }`}
                  >
                    {formatMmSs(remainingSeconds)}
                  </div>
                </div>
                <div
                  className={`w-14 h-14 rounded-full flex items-center justify-center text-2xl font-black shadow-lg border-2 border-white/70 ${getBallGradient(
                    cur.number
                  )}`}
                >
                  {cur.number}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/15">
              <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                <span
                  className={`px-2.5 py-1 rounded-lg ${
                    cur.size === 'Big' ? 'bg-amber-400 text-slate-950' : 'bg-sky-300 text-slate-950'
                  }`}
                >
                  {cur.size.toUpperCase()}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg ${
                    cur.primaryColor === 'Green' ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'
                  }`}
                >
                  {cur.color.toUpperCase()}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white/15 font-mono">
                  #{cur.number}
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  void handleCopy('copy_cur', formatPredictionText(cur, 'CURRENT LIVE ROUND'))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold cursor-pointer"
              >
                {copiedId === 'copy_cur' ? <Check className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
                {copiedId === 'copy_cur' ? 'Copied!' : 'Copy Signal'}
              </button>
            </div>
          </div>

          {/* NEXT UPCOMING BET */}
          {nextRound && (
            <div className="bg-white text-slate-900 rounded-xl p-4 shadow-md space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700">
                  Next Upcoming Bet (+1 Min)
                </span>
                <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-mono font-bold">
                  Starts in {formatMmSs(remainingSeconds)}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] text-slate-500">Upcoming Period Number</div>
                  <div className="text-lg sm:text-xl font-mono font-black text-slate-900">
                    {nextRound.periodId}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5 flex items-center gap-1.5 font-mono">
                    <Clock className="w-3 h-3" />
                    <span>Result Time: {nextRound.endTime24h} IST</span>
                  </div>
                </div>

                <div
                  className={`w-14 h-14 rounded-full flex items-center justify-center text-2xl font-black shadow-md border-2 border-white ${getBallGradient(
                    nextRound.number
                  )}`}
                >
                  {nextRound.number}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                  <span
                    className={`px-2.5 py-1 rounded-lg ${
                      nextRound.size === 'Big'
                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                        : 'bg-sky-100 text-sky-900 border border-sky-300'
                    }`}
                  >
                    {nextRound.size.toUpperCase()}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-lg ${
                      nextRound.primaryColor === 'Green'
                        ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                        : 'bg-rose-100 text-rose-900 border border-rose-300'
                    }`}
                  >
                    {nextRound.color.toUpperCase()}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-900 font-mono">
                    #{nextRound.number}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy('copy_next', formatPredictionText(nextRound, 'NEXT UPCOMING BET'))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg royal-blue-gradient text-white text-[11px] font-bold cursor-pointer shadow-sm"
                >
                  {copiedId === 'copy_next' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedId === 'copy_next' ? 'Copied!' : 'Copy Next'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Live Round Exposure KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="bg-white/10 border border-white/15 rounded-xl p-3">
            <div className="text-[10px] text-blue-200 uppercase font-bold">Active Round Bets</div>
            <div className="text-lg font-mono font-black">{exp.totalBetCount}</div>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-xl p-3">
            <div className="text-[10px] text-blue-200 uppercase font-bold">Total Stake</div>
            <div className="text-lg font-mono font-black">₹{exp.totalStake.toLocaleString()}</div>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-xl p-3">
            <div className="text-[10px] text-blue-200 uppercase font-bold">Projected Payout</div>
            <div className="text-lg font-mono font-black text-amber-300">
              ₹{exp.projectedPayout.toLocaleString()}
            </div>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-xl p-3">
            <div className="text-[10px] text-blue-200 uppercase font-bold">Owner Net P/L</div>
            <div
              className={`text-lg font-mono font-black ${
                exp.ownerNet >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {exp.ownerNet >= 0 ? '+' : ''}₹{exp.ownerNet.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* Upcoming 15 Rounds Prediction Schedule */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-blue-600" />
              Next 15 Upcoming WinGo 1 Min Rounds
            </h3>
            <p className="text-[11px] text-slate-500">
              Exact upcoming period numbers and outcomes synced live to the game server
            </p>
          </div>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-bold flex items-center gap-1">
            <ShieldAlert className="w-3 h-3" />
            Admin-Only Private View
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="py-2 pr-3">Period #</th>
                <th className="py-2 pr-3">Time (IST)</th>
                <th className="py-2 pr-3">Starts In</th>
                <th className="py-2 pr-3 text-center">Number</th>
                <th className="py-2 pr-3">Size</th>
                <th className="py-2 pr-3">Color</th>
                <th className="py-2 text-right">Copy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.upcomingPeriods.map((r, idx) => {
                const startIn = Math.max(0, remainingSeconds + idx * 60);
                return (
                  <tr
                    key={r.periodId}
                    className={idx === 0 ? 'bg-blue-50/70' : 'hover:bg-slate-50'}
                  >
                    <td className="py-2 pr-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {r.periodId}
                      {idx === 0 && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] font-sans font-bold">
                          NEXT
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-3 font-mono text-slate-600 whitespace-nowrap">
                      {r.endTime24h}
                    </td>
                    <td className="py-2 pr-3 font-mono text-blue-700 font-semibold whitespace-nowrap">
                      {formatMmSs(startIn)}
                    </td>
                    <td className="py-2 pr-3">
                      <div className="flex justify-center">
                        <span
                          className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-xs font-black shadow-sm ${getBallGradient(
                            r.number
                          )}`}
                        >
                          {r.number}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          r.size === 'Big'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {r.size}
                      </span>
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          r.primaryColor === 'Green'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {r.color}
                      </span>
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(
                            `up_${r.periodId}`,
                            formatPredictionText(r, idx === 0 ? 'NEXT UPCOMING BET' : `UPCOMING +${idx + 1} MIN`)
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-blue-100 text-slate-700 hover:text-blue-700 text-[10px] font-bold cursor-pointer"
                      >
                        {copiedId === `up_${r.periodId}` ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {copiedId === `up_${r.periodId}` ? 'Copied' : 'Copy'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Stakes Breakdown & Player Bets */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Live WinGo 1 Min Player Bets
            </h3>
            <p className="text-[11px] text-slate-500">
              Current round exposure by Color, Size &amp; Number, plus recent member bets
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setBetFilter('current')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                betFilter === 'current'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Current Round ({data.liveBets.filter((b) => b.periodId === cur.periodId).length})
            </button>
            <button
              type="button"
              onClick={() => setBetFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                betFilter === 'all'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Last 60 Min ({data.liveBets.length})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono">
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
            <div className="text-[10px] font-sans font-bold text-emerald-700">GREEN</div>
            <div className="font-extrabold text-emerald-900">₹{exp.bySelection.Green.toLocaleString()}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
            <div className="text-[10px] font-sans font-bold text-rose-700">RED</div>
            <div className="font-extrabold text-rose-900">₹{exp.bySelection.Red.toLocaleString()}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-purple-50 border border-purple-200">
            <div className="text-[10px] font-sans font-bold text-purple-700">VIOLET</div>
            <div className="font-extrabold text-purple-900">₹{exp.bySelection.Violet.toLocaleString()}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
            <div className="text-[10px] font-sans font-bold text-amber-700">BIG</div>
            <div className="font-extrabold text-amber-900">₹{exp.bySelection.Big.toLocaleString()}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200">
            <div className="text-[10px] font-sans font-bold text-sky-700">SMALL</div>
            <div className="font-extrabold text-sky-900">₹{exp.bySelection.Small.toLocaleString()}</div>
          </div>
        </div>

        {filteredBets.length === 0 ? (
          <div className="p-6 text-center rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
            No WinGo 1 Min player bets placed in this view yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[10px] uppercase text-slate-500 border-b border-slate-200">
                  <th className="py-2 pr-3">Period</th>
                  <th className="py-2 pr-3">Player</th>
                  <th className="py-2 pr-3">Pick</th>
                  <th className="py-2 pr-3">Stake</th>
                  <th className="py-2 pr-3">Projected / Paid</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBets.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="py-2 pr-3 font-mono text-slate-700 whitespace-nowrap">
                      {b.periodId}
                    </td>
                    <td className="py-2 pr-3">
                      <div className="font-bold text-slate-900">{b.userName}</div>
                      <div className="text-[10px] font-mono text-slate-500">
                        UID {b.uidNumber} · {b.mobile}
                      </div>
                    </td>
                    <td className="py-2 pr-3 font-bold text-blue-700 whitespace-nowrap">
                      {formatSelectionLabel(b.selection)}
                    </td>
                    <td className="py-2 pr-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                      ₹{b.amount.toLocaleString()}
                    </td>
                    <td className="py-2 pr-3 font-mono font-bold whitespace-nowrap">
                      {b.status === 'Pending' ? (
                        <span className={b.projectedWin ? 'text-emerald-700' : 'text-slate-400'}>
                          ₹{b.projectedPayout.toLocaleString()}
                        </span>
                      ) : (
                        <span className={b.status === 'Won' ? 'text-emerald-700' : 'text-slate-400'}>
                          ₹{b.payout.toLocaleString()}
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-right whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          b.status === 'Won'
                            ? 'bg-emerald-100 text-emerald-800'
                            : b.status === 'Lost'
                            ? 'bg-rose-100 text-rose-800'
                            : b.projectedWin
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {b.status === 'Pending' ? (b.projectedWin ? 'Will Win' : 'Will Lose') : b.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Last 30 Completed Rounds & Trend Analytics */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Last {stats.sampleCount} Completed Results &amp; Number Trend
            </h3>
            <p className="text-[11px] text-slate-500">
              Green {stats.greenCount} · Red {stats.redCount} · Violet {stats.violetCount} · Big {stats.bigCount} · Small {stats.smallCount}
            </p>
          </div>
          <input
            type="text"
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            placeholder="Filter period, color, size, digit..."
            className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 min-w-[200px]"
          />
        </div>

        {/* Digit Frequency Pills 0-9 */}
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
          {stats.digitCounts.map((cnt, digit) => (
            <div
              key={digit}
              className="flex flex-col items-center gap-1 p-2 rounded-xl bg-slate-50 border border-slate-200"
            >
              <span
                className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-xs font-black ${getBallGradient(
                  digit
                )}`}
              >
                {digit}
              </span>
              <span className="text-[10px] font-mono font-bold text-slate-700">{cnt}x</span>
              <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full"
                  style={{ width: `${Math.round((cnt / maxDigitCount) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[10px] uppercase text-slate-500 border-b border-slate-200">
                <th className="py-2 pr-3">Period #</th>
                <th className="py-2 pr-3">Time (IST)</th>
                <th className="py-2 pr-3 text-center">Number</th>
                <th className="py-2 pr-3">Size</th>
                <th className="py-2">Color</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredHistory.map((r) => (
                <tr key={r.periodId} className="hover:bg-slate-50">
                  <td className="py-2 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {r.periodId}
                  </td>
                  <td className="py-2 pr-3 font-mono text-slate-600 whitespace-nowrap">
                    {r.endTime24h}
                  </td>
                  <td className="py-2 pr-3">
                    <div className="flex justify-center">
                      <span
                        className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] font-black ${getBallGradient(
                          r.number
                        )}`}
                      >
                        {r.number}
                      </span>
                    </div>
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        r.size === 'Big' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800'
                      }`}
                    >
                      {r.size}
                    </span>
                  </td>
                  <td className="py-2 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        r.primaryColor === 'Green'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {r.color}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
