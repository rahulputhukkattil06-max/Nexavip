export type PredictionGameId = 'wingo' | 'trxwingo' | 'k3' | '5d';
export type MiniGameId =
  | 'aviator'
  | 'mines'
  | 'boom'
  | 'plinko'
  | 'coinflip'
  | 'minireel'
  | 'dice'
  | 'limbo'
  | 'hilo'
  | 'fishing'
  | 'roulette'
  | 'teenpatti'
  | 'baccarat'
  | 'blackjack'
  | 'rummy'
  | 'sabasports'
  | 'wickets'
  | 'kerala'
  | 'slots_boom'
  | 'slots_jili'
  | 'slots_pg'
  | 'slots_inout'
  | 'slots_jdb'
  | 'slots_pragmatic'
  | 'slots_fachai'
  | 'slots_tb';
export type AnyGameId = PredictionGameId | MiniGameId;
export type IntervalMinutes = 0.5 | 1 | 3 | 5 | 10;

export const GAME_CODES: Record<AnyGameId, string> = {
  wingo: '100',
  k3: '101',
  '5d': '102',
  trxwingo: '103',
  aviator: '106',
  boom: '107',
  mines: '110',
  plinko: '111',
  coinflip: '114',
  minireel: '115',
  dice: '116',
  limbo: '117',
  hilo: '118',
  fishing: '119',
  roulette: '120',
  teenpatti: '121',
  baccarat: '122',
  blackjack: '123',
  rummy: '124',
  sabasports: '125',
  wickets: '126',
  kerala: '127',
  slots_boom: '128',
  slots_jili: '129',
  slots_pg: '130',
  slots_inout: '131',
  slots_jdb: '132',
  slots_pragmatic: '133',
  slots_fachai: '134',
  slots_tb: '135',
};

export interface PeriodClockInfo {
  periodId: string;
  dateStr: string;
  clock24h: string;
  secondsRemaining: number;
  intervalMinutes: IntervalMinutes;
  periodIndex: number;
  dayStartMs: number;
}

const IST_OFFSET_MS = 19800000; // UTC+05:30

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function pad4(n: number): string {
  return String(n).padStart(4, '0');
}

export function get24HourClockParts(nowMs: number = Date.now()) {
  const shifted = new Date(nowMs + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = pad2(shifted.getUTCMonth() + 1);
  const day = pad2(shifted.getUTCDate());
  const hh = shifted.getUTCHours();
  const mm = shifted.getUTCMinutes();
  const ss = shifted.getUTCSeconds();
  return {
    dateStr: `${year}${month}${day}`,
    clock24h: `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`,
    hh,
    mm,
    ss,
    totalMinutesInDay: hh * 60 + mm,
    elapsedSecondsDay: hh * 3600 + mm * 60 + ss,
    dayStartMs: Date.UTC(year, shifted.getUTCMonth(), shifted.getUTCDate(), 0, 0, 0, 0) - IST_OFFSET_MS,
  };
}

export function format24hClock(now: number | Date = Date.now()): string {
  const ms = now instanceof Date ? now.getTime() : now;
  return get24HourClockParts(ms).clock24h;
}

export function compute24HourPeriod(
  gameId: AnyGameId,
  intervalMinutes: IntervalMinutes = 1,
  nowMs: number = Date.now()
): PeriodClockInfo {
  const parts = get24HourClockParts(nowMs);
  const gameCode = GAME_CODES[gameId] || '100';
  const intervalCode = intervalMinutes === 0.5 ? '00' : pad2(intervalMinutes);
  const slotSeconds = Math.round(intervalMinutes * 60);
  const periodIndex = Math.floor(parts.elapsedSecondsDay / slotSeconds) + 1;
  const elapsedSecondsInPeriod = parts.elapsedSecondsDay % slotSeconds;
  const secondsRemaining = Math.max(1, slotSeconds - elapsedSecondsInPeriod);

  return {
    periodId: `${parts.dateStr}${gameCode}${intervalCode}${pad4(periodIndex)}`,
    dateStr: parts.dateStr,
    clock24h: parts.clock24h,
    secondsRemaining,
    intervalMinutes,
    periodIndex,
    dayStartMs: parts.dayStartMs,
  };
}

export function getPreviousPeriodId(
  gameId: AnyGameId,
  intervalMinutes: IntervalMinutes,
  stepsBack: number,
  nowMs: number = Date.now()
): { periodId: string; endTime24h: string } {
  const slotSeconds = Math.round(intervalMinutes * 60);
  const slotMs = slotSeconds * 1000;
  const parts = get24HourClockParts(nowMs);
  const currentSlotIndex = Math.floor(parts.elapsedSecondsDay / slotSeconds);
  const targetSlotEndMs =
    parts.dayStartMs + (currentSlotIndex - (stepsBack - 1)) * slotMs;
  const sampleMs = targetSlotEndMs - 1000;
  const info = compute24HourPeriod(gameId, intervalMinutes, sampleMs);
  const endParts = get24HourClockParts(targetSlotEndMs);
  return {
    periodId: info.periodId,
    endTime24h: endParts.clock24h,
  };
}

export function getWingoColorForNumber(num: number): {
  primary: 'Green' | 'Red';
  violet: boolean;
  label: string;
} {
  if (num === 0) return { primary: 'Red', violet: true, label: 'Red + Violet' };
  if (num === 5) return { primary: 'Green', violet: true, label: 'Green + Violet' };
  if (num % 2 === 1) return { primary: 'Green', violet: false, label: 'Green' };
  return { primary: 'Red', violet: false, label: 'Red' };
}
