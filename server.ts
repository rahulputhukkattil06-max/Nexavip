import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import net from 'net';
import nodemailer from 'nodemailer';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { Pool, type PoolClient } from 'pg';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveListenPort(): number {
  const cliPortIdx = process.argv.indexOf('--port');
  if (cliPortIdx !== -1 && process.argv[cliPortIdx + 1]) {
    const parsed = Number(process.argv[cliPortIdx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT) || 3000;
  if (Number.isFinite(nginxPort) && nginxPort > 0 && envPort === nginxPort) {
    return defaultAppPort;
  }
  if (Number.isFinite(envPort) && envPort > 0) {
    return envPort;
  }
  return defaultAppPort;
}

const PORT = resolveListenPort();
const PERIOD_SEED = process.env.GAME_PERIOD_SEED || 'maharaj-24h-period-seed-v1';
const IP_SALT = process.env.IP_HASH_SALT || 'maharaj-ip-salt-v1';

const CUSTOM_DATA_DIR_SET = Boolean((process.env.DATA_DIR || '').trim());
const DATA_DIR = CUSTOM_DATA_DIR_SET
  ? path.resolve((process.env.DATA_DIR || '').trim())
  : path.resolve(__dirname, '.data');
const STORE_PATH = path.join(DATA_DIR, 'maharaj_store.json');
const STORE_BACKUP_PATH = path.join(DATA_DIR, 'maharaj_store.backup.json');
const STORE_LAST_GOOD_PATH = path.join(DATA_DIR, 'maharaj_store.last_good.json');

interface CredentialHash {
  salt: string;
  hash: string;
}

interface StoredTransaction {
  id: string;
  userId: string;
  type:
    | 'Signup Bonus'
    | 'Referral Bonus'
    | 'Withdrawal'
    | 'Deposit'
    | 'Game Bet'
    | 'Game Win'
    | 'Invite Wheel'
    | 'Daily Gift'
    | 'Gift Code'
    | 'Admin Adjustment'
    | 'Withdrawal Refund'
    | 'VIP Reward'
    | 'Attendance Bonus'
    | 'Invitation Bonus'
    | 'Activity Award'
    | 'Rebate Bonus'
    | 'Loss Relief'
    | 'Weekly Card'
    | 'Points Exchange';
  amount: number;
  status: 'Completed' | 'Pending' | 'Processing' | 'Approved' | 'Rejected' | 'Cancelled';
  description: string;
  walletAddress: string;
  txHash: string;
  createdAtMs: number;
}

interface StoredBeneficiary {
  id: string;
  type: 'BANK CARD' | 'UPI' | 'USDT';
  label: string;
  accountOrAddress: string;
  bankName?: string;
  holderName?: string;
  ifscCode?: string;
  boundAtMs?: number;
}

interface StoredDeposit {
  id: string;
  userId: string;
  method: 'UPI' | 'CRYPTO' | string;
  channel: string;
  amount: number;
  bonusAmount: number;
  bonusClaimRequested?: boolean;
  bonusOptOut?: boolean;
  totalCredited: number;
  referenceId: string;
  status: 'Completed' | 'Pending' | 'Rejected' | 'Cancelled';
  adminNote?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  autoVerified?: boolean;
  createdAtMs: number;
}

interface StoredGameBet {
  id: string;
  userId: string;
  gameId: string;
  periodId: string;
  selection: string;
  amount: number;
  multiplier: number;
  payout: number;
  status: 'Pending' | 'Won' | 'Lost';
  resultSummary?: string;
  createdAtMs: number;
}

interface StoredReferral {
  uid: string;
  fullName: string;
  bonusEarned: number;
  joinedAtMs: number;
}

interface StoredVipHistoryEntry {
  id: string;
  title: string;
  subtitle: string;
  expChange: number;
  createdAtMs: number;
}

interface StoredGiftClaim {
  code: string;
  amount: number;
  claimedAtMs: number;
}

interface StoredGiftCodeClaim {
  uid: string;
  uidNumber?: string;
  mobile?: string;
  claimedAtMs: number;
}

interface StoredGiftCode {
  code: string;
  amount: number;
  minDepositRequired?: number;
  maxClaims?: number;
  claims?: StoredGiftCodeClaim[];
  label?: string;
  claimedByUid?: string;
  claimedByMobile?: string;
  claimedAtMs?: number;
}

interface StoredPlatformPaymentConfig {
  upiId: string;
  upiMerchantName: string;
  usdtTrc20Address: string;
  usdtRateInr: number;
  supportChannelUrl: string;
  supportId?: string;
  officialChannelUrl?: string;
  officialChannelId?: string;
  customDomainUrl?: string;
  shortGameUrl?: string;
  shortDashboardUrl?: string;
  razorpayKeyId?: string;
  razorpayKeySecret?: string;
  razorpayWebhookSecret?: string;
}

interface StoredAuthLog {
  id: string;
  userId: string;
  uidNumber: string;
  phoneNumber: string;
  fullName: string;
  event: 'register' | 'login' | 'remember-login' | 'logout';
  timestampMs: number;
  ipHash?: string;
}

interface StoredPhoneUser {
  uid: string;
  uidNumber: string;
  fullName: string;
  email: string;
  country: string;
  mobile: string;
  normalizedPhone: string;
  passwordCreds: CredentialHash;
  balance: number;
  wagerRequired: number;
  totalWagered: number;
  firstDepositBonusClaimed: boolean;
  miningSpeed: number;
  planId: string;
  planName: string;
  adFree: boolean;
  planExpiresAt: string;
  lastClaimAt: number;
  nextClaimAt: number;
  lastLoginAtMs: number;
  lastLogoutAtMs?: number;
  adminUpdatedAtMs?: number;
  balanceUpdatedAtMs?: number;
  isOnline?: boolean;
  lastAuthEvent?: 'register' | 'login' | 'remember-login' | 'logout';
  depositClicksCount: number;
  lastDepositClickMs: number;
  vipExp: number;
  vipLevel: number;
  vipHistory: StoredVipHistoryEntry[];
  claimedVipLevelRewards?: number[];
  claimedVipMonthlyRewards?: string[];
  inviteSpins: number;
  inviteWheelAmount: number;
  inviteWheelCycleStartMs: number;
  inviteWheelSpinsInCycle: number;
  wheelIntroBoxOpened?: boolean;
  attendanceDays?: number;
  attendanceLastDate?: string;
  attendanceClaimedCount?: number;
  claimedInviteTiers?: number[];
  claimedMissionIds?: string[];
  dailyDepositAmount?: number;
  dailyBetAmount?: number;
  statsDateStr?: string;
  totalApprovedDeposits?: number;
  qualifyingInviteDepositsCount?: number;
  qualifiedForInviterBonus?: boolean;
  qualifiedValidSubordinate?: boolean;
  validSubordinatesCount?: number;
  points?: number;
  claimedPointChests?: number[];
  completedSocialMissions?: string[];
  claimedWeeklyDepositTiers?: number[];
  weeklyDepositAmount?: number;
  weeklyDepositWeekKey?: string;
  weeklyCard?: {
    tier: 300 | 1000 | 3000;
    dailyReward: number;
    purchasedAtMs: number;
    daysClaimed: number;
    lastClaimDate: string;
  } | null;
  claimedAgentInviteTiers?: number[];
  claimedBettingTasks?: string[];
  betByCategoryToday?: Record<string, number>;
  betByCategoryWeek?: Record<string, number>;
  betWeekKey?: string;
  dailyLossAmount?: number;
  lossReliefLastDate?: string;
  rebateAccrued?: number;
  totalRebateClaimed?: number;
  rebateTodayAmount?: number;
  wingoWinStreak?: number;
  claimedStreakTiers?: string[];
  keralaTickets?: Array<{
    id: string;
    lotteryName: string;
    drawCode: string;
    ticketNumber: string;
    amount: number;
    status: 'Won' | 'Lost';
    payout: number;
    createdAtMs: number;
  }>;
  apkBonusClaimed?: boolean;
  dailyGiftLastDate: string;
  giftClaims: StoredGiftClaim[];
  referralCode: string;
  referredBy: string;
  referralCount: number;
  referralEarnings: number;
  boostCountToday: number;
  boostLastDate: string;
  banned: boolean;
  emailVerified: boolean;
  registrationIpHash: string;
  createdAtMs: number;
}

interface StoredWithdrawal {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userUidNumber?: string;
  userMobile?: string;
  amount: number;
  walletAddress: string;
  methodType?: 'BANK CARD' | 'UPI' | 'USDT' | string;
  accountOrAddress?: string;
  bankName?: string;
  holderName?: string;
  ifscCode?: string;
  beneficiaryLabel?: string;
  status: 'Pending' | 'Processing' | 'Approved' | 'Rejected';
  adminNote: string;
  createdAtMs: number;
}

interface StoredPaymentProof {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  planId: string;
  planName: string;
  amountUsd: number;
  gatewayName: string;
  txHash: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  adminNote: string;
  createdAtMs: number;
}

interface StoredCasinoSession {
  sessionId: string;
  userId: string;
  gameUuid: string;
  currency: string;
  device: 'desktop' | 'mobile';
  launchUrl?: string;
  closed?: boolean;
  createdAtMs: number;
}

interface StoredCasinoTx {
  transactionId: string;
  localTxId: string;
  sessionId?: string;
  roundId?: string;
  gameUuid?: string;
  userId: string;
  action: 'bet' | 'win' | 'refund' | 'rollback';
  txType?: string;
  debitAmount: number;
  creditAmount: number;
  refundAmount: number;
  betTransactionId?: string;
  rollbackTransactions?: string[];
  rolledBack: boolean;
  createdAtMs: number;
}

interface StoreState {
  users: Record<string, StoredPhoneUser>;
  phoneIndex: Record<string, string>;
  referralCodeIndex: Record<string, string>;
  transactions: Record<string, StoredTransaction[]>;
  referrals: Record<string, StoredReferral[]>;
  beneficiaries: Record<string, StoredBeneficiary[]>;
  deposits: Record<string, StoredDeposit[]>;
  gameBets: Record<string, StoredGameBet[]>;
  withdrawals: StoredWithdrawal[];
  paymentProofs: StoredPaymentProof[];
  authLogs: StoredAuthLog[];
  registeredIpHashes: string[];
  paymentConfig: StoredPlatformPaymentConfig;
  giftCodes: StoredGiftCode[];
  deletedUserUids?: string[];
  sessionSecret?: string;
  adminCreds?: CredentialHash | null;
  casinoSessions?: Record<string, StoredCasinoSession>;
  casinoTxLog?: Record<string, StoredCasinoTx>;
}

const RETENTION_365D_MS = 365 * 24 * 60 * 60 * 1000;

function prune365Days<T extends { createdAtMs?: number; claimedAtMs?: number; timestampMs?: number }>(
  items: T[],
  maxItems: number = 100000,
  nowMs: number = Date.now()
): T[] {
  const cutoff = nowMs - RETENTION_365D_MS;
  return (items || [])
    .filter((item) => {
      const ts = Number(item?.createdAtMs ?? item?.timestampMs ?? item?.claimedAtMs ?? nowMs);
      return !Number.isFinite(ts) || ts >= cutoff;
    })
    .slice(0, maxItems);
}

const DEFAULT_PAYMENT_CONFIG: StoredPlatformPaymentConfig = {
  upiId: '8129383423@ibl',
  upiMerchantName: 'Maharaj Games',
  usdtTrc20Address: '0xe6583E5874F9A52a4A622F8b28Ba6fFB9E8f79Ec',
  usdtRateInr: 86,
  supportChannelUrl: 'https://t.me/maharajgamessupport',
  supportId: '@maharajgamessupport',
  officialChannelUrl: 'https://t.me/maharajoffical',
  officialChannelId: '@maharajoffical',
  customDomainUrl: (
    process.env.CUSTOM_DOMAIN_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    'https://maharajgames.online'
  ).trim().replace(/\/+$/, ''),
  shortGameUrl: 'https://tinyurl.com/28npyrta',
  shortDashboardUrl: 'https://tinyurl.com/2dncghqg',
  razorpayKeyId: '',
  razorpayKeySecret: '',
  razorpayWebhookSecret: '',
};

function sanitizeCustomDomainUrl(raw?: string): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  try {
    const normalized = /^https?:\/\//i.test(val) ? val : `https://${val}`;
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (isPrivateOrBlockedHost(parsed.hostname)) return '';
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return cleanPath && cleanPath !== '/'
      ? `${parsed.protocol}//${parsed.host}${cleanPath}`
      : `${parsed.protocol}//${parsed.host}`;
  } catch {
    return '';
  }
}

function getRazorpayCredentials() {
  const keyId = (process.env.RAZORPAY_KEY_ID || store.paymentConfig.razorpayKeyId || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || store.paymentConfig.razorpayKeySecret || '').trim();
  const webhookSecret = (
    process.env.RAZORPAY_WEBHOOK_SECRET ||
    store.paymentConfig.razorpayWebhookSecret ||
    ''
  ).trim();
  return {
    keyId,
    keySecret,
    webhookSecret,
    enabled: keyId.length > 0 && keySecret.length > 0,
  };
}

function isLegacyDomainUrl(raw?: string): boolean {
  const lower = String(raw || '').toLowerCase();
  return (
    !lower ||
    lower.includes('nexavip.duckdns.org') ||
    lower.includes('nexa-vip-347203283905.asia-southeast1.run.app') ||
    lower.includes('.onrender.com') ||
    lower.includes('ais-pre-m3senirv5jfpybiofzqbvz-216541795718.asia-southeast1.run.app') ||
    lower.includes('ais-dev-m3senirv5jfpybiofzqbvz-216541795718.asia-southeast1.run.app')
  );
}

function getPublicPaymentConfig() {
  const rzp = getRazorpayCredentials();
  const envDomain = sanitizeCustomDomainUrl(process.env.CUSTOM_DOMAIN_URL);
  const storedDomain = sanitizeCustomDomainUrl(store.paymentConfig.customDomainUrl);
  const activeDomain =
    (!isLegacyDomainUrl(storedDomain) ? storedDomain : '') ||
    (!isLegacyDomainUrl(envDomain) ? envDomain : '') ||
    sanitizeCustomDomainUrl(process.env.RENDER_EXTERNAL_URL) || 'https://maharajgames.online';
  return {
    upiId: store.paymentConfig.upiId,
    upiMerchantName: store.paymentConfig.upiMerchantName,
    usdtTrc20Address: store.paymentConfig.usdtTrc20Address,
    usdtRateInr: store.paymentConfig.usdtRateInr,
    supportChannelUrl: store.paymentConfig.supportChannelUrl || DEFAULT_PAYMENT_CONFIG.supportChannelUrl,
    supportId: store.paymentConfig.supportId || DEFAULT_PAYMENT_CONFIG.supportId,
    officialChannelUrl: store.paymentConfig.officialChannelUrl || DEFAULT_PAYMENT_CONFIG.officialChannelUrl,
    officialChannelId: store.paymentConfig.officialChannelId || DEFAULT_PAYMENT_CONFIG.officialChannelId,
    customDomainUrl: activeDomain,
    shortGameUrl: typeof store.paymentConfig.shortGameUrl === 'string' ? store.paymentConfig.shortGameUrl : '',
    shortDashboardUrl:
      typeof store.paymentConfig.shortDashboardUrl === 'string' ? store.paymentConfig.shortDashboardUrl : '',
    razorpayEnabled: rzp.enabled,
    razorpayKeyId: rzp.keyId,
    hasRazorpaySecret: rzp.keySecret.length > 0,
    hasRazorpayWebhookSecret: rzp.webhookSecret.length > 0,
  };
}

const shortLinkCache = new Map<string, string>();

async function shortenExternalUrl(
  longUrl: string,
  provider: 'isgd' | 'tinyurl' = 'tinyurl',
  customAlias?: string
): Promise<string> {
  const cleanUrl = sanitizeCustomDomainUrl(longUrl);
  if (!cleanUrl) {
    throw new Error('Invalid public URL for shortening.');
  }
  const cleanAlias = (customAlias || '').trim().replace(/[^a-zA-Z0-9_]/g, '').slice(0, 30);
  const cacheKey = `${provider}|${cleanAlias}|${cleanUrl}`;
  const cached = shortLinkCache.get(cacheKey);
  if (cached) return cached;

  const tryIsGd = async (): Promise<string> => {
    const endpoint =
      `https://is.gd/create.php?format=simple&url=${encodeURIComponent(cleanUrl)}` +
      (cleanAlias ? `&shorturl=${encodeURIComponent(cleanAlias)}` : '');
    const resp = await fetch(endpoint, { signal: AbortSignal.timeout(7000) });
    const text = (await resp.text()).trim();
    if (!resp.ok || !/^https?:\/\/is\.gd\//i.test(text)) {
      throw new Error(text || 'is.gd shortening failed');
    }
    return text;
  };

  const tryTinyUrl = async (): Promise<string> => {
    const endpoint = `https://tinyurl.com/api-create.php?url=${encodeURIComponent(cleanUrl)}`;
    const resp = await fetch(endpoint, { signal: AbortSignal.timeout(7000) });
    const text = (await resp.text()).trim();
    if (!resp.ok || !/^https?:\/\/tinyurl\.com\//i.test(text)) {
      throw new Error(text || 'TinyURL shortening failed');
    }
    return text;
  };

  let result = '';
  if (provider === 'tinyurl') {
    try {
      result = await tryTinyUrl();
    } catch {
      result = await tryIsGd();
    }
  } else {
    try {
      result = await tryIsGd();
    } catch (err) {
      if (cleanAlias) {
        throw err instanceof Error ? err : new Error('Custom alias is unavailable on is.gd.');
      }
      result = await tryTinyUrl();
    }
  }

  shortLinkCache.set(cacheKey, result);
  return result;
}

const DEPOSIT_BONUS_TIERS = [
  { depositAmount: 100, bonusAmount: 28 },
  { depositAmount: 200, bonusAmount: 56 },
  { depositAmount: 300, bonusAmount: 80 },
  { depositAmount: 500, bonusAmount: 100 },
  { depositAmount: 1000, bonusAmount: 200 },
  { depositAmount: 2000, bonusAmount: 350 },
  { depositAmount: 3000, bonusAmount: 500 },
  { depositAmount: 5000, bonusAmount: 1250 },
];

function computeDepositBonus(amount: number): number {
  const num = Number(amount);
  if (!Number.isFinite(num) || num < 100) return 0;
  let bonus = 0;
  for (const tier of DEPOSIT_BONUS_TIERS) {
    if (num >= tier.depositAmount) {
      bonus = tier.bonusAmount;
    }
  }
  return bonus;
}

function creditApprovedDeposit(
  user: StoredPhoneUser,
  dep: StoredDeposit,
  note: string,
  autoVerified: boolean = false
): boolean {
  if (dep.status === 'Completed') return false;
  normalizeUserRecord(user, store.users);
  const now = Date.now();
  ensureUserDailyStats(user, now);

  const actualBonus = dep.bonusOptOut ? 0 : computeDepositBonus(dep.amount);
  const wagerAdded = Number((dep.amount + actualBonus).toFixed(2));

  dep.bonusAmount = actualBonus;
  dep.totalCredited = Number((dep.amount + actualBonus).toFixed(2));
  dep.status = 'Completed';
  dep.adminNote = note;
  dep.autoVerified = autoVerified;

  user.firstDepositBonusClaimed = true;
  user.balance = Number((user.balance + dep.totalCredited).toFixed(2));
  user.wagerRequired = Number(((user.wagerRequired || 0) + wagerAdded).toFixed(2));
  user.balanceUpdatedAtMs = now;
  user.adminUpdatedAtMs = now;
  user.totalApprovedDeposits = Number(((user.totalApprovedDeposits || 0) + dep.amount).toFixed(2));
  user.dailyDepositAmount = Number(((user.dailyDepositAmount || 0) + dep.amount).toFixed(2));
  user.weeklyDepositAmount = Number(((user.weeklyDepositAmount || 0) + dep.amount).toFixed(2));

  if (
    user.referredBy &&
    store.users[user.referredBy] &&
    !user.qualifiedForInviterBonus &&
    (user.totalApprovedDeposits || 0) >= 100
  ) {
    user.qualifiedForInviterBonus = true;
    const inviter = normalizeUserRecord(store.users[user.referredBy], store.users);
    inviter.qualifyingInviteDepositsCount = (inviter.qualifyingInviteDepositsCount || 0) + 1;
  }
  syncValidSubordinateQualification(user);

  const userTxs = store.transactions[user.uid] || [];
  const matchingTx = userTxs.find((t) => t.id === dep.id);
  const desc = `${dep.method} (${dep.channel}) ₹${dep.amount}${
    dep.bonusAmount > 0 ? ` + ₹${dep.bonusAmount} bonus` : ''
  } — Completed`;
  if (matchingTx) {
    matchingTx.status = 'Completed';
    matchingTx.amount = dep.totalCredited;
    matchingTx.txHash = dep.referenceId;
    matchingTx.walletAddress = dep.referenceId;
    matchingTx.description = desc;
  } else {
    const newTx: StoredTransaction = {
      id: dep.id,
      userId: user.uid,
      type: 'Deposit',
      amount: dep.totalCredited,
      status: 'Completed',
      description: desc,
      walletAddress: dep.referenceId,
      txHash: dep.referenceId,
      createdAtMs: now,
    };
    store.transactions[user.uid] = prune365Days([newTx, ...userTxs], 25000, now);
  }
  return true;
}

const WITHDRAW_PROCESSING_MS = 30 * 60 * 1000;
const WHEEL_CYCLE_MS = 72 * 60 * 60 * 1000;
const WHEEL_REQUIRED_SPINS = 14;
const IST_OFFSET_MS = 19800000; // UTC+05:30
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function randomWheelInitAmount(): number {
  return Number((197 + crypto.randomInt(0, 201) / 100).toFixed(2));
}

function generateUniqueUidNumber(existingUsers: Record<string, StoredPhoneUser>): string {
  const used = new Set(Object.values(existingUsers).map((u) => u.uidNumber).filter(Boolean));
  for (let i = 0; i < 40; i++) {
    const candidate = String(100000 + crypto.randomInt(0, 899999));
    if (!used.has(candidate)) return candidate;
  }
  return String(Date.now()).slice(-6);
}

function calculateVipLevel(vipExp: number): number {
  if (vipExp >= 5000000) return 10;
  if (vipExp >= 3500000) return 9;
  if (vipExp >= 2500000) return 8;
  if (vipExp >= 1500000) return 7;
  if (vipExp >= 800000) return 6;
  if (vipExp >= 300000) return 5;
  if (vipExp >= 100000) return 4;
  if (vipExp >= 30000) return 3;
  if (vipExp >= 10000) return 2;
  if (vipExp >= 3000) return 1;
  return 0;
}

const VIP_LEVEL_REWARDS: Record<number, number> = {
  1: 60,
  2: 180,
  3: 690,
  4: 1690,
  5: 4888,
  6: 9888,
  7: 16888,
  8: 28888,
  9: 48888,
  10: 88888,
};

const VIP_MONTHLY_REWARDS: Record<number, number> = {
  1: 30,
  2: 60,
  3: 180,
  4: 480,
  5: 1200,
  6: 2500,
  7: 4500,
  8: 8000,
  9: 15000,
  10: 30000,
};

const VIP_REBATE_RATES: Record<number, number> = {
  0: 0.0005,
  1: 0.0005,
  2: 0.0005,
  3: 0.001,
  4: 0.001,
  5: 0.001,
  6: 0.0015,
  7: 0.0015,
  8: 0.0015,
  9: 0.002,
  10: 0.003,
};

function getIstDateStr(nowMs: number = Date.now()): string {
  return new Date(nowMs + IST_OFFSET_MS).toISOString().slice(0, 10);
}

function getWeekKeyIST(nowMs: number = Date.now()): string {
  const shifted = new Date(nowMs + IST_OFFSET_MS);
  const day = shifted.getUTCDay(); // 0 Sun..6 Sat
  const diffToThursday = (day + 3) % 7; // Weekly tasks reset Thursdays
  const thursdayMs = shifted.getTime() - diffToThursday * 86400000;
  return new Date(thursdayMs).toISOString().slice(0, 10);
}

function getGameCategory(gameId: string): 'lottery' | 'slots' | 'casino' | 'rummy' | 'sports' {
  if (gameId === 'wingo' || gameId === 'trxwingo' || gameId === 'k3' || gameId === '5d' || gameId === 'kerala') {
    return 'lottery';
  }
  if (gameId === 'roulette' || gameId === 'teenpatti' || gameId === 'baccarat' || gameId === 'blackjack') {
    return 'casino';
  }
  if (gameId === 'rummy') return 'rummy';
  if (gameId === 'sabasports' || gameId === 'wickets') return 'sports';
  return 'slots';
}

function syncValidSubordinateQualification(user: StoredPhoneUser) {
  if (
    user.referredBy &&
    store.users[user.referredBy] &&
    !user.qualifiedValidSubordinate &&
    (user.totalApprovedDeposits || 0) >= 100 &&
    (user.totalWagered || 0) >= 200
  ) {
    user.qualifiedValidSubordinate = true;
    const inviter = normalizeUserRecord(store.users[user.referredBy], store.users);
    inviter.validSubordinatesCount = (inviter.validSubordinatesCount || 0) + 1;
  }
}

const SPECIAL_DEP500_GIFT_CODES: ReadonlyArray<StoredGiftCode> = [
  {
    code: 'MG500K7A9',
    amount: 100,
    minDepositRequired: 500,
    maxClaims: 15,
    label: '₹500 Deposit VIP Gift (15 Members)',
  },
  {
    code: 'MG500P4X2',
    amount: 100,
    minDepositRequired: 500,
    maxClaims: 15,
    label: '₹500 Deposit VIP Gift (15 Members)',
  },
  {
    code: 'MG500R8M5',
    amount: 100,
    minDepositRequired: 500,
    maxClaims: 15,
    label: '₹500 Deposit VIP Gift (15 Members)',
  },
];

function getGiftMaxClaims(g: StoredGiftCode): number {
  return typeof g.maxClaims === 'number' && g.maxClaims >= 1 ? Math.floor(g.maxClaims) : 1;
}

function getGiftClaims(g: StoredGiftCode): StoredGiftCodeClaim[] {
  if (Array.isArray(g.claims) && g.claims.length > 0) return g.claims;
  if (g.claimedByUid) {
    return [
      {
        uid: g.claimedByUid,
        mobile: g.claimedByMobile,
        claimedAtMs: g.claimedAtMs || 0,
      },
    ];
  }
  return [];
}

function isGiftCodeFullyClaimed(g: StoredGiftCode): boolean {
  const maxClaims = getGiftMaxClaims(g);
  return getGiftClaims(g).length >= maxClaims;
}

function seed100GiftCodes(existing: StoredGiftCode[]): StoredGiftCode[] {
  const existingList = Array.isArray(existing) ? existing : [];
  const byCode = new Map<string, StoredGiftCode>();
  for (const c of existingList) {
    if (c && c.code) {
      byCode.set(c.code.toUpperCase(), { ...c, code: c.code.toUpperCase() });
    }
  }

  const specials: StoredGiftCode[] = SPECIAL_DEP500_GIFT_CODES.map((spec) => {
    const found = byCode.get(spec.code);
    if (found) {
      byCode.delete(spec.code);
      return {
        ...found,
        code: spec.code,
        amount: spec.amount,
        minDepositRequired: spec.minDepositRequired,
        maxClaims: spec.maxClaims,
        label: spec.label,
        claims: Array.isArray(found.claims) ? found.claims : [],
      };
    }
    return {
      ...spec,
      claims: [],
    };
  });

  const others = Array.from(byCode.values());
  const usedSet = new Set<string>([
    ...specials.map((c) => c.code),
    ...others.map((c) => c.code),
  ]);
  const amounts = [10, 18, 25, 38, 50, 88, 100];
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  while (others.length < 100) {
    let body = '';
    for (let i = 0; i < 8; i++) {
      body += alphabet[crypto.randomInt(0, alphabet.length)];
    }
    const code = `MG${body}`;
    if (usedSet.has(code)) continue;
    usedSet.add(code);
    others.push({
      code,
      amount: amounts[others.length % amounts.length],
    });
  }
  return [...specials, ...others];
}

function normalizeUserRecord(u: StoredPhoneUser, allUsers: Record<string, StoredPhoneUser>): StoredPhoneUser {
  if (!u.uidNumber) u.uidNumber = generateUniqueUidNumber(allUsers);
  if (typeof u.lastLoginAtMs !== 'number') u.lastLoginAtMs = u.createdAtMs || Date.now();
  if (typeof u.depositClicksCount !== 'number') u.depositClicksCount = 0;
  if (typeof u.lastDepositClickMs !== 'number') u.lastDepositClickMs = 0;
  if (typeof u.vipExp !== 'number') u.vipExp = 0;
  const computedVip = calculateVipLevel(u.vipExp);
  if (typeof u.vipLevel !== 'number') {
    u.vipLevel = computedVip;
  } else {
    u.vipLevel = Math.max(u.vipLevel, computedVip);
  }
  if (!Array.isArray(u.vipHistory)) u.vipHistory = [];
  if (!Array.isArray(u.claimedVipLevelRewards)) u.claimedVipLevelRewards = [];
  if (!Array.isArray(u.claimedVipMonthlyRewards)) u.claimedVipMonthlyRewards = [];
  if (typeof u.inviteSpins !== 'number') u.inviteSpins = 0;
  if (typeof u.wagerRequired !== 'number') u.wagerRequired = 0;
  if (typeof u.totalWagered !== 'number') u.totalWagered = 0;
  if (typeof u.firstDepositBonusClaimed !== 'boolean') u.firstDepositBonusClaimed = false;
  if (typeof u.inviteWheelSpinsInCycle !== 'number') u.inviteWheelSpinsInCycle = 0;
  if (typeof u.inviteWheelCycleStartMs !== 'number' || u.inviteWheelCycleStartMs <= 0) {
    u.inviteWheelCycleStartMs = u.createdAtMs || Date.now();
  }
  if (typeof u.inviteWheelAmount !== 'number' || u.inviteWheelAmount < 197 || u.inviteWheelAmount >= 200) {
    u.inviteWheelAmount = randomWheelInitAmount();
  }
  if (typeof u.wheelIntroBoxOpened !== 'boolean') u.wheelIntroBoxOpened = false;
  if (typeof u.attendanceDays !== 'number') u.attendanceDays = 0;
  if (typeof u.attendanceLastDate !== 'string') u.attendanceLastDate = '';
  if (typeof u.attendanceClaimedCount !== 'number') u.attendanceClaimedCount = u.attendanceDays > 0 ? u.attendanceDays : 0;
  if (!Array.isArray(u.claimedInviteTiers)) u.claimedInviteTiers = [];
  if (!Array.isArray(u.claimedMissionIds)) u.claimedMissionIds = [];
  if (typeof u.dailyDepositAmount !== 'number') u.dailyDepositAmount = 0;
  if (typeof u.dailyBetAmount !== 'number') u.dailyBetAmount = 0;
  if (typeof u.statsDateStr !== 'string') u.statsDateStr = '';
  if (typeof u.totalApprovedDeposits !== 'number') u.totalApprovedDeposits = 0;
  if (typeof u.qualifyingInviteDepositsCount !== 'number') u.qualifyingInviteDepositsCount = 0;
  if (typeof u.dailyGiftLastDate !== 'string') u.dailyGiftLastDate = '';
  if (!Array.isArray(u.giftClaims)) u.giftClaims = [];
  if (typeof u.validSubordinatesCount !== 'number') u.validSubordinatesCount = u.qualifyingInviteDepositsCount || 0;
  if (typeof u.points !== 'number') u.points = 0;
  if (!Array.isArray(u.claimedPointChests)) u.claimedPointChests = [];
  if (!Array.isArray(u.completedSocialMissions)) u.completedSocialMissions = [];
  if (!Array.isArray(u.claimedWeeklyDepositTiers)) u.claimedWeeklyDepositTiers = [];
  if (typeof u.weeklyDepositAmount !== 'number') u.weeklyDepositAmount = 0;
  if (typeof u.weeklyDepositWeekKey !== 'string') u.weeklyDepositWeekKey = '';
  if (u.weeklyCard === undefined) u.weeklyCard = null;
  if (!Array.isArray(u.claimedAgentInviteTiers)) u.claimedAgentInviteTiers = [];
  if (!Array.isArray(u.claimedBettingTasks)) u.claimedBettingTasks = [];
  if (!u.betByCategoryToday || typeof u.betByCategoryToday !== 'object') u.betByCategoryToday = {};
  if (!u.betByCategoryWeek || typeof u.betByCategoryWeek !== 'object') u.betByCategoryWeek = {};
  if (typeof u.betWeekKey !== 'string') u.betWeekKey = '';
  if (typeof u.dailyLossAmount !== 'number') u.dailyLossAmount = 0;
  if (typeof u.lossReliefLastDate !== 'string') u.lossReliefLastDate = '';
  if (typeof u.rebateAccrued !== 'number') u.rebateAccrued = 0;
  if (typeof u.totalRebateClaimed !== 'number') u.totalRebateClaimed = 0;
  if (typeof u.rebateTodayAmount !== 'number') u.rebateTodayAmount = 0;
  if (typeof u.wingoWinStreak !== 'number') u.wingoWinStreak = 0;
  if (!Array.isArray(u.claimedStreakTiers)) u.claimedStreakTiers = [];
  if (!Array.isArray(u.keralaTickets)) u.keralaTickets = [];
  if (typeof u.apkBonusClaimed !== 'boolean') u.apkBonusClaimed = false;
  return u;
}

function ensureUserDailyStats(u: StoredPhoneUser, nowMs: number = Date.now()) {
  const todayStr = getIstDateStr(nowMs);
  const weekKey = getWeekKeyIST(nowMs);
  if (u.statsDateStr !== todayStr) {
    u.statsDateStr = todayStr;
    u.dailyDepositAmount = 0;
    u.dailyBetAmount = 0;
    u.dailyLossAmount = 0;
    u.rebateTodayAmount = 0;
    u.betByCategoryToday = {};
    u.claimedMissionIds = [];
    u.claimedBettingTasks = (u.claimedBettingTasks || []).filter((k) => k.startsWith('weekly:'));
  }
  if (u.betWeekKey !== weekKey) {
    u.betWeekKey = weekKey;
    u.betByCategoryWeek = {};
    u.claimedBettingTasks = (u.claimedBettingTasks || []).filter((k) => !k.startsWith('weekly:'));
  }
  if (u.weeklyDepositWeekKey !== weekKey) {
    u.weeklyDepositWeekKey = weekKey;
    u.weeklyDepositAmount = 0;
    u.claimedWeeklyDepositTiers = [];
  }
}

function parseStoreCandidate(filePath: string): Partial<StoreState> | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw || !raw.trim()) return null;
    const parsed = JSON.parse(raw) as Partial<StoreState>;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function isLegacyOldAccount(u: Partial<StoredPhoneUser> | undefined | null): boolean {
  if (!u || typeof u !== 'object') return false;
  const refUpper = String(u.referralCode || '').toUpperCase();
  const emailLower = String(u.email || '').toLowerCase();
  return (
    refUpper.startsWith('TWX') ||
    refUpper.startsWith('NX') ||
    emailLower.endsWith('@twixmining') ||
    emailLower.endsWith('@nexavip')
  );
}

function scoreStoreCandidate(c: Partial<StoreState>): number {
  const userCount = c.users && typeof c.users === 'object' ? Object.keys(c.users).length : 0;
  const depCount =
    c.deposits && typeof c.deposits === 'object'
      ? Object.values(c.deposits).reduce((acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0), 0)
      : 0;
  const wdCount = Array.isArray(c.withdrawals) ? c.withdrawals.length : 0;
  const txCount =
    c.transactions && typeof c.transactions === 'object'
      ? Object.values(c.transactions).reduce((acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0), 0)
      : 0;
  return userCount * 100000 + depCount * 1000 + wdCount * 1000 + txCount;
}

function loadStore(): StoreState {
  const candidates = [
    parseStoreCandidate(STORE_PATH),
    parseStoreCandidate(STORE_BACKUP_PATH),
    parseStoreCandidate(STORE_LAST_GOOD_PATH),
  ].filter((c): c is Partial<StoreState> => c !== null);
  candidates.sort((a, b) => scoreStoreCandidate(b) - scoreStoreCandidate(a));
  const parsed = candidates[0] || null;
  if (parsed) {
    try {
      const users = parsed.users || {};
      const legacyUids = new Set<string>();
      for (const key of Object.keys(users)) {
        if (isLegacyOldAccount(users[key])) {
          legacyUids.add(key);
          delete users[key];
          continue;
        }
        normalizeUserRecord(users[key], users);
        // Backfill totalApprovedDeposits from historical completed deposits if unset
        const depSum = (parsed.deposits?.[key] || [])
          .filter((d) => d.status === 'Completed')
          .reduce((acc, d) => acc + (d.amount || 0), 0);
        if ((users[key].totalApprovedDeposits || 0) < depSum) {
          users[key].totalApprovedDeposits = Number(depSum.toFixed(2));
        }
      }
      const loadedCfg: StoredPlatformPaymentConfig = {
        ...DEFAULT_PAYMENT_CONFIG,
        ...(parsed.paymentConfig || {}),
      };
      if (
        !loadedCfg.upiId ||
        loadedCfg.upiId === 'nexavip.pay@okaxis' ||
        loadedCfg.upiId === 'thejus1718@okhdfcbank'
      ) {
        loadedCfg.upiId = DEFAULT_PAYMENT_CONFIG.upiId;
      }
      if (
        !loadedCfg.upiMerchantName ||
        loadedCfg.upiMerchantName === 'Nexa VIP Pay' ||
        loadedCfg.upiMerchantName === 'Thejus'
      ) {
        loadedCfg.upiMerchantName = DEFAULT_PAYMENT_CONFIG.upiMerchantName;
      }
      if (!loadedCfg.usdtTrc20Address || loadedCfg.usdtTrc20Address === 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE') {
        loadedCfg.usdtTrc20Address = DEFAULT_PAYMENT_CONFIG.usdtTrc20Address;
      }
      if (
        !loadedCfg.supportChannelUrl ||
        loadedCfg.supportChannelUrl.includes('nexavip_official') ||
        loadedCfg.supportChannelUrl.includes('Nexavipsupport')
      ) {
        loadedCfg.supportChannelUrl = DEFAULT_PAYMENT_CONFIG.supportChannelUrl;
      }
      if (!loadedCfg.supportId || loadedCfg.supportId === '@Nexavipsupport') {
        loadedCfg.supportId = DEFAULT_PAYMENT_CONFIG.supportId;
      }
      if (!loadedCfg.officialChannelUrl || loadedCfg.officialChannelUrl.includes('nexavip')) {
        loadedCfg.officialChannelUrl = DEFAULT_PAYMENT_CONFIG.officialChannelUrl;
      }
      if (!loadedCfg.officialChannelId) {
        loadedCfg.officialChannelId = DEFAULT_PAYMENT_CONFIG.officialChannelId;
      }
      if (isLegacyDomainUrl(loadedCfg.customDomainUrl)) {
        loadedCfg.customDomainUrl = DEFAULT_PAYMENT_CONFIG.customDomainUrl;
      }
      if (
        !loadedCfg.shortGameUrl ||
        loadedCfg.shortGameUrl.includes('is.gd/') ||
        loadedCfg.shortGameUrl === 'https://tinyurl.com/22hgjzvk' ||
        loadedCfg.shortGameUrl === 'https://tinyurl.com/29wvkhdy'
      ) {
        loadedCfg.shortGameUrl = DEFAULT_PAYMENT_CONFIG.shortGameUrl;
      }
      if (
        !loadedCfg.shortDashboardUrl ||
        loadedCfg.shortDashboardUrl.includes('is.gd/') ||
        loadedCfg.shortDashboardUrl === 'https://tinyurl.com/273dbyf9' ||
        loadedCfg.shortDashboardUrl === 'https://tinyurl.com/2d24aa5f'
      ) {
        loadedCfg.shortDashboardUrl = DEFAULT_PAYMENT_CONFIG.shortDashboardUrl;
      }
      const rebuiltPhoneIndex: Record<string, string> = {};
      const rebuiltRefIndex: Record<string, string> = {};
      for (const u of Object.values(users)) {
        if (u.normalizedPhone) rebuiltPhoneIndex[u.normalizedPhone] = u.uid;
        if (u.referralCode) rebuiltRefIndex[u.referralCode.toUpperCase()] = u.uid;
      }
      return {
        users,
        phoneIndex: rebuiltPhoneIndex,
        referralCodeIndex: rebuiltRefIndex,
        transactions: parsed.transactions || {},
        referrals: parsed.referrals || {},
        beneficiaries: parsed.beneficiaries || {},
        deposits: parsed.deposits || {},
        gameBets: parsed.gameBets || {},
        withdrawals: (parsed.withdrawals || []).filter((w) => !legacyUids.has(w.userId)),
        paymentProofs: parsed.paymentProofs || [],
        authLogs: Array.isArray(parsed.authLogs)
          ? prune365Days(parsed.authLogs.filter((l) => !legacyUids.has(l.userId)), 100000)
          : [],
        registeredIpHashes: parsed.registeredIpHashes || [],
        paymentConfig: loadedCfg,
        giftCodes: seed100GiftCodes(parsed.giftCodes || []),
        deletedUserUids: Array.isArray(parsed.deletedUserUids)
          ? parsed.deletedUserUids.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, 5000)
          : [],
        sessionSecret: typeof parsed.sessionSecret === 'string' && parsed.sessionSecret ? parsed.sessionSecret : undefined,
        adminCreds: parsed.adminCreds || null,
        casinoSessions: parsed.casinoSessions && typeof parsed.casinoSessions === 'object' ? parsed.casinoSessions : {},
        casinoTxLog: parsed.casinoTxLog && typeof parsed.casinoTxLog === 'object' ? parsed.casinoTxLog : {},
      };
    } catch {
      // Fallback to clean store
    }
  }
  return {
    users: {},
    phoneIndex: {},
    referralCodeIndex: {},
    transactions: {},
    referrals: {},
    beneficiaries: {},
    deposits: {},
    gameBets: {},
    withdrawals: [],
    paymentProofs: [],
    authLogs: [],
    registeredIpHashes: [],
    paymentConfig: { ...DEFAULT_PAYMENT_CONFIG },
    giftCodes: seed100GiftCodes([]),
    deletedUserUids: [],
    sessionSecret: crypto.randomBytes(32).toString('hex'),
    adminCreds: null,
    casinoSessions: {},
    casinoTxLog: {},
  };
}

const store = loadStore();
const registeredIpHashes = new Set<string>(store.registeredIpHashes);

function getSessionSecret(): string {
  const envSecret = (process.env.ADMIN_SESSION_SECRET || '').trim();
  if (envSecret) return envSecret;
  if (!store.sessionSecret) {
    store.sessionSecret = crypto.randomBytes(32).toString('hex');
    saveStore();
  }
  return store.sessionSecret;
}

function syncWheelCycle(user: StoredPhoneUser, nowMs: number): boolean {
  normalizeUserRecord(user, store.users);
  if (
    user.inviteWheelCycleStartMs > 0 &&
    nowMs - user.inviteWheelCycleStartMs >= WHEEL_CYCLE_MS &&
    user.inviteWheelSpinsInCycle < WHEEL_REQUIRED_SPINS
  ) {
    user.inviteWheelCycleStartMs = nowMs;
    user.inviteWheelSpinsInCycle = 0;
    user.inviteWheelAmount = randomWheelInitAmount();
    user.wheelIntroBoxOpened = false;
    return true;
  }
  return false;
}

function syncTimeouts(nowMs: number = Date.now()) {
  let dirty = false;

  // Silent transition of Pending withdrawals to Processing after 30 min (no auto-approval or auto-rejection)
  for (const wd of store.withdrawals) {
    if (wd.status === 'Pending' && nowMs - wd.createdAtMs >= WITHDRAW_PROCESSING_MS) {
      wd.status = 'Processing';
      const tx = (store.transactions[wd.userId] || []).find((t) => t.id === wd.id);
      if (tx) {
        tx.status = 'Processing';
        tx.description = `Withdrawal ₹${wd.amount} — Processing`;
      }
      dirty = true;
    }
  }

  for (const user of Object.values(store.users)) {
    if (syncWheelCycle(user, nowMs)) {
      dirty = true;
    }
  }

  if (dirty) saveStore();
}

const adminSseClients = new Set<express.Response>();
let pendingAdminBroadcastTimer: ReturnType<typeof setTimeout> | null = null;
let latestBroadcastReason = 'update';

function broadcastAdminUpdate(reason: string = 'update') {
  latestBroadcastReason = reason;
  if (adminSseClients.size === 0) return;
  if (pendingAdminBroadcastTimer) return;
  pendingAdminBroadcastTimer = setTimeout(() => {
    pendingAdminBroadcastTimer = null;
    const payload = JSON.stringify({
      type: 'update',
      reason: latestBroadcastReason,
      ts: Date.now(),
      totalUsers: Object.keys(store.users).length,
    });
    for (const client of adminSseClients) {
      try {
        client.write(`event: update\ndata: ${payload}\n\n`);
      } catch {
        adminSseClients.delete(client);
      }
    }
  }, 800);
}

function getExistingBackupUserCount(filePath: string): number {
  const existing = parseStoreCandidate(filePath);
  if (!existing || !existing.users || typeof existing.users !== 'object') return 0;
  return Object.keys(existing.users).length;
}

function writeJsonAtomic(targetPath: string, serialized: string) {
  const tmpPath = `${targetPath}.tmp`;
  fs.writeFileSync(tmpPath, serialized, 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

function saveStore(reason: string = 'save') {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    store.registeredIpHashes = Array.from(registeredIpHashes);
    const serialized = JSON.stringify(store);
    const currentUserCount = Object.keys(store.users).length;
    const allowShrink = reason === 'reset' || reason === 'admin_delete';

    writeJsonAtomic(STORE_PATH, serialized);

    const existingBackupUsers = getExistingBackupUserCount(STORE_BACKUP_PATH);
    if (allowShrink || currentUserCount >= existingBackupUsers) {
      writeJsonAtomic(STORE_BACKUP_PATH, serialized);
    }

    if (reason === 'reset') {
      writeJsonAtomic(STORE_LAST_GOOD_PATH, serialized);
    } else if (currentUserCount > 0) {
      const existingLastGoodUsers = getExistingBackupUserCount(STORE_LAST_GOOD_PATH);
      if (allowShrink || currentUserCount >= existingLastGoodUsers) {
        writeJsonAtomic(STORE_LAST_GOOD_PATH, serialized);
      }
    }
  } catch (err) {
    console.error('[maharaj_store] saveStore error:', err);
  }
  broadcastAdminUpdate(reason);
  if (reason !== 'init' && reason !== 'pg_restore') {
    schedulePostgresSync(reason);
  }
}

// ==========================================
// ZERO-GOOGLE 365-DAY POSTGRESQL PERSISTENCE
// (Auto-enabled whenever DATABASE_URL is set — Neon, Supabase, Render Postgres, etc.)
// ==========================================
function sanitizeDatabaseUrl(raw: string): string {
  let cleaned = (raw || '').trim();
  if (/^DATABASE_URL\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace(/^DATABASE_URL\s*=\s*/i, '').trim();
  }
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}

const DATABASE_URL = sanitizeDatabaseUrl(process.env.DATABASE_URL || '');
let pgPool: Pool | null = null;
let pgConnected = false;
let pgRetryTimer: ReturnType<typeof setTimeout> | null = null;
let pgLastSyncAtMs: number | null = null;
let pgLastError: string | null = null;
let pgUserCount = 0;
let pgDailyCount = 0;
let pgSyncTimer: ReturnType<typeof setTimeout> | null = null;
let pgSyncInFlight = false;
let pgPendingReason: string | null = null;

function isLocalDbUrl(url: string): boolean {
  return /@(?:localhost|127\.0\.0\.1|\:\:1)(?:[:/]|$)/i.test(url);
}

function getStorageStatus() {
  return {
    postgresConfigured: DATABASE_URL.length > 0,
    postgresConnected: pgConnected,
    postgresLastSyncAtMs: pgLastSyncAtMs,
    postgresLastError: pgLastError,
    postgresDailyCount: pgDailyCount,
    postgresUserCount: pgUserCount,
    customDataDir: CUSTOM_DATA_DIR_SET,
    retentionDays: 365,
  };
}

function getStoreCountsForPersistence(s: Partial<StoreState>) {
  const userCount = s.users && typeof s.users === 'object' ? Object.keys(s.users).length : 0;
  const depositCount =
    s.deposits && typeof s.deposits === 'object'
      ? Object.values(s.deposits).reduce((acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0), 0)
      : 0;
  const withdrawalCount = Array.isArray(s.withdrawals) ? s.withdrawals.length : 0;
  return { userCount, depositCount, withdrawalCount };
}

function applyParsedStoreIntoMemory(parsed: Partial<StoreState>) {
  const users = (parsed.users && typeof parsed.users === 'object' ? parsed.users : {}) as Record<
    string,
    StoredPhoneUser
  >;
  for (const key of Object.keys(users)) {
    if (isLegacyOldAccount(users[key])) {
      delete users[key];
      continue;
    }
    normalizeUserRecord(users[key], users);
  }
  const rebuiltPhoneIndex: Record<string, string> = {};
  const rebuiltRefIndex: Record<string, string> = {};
  for (const u of Object.values(users)) {
    if (u.normalizedPhone) rebuiltPhoneIndex[u.normalizedPhone] = u.uid;
    if (u.referralCode) rebuiltRefIndex[u.referralCode.toUpperCase()] = u.uid;
  }
  store.users = users;
  store.phoneIndex = rebuiltPhoneIndex;
  store.referralCodeIndex = rebuiltRefIndex;
  store.transactions = parsed.transactions || {};
  store.referrals = parsed.referrals || {};
  store.beneficiaries = parsed.beneficiaries || {};
  store.deposits = parsed.deposits || {};
  store.gameBets = parsed.gameBets || {};
  store.withdrawals = Array.isArray(parsed.withdrawals) ? parsed.withdrawals : [];
  store.paymentProofs = Array.isArray(parsed.paymentProofs) ? parsed.paymentProofs : [];
  store.authLogs = Array.isArray(parsed.authLogs) ? prune365Days(parsed.authLogs, 100000) : [];
  if (parsed.paymentConfig && typeof parsed.paymentConfig === 'object') {
    const mergedCfg: StoredPlatformPaymentConfig = {
      ...DEFAULT_PAYMENT_CONFIG,
      ...parsed.paymentConfig,
    };
    if (
      !mergedCfg.shortGameUrl ||
      mergedCfg.shortGameUrl.includes('is.gd/') ||
      mergedCfg.shortGameUrl === 'https://tinyurl.com/22hgjzvk' ||
      mergedCfg.shortGameUrl === 'https://tinyurl.com/29wvkhdy'
    ) {
      mergedCfg.shortGameUrl = DEFAULT_PAYMENT_CONFIG.shortGameUrl;
    }
    if (
      !mergedCfg.shortDashboardUrl ||
      mergedCfg.shortDashboardUrl.includes('is.gd/') ||
      mergedCfg.shortDashboardUrl === 'https://tinyurl.com/273dbyf9' ||
      mergedCfg.shortDashboardUrl === 'https://tinyurl.com/2d24aa5f'
    ) {
      mergedCfg.shortDashboardUrl = DEFAULT_PAYMENT_CONFIG.shortDashboardUrl;
    }
    if (isLegacyDomainUrl(mergedCfg.customDomainUrl)) {
      mergedCfg.customDomainUrl = DEFAULT_PAYMENT_CONFIG.customDomainUrl;
    }
    store.paymentConfig = mergedCfg;
  }
  store.giftCodes = seed100GiftCodes(Array.isArray(parsed.giftCodes) ? parsed.giftCodes : []);
  store.deletedUserUids = Array.isArray(parsed.deletedUserUids)
    ? parsed.deletedUserUids.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, 5000)
    : [];
  if (typeof parsed.sessionSecret === 'string' && parsed.sessionSecret.length >= 16) {
    store.sessionSecret = parsed.sessionSecret;
  }
  if (parsed.adminCreds) {
    store.adminCreds = parsed.adminCreds;
    claimedAdminCreds = parsed.adminCreds;
  }
  registeredIpHashes.clear();
  for (const h of Array.isArray(parsed.registeredIpHashes) ? parsed.registeredIpHashes : []) {
    if (typeof h === 'string' && h) registeredIpHashes.add(h);
  }
  store.registeredIpHashes = Array.from(registeredIpHashes);
}

async function flushPostgresSync(reason: string = 'save'): Promise<boolean> {
  if (!pgPool || !pgConnected) return false;
  if (pgSyncInFlight) {
    pgPendingReason = reason;
    return false;
  }
  pgSyncInFlight = true;
  try {
    store.registeredIpHashes = Array.from(registeredIpHashes);
    const counts = getStoreCountsForPersistence(store);
    const allowShrink = reason === 'reset' || reason === 'admin_delete' || reason === 'force';

    if (!allowShrink) {
      const cur = await pgPool.query(
        'SELECT user_count, deposit_count, withdrawal_count FROM maharaj_store_state WHERE id = $1',
        ['live']
      );
      if (cur.rows.length > 0) {
        const dbUsers = Number(cur.rows[0].user_count || 0);
        const dbDeps = Number(cur.rows[0].deposit_count || 0);
        const dbWds = Number(cur.rows[0].withdrawal_count || 0);
        if (
          counts.userCount < dbUsers ||
          counts.depositCount < dbDeps ||
          counts.withdrawalCount < dbWds
        ) {
          pgLastError = `Protected DB backup: DB has ${dbUsers} members / ${dbDeps} deposits / ${dbWds} withdrawals, local has ${counts.userCount} / ${counts.depositCount} / ${counts.withdrawalCount}.`;
          console.warn('[maharaj_pg]', pgLastError);
          return false;
        }
      }
    }

    const payloadJson = JSON.stringify(store);
    const dayKey = getIstDateStr(Date.now());
    await pgPool.query(
      `INSERT INTO maharaj_store_state (id, payload, user_count, deposit_count, withdrawal_count, updated_at)
       VALUES ($1, $2::jsonb, $3, $4, $5, NOW())
       ON CONFLICT (id) DO UPDATE SET
         payload = EXCLUDED.payload,
         user_count = EXCLUDED.user_count,
         deposit_count = EXCLUDED.deposit_count,
         withdrawal_count = EXCLUDED.withdrawal_count,
         updated_at = NOW()`,
      ['live', payloadJson, counts.userCount, counts.depositCount, counts.withdrawalCount]
    );
    await pgPool.query(
      `INSERT INTO maharaj_store_daily_snapshots (day_key, payload, user_count, deposit_count, withdrawal_count, saved_at)
       VALUES ($1, $2::jsonb, $3, $4, $5, NOW())
       ON CONFLICT (day_key) DO UPDATE SET
         payload = EXCLUDED.payload,
         user_count = EXCLUDED.user_count,
         deposit_count = EXCLUDED.deposit_count,
         withdrawal_count = EXCLUDED.withdrawal_count,
         saved_at = NOW()`,
      [dayKey, payloadJson, counts.userCount, counts.depositCount, counts.withdrawalCount]
    );
    await pgPool.query(
      `DELETE FROM maharaj_store_daily_snapshots WHERE saved_at < NOW() - INTERVAL '365 days'`
    );
    const countRes = await pgPool.query('SELECT COUNT(*)::int AS cnt FROM maharaj_store_daily_snapshots');
    pgDailyCount = Number(countRes.rows[0]?.cnt || 0);
    pgUserCount = counts.userCount;
    pgLastSyncAtMs = Date.now();
    pgLastError = null;
    return true;
  } catch (err) {
    pgLastError = err instanceof Error ? err.message : 'PostgreSQL sync error.';
    console.error('[maharaj_pg] sync error:', pgLastError);
    return false;
  } finally {
    pgSyncInFlight = false;
    if (pgPendingReason) {
      const next = pgPendingReason;
      pgPendingReason = null;
      schedulePostgresSync(next);
    }
  }
}

function schedulePostgresSync(reason: string = 'save') {
  if (!pgPool || !pgConnected) return;
  if (reason === 'reset' || reason === 'admin_delete' || reason === 'restore' || reason === 'force') {
    if (pgSyncTimer) {
      clearTimeout(pgSyncTimer);
      pgSyncTimer = null;
    }
    void flushPostgresSync(reason);
    return;
  }
  if (pgSyncTimer) return;
  pgSyncTimer = setTimeout(() => {
    pgSyncTimer = null;
    void flushPostgresSync(reason);
  }, 400);
}

function schedulePostgresRetry() {
  if (!DATABASE_URL || pgConnected || pgRetryTimer) return;
  pgRetryTimer = setTimeout(() => {
    pgRetryTimer = null;
    void initPostgresAndRestore();
  }, 60 * 1000);
}

async function initPostgresAndRestore(): Promise<void> {
  if (!DATABASE_URL) return;
  if (!/^postgres(?:ql)?:\/\//i.test(DATABASE_URL)) {
    pgConnected = false;
    pgLastError = 'DATABASE_URL must start with postgresql:// (paste the connection string from Neon/Supabase/Render Postgres).';
    console.error('[maharaj_pg] invalid DATABASE_URL format.');
    return;
  }
  try {
    if (pgPool) {
      await pgPool.end().catch(() => undefined);
    }
    pgPool = new Pool({
      connectionString: DATABASE_URL,
      ssl: isLocalDbUrl(DATABASE_URL) ? undefined : { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 20000,
    });
    await pgPool.query(`
      CREATE TABLE IF NOT EXISTS maharaj_store_state (
        id TEXT PRIMARY KEY,
        payload JSONB NOT NULL,
        user_count INTEGER NOT NULL DEFAULT 0,
        deposit_count INTEGER NOT NULL DEFAULT 0,
        withdrawal_count INTEGER NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS maharaj_store_daily_snapshots (
        day_key TEXT PRIMARY KEY,
        payload JSONB NOT NULL,
        user_count INTEGER NOT NULL DEFAULT 0,
        deposit_count INTEGER NOT NULL DEFAULT 0,
        withdrawal_count INTEGER NOT NULL DEFAULT 0,
        saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS nexavip_support_conversations (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        user_uid_number TEXT NOT NULL,
        category TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed')),
        last_message TEXT NOT NULL,
        last_sender TEXT NOT NULL CHECK (last_sender IN ('member', 'staff')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS nexavip_support_conversations_user_updated
        ON nexavip_support_conversations (user_id, updated_at DESC);
      CREATE TABLE IF NOT EXISTS nexavip_support_messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL REFERENCES nexavip_support_conversations(id) ON DELETE CASCADE,
        sender TEXT NOT NULL CHECK (sender IN ('member', 'staff')),
        body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS nexavip_support_messages_conversation_created
        ON nexavip_support_messages (conversation_id, created_at);
    `);
    pgConnected = true;
    const res = await pgPool.query('SELECT payload, user_count FROM maharaj_store_state WHERE id = $1', ['live']);
    const countRes = await pgPool.query('SELECT COUNT(*)::int AS cnt FROM maharaj_store_daily_snapshots');
    pgDailyCount = Number(countRes.rows[0]?.cnt || 0);

    if (res.rows.length > 0 && res.rows[0].payload && typeof res.rows[0].payload === 'object') {
      const dbStore = res.rows[0].payload as Partial<StoreState>;
      const dbScore = scoreStoreCandidate(dbStore);
      const localScore = scoreStoreCandidate(store);
      if (dbScore >= localScore && dbScore > 0) {
        applyParsedStoreIntoMemory(dbStore);
        saveStore('pg_restore');
        const c = getStoreCountsForPersistence(store);
        pgUserCount = c.userCount;
        pgLastSyncAtMs = Date.now();
        pgLastError = null;
        console.log(`[maharaj_pg] Auto-restored ${c.userCount} users / ${c.depositCount} deposits / ${c.withdrawalCount} withdrawals from PostgreSQL.`);
        return;
      }
    }
    await flushPostgresSync('force');
    console.log('[maharaj_pg] Connected & seeded PostgreSQL 365-day backup.');
  } catch (err) {
    pgConnected = false;
    pgLastError = err instanceof Error ? err.message : 'Unable to connect to DATABASE_URL.';
    console.error('[maharaj_pg] startup error:', pgLastError);
    schedulePostgresRetry();
  }
}

saveStore('init');

let claimedAdminCreds: CredentialHash | null = store.adminCreds || null;
const resetOtpStore = new Map<
  string,
  {
    codeHash: CredentialHash;
    plainForOwnerOnly: string;
    expiresAtMs: number;
    attempts: number;
    lastSentAtMs: number;
  }
>();

function hashSecret(secret: string, salt?: string): CredentialHash {
  const useSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, useSalt, 64).toString('hex');
  return { salt: useSalt, hash: derived };
}

function verifySecret(secret: string, creds: CredentialHash): boolean {
  const derived = crypto.scryptSync(secret, creds.salt, 64);
  const stored = Buffer.from(creds.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signToken(payloadData: Record<string, unknown>): string {
  const payload = Buffer.from(JSON.stringify(payloadData)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyTokenPayload(authHeader?: string): Record<string, unknown> | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>;
    if (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function signAdminToken(): string {
  return signToken({
    role: 'admin',
    iat: Date.now(),
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  });
}

function verifyAdminToken(authHeader?: string): boolean {
  const parsed = verifyTokenPayload(authHeader);
  return parsed !== null && parsed.role === 'admin';
}

function signUserToken(uid: string): string {
  return signToken({
    role: 'user',
    uid,
    iat: Date.now(),
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  });
}

function verifyUserToken(authHeader?: string): string | null {
  const parsed = verifyTokenPayload(authHeader);
  if (!parsed || parsed.role !== 'user' || typeof parsed.uid !== 'string') return null;
  return parsed.uid;
}

function signRememberToken(uid: string): string {
  return signToken({
    role: 'remember',
    uid,
    iat: Date.now(),
    exp: Date.now() + 1000 * 60 * 60 * 24 * 30,
  });
}

function verifyRememberToken(token?: string): string | null {
  if (!token || typeof token !== 'string') return null;
  const parsed = verifyTokenPayload(`Bearer ${token}`);
  if (!parsed || parsed.role !== 'remember' || typeof parsed.uid !== 'string') return null;
  return parsed.uid;
}

function normalizePhoneNumber(raw: string): string {
  return raw.replace(/[^\d]/g, '');
}

function sanitizePublicUser(u: StoredPhoneUser) {
  normalizeUserRecord(u, store.users);
  const { passwordCreds: _creds, normalizedPhone: _norm, ...safe } = u;
  return {
    ...safe,
    createdAt: { seconds: Math.floor(u.createdAtMs / 1000) },
  };
}

const GAME_CODES: Record<string, string> = {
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

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function pad4(n: number): string {
  return String(n).padStart(4, '0');
}

function get24hParts(nowMs: number) {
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
    totalMinutes: hh * 60 + mm,
    elapsedSecondsDay: hh * 3600 + mm * 60 + ss,
    ss,
    dayStartMs: Date.UTC(year, shifted.getUTCMonth(), shifted.getUTCDate(), 0, 0, 0, 0) - IST_OFFSET_MS,
  };
}

function getPeriodInfo(gameId: string, intervalMinutes: number, nowMs: number = Date.now()) {
  const parts = get24hParts(nowMs);
  const code = GAME_CODES[gameId] || '100';
  const intervalCode = intervalMinutes === 0.5 ? '00' : pad2(intervalMinutes);
  const slotSeconds = Math.round(intervalMinutes * 60);
  const periodIndex = Math.floor(parts.elapsedSecondsDay / slotSeconds) + 1;
  const elapsed = parts.elapsedSecondsDay % slotSeconds;
  const secondsRemaining = Math.max(1, slotSeconds - elapsed);
  return {
    periodId: `${parts.dateStr}${code}${intervalCode}${pad4(periodIndex)}`,
    dateStr: parts.dateStr,
    clock24h: parts.clock24h,
    secondsRemaining,
    intervalMinutes,
    periodIndex,
  };
}

function periodBytes(gameId: string, periodId: string): Buffer {
  return crypto.createHmac('sha256', PERIOD_SEED).update(`${gameId}:${periodId}`).digest();
}

function generateDeterministicResult(gameId: string, periodId: string, endTime24h: string) {
  const buf = periodBytes(gameId, periodId);
  if (gameId === 'wingo' || gameId === 'trxwingo') {
    const num = buf[0] % 10;
    const primary = num % 2 === 1 ? 'Green' : 'Red';
    const violet = num === 0 || num === 5;
    const size = num >= 5 ? 'Big' : 'Small';
    const blockBase = 88815000 + ((buf[1] << 8) | buf[2]) % 9000;
    const hashTail = buf.subarray(3, 5).toString('hex');
    const hashBalls = [
      buf[5].toString(16).slice(-1).toUpperCase(),
      buf[6].toString(16).slice(-1).toUpperCase(),
      String(num),
      buf[7].toString(16).slice(-1).toUpperCase(),
      buf[8].toString(16).slice(-1).toUpperCase(),
    ];
    return {
      periodId,
      endTime24h,
      number: num,
      color: violet ? `${primary}+Violet` : primary,
      primaryColor: primary,
      hasViolet: violet,
      size,
      blockHeight: blockBase,
      hashValue: `**${hashTail}`,
      hashBalls,
    };
  }
  if (gameId === 'k3') {
    const d1 = (buf[0] % 6) + 1;
    const d2 = (buf[1] % 6) + 1;
    const d3 = (buf[2] % 6) + 1;
    const sum = d1 + d2 + d3;
    return {
      periodId,
      endTime24h,
      dice: [d1, d2, d3],
      sum,
      size: sum >= 11 ? 'Big' : 'Small',
      parity: sum % 2 === 0 ? 'Even' : 'Odd',
    };
  }
  if (gameId === '5d') {
    const digits = [buf[0] % 10, buf[1] % 10, buf[2] % 10, buf[3] % 10, buf[4] % 10];
    const sum = digits.reduce((a, b) => a + b, 0);
    return {
      periodId,
      endTime24h,
      digits,
      sum,
      size: sum >= 23 ? 'Big' : 'Small',
      parity: sum % 2 === 0 ? 'Even' : 'Odd',
    };
  }
  if (gameId === 'aviator') {
    const raw = (buf[0] * 256 + buf[1]) % 1000;
    const crash = raw < 120 ? 1.05 + (raw % 20) / 100 : raw < 650 ? 1.25 + ((raw - 120) % 240) / 100 : 3.6 + ((raw - 650) % 600) / 100;
    return {
      periodId,
      endTime24h,
      multiplier: Number(crash.toFixed(2)),
    };
  }
  if (gameId === 'plinko') {
    const mults = [0.2, 1, 1.5, 2, 5, 10];
    const mult = mults[buf[0] % mults.length];
    return {
      periodId,
      endTime24h,
      multiplier: mult,
      outcome: `Bucket ${mult}x`,
    };
  }
  if (gameId === 'coinflip') {
    const isHeads = buf[0] % 2 === 0;
    const mult = buf[1] % 2 === 0 ? 1.94 : 0;
    return {
      periodId,
      endTime24h,
      multiplier: mult,
      outcome: isHeads ? 'Crown (Heads)' : 'Star (Tails)',
    };
  }
  // Boom
  const mult = Number((1.15 + ((buf[0] % 85) / 10)).toFixed(2));
  return {
    periodId,
    endTime24h,
    multiplier: mult,
    outcome: buf[1] % 2 === 0 ? 'Safe Surge' : 'High Multiplier',
  };
}

function getLast10History(gameId: string, intervalMinutes: number, nowMs: number = Date.now(), limit: number = 10) {
  const safeLimit = Math.max(1, Math.min(500, limit));
  const slotSeconds = Math.round(intervalMinutes * 60);
  const slotMs = slotSeconds * 1000;
  const parts = get24hParts(nowMs);
  const currentSlotIndex = Math.floor(parts.elapsedSecondsDay / slotSeconds);
  const items = [];
  for (let back = 1; back <= safeLimit; back++) {
    const targetEndMs = parts.dayStartMs + (currentSlotIndex - (back - 1)) * slotMs;
    const sampleMs = targetEndMs - 1000;
    const pInfo = getPeriodInfo(gameId, intervalMinutes, sampleMs);
    const endParts = get24hParts(targetEndMs);
    items.push(generateDeterministicResult(gameId, pInfo.periodId, endParts.clock24h));
  }
  return items;
}

function evaluateBetPayout(gameId: string, periodId: string, selection: string, amount: number): { won: boolean; payout: number; summary: string } {
  const res = generateDeterministicResult(gameId, periodId, get24hParts(Date.now()).clock24h) as Record<string, unknown>;
  if (gameId === 'wingo' || gameId === 'trxwingo') {
    const num = Number(res.number);
    const primary = String(res.primaryColor);
    const hasViolet = Boolean(res.hasViolet);
    const size = String(res.size);
    const summary = `#${num} (${hasViolet ? `${primary}+Violet` : primary}, ${size})`;
    if (selection === `Num:${num}`) return { won: true, payout: Number((amount * 9).toFixed(2)), summary };
    if (selection === 'Color:Violet' && hasViolet) return { won: true, payout: Number((amount * 4.5).toFixed(2)), summary };
    if (selection === 'Color:Green' && primary === 'Green') {
      return { won: true, payout: Number((amount * (num === 5 ? 1.5 : 2)).toFixed(2)), summary };
    }
    if (selection === 'Color:Red' && primary === 'Red') {
      return { won: true, payout: Number((amount * (num === 0 ? 1.5 : 2)).toFixed(2)), summary };
    }
    if (selection === 'Size:Big' && size === 'Big') return { won: true, payout: Number((amount * 2).toFixed(2)), summary };
    if (selection === 'Size:Small' && size === 'Small') return { won: true, payout: Number((amount * 2).toFixed(2)), summary };
    return { won: false, payout: 0, summary };
  }
  if (gameId === 'k3') {
    const dice = res.dice as number[];
    const sum = Number(res.sum);
    const size = String(res.size);
    const parity = String(res.parity);
    const summary = `Dice [${dice.join(',')}] · Sum ${sum} (${size}, ${parity})`;
    const totalOdds: Record<number, number> = {
      3: 207.36, 18: 207.36, 4: 69.12, 17: 69.12, 5: 34.56, 16: 34.56,
      6: 20.74, 15: 20.74, 7: 13.83, 14: 13.83, 8: 9.88, 13: 9.88,
      9: 8.3, 12: 8.3, 10: 7.68, 11: 7.68,
    };
    if (selection.startsWith('Sum:')) {
      const pick = Number(selection.split(':')[1]);
      if (pick === sum) return { won: true, payout: Number((amount * (totalOdds[pick] || 8)).toFixed(2)), summary };
    }
    if (selection === `Size:${size}`) return { won: true, payout: Number((amount * 2).toFixed(2)), summary };
    if (selection === `Parity:${parity}`) return { won: true, payout: Number((amount * 2).toFixed(2)), summary };
    if (selection === 'Mode:2Same' && (dice[0] === dice[1] || dice[1] === dice[2] || dice[0] === dice[2])) {
      return { won: true, payout: Number((amount * 12.8).toFixed(2)), summary };
    }
    if (selection === 'Mode:3Same' && dice[0] === dice[1] && dice[1] === dice[2]) {
      return { won: true, payout: Number((amount * 34.5).toFixed(2)), summary };
    }
    if (selection === 'Mode:Different' && new Set(dice).size === 3) {
      return { won: true, payout: Number((amount * 1.4).toFixed(2)), summary };
    }
    return { won: false, payout: 0, summary };
  }
  if (gameId === '5d') {
    const digits = res.digits as number[];
    const sum = Number(res.sum);
    const summary = `[${digits.join(' ')}] · Sum ${sum}`;
    const [scope, pick] = selection.split(':');
    const idxMap: Record<string, number> = { A: 0, B: 1, C: 2, D: 3, E: 4 };
    const val = scope === 'SUM' ? sum : digits[idxMap[scope] ?? 0];
    const isBig = scope === 'SUM' ? val >= 23 : val >= 5;
    const isEven = val % 2 === 0;
    if (pick === 'Big' && isBig) return { won: true, payout: Number((amount * 2).toFixed(2)), summary };
    if (pick === 'Small' && !isBig) return { won: true, payout: Number((amount * 2).toFixed(2)), summary };
    if (pick === 'Even' && isEven) return { won: true, payout: Number((amount * 2).toFixed(2)), summary };
    if (pick === 'Odd' && !isEven) return { won: true, payout: Number((amount * 2).toFixed(2)), summary };
    if (scope !== 'SUM' && Number(pick) === val) return { won: true, payout: Number((amount * 9).toFixed(2)), summary };
    return { won: false, payout: 0, summary };
  }
  return { won: false, payout: 0, summary: 'Settled' };
}

function settlePendingBetsForUser(
  user: StoredPhoneUser,
  now: number,
  defaultInterval: number = 1
): StoredGameBet[] {
  const bets = store.gameBets[user.uid] || [];
  const newlySettled: StoredGameBet[] = [];
  for (const bet of bets) {
    if (bet.status !== 'Pending') continue;
    if (bet.gameId === 'aviator') {
      // Live Aviator flights settle on explicit cashout/crash; expire orphans > 10m old
      if (now - (bet.createdAtMs || 0) > 10 * 60 * 1000) {
        bet.status = 'Lost';
        bet.payout = 0;
        bet.multiplier = 0;
        bet.resultSummary = 'Round expired';
        newlySettled.push(bet);
      }
      continue;
    }
    const codeStr = bet.periodId.length >= 13 ? bet.periodId.slice(11, 13) : '';
    const betInterval =
      codeStr === '00'
        ? 0.5
        : [1, 3, 5, 10].includes(Number(codeStr))
        ? Number(codeStr)
        : defaultInterval;
    const currentForBet = getPeriodInfo(bet.gameId, betInterval, now);
    if (bet.periodId < currentForBet.periodId) {
      const resEval = evaluateBetPayout(bet.gameId, bet.periodId, bet.selection, bet.amount);
      bet.status = resEval.won ? 'Won' : 'Lost';
      bet.payout = resEval.payout;
      bet.multiplier = resEval.won ? Number((resEval.payout / bet.amount).toFixed(2)) : 0;
      bet.resultSummary = resEval.summary;
      newlySettled.push(bet);

      const matchingTx = (store.transactions[user.uid] || []).find((t) => t.id === bet.id);
      if (matchingTx) {
        matchingTx.status = 'Completed';
        if (resEval.won) {
          const netWin = Number((resEval.payout - bet.amount).toFixed(2));
          matchingTx.type = netWin >= 0 ? 'Game Win' : 'Game Bet';
          matchingTx.amount = netWin;
          matchingTx.description = `${bet.gameId.toUpperCase()} Won · Returned ₹${resEval.payout} (${resEval.summary})`;
        } else {
          matchingTx.description = `${bet.gameId.toUpperCase()} Settled (${resEval.summary})`;
        }
      }
      if (resEval.won && resEval.payout > 0) {
        user.balance = Number((user.balance + resEval.payout).toFixed(2));
        user.balanceUpdatedAtMs = now;
      } else {
        user.dailyLossAmount = Number(((user.dailyLossAmount || 0) + bet.amount).toFixed(2));
      }
      if (bet.gameId === 'wingo') {
        user.wingoWinStreak = resEval.won ? (user.wingoWinStreak || 0) + 1 : 0;
      }
    }
  }
  return newlySettled;
}

function awardVipExp(user: StoredPhoneUser, betAmount: number, gameId: string, nowMs: number) {
  const expGain = Math.max(0, Math.floor(betAmount));
  if (expGain <= 0) return;

  const prevLevel = user.vipLevel || 0;
  user.vipExp = (user.vipExp || 0) + expGain;
  const newLevel = Math.max(prevLevel, calculateVipLevel(user.vipExp));

  user.vipHistory = prune365Days(
    [
      {
        id: `vexp_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        title: 'Experience Bonus',
        subtitle: `Betting EXP (${gameId.toUpperCase()})`,
        expChange: expGain,
        createdAtMs: nowMs,
      },
      ...(user.vipHistory || []),
    ],
    2000,
    nowMs
  );

  if (newLevel > prevLevel) {
    user.vipLevel = newLevel;
    user.claimedVipLevelRewards = Array.isArray(user.claimedVipLevelRewards) ? user.claimedVipLevelRewards : [];
    for (let lvl = prevLevel + 1; lvl <= newLevel; lvl++) {
      if (user.claimedVipLevelRewards.includes(lvl)) continue;
      const reward = VIP_LEVEL_REWARDS[lvl] || 60;
      user.balance = Number((user.balance + reward).toFixed(2));
      user.claimedVipLevelRewards.push(lvl);
      user.vipHistory.unshift({
        id: `vlvl_${nowMs}_${lvl}`,
        title: `VIP ${lvl} Upgrade`,
        subtitle: `Level up reward +₹${reward} credited`,
        expChange: 0,
        createdAtMs: nowMs,
      });
      const vipTx: StoredTransaction = {
        id: `vip_${nowMs}_${lvl}`,
        userId: user.uid,
        type: 'VIP Reward',
        amount: reward,
        status: 'Completed',
        description: `Reached VIP${lvl} Level-Up Reward`,
        walletAddress: '',
        txHash: '',
        createdAtMs: nowMs,
      };
      store.transactions[user.uid] = prune365Days(
        [vipTx, ...(store.transactions[user.uid] || [])],
        25000,
        nowMs
      );
    }
  }
}

function isPrivateOrBlockedHost(host: string): boolean {
  const normalized = host.trim().toLowerCase();
  if (!normalized) return true;
  if (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized === '0.0.0.0' ||
    normalized.endsWith('.local') ||
    normalized.endsWith('.internal')
  ) {
    return true;
  }
  if (net.isIPv4(normalized)) {
    const octets = normalized.split('.').map(Number);
    if (octets[0] === 10) return true;
    if (octets[0] === 127) return true;
    if (octets[0] === 169 && octets[1] === 254) return true;
    if (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) return true;
    if (octets[0] === 192 && octets[1] === 168) return true;
  }
  return false;
}

function getClientIpHash(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const rawIp =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.ip || req.socket.remoteAddress || 'unknown';
  return crypto.createHash('sha256').update(`${IP_SALT}:${rawIp}`).digest('hex').slice(0, 32);
}

async function startServer() {
  await initPostgresAndRestore();
  const app = express();
  app.set('trust proxy', true);
  app.use(
    express.json({
      limit: '5mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  app.use(
    express.urlencoded({
      extended: true,
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'Maharaj Games API',
      persistentDb: pgConnected,
      dbConfigured: DATABASE_URL.length > 0,
    });
  });

  app.get('/api/payment-config', (_req, res) => {
    const publicCfg = getPublicPaymentConfig();
    res.json({ ok: true, config: publicCfg, paymentConfig: publicCfg });
  });

  app.post('/api/short-link', async (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const isAdmin = verifyAdminToken(req.headers.authorization);
    if (!uid && !isAdmin) {
      return res.status(401).json({ error: 'Please sign in to generate a short invite link.' });
    }
    const { url, provider } = req.body as { url?: string; provider?: 'isgd' | 'tinyurl' };
    const cleanTarget = sanitizeCustomDomainUrl(url);
    if (!cleanTarget) {
      return res.status(400).json({ error: 'Invalid link URL.' });
    }
    try {
      const parsed = new URL(cleanTarget);
      const reqHost = String(req.get('host') || '').toLowerCase();
      const configuredDomain = sanitizeCustomDomainUrl(store.paymentConfig.customDomainUrl);
      const configuredHost = configuredDomain ? new URL(configuredDomain).host.toLowerCase() : '';
      const targetHost = parsed.host.toLowerCase();
      const hostAllowed =
        targetHost === reqHost ||
        (configuredHost && targetHost === configuredHost) ||
        targetHost === 'maharajgames.online' ||
        targetHost.endsWith('.maharajgames.online');
      if (!hostAllowed) {
        return res.status(400).json({ error: 'Short links can only point to your Maharaj Games domain.' });
      }
      const shortUrl = await shortenExternalUrl(
        cleanTarget,
        provider === 'isgd' ? 'isgd' : 'tinyurl'
      );
      return res.json({ ok: true, shortUrl });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate short link right now.';
      return res.status(502).json({ error: msg });
    }
  });

  // IP Registration Check
  app.get('/api/ip/check', (req, res) => {
    const ipHash = getClientIpHash(req);
    res.json({
      ipHash,
      alreadyRegistered: registeredIpHashes.has(ipHash),
    });
  });

  app.post('/api/ip/register', (req, res) => {
    const ipHash = getClientIpHash(req);
    registeredIpHashes.add(ipHash);
    saveStore();
    res.json({ ok: true, ipHash });
  });

  // ==========================================
  // PHONE NUMBER REGISTRATION & LOGIN (NO OTP)
  // ==========================================

  app.post('/api/phone-auth/register', (req, res) => {
    const {
      mobile,
      country,
      password,
      referralCode,
      referrerUid: rawRefUid,
      enforceIpLimit,
      rememberMe,
    } = req.body as {
      mobile?: string;
      country?: string;
      password?: string;
      referralCode?: string;
      referrerUid?: string;
      enforceIpLimit?: boolean;
      rememberMe?: boolean;
    };

    const rawPhone = typeof mobile === 'string' ? mobile.trim() : '';
    const normPhone = normalizePhoneNumber(rawPhone);
    if (normPhone.length < 7 || normPhone.length > 15) {
      return res.status(400).json({ error: 'Enter a valid mobile number (7 to 15 digits).' });
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
    }

    const ipHash = getClientIpHash(req);
    if (enforceIpLimit && registeredIpHashes.has(ipHash)) {
      return res.status(403).json({
        error: 'Registration limit reached: an account has already been created from this IP address.',
      });
    }

    if (store.phoneIndex[normPhone]) {
      return res.status(409).json({
        error: 'This mobile number is already registered. Please sign in instead.',
      });
    }

    const uid = `ph_${crypto.randomBytes(8).toString('hex')}`;
    const uidNumber = generateUniqueUidNumber(store.users);
    const handleSuffix = crypto.randomBytes(4).toString('hex').toUpperCase();
    const myRefCode = `MG${uidNumber}`;
    const memberHandle = `MEMBER${handleSuffix}`;

    let resolvedReferrerUid = '';
    const rawCands = [
      typeof referralCode === 'string' ? referralCode.trim() : '',
      typeof rawRefUid === 'string' ? rawRefUid.trim() : '',
    ].filter(Boolean);

    const expandedCands: string[] = [];
    for (const c of rawCands) {
      expandedCands.push(c);
      const upper = c.toUpperCase();
      if (upper.startsWith('MG') && upper.length > 2) {
        expandedCands.push(upper.slice(2));
      }
    }

    for (const cand of expandedCands) {
      const upper = cand.toUpperCase();
      const foundUid =
        store.referralCodeIndex[upper] ||
        store.referralCodeIndex[cand] ||
        Object.values(store.users).find(
          (u) =>
            (u.referralCode || '').toUpperCase() === upper ||
            u.uidNumber === cand ||
            u.uid === cand ||
            `MG${u.uidNumber}` === upper
        )?.uid ||
        '';
      if (foundUid && store.users[foundUid]) {
        resolvedReferrerUid = foundUid;
        break;
      }
    }

    const recordAuthEvent = (
      user: StoredPhoneUser,
      event: 'register' | 'login' | 'remember-login' | 'logout',
      ipHash: string,
      now: number
    ) => {
      user.lastAuthEvent = event;
      if (event === 'logout') {
        user.lastLogoutAtMs = now;
        user.isOnline = false;
      } else {
        user.lastLoginAtMs = now;
        user.isOnline = true;
      }
      store.authLogs = prune365Days(
        [
          {
            id: `auth_${now}_${Math.random().toString(36).slice(2, 7)}`,
            userId: user.uid,
            uidNumber: user.uidNumber,
            phoneNumber: user.mobile,
            fullName: user.fullName,
            event,
            timestampMs: now,
            ipHash,
          },
          ...(store.authLogs || []),
        ],
        100000,
        now
      );
    };

    const now = Date.now();
    const signupBonus = 30;
    const newUser: StoredPhoneUser = {
      uid,
      uidNumber,
      fullName: memberHandle,
      email: `${normPhone}@phone.maharajgames`,
      country: typeof country === 'string' && country.trim() ? country.trim().slice(0, 80) : 'India (+91)',
      mobile: rawPhone.slice(0, 32),
      normalizedPhone: normPhone,
      passwordCreds: hashSecret(password),
      balance: signupBonus,
      wagerRequired: 0,
      totalWagered: 0,
      firstDepositBonusClaimed: false,
      miningSpeed: 1,
      planId: 'free',
      planName: 'VIP0',
      adFree: false,
      planExpiresAt: '',
      lastClaimAt: 0,
      nextClaimAt: 0,
      lastLoginAtMs: now,
      isOnline: true,
      lastAuthEvent: 'register',
      depositClicksCount: 0,
      lastDepositClickMs: 0,
      vipExp: 0,
      vipLevel: 0,
      vipHistory: [],
      inviteSpins: 0,
      inviteWheelAmount: randomWheelInitAmount(),
      inviteWheelCycleStartMs: now,
      inviteWheelSpinsInCycle: 0,
      wheelIntroBoxOpened: false,
      attendanceDays: 0,
      attendanceLastDate: '',
      attendanceClaimedCount: 0,
      claimedInviteTiers: [],
      claimedMissionIds: [],
      dailyDepositAmount: 0,
      dailyBetAmount: 0,
      statsDateStr: getIstDateStr(now),
      totalApprovedDeposits: 0,
      qualifyingInviteDepositsCount: 0,
      dailyGiftLastDate: '',
      giftClaims: [],
      referralCode: myRefCode,
      referredBy: resolvedReferrerUid,
      referralCount: 0,
      referralEarnings: 0,
      boostCountToday: 0,
      boostLastDate: '',
      banned: false,
      emailVerified: true,
      registrationIpHash: ipHash,
      createdAtMs: now,
    };

    store.users[uid] = newUser;
    store.phoneIndex[normPhone] = uid;
    store.referralCodeIndex[myRefCode] = uid;
    store.transactions[uid] = [
      {
        id: `reg_${now}`,
        userId: uid,
        type: 'Signup Bonus',
        amount: signupBonus,
        status: 'Completed',
        description: 'Welcome Signup Bonus (+₹30)',
        walletAddress: '',
        txHash: '',
        createdAtMs: now,
      },
    ];
    store.referrals[uid] = [];
    registeredIpHashes.add(ipHash);

    if (resolvedReferrerUid && store.users[resolvedReferrerUid]) {
      const refUser = normalizeUserRecord(store.users[resolvedReferrerUid], store.users);
      syncWheelCycle(refUser, now);
      refUser.referralCount += 1;
      refUser.inviteSpins += 1;
      store.referrals[resolvedReferrerUid] = store.referrals[resolvedReferrerUid] || [];
      store.referrals[resolvedReferrerUid].unshift({
        uid,
        fullName: `${memberHandle} (UID ${uidNumber})`,
        bonusEarned: 0,
        joinedAtMs: now,
      });
    }

    recordAuthEvent(newUser, 'register', ipHash, now);
    saveStore();

    const token = signUserToken(uid);
    const rememberToken = rememberMe ? signRememberToken(uid) : undefined;
    return res.json({ ok: true, token, rememberToken, user: sanitizePublicUser(newUser) });
  });

  app.post('/api/phone-auth/login', (req, res) => {
    const { mobile, password, rememberMe } = req.body as {
      mobile?: string;
      password?: string;
      rememberMe?: boolean;
    };
    const normPhone = normalizePhoneNumber(typeof mobile === 'string' ? mobile : '');
    if (!normPhone) {
      return res.status(400).json({ error: 'Enter your registered mobile number.' });
    }
    if (typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Password is required.' });
    }
    const uid = store.phoneIndex[normPhone];
    const user = uid ? store.users[uid] : undefined;
    if (!user || !verifySecret(password, user.passwordCreds)) {
      return res.status(401).json({ error: 'Invalid mobile number or password.' });
    }
    if (user.banned) {
      return res.status(403).json({ error: 'This account has been suspended by an administrator.' });
    }
    syncTimeouts();
    normalizeUserRecord(user, store.users);
    const now = Date.now();
    user.lastLoginAtMs = now;
    user.isOnline = true;
    user.lastAuthEvent = 'login';
    store.authLogs = prune365Days(
      [
        {
          id: `auth_${now}_${Math.random().toString(36).slice(2, 7)}`,
          userId: user.uid,
          uidNumber: user.uidNumber,
          phoneNumber: user.mobile,
          fullName: user.fullName,
          event: 'login',
          timestampMs: now,
          ipHash: getClientIpHash(req),
        },
        ...(store.authLogs || []),
      ],
      100000,
      now
    );
    saveStore();

    const token = signUserToken(user.uid);
    const rememberToken = rememberMe ? signRememberToken(user.uid) : undefined;
    return res.json({ ok: true, token, rememberToken, user: sanitizePublicUser(user) });
  });

  app.post('/api/phone-auth/remember-login', (req, res) => {
    const { rememberToken } = req.body as { rememberToken?: string };
    const uid = verifyRememberToken(rememberToken);
    const user = uid ? store.users[uid] : undefined;
    if (!user) {
      return res.status(401).json({ error: 'Saved session expired. Please sign in.' });
    }
    if (user.banned) {
      return res.status(403).json({ error: 'Account suspended.' });
    }
    syncTimeouts();
    const now = Date.now();
    user.lastLoginAtMs = now;
    user.isOnline = true;
    user.lastAuthEvent = 'remember-login';
    store.authLogs = prune365Days(
      [
        {
          id: `auth_${now}_${Math.random().toString(36).slice(2, 7)}`,
          userId: user.uid,
          uidNumber: user.uidNumber,
          phoneNumber: user.mobile,
          fullName: user.fullName,
          event: 'remember-login',
          timestampMs: now,
          ipHash: getClientIpHash(req),
        },
        ...(store.authLogs || []),
      ],
      100000,
      now
    );
    saveStore();
    const token = signUserToken(user.uid);
    return res.json({ ok: true, token, user: sanitizePublicUser(user) });
  });

  app.post('/api/phone-auth/logout', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) {
      return res.json({ ok: true });
    }
    const now = Date.now();
    user.lastLogoutAtMs = now;
    user.isOnline = false;
    user.lastAuthEvent = 'logout';
    store.authLogs = prune365Days(
      [
        {
          id: `auth_${now}_${Math.random().toString(36).slice(2, 7)}`,
          userId: user.uid,
          uidNumber: user.uidNumber,
          phoneNumber: user.mobile,
          fullName: user.fullName,
          event: 'logout',
          timestampMs: now,
          ipHash: getClientIpHash(req),
        },
        ...(store.authLogs || []),
      ],
      100000,
      now
    );
    saveStore('logout');
    return res.json({ ok: true, lastLogoutAtMs: now });
  });

  app.post('/api/phone-auth/ping', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) {
      return res.status(401).json({ ok: false });
    }
    const now = Date.now();
    const wasOffline = !user.isOnline;
    if (wasOffline) {
      user.isOnline = true;
      saveStore('online');
    }
    return res.json({ ok: true, serverTimeMs: now });
  });

  app.post('/api/phone-auth/send-reset-otp', async (req, res) => {
    const authUid = verifyUserToken(req.headers.authorization);
    const { mobile } = req.body as { mobile?: string };
    let user: StoredPhoneUser | undefined;
    if (authUid && store.users[authUid]) {
      user = store.users[authUid];
    } else {
      const normPhone = normalizePhoneNumber(typeof mobile === 'string' ? mobile : '');
      if (!normPhone) {
        return res.status(400).json({ error: 'Enter your registered mobile number.' });
      }
      const uid = store.phoneIndex[normPhone];
      user = uid ? store.users[uid] : undefined;
    }
    if (!user) {
      return res.status(404).json({ error: 'No account found with this mobile number.' });
    }
    if (user.banned) {
      return res.status(403).json({ error: 'Account suspended.' });
    }

    const now = Date.now();
    const existingOtp = resetOtpStore.get(user.normalizedPhone);
    if (existingOtp && now - existingOtp.lastSentAtMs < OTP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - existingOtp.lastSentAtMs)) / 1000);
      return res.status(429).json({ error: `Please wait ${waitSec}s before requesting another OTP.` });
    }

    const code = String(crypto.randomInt(100000, 1000000));
    resetOtpStore.set(user.normalizedPhone, {
      codeHash: hashSecret(code),
      plainForOwnerOnly: code,
      expiresAtMs: now + OTP_TTL_MS,
      attempts: 0,
      lastSentAtMs: now,
    });

    let smsDelivered = false;
    const smsWebhook = (process.env.SMS_WEBHOOK_URL || '').trim();
    if (smsWebhook) {
      try {
        const parsed = new URL(smsWebhook);
        if (
          (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
          !isPrivateOrBlockedHost(parsed.hostname)
        ) {
          const whResp = await fetch(parsed.toString(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              to: user.mobile,
              message: `Your Maharaj Games password reset OTP is ${code}. Valid for 10 minutes.`,
              otp: code,
            }),
          });
          smsDelivered = whResp.ok;
        }
      } catch {
        smsDelivered = false;
      }
    } else {
      const sid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
      const authTok = (process.env.TWILIO_AUTH_TOKEN || '').trim();
      const fromNum = (process.env.TWILIO_FROM_NUMBER || '').trim();
      if (sid && authTok && fromNum) {
        try {
          const twAuth = Buffer.from(`${sid}:${authTok}`).toString('base64');
          const twBody = new URLSearchParams({
            To: user.mobile,
            From: fromNum,
            Body: `Your Maharaj Games verification OTP is ${code}. Valid for 10 minutes.`,
          });
          const twResp = await fetch(
            `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
            {
              method: 'POST',
              headers: {
                Authorization: `Basic ${twAuth}`,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body: twBody.toString(),
            }
          );
          smsDelivered = twResp.ok;
        } catch {
          smsDelivered = false;
        }
      }
    }

    return res.json({
      ok: true,
      smsDelivered,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      message: smsDelivered
        ? `6-digit OTP sent to ${user.mobile}. Enter it below to verify.`
        : `6-digit OTP generated for ${user.mobile}. Enter your verification OTP below (or check Owner Console / Telegram support if SMS gateway is not linked).`,
    });
  });

  app.post('/api/phone-auth/reset-password', (req, res) => {
    const authUid = verifyUserToken(req.headers.authorization);
    const { mobile, otp, newPassword } = req.body as {
      mobile?: string;
      otp?: string;
      newPassword?: string;
    };

    let user: StoredPhoneUser | undefined;
    if (authUid && store.users[authUid]) {
      user = store.users[authUid];
    } else {
      const normPhone = normalizePhoneNumber(typeof mobile === 'string' ? mobile : '');
      if (!normPhone) {
        return res.status(400).json({ error: 'Enter your registered mobile number.' });
      }
      const uid = store.phoneIndex[normPhone];
      user = uid ? store.users[uid] : undefined;
    }

    if (!user) {
      return res.status(404).json({ error: 'No account found with this mobile number.' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ error: 'New password must be 6 to 128 characters.' });
    }

    const cleanOtp = String(otp || '').trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({ error: 'Enter the 6-digit OTP sent to your mobile number.' });
    }

    const otpEntry = resetOtpStore.get(user.normalizedPhone);
    if (!otpEntry || Date.now() > otpEntry.expiresAtMs) {
      resetOtpStore.delete(user.normalizedPhone);
      return res.status(400).json({ error: 'OTP expired or not requested. Please tap Send OTP first.' });
    }
    if (otpEntry.attempts >= OTP_MAX_ATTEMPTS) {
      resetOtpStore.delete(user.normalizedPhone);
      return res.status(429).json({ error: 'Too many invalid OTP attempts. Please request a new OTP.' });
    }
    if (!verifySecret(cleanOtp, otpEntry.codeHash)) {
      otpEntry.attempts += 1;
      return res.status(401).json({ error: 'Invalid OTP code. Please check and try again.' });
    }

    resetOtpStore.delete(user.normalizedPhone);
    user.passwordCreds = hashSecret(newPassword);
    saveStore();
    return res.json({ ok: true, message: 'OTP verified & password updated! You can now sign in.' });
  });

  // ==========================================
  // AUTHENTICATED PHONE USER ROUTES
  // ==========================================

  app.get('/api/phone-user/me', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    if (!uid || !store.users[uid]) {
      return res.status(401).json({ error: 'Unauthorized session.' });
    }
    const now = Date.now();
    syncTimeouts(now);
    const userObj = store.users[uid];
    const settledOnLoad = settlePendingBetsForUser(userObj, now);
    const deposits = store.deposits[uid] || [];
    const completedDepSum = Number(
      deposits
        .filter((d) => d.status === 'Completed')
        .reduce((acc, d) => acc + Number(d.amount || 0), 0)
        .toFixed(2)
    );
    let healed = settledOnLoad.length > 0;
    if (completedDepSum > Number(userObj.totalApprovedDeposits || 0)) {
      userObj.totalApprovedDeposits = completedDepSum;
      healed = true;
    }

    const userWithdrawals = store.withdrawals
      .filter((w) => w.userId === uid)
      .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
    store.transactions[uid] = store.transactions[uid] || [];
    for (const wd of userWithdrawals) {
      const existingTx = store.transactions[uid].find((t) => t.id === wd.id);
      if (!existingTx) {
        const dest = wd.bankName
          ? `${wd.bankName} (${wd.accountOrAddress || wd.walletAddress}${wd.ifscCode ? ` · IFSC ${wd.ifscCode}` : ''})`
          : wd.walletAddress || wd.accountOrAddress || '';
        const statusLabel =
          wd.status === 'Approved'
            ? 'Paid / Success'
            : wd.status === 'Rejected'
            ? 'Rejected & Refunded'
            : wd.status;
        store.transactions[uid].push({
          id: wd.id,
          userId: uid,
          type: 'Withdrawal',
          amount: -Math.abs(Number(wd.amount || 0)),
          status: wd.status,
          description: `Withdrawal to ${dest} — ${statusLabel}${wd.adminNote ? ` (${wd.adminNote})` : ''}`,
          walletAddress: wd.accountOrAddress || wd.walletAddress || '',
          txHash: '',
          createdAtMs: Number(wd.createdAtMs || now),
        });
        healed = true;
      } else if (existingTx.status !== wd.status) {
        existingTx.status = wd.status;
        healed = true;
      }
    }
    if (healed) {
      store.transactions[uid].sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
      saveStore();
    }

    const txs = store.transactions[uid].map((t) => ({
      ...t,
      createdAt: { toDate: undefined, ms: t.createdAtMs },
    }));
    const rawRefs = store.referrals[uid] || [];
    const refs = rawRefs.map((r) => {
      const subUser = store.users[r.uid];
      if (!subUser) return r;
      normalizeUserRecord(subUser, store.users);
      syncValidSubordinateQualification(subUser);
      return {
        ...r,
        uidNumber: subUser.uidNumber,
        fullName: r.fullName || `${subUser.fullName} (UID ${subUser.uidNumber})`,
        totalApprovedDeposits: Number(subUser.totalApprovedDeposits || 0),
        totalWagered: Number(subUser.totalWagered || 0),
        qualifiedValidSubordinate: Boolean(subUser.qualifiedValidSubordinate),
        vipLevel: Number(subUser.vipLevel || 0),
      };
    });
    // Reconcile inviter referral counts from live referred members
    const liveReferred = Object.values(store.users).filter((u) => u.referredBy === uid);
    if (liveReferred.length > 0) {
      userObj.referralCount = Math.max(userObj.referralCount || 0, liveReferred.length);
      userObj.qualifyingInviteDepositsCount = liveReferred.filter(
        (u) => (u.totalApprovedDeposits || 0) >= 100
      ).length;
      userObj.validSubordinatesCount = liveReferred.filter(
        (u) => (u.totalApprovedDeposits || 0) >= 100 && (u.totalWagered || 0) >= 200
      ).length;
    }
    const beneficiaries = store.beneficiaries[uid] || [];
    const gameBets = store.gameBets[uid] || [];
    return res.json({
      user: sanitizePublicUser(userObj),
      transactions: txs,
      referrals: refs,
      beneficiaries,
      deposits,
      withdrawals: userWithdrawals,
      gameBets,
      paymentConfig: store.paymentConfig,
    });
  });

  // Support conversations are stored only in managed PostgreSQL, never in the
  // local member-data JSON store. User endpoints are scoped to the signed-in UID.
  app.get('/api/support/conversations', async (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    if (!uid || !store.users[uid]) return res.status(401).json({ error: 'Unauthorized session.' });
    if (!pgPool || !pgConnected) {
      return res.status(503).json({ error: 'Secure support storage is unavailable. Please try again later.' });
    }
    try {
      const result = await pgPool.query(
        `SELECT id, category, status, last_message, last_sender,
                (EXTRACT(EPOCH FROM created_at) * 1000)::bigint AS created_at_ms,
                (EXTRACT(EPOCH FROM updated_at) * 1000)::bigint AS updated_at_ms
         FROM nexavip_support_conversations
         WHERE user_id = $1
         ORDER BY updated_at DESC
         LIMIT 20`,
        [uid]
      );
      return res.json({
        conversations: result.rows.map((row) => ({
          id: row.id,
          category: row.category,
          status: row.status,
          lastMessage: row.last_message,
          lastSender: row.last_sender,
          createdAtMs: Number(row.created_at_ms),
          updatedAtMs: Number(row.updated_at_ms),
        })),
      });
    } catch (error) {
      console.error('[support] Unable to load member conversations:', error);
      return res.status(503).json({ error: 'Unable to load support messages right now.' });
    }
  });

  app.post('/api/support/conversations', async (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!uid || !user) return res.status(401).json({ error: 'Unauthorized session.' });
    if (!pgPool || !pgConnected) {
      return res.status(503).json({ error: 'Secure support storage is unavailable. Please try again later.' });
    }
    const categories = [
      'Deposit not credited',
      'Withdrawal issue',
      'Game issue',
      'Account help',
      'Other',
    ];
    const category = req.body?.category;
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (typeof category !== 'string' || !categories.includes(category)) {
      return res.status(400).json({ error: 'Choose a valid support category.' });
    }
    if (!message || message.length > 2000) {
      return res.status(400).json({ error: 'Message must contain 1 to 2000 characters.' });
    }

    const conversationId = crypto.randomBytes(16).toString('hex');
    const messageId = crypto.randomBytes(16).toString('hex');
    let client: PoolClient | undefined;
    try {
      client = await pgPool.connect();
      await client.query('BEGIN');
      const recentMessages = await client.query(
        `SELECT COUNT(*)::int AS count
         FROM nexavip_support_messages m
         JOIN nexavip_support_conversations c ON c.id = m.conversation_id
         WHERE c.user_id = $1 AND m.sender = 'member'
           AND m.created_at > NOW() - INTERVAL '30 seconds'`,
        [uid]
      );
      if (Number(recentMessages.rows[0]?.count || 0) >= 5) {
        await client.query('ROLLBACK');
        return res.status(429).json({ error: 'Please wait a moment before starting another conversation.' });
      }
      await client.query(
        `INSERT INTO nexavip_support_conversations
           (id, user_id, user_uid_number, category, last_message, last_sender)
         VALUES ($1, $2, $3, $4, $5, 'member')`,
        [conversationId, uid, String(user.uidNumber || '').slice(0, 32), category, message]
      );
      await client.query(
        `INSERT INTO nexavip_support_messages (id, conversation_id, sender, body)
         VALUES ($1, $2, 'member', $3)`,
        [messageId, conversationId, message]
      );
      await client.query('COMMIT');
      return res.status(201).json({
        conversation: {
          id: conversationId,
          category,
          status: 'open',
          lastMessage: message,
          lastSender: 'member',
          createdAtMs: Date.now(),
          updatedAtMs: Date.now(),
        },
      });
    } catch (error) {
      if (client) {
        await client.query('ROLLBACK').catch((rollbackError) => {
          console.error('[support] Unable to roll back conversation creation:', rollbackError);
        });
      }
      console.error('[support] Unable to create conversation:', error);
      return res.status(503).json({ error: 'Unable to start a support conversation right now.' });
    } finally {
      client?.release();
    }
  });

  app.get('/api/support/conversations/:conversationId/messages', async (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    if (!uid || !store.users[uid]) return res.status(401).json({ error: 'Unauthorized session.' });
    if (!pgPool || !pgConnected) {
      return res.status(503).json({ error: 'Secure support storage is unavailable. Please try again later.' });
    }
    try {
      const result = await pgPool.query(
        `SELECT m.id, m.sender, m.body,
                (EXTRACT(EPOCH FROM m.created_at) * 1000)::bigint AS created_at_ms
         FROM (
           SELECT id, conversation_id, sender, body, created_at
           FROM nexavip_support_messages
           WHERE conversation_id = $1
           ORDER BY created_at DESC
           LIMIT 100
         ) m
         JOIN nexavip_support_conversations c ON c.id = m.conversation_id
         WHERE c.id = $1 AND c.user_id = $2
         ORDER BY m.created_at ASC
         `,
        [req.params.conversationId, uid]
      );
      if (result.rows.length === 0) {
        const ownsConversation = await pgPool.query(
          'SELECT 1 FROM nexavip_support_conversations WHERE id = $1 AND user_id = $2',
          [req.params.conversationId, uid]
        );
        if (ownsConversation.rowCount === 0) return res.status(404).json({ error: 'Conversation not found.' });
      }
      return res.json({
        messages: result.rows.map((row) => ({
          id: row.id,
          sender: row.sender,
          body: row.body,
          createdAtMs: Number(row.created_at_ms),
        })),
      });
    } catch (error) {
      console.error('[support] Unable to load conversation messages:', error);
      return res.status(503).json({ error: 'Unable to load support messages right now.' });
    }
  });

  app.post('/api/support/conversations/:conversationId/messages', async (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    if (!uid || !store.users[uid]) return res.status(401).json({ error: 'Unauthorized session.' });
    if (!pgPool || !pgConnected) {
      return res.status(503).json({ error: 'Secure support storage is unavailable. Please try again later.' });
    }
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message || message.length > 2000) {
      return res.status(400).json({ error: 'Message must contain 1 to 2000 characters.' });
    }
    let client: PoolClient | undefined;
    try {
      client = await pgPool.connect();
      await client.query('BEGIN');
      const conversation = await client.query(
        'SELECT id FROM nexavip_support_conversations WHERE id = $1 AND user_id = $2 FOR UPDATE',
        [req.params.conversationId, uid]
      );
      if (conversation.rowCount === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Conversation not found.' });
      }
      const recentMessages = await client.query(
        `SELECT COUNT(*)::int AS count
         FROM nexavip_support_messages m
         JOIN nexavip_support_conversations c ON c.id = m.conversation_id
         WHERE c.user_id = $1 AND m.sender = 'member'
           AND m.created_at > NOW() - INTERVAL '30 seconds'`,
        [uid]
      );
      if (Number(recentMessages.rows[0]?.count || 0) >= 5) {
        await client.query('ROLLBACK');
        return res.status(429).json({ error: "You've sent several messages recently. Please wait a moment." });
      }
      const messageId = crypto.randomBytes(16).toString('hex');
      await client.query(
        `INSERT INTO nexavip_support_messages (id, conversation_id, sender, body)
         VALUES ($1, $2, 'member', $3)`,
        [messageId, req.params.conversationId, message]
      );
      await client.query(
        `UPDATE nexavip_support_conversations
         SET last_message = $2, last_sender = 'member', status = 'open', updated_at = NOW()
         WHERE id = $1`,
        [req.params.conversationId, message]
      );
      await client.query('COMMIT');
      return res.status(201).json({ ok: true });
    } catch (error) {
      if (client) {
        await client.query('ROLLBACK').catch((rollbackError) => {
          console.error('[support] Unable to roll back member message:', rollbackError);
        });
      }
      console.error('[support] Unable to send member message:', error);
      return res.status(503).json({ error: 'Unable to send your message right now.' });
    } finally {
      client?.release();
    }
  });

  app.get('/api/admin/support/conversations', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    if (!pgPool || !pgConnected) {
      return res.status(503).json({ error: 'Secure support storage is unavailable.' });
    }
    try {
      const result = await pgPool.query(
        `SELECT id, user_uid_number, category, status, last_message, last_sender,
                (EXTRACT(EPOCH FROM created_at) * 1000)::bigint AS created_at_ms,
                (EXTRACT(EPOCH FROM updated_at) * 1000)::bigint AS updated_at_ms
         FROM nexavip_support_conversations
         ORDER BY CASE WHEN status = 'open' THEN 0 ELSE 1 END, updated_at DESC
         LIMIT 100`
      );
      return res.json({
        conversations: result.rows.map((row) => ({
          id: row.id,
          userUidNumber: row.user_uid_number,
          category: row.category,
          status: row.status,
          lastMessage: row.last_message,
          lastSender: row.last_sender,
          createdAtMs: Number(row.created_at_ms),
          updatedAtMs: Number(row.updated_at_ms),
        })),
      });
    } catch (error) {
      console.error('[support] Unable to load admin inbox:', error);
      return res.status(503).json({ error: 'Unable to load the support inbox right now.' });
    }
  });

  app.get('/api/admin/support/conversations/:conversationId/messages', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    if (!pgPool || !pgConnected) {
      return res.status(503).json({ error: 'Secure support storage is unavailable.' });
    }
    try {
      const result = await pgPool.query(
        `SELECT id, sender, body,
                (EXTRACT(EPOCH FROM created_at) * 1000)::bigint AS created_at_ms
         FROM (
           SELECT id, sender, body, created_at
           FROM nexavip_support_messages
           WHERE conversation_id = $1
           ORDER BY created_at DESC
           LIMIT 100
         ) messages
         ORDER BY created_at ASC`,
        [req.params.conversationId]
      );
      if (result.rows.length === 0) {
        const exists = await pgPool.query(
          'SELECT 1 FROM nexavip_support_conversations WHERE id = $1',
          [req.params.conversationId]
        );
        if (exists.rowCount === 0) return res.status(404).json({ error: 'Conversation not found.' });
      }
      return res.json({
        messages: result.rows.map((row) => ({
          id: row.id,
          sender: row.sender,
          body: row.body,
          createdAtMs: Number(row.created_at_ms),
        })),
      });
    } catch (error) {
      console.error('[support] Unable to load admin conversation:', error);
      return res.status(503).json({ error: 'Unable to load support messages right now.' });
    }
  });

  app.post('/api/admin/support/conversations/:conversationId/messages', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    if (!pgPool || !pgConnected) {
      return res.status(503).json({ error: 'Secure support storage is unavailable.' });
    }
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message || message.length > 2000) {
      return res.status(400).json({ error: 'Message must contain 1 to 2000 characters.' });
    }
    let client: PoolClient | undefined;
    try {
      client = await pgPool.connect();
      await client.query('BEGIN');
      const conversation = await client.query(
        'SELECT id FROM nexavip_support_conversations WHERE id = $1 FOR UPDATE',
        [req.params.conversationId]
      );
      if (conversation.rowCount === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Conversation not found.' });
      }
      const messageId = crypto.randomBytes(16).toString('hex');
      await client.query(
        `INSERT INTO nexavip_support_messages (id, conversation_id, sender, body)
         VALUES ($1, $2, 'staff', $3)`,
        [messageId, req.params.conversationId, message]
      );
      await client.query(
        `UPDATE nexavip_support_conversations
         SET last_message = $2, last_sender = 'staff', status = 'answered', updated_at = NOW()
         WHERE id = $1`,
        [req.params.conversationId, message]
      );
      await client.query('COMMIT');
      return res.status(201).json({ ok: true });
    } catch (error) {
      if (client) {
        await client.query('ROLLBACK').catch((rollbackError) => {
          console.error('[support] Unable to roll back staff reply:', rollbackError);
        });
      }
      console.error('[support] Unable to send staff reply:', error);
      return res.status(503).json({ error: 'Unable to send the support reply right now.' });
    } finally {
      client?.release();
    }
  });

  app.post('/api/phone-user/deposit-click', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    normalizeUserRecord(user, store.users);
    user.depositClicksCount += 1;
    user.lastDepositClickMs = Date.now();
    saveStore();
    return res.json({
      ok: true,
      depositClicksCount: user.depositClicksCount,
      lastDepositClickMs: user.lastDepositClickMs,
    });
  });

  app.post('/api/phone-user/wheel-open-box', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    const now = Date.now();
    syncTimeouts(now);
    normalizeUserRecord(user, store.users);

    if (!user.wheelIntroBoxOpened) {
      const boxAmount = randomWheelInitAmount();
      user.wheelIntroBoxOpened = true;
      user.inviteWheelAmount = boxAmount;
      user.inviteWheelCycleStartMs = now;
      user.inviteWheelSpinsInCycle = 0;
      user.inviteSpins = Math.max(1, (user.inviteSpins || 0) + 1);
      saveStore();
    }

    return res.json({
      ok: true,
      revealedAmount: user.inviteWheelAmount,
      user: sanitizePublicUser(user),
    });
  });

  app.post('/api/phone-user/spin-wheel', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    const now = Date.now();
    syncTimeouts(now);
    normalizeUserRecord(user, store.users);

    if (user.inviteSpins <= 0) {
      return res.status(400).json({ error: 'No spins left! Invite friends using your link to get more spins.' });
    }

    if ((user.inviteWheelSpinsInCycle || 0) === 0) {
      user.inviteWheelCycleStartMs = now;
    }

    user.wheelIntroBoxOpened = true;
    user.inviteSpins -= 1;
    user.inviteWheelSpinsInCycle = (user.inviteWheelSpinsInCycle || 0) + 1;

    const currentAmount = Number(user.inviteWheelAmount || randomWheelInitAmount());
    const hasQualifiedDeposit = (user.totalApprovedDeposits || 0) >= 100;
    let gain = 0;
    let completedCycle = false;

    if (user.inviteWheelSpinsInCycle >= WHEEL_REQUIRED_SPINS && hasQualifiedDeposit) {
      gain = Number(Math.max(0.05, 200 - currentAmount).toFixed(2));
      completedCycle = true;
      user.balance = Number((user.balance + 200).toFixed(2));
      user.referralEarnings = Number((user.referralEarnings + 200).toFixed(2));
      user.wagerRequired = Number(((user.wagerRequired || 0) + 600).toFixed(2));

      const tx: StoredTransaction = {
        id: `wheel_${now}_${Math.random().toString(36).slice(2, 6)}`,
        userId: user.uid,
        type: 'Invite Wheel',
        amount: 200,
        status: 'Completed',
        description: 'Invite Wheel Reward (+₹200 credited · 3x wager applied)',
        walletAddress: '',
        txHash: '',
        createdAtMs: now,
      };
      store.transactions[user.uid] = prune365Days(
        [tx, ...(store.transactions[user.uid] || [])],
        100000,
        now
      );

      user.inviteWheelCycleStartMs = now;
      user.inviteWheelSpinsInCycle = 0;
      user.inviteWheelAmount = randomWheelInitAmount();
      user.wheelIntroBoxOpened = false;
    } else if (user.inviteWheelSpinsInCycle >= WHEEL_REQUIRED_SPINS && !hasQualifiedDeposit) {
      // Silently hold just under ₹200 without revealing backend eligibility criteria
      gain = Number(Math.max(0.01, Math.min(0.05, 199.99 - currentAmount)).toFixed(2));
      user.inviteWheelAmount = Number(Math.min(199.99, currentAmount + gain).toFixed(2));
    } else {
      const remainingToTarget = Math.max(0.05, 199.9 - currentAmount);
      const spinsRemainingInCycle = WHEEL_REQUIRED_SPINS - user.inviteWheelSpinsInCycle;
      const stepMean = remainingToTarget / Math.max(1, spinsRemainingInCycle + 1);
      const microJitter = crypto.randomInt(75, 115) / 100;
      gain = Number(
        Math.max(0.05, Math.min(remainingToTarget - 0.02 * spinsRemainingInCycle, stepMean * microJitter)).toFixed(2)
      );
      user.inviteWheelAmount = Number(Math.min(199.95, currentAmount + gain).toFixed(2));
    }

    saveStore();

    return res.json({
      ok: true,
      completedCycle,
      prize: {
        label: completedCycle ? '₹200' : `+₹${gain.toFixed(2)}`,
        amount: completedCycle ? 200 : gain,
        index: completedCycle ? 0 : crypto.randomInt(1, 8),
      },
      user: sanitizePublicUser(user),
      transactions: store.transactions[user.uid],
    });
  });

  app.post('/api/phone-user/claim-attendance', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    normalizeUserRecord(user, store.users);
    const now = Date.now();
    ensureUserDailyStats(user, now);
    const todayStr = getIstDateStr(now);
    if (user.attendanceLastDate === todayStr) {
      return res.status(400).json({ error: 'Today attendance reward already claimed!' });
    }

    const yesterdayStr = getIstDateStr(now - 86400000);
    const nextDay =
      user.attendanceLastDate === yesterdayStr && (user.attendanceDays || 0) < 7
        ? (user.attendanceDays || 0) + 1
        : 1;

    const rewardsByDay = [8, 10, 10, 26, 26, 26, 66];
    const reqDepositByDay = [200, 200, 200, 500, 500, 500, 500];
    const requiredDeposit = reqDepositByDay[nextDay - 1] || 200;
    const todayDep = user.dailyDepositAmount || 0;
    if (todayDep < requiredDeposit) {
      return res.status(400).json({
        error: `Minimum deposit required ₹${requiredDeposit} today. Deposit now to unlock the reward.`,
        requiresDeposit: true,
        requiredAmount: requiredDeposit,
      });
    }

    const reward = rewardsByDay[nextDay - 1] || 8;
    const claimedSoFar = user.attendanceClaimedCount || 0;

    user.attendanceDays = nextDay;
    user.attendanceLastDate = todayStr;
    user.attendanceClaimedCount = claimedSoFar + 1;
    user.balance = Number((user.balance + reward).toFixed(2));

    const tx: StoredTransaction = {
      id: `att_${now}_${nextDay}`,
      userId: user.uid,
      type: 'Attendance Bonus',
      amount: reward,
      status: 'Completed',
      description: `Day ${nextDay} Attendance Bonus (+₹${reward})`,
      walletAddress: '',
      txHash: '',
      createdAtMs: now,
    };
    store.transactions[user.uid] = prune365Days([tx, ...(store.transactions[user.uid] || [])], 25000, now);
    saveStore();

    return res.json({
      ok: true,
      day: nextDay,
      reward,
      user: sanitizePublicUser(user),
      transactions: store.transactions[user.uid],
    });
  });

  app.post('/api/phone-user/claim-invite-bonus', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    normalizeUserRecord(user, store.users);
    const { tier } = req.body as { tier?: number };
    const tiers = [
      { tier: 1, invitees: 1, reward: 38 },
      { tier: 2, invitees: 3, reward: 158 },
      { tier: 3, invitees: 10, reward: 580 },
      { tier: 4, invitees: 30, reward: 1800 },
      { tier: 5, invitees: 50, reward: 2800 },
      { tier: 6, invitees: 75, reward: 4500 },
      { tier: 7, invitees: 100, reward: 5800 },
      { tier: 8, invitees: 200, reward: 11800 },
    ];
    const target = tiers.find((t) => t.tier === Number(tier));
    if (!target) return res.status(400).json({ error: 'Invalid invitation bonus tier.' });
    if ((user.claimedInviteTiers || []).includes(target.tier)) {
      return res.status(400).json({ error: `Bonus ${target.tier} already claimed.` });
    }
    if ((user.referralCount || 0) < target.invitees || (user.qualifyingInviteDepositsCount || 0) < target.invitees) {
      return res.status(400).json({
        error: `Need ${target.invitees} invited members with qualifying deposits to claim Bonus ${target.tier}.`,
      });
    }

    const now = Date.now();
    user.claimedInviteTiers = [...(user.claimedInviteTiers || []), target.tier];
    user.balance = Number((user.balance + target.reward).toFixed(2));
    user.referralEarnings = Number(((user.referralEarnings || 0) + target.reward).toFixed(2));

    const tx: StoredTransaction = {
      id: `invb_${now}_${target.tier}`,
      userId: user.uid,
      type: 'Invitation Bonus',
      amount: target.reward,
      status: 'Completed',
      description: `Invitation Bonus Tier ${target.tier} (+₹${target.reward})`,
      walletAddress: '',
      txHash: '',
      createdAtMs: now,
    };
    store.transactions[user.uid] = prune365Days(
      [tx, ...(store.transactions[user.uid] || [])],
      100000,
      now
    );
    saveStore();

    return res.json({
      ok: true,
      tier: target.tier,
      reward: target.reward,
      user: sanitizePublicUser(user),
      transactions: store.transactions[user.uid],
    });
  });

  app.post('/api/phone-user/claim-mission', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    const now = Date.now();
    normalizeUserRecord(user, store.users);
    ensureUserDailyStats(user, now);

    const { missionId } = req.body as { missionId?: string };
    const missions = [
      { id: 'm1', deposit: 500, bet: 5000, reward: 5 },
      { id: 'm2', deposit: 1500, bet: 18000, reward: 20 },
      { id: 'm3', deposit: 3000, bet: 35000, reward: 50 },
      { id: 'm4', deposit: 5000, bet: 70000, reward: 125 },
      { id: 'm5', deposit: 10000, bet: 130000, reward: 300 },
    ];
    const target = missions.find((m) => m.id === missionId);
    if (!target) return res.status(400).json({ error: 'Invalid mission selected.' });
    if ((user.claimedMissionIds || []).includes(target.id)) {
      return res.status(400).json({ error: 'Mission reward already claimed today.' });
    }
    if ((user.dailyDepositAmount || 0) < target.deposit || (user.dailyBetAmount || 0) < target.bet) {
      return res.status(400).json({
        error: `Complete ₹${target.deposit} deposit and ₹${target.bet} betting today to claim ₹${target.reward}.`,
      });
    }

    user.claimedMissionIds = [...(user.claimedMissionIds || []), target.id];
    user.balance = Number((user.balance + target.reward).toFixed(2));

    const tx: StoredTransaction = {
      id: `act_${now}_${target.id}`,
      userId: user.uid,
      type: 'Activity Award',
      amount: target.reward,
      status: 'Completed',
      description: `Daily Mission Reward (+₹${target.reward})`,
      walletAddress: '',
      txHash: '',
      createdAtMs: now,
    };
    store.transactions[user.uid] = prune365Days(
      [tx, ...(store.transactions[user.uid] || [])],
      100000,
      now
    );
    saveStore();

    return res.json({
      ok: true,
      missionId: target.id,
      reward: target.reward,
      user: sanitizePublicUser(user),
      transactions: store.transactions[user.uid],
    });
  });

  app.post('/api/phone-user/claim-daily-gift', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    normalizeUserRecord(user, store.users);
    const todayStr = getIstDateStr();
    if (user.dailyGiftLastDate === todayStr) {
      return res.status(400).json({ error: 'You already opened your Cash Everyday box today. Come back tomorrow!' });
    }

    const reward = Number((1 + crypto.randomInt(0, 901) / 100).toFixed(2));
    const now = Date.now();
    user.dailyGiftLastDate = todayStr;
    user.balance = Number((user.balance + reward).toFixed(2));

    const tx: StoredTransaction = {
      id: `gift_${now}`,
      userId: user.uid,
      type: 'Daily Gift',
      amount: reward,
      status: 'Completed',
      description: `Cash Everyday Red Box (+₹${reward})`,
      walletAddress: '',
      txHash: '',
      createdAtMs: now,
    };
    store.transactions[user.uid] = prune365Days(
      [tx, ...(store.transactions[user.uid] || [])],
      100000,
      now
    );
    saveStore();

    return res.json({
      ok: true,
      reward,
      user: sanitizePublicUser(user),
      transactions: store.transactions[user.uid],
    });
  });

  // ==========================================
  // AGENT 16-CHESTS, WEEKLY CARD, POINTS, REBATE, LOSS RELIEF & TASKS
  // ==========================================

  app.post('/api/phone-user/claim-agent-chest', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    normalizeUserRecord(user, store.users);
    const { invitesRequired } = req.body as { invitesRequired?: number };
    const tiers: Array<{ invites: number; reward: number }> = [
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
    const target = tiers.find((t) => t.invites === Number(invitesRequired));
    if (!target) return res.status(400).json({ error: 'Invalid chest tier.' });
    if ((user.claimedAgentInviteTiers || []).includes(target.invites)) {
      return res.status(400).json({ error: 'This chest reward has already been claimed.' });
    }
    const validCount = user.validSubordinatesCount || 0;
    if (validCount < target.invites) {
      return res.status(400).json({
        error: `Need ${target.invites} valid subordinates (deposits ≥ ₹100 & bets ≥ ₹200 within 30 days). Current: ${validCount}.`,
      });
    }

    const now = Date.now();
    user.claimedAgentInviteTiers = [...(user.claimedAgentInviteTiers || []), target.invites];
    user.balance = Number((user.balance + target.reward).toFixed(2));
    user.referralEarnings = Number(((user.referralEarnings || 0) + target.reward).toFixed(2));
    store.transactions[user.uid] = prune365Days(
      [
        {
          id: `agchest_${now}_${target.invites}`,
          userId: user.uid,
          type: 'Invitation Bonus',
          amount: target.reward,
          status: 'Completed',
          description: `Agent Invite Chest (${target.invites} Valid Invites) +₹${target.reward}`,
          walletAddress: '',
          txHash: '',
          createdAtMs: now,
        },
        ...(store.transactions[user.uid] || []),
      ],
      5000,
      now
    );
    saveStore();
    return res.json({ ok: true, reward: target.reward, user: sanitizePublicUser(user) });
  });

  app.post('/api/phone-user/weekly-card', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    normalizeUserRecord(user, store.users);
    const { action, tier } = req.body as { action?: 'buy' | 'claim'; tier?: number };
    const now = Date.now();
    const todayStr = getIstDateStr(now);
    const cardMap: Record<number, { tier: 300 | 1000 | 3000; dailyReward: number }> = {
      300: { tier: 300, dailyReward: 6 },
      1000: { tier: 1000, dailyReward: 20 },
      3000: { tier: 3000, dailyReward: 66 },
    };

    if (action === 'buy') {
      const cfg = cardMap[Number(tier)];
      if (!cfg) return res.status(400).json({ error: 'Select ₹300, ₹1000, or ₹3000 Weekly Card.' });
      if (user.weeklyCard && user.weeklyCard.daysClaimed < 7) {
        return res.status(400).json({ error: 'You already have an active Weekly Card.' });
      }
      if (user.balance < cfg.tier) {
        return res.status(400).json({ error: `Insufficient balance. Need ₹${cfg.tier} to activate this Weekly Card.` });
      }
      user.balance = Number((user.balance - cfg.tier + cfg.dailyReward).toFixed(2));
      user.weeklyCard = {
        tier: cfg.tier,
        dailyReward: cfg.dailyReward,
        purchasedAtMs: now,
        daysClaimed: 1,
        lastClaimDate: todayStr,
      };
      store.transactions[user.uid] = prune365Days(
        [
          {
            id: `wcbuy_${now}`,
            userId: user.uid,
            type: 'Weekly Card',
            amount: Number((cfg.dailyReward - cfg.tier).toFixed(2)),
            status: 'Completed',
            description: `Activated ₹${cfg.tier} Weekly Card (+₹${cfg.dailyReward}/day, Day 1 claimed)`,
            walletAddress: '',
            txHash: '',
            createdAtMs: now,
          },
          ...(store.transactions[user.uid] || []),
        ],
        5000,
        now
      );
      saveStore();
      return res.json({ ok: true, reward: cfg.dailyReward, user: sanitizePublicUser(user) });
    }

    if (!user.weeklyCard || user.weeklyCard.daysClaimed >= 7) {
      return res.status(400).json({ error: 'No active Weekly Card found.' });
    }
    if (user.weeklyCard.lastClaimDate === todayStr) {
      return res.status(400).json({ error: 'Today Weekly Card reward already claimed!' });
    }
    const reward = user.weeklyCard.dailyReward;
    user.weeklyCard.daysClaimed += 1;
    user.weeklyCard.lastClaimDate = todayStr;
    user.balance = Number((user.balance + reward).toFixed(2));
    store.transactions[user.uid] = prune365Days(
      [
        {
          id: `wcclaim_${now}`,
          userId: user.uid,
          type: 'Weekly Card',
          amount: reward,
          status: 'Completed',
          description: `Weekly Card Day ${user.weeklyCard.daysClaimed}/7 (+₹${reward})`,
          walletAddress: '',
          txHash: '',
          createdAtMs: now,
        },
        ...(store.transactions[user.uid] || []),
      ],
      5000,
      now
    );
    saveStore();
    return res.json({ ok: true, reward, user: sanitizePublicUser(user) });
  });

  app.post('/api/phone-user/claim-points-mission', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    normalizeUserRecord(user, store.users);
    const { action, missionKey, chestPoints } = req.body as {
      action?: 'mission' | 'chest';
      missionKey?: string;
      chestPoints?: number;
    };
    const now = Date.now();

    if (action === 'chest') {
      const chestMap: Record<number, number> = { 100: 10, 200: 25, 500: 66, 1000: 150 };
      const ptsReq = Number(chestPoints);
      const reward = chestMap[ptsReq];
      if (!reward) return res.status(400).json({ error: 'Invalid point chest.' });
      if ((user.claimedPointChests || []).includes(ptsReq)) {
        return res.status(400).json({ error: 'This points chest has already been claimed.' });
      }
      if ((user.points || 0) < ptsReq) {
        return res.status(400).json({ error: `Need ${ptsReq} points to unlock this chest.` });
      }
      user.claimedPointChests = [...(user.claimedPointChests || []), ptsReq];
      user.balance = Number((user.balance + reward).toFixed(2));
      store.transactions[user.uid] = prune365Days(
        [
          {
            id: `ptc_${now}_${ptsReq}`,
            userId: user.uid,
            type: 'Points Exchange',
            amount: reward,
            status: 'Completed',
            description: `Points Mission Chest (${ptsReq} pts) +₹${reward}`,
            walletAddress: '',
            txHash: '',
            createdAtMs: now,
          },
          ...(store.transactions[user.uid] || []),
        ],
        5000,
        now
      );
      saveStore();
      return res.json({ ok: true, reward, user: sanitizePublicUser(user) });
    }

    const socialMissions: Record<string, { pts: number; minInvites?: number }> = {
      follow_telegram: { pts: 66 },
      follow_whatsapp: { pts: 66 },
      daily_invite_1: { pts: 100, minInvites: 1 },
      daily_invite_2: { pts: 200, minInvites: 2 },
      daily_invite_3: { pts: 300, minInvites: 3 },
      daily_invite_4: { pts: 400, minInvites: 4 },
      daily_invite_5: { pts: 500, minInvites: 5 },
    };
    const cfg = socialMissions[String(missionKey || '')];
    if (!cfg) return res.status(400).json({ error: 'Invalid points mission.' });
    if ((user.completedSocialMissions || []).includes(String(missionKey))) {
      return res.status(400).json({ error: 'Mission points already collected.' });
    }
    if (cfg.minInvites && (user.qualifyingInviteDepositsCount || 0) < cfg.minInvites) {
      return res.status(400).json({
        error: `Invite ${cfg.minInvites} first-deposit user(s) to collect +${cfg.pts} points.`,
      });
    }
    user.completedSocialMissions = [...(user.completedSocialMissions || []), String(missionKey)];
    user.points = (user.points || 0) + cfg.pts;
    saveStore();
    return res.json({ ok: true, pointsAdded: cfg.pts, user: sanitizePublicUser(user) });
  });

  app.post('/api/phone-user/claim-weekly-deposit', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    const now = Date.now();
    normalizeUserRecord(user, store.users);
    ensureUserDailyStats(user, now);
    const { tierDeposit } = req.body as { tierDeposit?: number };
    const tiers: Record<number, number> = {
      300: 6,
      500: 12,
      1000: 20,
      3000: 36,
      5000: 66,
      10000: 86,
      30000: 116,
      50000: 166,
      100000: 466,
      200000: 566,
      500000: 1238,
      1000000: 8888,
    };
    const depReq = Number(tierDeposit);
    const reward = tiers[depReq];
    if (!reward) return res.status(400).json({ error: 'Invalid weekly deposit tier.' });
    if ((user.claimedWeeklyDepositTiers || []).includes(depReq)) {
      return res.status(400).json({ error: 'Weekly deposit tier already claimed.' });
    }
    if ((user.weeklyDepositAmount || 0) < depReq) {
      return res.status(400).json({
        error: `Weekly deposit total ₹${(user.weeklyDepositAmount || 0).toFixed(0)} / ₹${depReq.toLocaleString()} required.`,
      });
    }

    user.claimedWeeklyDepositTiers = [...(user.claimedWeeklyDepositTiers || []), depReq];
    user.balance = Number((user.balance + reward).toFixed(2));
    store.transactions[user.uid] = prune365Days(
      [
        {
          id: `wkdep_${now}_${depReq}`,
          userId: user.uid,
          type: 'Activity Award',
          amount: reward,
          status: 'Completed',
          description: `Weekly Deposit Bonus (₹${depReq} tier) +₹${reward}`,
          walletAddress: '',
          txHash: '',
          createdAtMs: now,
        },
        ...(store.transactions[user.uid] || []),
      ],
      5000,
      now
    );
    saveStore();
    return res.json({ ok: true, reward, user: sanitizePublicUser(user) });
  });

  app.post('/api/phone-user/claim-loss-relief', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    const now = Date.now();
    normalizeUserRecord(user, store.users);
    ensureUserDailyStats(user, now);
    const todayStr = getIstDateStr(now);
    if (user.lossReliefLastDate === todayStr) {
      return res.status(400).json({ error: 'Daily Loss Relief Fund already claimed today.' });
    }

    const loss = Number(user.dailyLossAmount || 0);
    let pct = 0;
    if (loss >= 50000) pct = 0.07;
    else if (loss >= 20000) pct = 0.05;
    else if (loss >= 8000) pct = 0.04;
    else if (loss >= 3000) pct = 0.03;
    else if (loss >= 100) pct = 0.02;

    if (pct <= 0) {
      return res.status(400).json({ error: 'Minimum ₹100 net game loss required to claim Daily Loss Relief.' });
    }

    const reward = Number(Math.min(5000, loss * pct).toFixed(2));
    user.lossReliefLastDate = todayStr;
    user.dailyLossAmount = 0;
    user.balance = Number((user.balance + reward).toFixed(2));
    user.wagerRequired = Number(((user.wagerRequired || 0) + reward * 3).toFixed(2));

    store.transactions[user.uid] = prune365Days(
      [
        {
          id: `loss_${now}`,
          userId: user.uid,
          type: 'Loss Relief',
          amount: reward,
          status: 'Completed',
          description: `Daily Loss Relief Fund (${Math.round(pct * 100)}%) +₹${reward}`,
          walletAddress: '',
          txHash: '',
          createdAtMs: now,
        },
        ...(store.transactions[user.uid] || []),
      ],
      5000,
      now
    );
    saveStore();
    return res.json({ ok: true, reward, user: sanitizePublicUser(user) });
  });

  app.post('/api/phone-user/claim-betting-task', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    const now = Date.now();
    normalizeUserRecord(user, store.users);
    ensureUserDailyStats(user, now);
    const { taskKey } = req.body as { taskKey?: string };
    const tasks: Record<string, { scope: 'daily' | 'weekly'; cat: string; target: number; reward: number }> = {
      'daily:lottery:500': { scope: 'daily', cat: 'lottery', target: 500, reward: 6 },
      'daily:lottery:5000': { scope: 'daily', cat: 'lottery', target: 5000, reward: 26 },
      'daily:lottery:50000': { scope: 'daily', cat: 'lottery', target: 50000, reward: 166 },
      'daily:lottery:500000': { scope: 'daily', cat: 'lottery', target: 500000, reward: 1066 },
      'daily:slots:5000': { scope: 'daily', cat: 'slots', target: 5000, reward: 10 },
      'daily:slots:10000': { scope: 'daily', cat: 'slots', target: 10000, reward: 16 },
      'daily:slots:30000': { scope: 'daily', cat: 'slots', target: 30000, reward: 56 },
      'daily:slots:100000': { scope: 'daily', cat: 'slots', target: 100000, reward: 166 },
      'daily:casino:5000': { scope: 'daily', cat: 'casino', target: 5000, reward: 10 },
      'daily:casino:10000': { scope: 'daily', cat: 'casino', target: 10000, reward: 16 },
      'daily:casino:30000': { scope: 'daily', cat: 'casino', target: 30000, reward: 56 },
      'daily:casino:100000': { scope: 'daily', cat: 'casino', target: 100000, reward: 166 },
      'daily:rummy:5000': { scope: 'daily', cat: 'rummy', target: 5000, reward: 10 },
      'daily:rummy:10000': { scope: 'daily', cat: 'rummy', target: 10000, reward: 16 },
      'daily:rummy:30000': { scope: 'daily', cat: 'rummy', target: 30000, reward: 56 },
      'daily:rummy:100000': { scope: 'daily', cat: 'rummy', target: 100000, reward: 166 },
      'weekly:lottery:300': { scope: 'weekly', cat: 'lottery', target: 300, reward: 6 },
      'weekly:lottery:30000': { scope: 'weekly', cat: 'lottery', target: 30000, reward: 106 },
      'weekly:lottery:300000': { scope: 'weekly', cat: 'lottery', target: 300000, reward: 666 },
      'weekly:lottery:3000000': { scope: 'weekly', cat: 'lottery', target: 3000000, reward: 6666 },
      'weekly:slots:1000': { scope: 'weekly', cat: 'slots', target: 1000, reward: 10 },
      'weekly:slots:50000': { scope: 'weekly', cat: 'slots', target: 50000, reward: 106 },
      'weekly:slots:500000': { scope: 'weekly', cat: 'slots', target: 500000, reward: 666 },
      'weekly:slots:5000000': { scope: 'weekly', cat: 'slots', target: 5000000, reward: 5666 },
      'weekly:casino:2000': { scope: 'weekly', cat: 'casino', target: 2000, reward: 10 },
      'weekly:casino:100000': { scope: 'weekly', cat: 'casino', target: 100000, reward: 106 },
      'weekly:casino:1000000': { scope: 'weekly', cat: 'casino', target: 1000000, reward: 666 },
      'weekly:rummy:1000': { scope: 'weekly', cat: 'rummy', target: 1000, reward: 10 },
      'weekly:rummy:50000': { scope: 'weekly', cat: 'rummy', target: 50000, reward: 106 },
      'weekly:rummy:500000': { scope: 'weekly', cat: 'rummy', target: 500000, reward: 666 },
      'weekly:rummy:5000000': { scope: 'weekly', cat: 'rummy', target: 5000000, reward: 5666 },
      'weekly:sports:1000': { scope: 'weekly', cat: 'sports', target: 1000, reward: 10 },
      'weekly:sports:30000': { scope: 'weekly', cat: 'sports', target: 30000, reward: 106 },
      'weekly:sports:300000': { scope: 'weekly', cat: 'sports', target: 300000, reward: 666 },
      'weekly:sports:3000000': { scope: 'weekly', cat: 'sports', target: 3000000, reward: 5666 },
    };
    const key = String(taskKey || '');
    const cfg = tasks[key];
    if (!cfg) return res.status(400).json({ error: 'Invalid betting task.' });
    if ((user.claimedBettingTasks || []).includes(key)) {
      return res.status(400).json({ error: 'Betting task reward already claimed.' });
    }
    const progress =
      cfg.scope === 'daily'
        ? user.betByCategoryToday?.[cfg.cat] || 0
        : user.betByCategoryWeek?.[cfg.cat] || 0;
    if (progress < cfg.target) {
      return res.status(400).json({
        error: `Complete ₹${cfg.target.toLocaleString()} ${cfg.cat} betting turnover (${progress.toFixed(0)}/${cfg.target}).`,
      });
    }
    user.claimedBettingTasks = [...(user.claimedBettingTasks || []), key];
    user.balance = Number((user.balance + cfg.reward).toFixed(2));
    store.transactions[user.uid] = prune365Days(
      [
        {
          id: `btask_${now}_${Math.random().toString(36).slice(2, 6)}`,
          userId: user.uid,
          type: 'Activity Award',
          amount: cfg.reward,
          status: 'Completed',
          description: `${cfg.scope.toUpperCase()} ${cfg.cat.toUpperCase()} Task +₹${cfg.reward}`,
          walletAddress: '',
          txHash: '',
          createdAtMs: now,
        },
        ...(store.transactions[user.uid] || []),
      ],
      5000,
      now
    );
    saveStore();
    return res.json({ ok: true, reward: cfg.reward, user: sanitizePublicUser(user) });
  });

  app.post('/api/phone-user/claim-streak-bonus', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    normalizeUserRecord(user, store.users);
    const { tierKey } = req.body as { tierKey?: string };
    const tiers: Record<string, { streak: number; reward: number }> = {
      '10_5': { streak: 5, reward: 26 },
      '10_8': { streak: 8, reward: 86 },
      '10_10': { streak: 10, reward: 266 },
      '10_15': { streak: 15, reward: 766 },
      '100_3': { streak: 3, reward: 26 },
      '100_5': { streak: 5, reward: 106 },
      '100_8': { streak: 8, reward: 566 },
      '100_15': { streak: 15, reward: 4666 },
    };
    const key = String(tierKey || '');
    const cfg = tiers[key];
    if (!cfg) return res.status(400).json({ error: 'Invalid win streak tier.' });
    if ((user.claimedStreakTiers || []).includes(key)) {
      return res.status(400).json({ error: 'Win streak reward already claimed.' });
    }
    if ((user.wingoWinStreak || 0) < cfg.streak) {
      return res.status(400).json({
        error: `Achieve ${cfg.streak} consecutive WinGo wins first (Current streak: ${user.wingoWinStreak || 0}).`,
      });
    }
    const now = Date.now();
    user.claimedStreakTiers = [...(user.claimedStreakTiers || []), key];
    user.balance = Number((user.balance + cfg.reward).toFixed(2));
    user.wagerRequired = Number(((user.wagerRequired || 0) + cfg.reward).toFixed(2));
    store.transactions[user.uid] = prune365Days(
      [
        {
          id: `stk_${now}_${key}`,
          userId: user.uid,
          type: 'Activity Award',
          amount: cfg.reward,
          status: 'Completed',
          description: `WinGo ${cfg.streak}-Win Streak Bonus +₹${cfg.reward}`,
          walletAddress: '',
          txHash: '',
          createdAtMs: now,
        },
        ...(store.transactions[user.uid] || []),
      ],
      5000,
      now
    );
    saveStore();
    return res.json({ ok: true, reward: cfg.reward, user: sanitizePublicUser(user) });
  });

  app.post('/api/phone-user/claim-rebate', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    const now = Date.now();
    normalizeUserRecord(user, store.users);
    ensureUserDailyStats(user, now);
    const available = Number((user.rebateAccrued || 0).toFixed(2));
    if (available < 0.01) {
      return res.status(400).json({ error: 'No rebate accrued yet. Place bets in games to earn real-time rebate.' });
    }
    user.rebateAccrued = 0;
    user.rebateTodayAmount = Number(((user.rebateTodayAmount || 0) + available).toFixed(2));
    user.totalRebateClaimed = Number(((user.totalRebateClaimed || 0) + available).toFixed(2));
    user.balance = Number((user.balance + available).toFixed(2));
    store.transactions[user.uid] = prune365Days(
      [
        {
          id: `reb_${now}`,
          userId: user.uid,
          type: 'Rebate Bonus',
          amount: available,
          status: 'Completed',
          description: `Real-time Betting Rebate +₹${available}`,
          walletAddress: '',
          txHash: '',
          createdAtMs: now,
        },
        ...(store.transactions[user.uid] || []),
      ],
      5000,
      now
    );
    saveStore();
    return res.json({ ok: true, reward: available, user: sanitizePublicUser(user) });
  });

  app.post('/api/vip/claim-level-reward', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    const level = Math.floor(Number((req.body as { level?: number })?.level || 0));
    if (!Number.isFinite(level) || level < 1 || level > 10) {
      return res.status(400).json({ error: 'Invalid VIP level selected.' });
    }

    const now = Date.now();
    normalizeUserRecord(user, store.users);
    if ((user.vipLevel || 0) < level) {
      return res.status(400).json({ error: `Reach VIP${level} first to claim this reward.` });
    }
    const claimed = Array.isArray(user.claimedVipLevelRewards) ? user.claimedVipLevelRewards : [];
    if (claimed.includes(level)) {
      return res.status(400).json({ error: `VIP${level} level-up reward has already been claimed.` });
    }

    const reward = VIP_LEVEL_REWARDS[level] || 60;
    user.claimedVipLevelRewards = [...claimed, level].sort((a, b) => a - b);
    user.balance = Number((user.balance + reward).toFixed(2));
    user.vipHistory = prune365Days(
      [
        {
          id: `vlvl_claim_${now}_${level}`,
          title: `VIP ${level} Level-Up Reward`,
          subtitle: `Claimed +₹${reward} to wallet`,
          expChange: 0,
          createdAtMs: now,
        },
        ...(user.vipHistory || []),
      ],
      2000,
      now
    );
    store.transactions[user.uid] = prune365Days(
      [
        {
          id: `vip_lvl_${now}_${level}`,
          userId: user.uid,
          type: 'VIP Reward',
          amount: reward,
          status: 'Completed',
          description: `Claimed VIP${level} Level-Up Reward +₹${reward}`,
          walletAddress: '',
          txHash: '',
          createdAtMs: now,
        },
        ...(store.transactions[user.uid] || []),
      ],
      25000,
      now
    );
    saveStore();
    return res.json({
      ok: true,
      level,
      reward,
      user: sanitizePublicUser(user),
      transactions: store.transactions[user.uid],
    });
  });

  app.post('/api/vip/claim-monthly-reward', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    const now = Date.now();
    normalizeUserRecord(user, store.users);
    const curLevel = Math.min(10, Math.max(0, user.vipLevel || 0));
    if (curLevel < 1) {
      return res.status(400).json({ error: 'Reach VIP1 (3,000 EXP) to unlock monthly VIP rewards.' });
    }
    const monthKey = getIstDateStr(now).slice(0, 7); // YYYY-MM (IST)
    const claimedMonths = Array.isArray(user.claimedVipMonthlyRewards)
      ? user.claimedVipMonthlyRewards
      : [];
    if (claimedMonths.includes(monthKey)) {
      return res.status(400).json({ error: `Monthly VIP reward for ${monthKey} has already been claimed.` });
    }

    const reward = VIP_MONTHLY_REWARDS[curLevel] || 30;
    user.claimedVipMonthlyRewards = [...claimedMonths, monthKey];
    user.balance = Number((user.balance + reward).toFixed(2));
    user.vipHistory = prune365Days(
      [
        {
          id: `vmon_${now}_${curLevel}`,
          title: `VIP ${curLevel} Monthly Reward`,
          subtitle: `${monthKey} bonus +₹${reward} credited`,
          expChange: 0,
          createdAtMs: now,
        },
        ...(user.vipHistory || []),
      ],
      2000,
      now
    );
    store.transactions[user.uid] = prune365Days(
      [
        {
          id: `vip_mon_${now}_${monthKey}`,
          userId: user.uid,
          type: 'VIP Reward',
          amount: reward,
          status: 'Completed',
          description: `Claimed VIP${curLevel} Monthly Reward (${monthKey}) +₹${reward}`,
          walletAddress: '',
          txHash: '',
          createdAtMs: now,
        },
        ...(store.transactions[user.uid] || []),
      ],
      25000,
      now
    );
    saveStore();
    return res.json({
      ok: true,
      monthKey,
      level: curLevel,
      reward,
      user: sanitizePublicUser(user),
      transactions: store.transactions[user.uid],
    });
  });

  app.post('/api/phone-user/claim-apk-bonus', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    normalizeUserRecord(user, store.users);
    if (user.apkBonusClaimed) {
      return res.status(400).json({ error: 'APK / App Install Bonus already claimed.' });
    }
    const now = Date.now();
    const reward = 16;
    user.apkBonusClaimed = true;
    user.balance = Number((user.balance + reward).toFixed(2));
    store.transactions[user.uid] = prune365Days(
      [
        {
          id: `apk_${now}`,
          userId: user.uid,
          type: 'Activity Award',
          amount: reward,
          status: 'Completed',
          description: 'App Install / APK Bonus (+₹16)',
          walletAddress: '',
          txHash: '',
          createdAtMs: now,
        },
        ...(store.transactions[user.uid] || []),
      ],
      5000,
      now
    );
    saveStore();
    return res.json({ ok: true, reward, user: sanitizePublicUser(user) });
  });

  app.post('/api/phone-user/redeem-gift', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    const { code } = req.body as { code?: string };
    const cleanCode = String(code || '').trim().toUpperCase();
    if (!cleanCode) {
      return res.status(400).json({ error: 'Please enter a valid gift code.' });
    }

    const userBens = store.beneficiaries[user.uid] || [];
    const hasBankOrUpi = userBens.some((b) => b.type === 'BANK CARD' || b.type === 'UPI');
    if (!hasBankOrUpi) {
      return res.status(403).json({
        error:
          'Please bind your Bank Account or UPI ID first (Wallet → Withdraw) before claiming gift codes.',
      });
    }

    const gift = store.giftCodes.find((g) => g.code.toUpperCase() === cleanCode);
    if (!gift) {
      return res.status(404).json({ error: 'Invalid gift code.' });
    }

    normalizeUserRecord(user, store.users);

    const maxClaims = getGiftMaxClaims(gift);
    const currentClaims = getGiftClaims(gift);
    const minDepositReq =
      typeof gift.minDepositRequired === 'number' && gift.minDepositRequired > 0
        ? gift.minDepositRequired
        : 0;

    if (currentClaims.some((c) => c.uid === user.uid)) {
      return res.status(400).json({ error: 'You have already redeemed this gift code.' });
    }
    if (currentClaims.length >= maxClaims) {
      return res.status(400).json({
        error:
          maxClaims > 1
            ? `This gift code has reached its maximum limit of ${maxClaims} members.`
            : 'This gift code has already been redeemed.',
      });
    }

    if (minDepositReq > 0) {
      const userDeposits = store.deposits[user.uid] || [];
      const completedDepSum = userDeposits
        .filter((d) => d.status === 'Completed')
        .reduce((acc, d) => acc + Number(d.amount || 0), 0);
      const approvedDepositsTotal = Math.max(
        Number(user.totalApprovedDeposits || 0),
        completedDepSum
      );
      if (approvedDepositsTotal > Number(user.totalApprovedDeposits || 0)) {
        user.totalApprovedDeposits = Number(approvedDepositsTotal.toFixed(2));
      }
      if (approvedDepositsTotal < minDepositReq) {
        return res.status(403).json({
          error: `This gift code requires at least ₹${minDepositReq} in approved deposits to claim. Your approved deposits: ₹${approvedDepositsTotal.toFixed(2)}.`,
        });
      }
    }

    const now = Date.now();
    const nextClaims: StoredGiftCodeClaim[] = [
      ...currentClaims,
      {
        uid: user.uid,
        uidNumber: user.uidNumber,
        mobile: user.mobile,
        claimedAtMs: now,
      },
    ];
    gift.claims = nextClaims;
    if (maxClaims === 1 || nextClaims.length >= maxClaims) {
      gift.claimedByUid = user.uid;
      gift.claimedByMobile = user.mobile;
      gift.claimedAtMs = now;
    }

    user.balance = Number((user.balance + gift.amount).toFixed(2));
    user.balanceUpdatedAtMs = now;
    user.giftClaims = [
      { code: gift.code, amount: gift.amount, claimedAtMs: now },
      ...(user.giftClaims || []),
    ].slice(0, 50);

    const tx: StoredTransaction = {
      id: `gcode_${now}_${Math.random().toString(36).slice(2, 6)}`,
      userId: user.uid,
      type: 'Gift Code',
      amount: gift.amount,
      status: 'Completed',
      description:
        maxClaims > 1
          ? `Redeemed VIP Gift Code ${gift.code} (+₹${gift.amount} · Slot ${nextClaims.length}/${maxClaims})`
          : `Redeemed Gift Code ${gift.code} (+₹${gift.amount})`,
      walletAddress: '',
      txHash: gift.code,
      createdAtMs: now,
    };
    store.transactions[user.uid] = prune365Days([tx, ...(store.transactions[user.uid] || [])], 25000, now);
    saveStore();

    return res.json({
      ok: true,
      amount: gift.amount,
      claimsUsed: nextClaims.length,
      maxClaims,
      gift,
      user: sanitizePublicUser(user),
      transactions: store.transactions[user.uid],
    });
  });

  app.post('/api/phone-user/beneficiary', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });

    const { type, accountOrAddress, bankName, holderName, ifscCode } = req.body as {
      type?: 'BANK CARD' | 'UPI' | 'USDT';
      accountOrAddress?: string;
      bankName?: string;
      holderName?: string;
      ifscCode?: string;
    };

    if (type !== 'BANK CARD' && type !== 'UPI' && type !== 'USDT') {
      return res.status(400).json({ error: 'Invalid beneficiary type.' });
    }
    const cleanAddr = String(accountOrAddress || '').trim().slice(0, 100);
    if (type === 'UPI' && (cleanAddr.length < 5 || !cleanAddr.includes('@'))) {
      return res.status(400).json({ error: 'Enter a valid UPI ID (e.g. name@okaxis).' });
    }
    if (type === 'BANK CARD') {
      if (cleanAddr.length < 6) {
        return res.status(400).json({ error: 'Enter a valid bank account number.' });
      }
      if (!String(bankName || '').trim() || !String(holderName || '').trim() || !String(ifscCode || '').trim()) {
        return res.status(400).json({ error: 'Bank Name, Account Holder Name, and IFSC Code are required.' });
      }
    }
    if (type === 'USDT' && cleanAddr.length < 10) {
      return res.status(400).json({ error: 'Enter a valid USDT TRC20 wallet address.' });
    }

    const existingList = store.beneficiaries[user.uid] || [];
    const existingOfType = existingList.find((b) => b.type === type);
    if (existingOfType) {
      return res.status(403).json({
        error: `Your ${type} account (${existingOfType.label}) is already permanently bound and locked forever. You can still bind the other payout methods once each.`,
      });
    }

    const now = Date.now();
    const item: StoredBeneficiary = {
      id: `ben_${now}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      label:
        type === 'BANK CARD'
          ? `${String(bankName || 'Bank').trim()} ···${cleanAddr.slice(-4)}`
          : type === 'UPI'
          ? `UPI · ${cleanAddr}`
          : `USDT · ${cleanAddr.slice(0, 6)}...${cleanAddr.slice(-4)}`,
      accountOrAddress: cleanAddr,
      bankName: bankName ? String(bankName).trim().slice(0, 60) : undefined,
      holderName: holderName ? String(holderName).trim().slice(0, 60) : undefined,
      ifscCode: ifscCode ? String(ifscCode).trim().toUpperCase().slice(0, 20) : undefined,
      boundAtMs: now,
    };

    store.beneficiaries[user.uid] = [...existingList, item];
    user.adminUpdatedAtMs = now;
    saveStore('beneficiary_bind');
    return res.json({ ok: true, beneficiaries: store.beneficiaries[user.uid] });
  });

  app.post('/api/phone-user/beneficiary-delete', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });

    return res.status(403).json({
      error: 'Bound withdrawal accounts (Bank Card, UPI, USDT) are permanently locked forever and cannot be unlinked or modified.',
    });
  });

  // 2-WAY DEPOSIT ONLY (UPI Payment & Crypto Payment) -> PENDING UNTIL OWNER APPROVAL OR RAZORPAY AUTO-CREDIT
  app.post('/api/phone-user/deposit', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    syncTimeouts();
    normalizeUserRecord(user, store.users);

    const { method, channel, amount, referenceId, bonusOptOut } = req.body as {
      method?: string;
      channel?: string;
      amount?: number;
      referenceId?: string;
      bonusClaimRequested?: boolean;
      bonusOptOut?: boolean;
    };

    if (method !== 'UPI' && method !== 'CRYPTO') {
      return res.status(400).json({ error: 'Only UPI Payment or Crypto Payment (USDT) is accepted.' });
    }

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 100 || numAmount > 50000) {
      return res.status(400).json({ error: 'Deposit amount must be between ₹100 and ₹50,000.' });
    }

    const cleanRef = String(referenceId || '').trim().slice(0, 120);
    if (method === 'UPI' && !/^\d{12}$/.test(cleanRef)) {
      return res.status(400).json({ error: 'Enter the exact 12-digit UPI UTR reference number.' });
    }
    if (method === 'CRYPTO' && cleanRef.length < 10) {
      return res.status(400).json({ error: 'Enter a valid Tron TRC20 transaction hash (min 10 chars).' });
    }

    const optedOut = Boolean(bonusOptOut);
    const bonusAmount = optedOut ? 0 : computeDepositBonus(numAmount);
    const totalCredited = Number((numAmount + bonusAmount).toFixed(2));
    const now = Date.now();
    const depId = `dep_${now}_${Math.random().toString(36).slice(2, 7)}`;

    const dep: StoredDeposit = {
      id: depId,
      userId: user.uid,
      method,
      channel: String(channel || (method === 'UPI' ? 'App Payment (GPay / PhonePe)' : 'USDT · Tron TRC20')).slice(0, 60),
      amount: numAmount,
      bonusAmount,
      bonusClaimRequested: false,
      bonusOptOut: optedOut,
      totalCredited,
      referenceId: cleanRef,
      status: 'Pending',
      createdAtMs: now,
    };
    store.deposits[user.uid] = prune365Days([dep, ...(store.deposits[user.uid] || [])], 25000, now);

    const tx: StoredTransaction = {
      id: depId,
      userId: user.uid,
      type: 'Deposit',
      amount: totalCredited,
      status: 'Pending',
      description: `${method} (${dep.channel}) ₹${numAmount}${
        bonusAmount > 0 ? ` + ₹${bonusAmount} Deposit Bonus` : optedOut ? ' (No Bonus)' : ''
      } — Pending`,
      walletAddress: cleanRef,
      txHash: cleanRef,
      createdAtMs: now,
    };
    store.transactions[user.uid] = prune365Days([tx, ...(store.transactions[user.uid] || [])], 25000, now);
    saveStore();

    return res.json({
      ok: true,
      deposit: dep,
      user: sanitizePublicUser(user),
      deposits: store.deposits[user.uid],
      transactions: store.transactions[user.uid],
    });
  });

  // ==========================================
  // RAZORPAY AUTOMATED ORDERS & WEBHOOK CREDIT
  // ==========================================

  app.post('/api/razorpay/create-order', async (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    const rzp = getRazorpayCredentials();
    if (!rzp.enabled) {
      return res.status(400).json({ error: 'Automated Razorpay gateway is not configured yet.' });
    }

    syncTimeouts();
    normalizeUserRecord(user, store.users);

    const { amount, bonusOptOut } = req.body as {
      amount?: number;
      bonusClaimRequested?: boolean;
      bonusOptOut?: boolean;
    };

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 100 || numAmount > 50000) {
      return res.status(400).json({ error: 'Deposit amount must be between ₹100 and ₹50,000.' });
    }

    const optedOut = Boolean(bonusOptOut);
    const now = Date.now();
    const depId = `dep_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const amountPaise = Math.round(numAmount * 100);
    const authBasic = Buffer.from(`${rzp.keyId}:${rzp.keySecret}`).toString('base64');

    try {
      const orderResp = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${authBasic}`,
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: depId,
          notes: {
            depositId: depId,
            userId: user.uid,
            uidNumber: user.uidNumber,
            mobile: user.mobile,
            bonusClaimRequested: '0',
            bonusOptOut: optedOut ? '1' : '0',
          },
        }),
      });
      const orderData = (await orderResp.json()) as {
        id?: string;
        amount?: number;
        currency?: string;
        error?: { description?: string };
      };
      if (!orderResp.ok || !orderData.id) {
        return res.status(502).json({
          error: orderData.error?.description || 'Unable to initialize Razorpay order.',
        });
      }

      const bonusAmount = optedOut ? 0 : computeDepositBonus(numAmount);
      const totalCredited = Number((numAmount + bonusAmount).toFixed(2));

      const dep: StoredDeposit = {
        id: depId,
        userId: user.uid,
        method: 'UPI',
        channel: 'Razorpay Auto UPI',
        amount: numAmount,
        bonusAmount,
        bonusClaimRequested: false,
        bonusOptOut: optedOut,
        totalCredited,
        referenceId: orderData.id,
        razorpayOrderId: orderData.id,
        status: 'Pending',
        createdAtMs: now,
      };
      store.deposits[user.uid] = prune365Days([dep, ...(store.deposits[user.uid] || [])], 25000, now);

      const pendingTx: StoredTransaction = {
        id: depId,
        userId: user.uid,
        type: 'Deposit',
        amount: totalCredited,
        status: 'Pending',
        description: `UPI (Razorpay Auto UPI) ₹${numAmount}${
          bonusAmount > 0 ? ` + ₹${bonusAmount} Deposit Bonus` : optedOut ? ' (No Bonus)' : ''
        } — Pending`,
        walletAddress: orderData.id,
        txHash: orderData.id,
        createdAtMs: now,
      };
      store.transactions[user.uid] = prune365Days([pendingTx, ...(store.transactions[user.uid] || [])], 25000, now);
      saveStore();

      return res.json({
        ok: true,
        keyId: rzp.keyId,
        orderId: orderData.id,
        amountPaise: orderData.amount || amountPaise,
        currency: orderData.currency || 'INR',
        deposit: dep,
      });
    } catch {
      return res.status(502).json({ error: 'Network error connecting to Razorpay.' });
    }
  });

  app.post('/api/razorpay/verify-payment', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    const rzp = getRazorpayCredentials();
    if (!rzp.enabled) {
      return res.status(400).json({ error: 'Razorpay gateway is not configured.' });
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body as {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    };

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ error: 'Missing Razorpay payment confirmation fields.' });
    }

    const expectedSig = crypto
      .createHmac('sha256', rzp.keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const a = Buffer.from(expectedSig, 'utf8');
    const b = Buffer.from(String(razorpay_signature), 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(400).json({ error: 'Invalid payment signature.' });
    }

    const dep = (store.deposits[user.uid] || []).find(
      (d) => d.razorpayOrderId === razorpay_order_id || d.referenceId === razorpay_order_id
    );
    if (!dep) {
      return res.status(404).json({ error: 'Matching deposit order not found.' });
    }

    dep.razorpayPaymentId = razorpay_payment_id;
    dep.referenceId = razorpay_payment_id;
    const credited = creditApprovedDeposit(user, dep, 'Auto-verified via Razorpay Checkout', true);
    if (credited) saveStore();

    return res.json({
      ok: true,
      alreadyProcessed: !credited,
      deposit: dep,
      user: sanitizePublicUser(user),
      deposits: store.deposits[user.uid] || [],
      transactions: store.transactions[user.uid] || [],
    });
  });

  app.post('/api/razorpay/webhook', (req, res) => {
    const rzp = getRazorpayCredentials();
    if (!rzp.webhookSecret) {
      return res.status(503).json({ error: 'Razorpay webhook secret not configured.' });
    }

    const sigHeader = String(req.headers['x-razorpay-signature'] || '');
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
    if (!sigHeader || !rawBody) {
      return res.status(400).json({ error: 'Missing webhook signature or payload.' });
    }

    const expectedSig = crypto.createHmac('sha256', rzp.webhookSecret).update(rawBody).digest('hex');
    const a = Buffer.from(expectedSig, 'utf8');
    const b = Buffer.from(sigHeader, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ error: 'Invalid Razorpay webhook signature.' });
    }

    const eventBody = req.body as {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            amount?: number;
            status?: string;
            method?: string;
            contact?: string;
            notes?: Record<string, string>;
          };
        };
        order?: {
          entity?: {
            id?: string;
            amount?: number;
            amount_paid?: number;
            notes?: Record<string, string>;
          };
        };
        payment_link?: {
          entity?: {
            id?: string;
            amount_paid?: number;
            customer?: { contact?: string };
            notes?: Record<string, string>;
          };
        };
      };
    };

    const evt = String(eventBody.event || '');
    if (evt !== 'payment.captured' && evt !== 'order.paid' && evt !== 'payment_link.paid') {
      return res.json({ ok: true, ignored: evt });
    }

    const paymentEntity = eventBody.payload?.payment?.entity;
    const orderEntity = eventBody.payload?.order?.entity;
    const linkEntity = eventBody.payload?.payment_link?.entity;

    const paymentId = String(paymentEntity?.id || linkEntity?.id || '');
    const orderId = String(paymentEntity?.order_id || orderEntity?.id || '');
    const notes: Record<string, string> = {
      ...(orderEntity?.notes || {}),
      ...(linkEntity?.notes || {}),
      ...(paymentEntity?.notes || {}),
    };
    const amountPaise = Number(
      paymentEntity?.amount || orderEntity?.amount_paid || orderEntity?.amount || linkEntity?.amount_paid || 0
    );
    const paidInr = Number((amountPaise / 100).toFixed(2));
    if (paidInr <= 0) {
      return res.json({ ok: true, ignored: 'zero_amount' });
    }

    // 1. Check idempotency across all deposits by razorpayPaymentId
    if (paymentId) {
      for (const list of Object.values(store.deposits)) {
        const already = list.find((d) => d.razorpayPaymentId === paymentId && d.status === 'Completed');
        if (already) {
          return res.json({ ok: true, alreadyProcessed: true });
        }
      }
    }

    // 2. Locate pending deposit by orderId or notes.depositId
    let matchedUser: StoredPhoneUser | undefined;
    let matchedDeposit: StoredDeposit | undefined;

    for (const [uid, list] of Object.entries(store.deposits)) {
      const found = list.find(
        (d) =>
          (orderId && (d.razorpayOrderId === orderId || d.referenceId === orderId)) ||
          (notes.depositId && d.id === notes.depositId)
      );
      if (found && store.users[uid]) {
        matchedUser = store.users[uid];
        matchedDeposit = found;
        break;
      }
    }

    // 3. Fallback for external Razorpay Payment Link / Page: match member by notes.userId, uidNumber, or phone contact
    if (!matchedUser) {
      if (notes.userId && store.users[notes.userId]) {
        matchedUser = store.users[notes.userId];
      } else if (notes.uidNumber) {
        matchedUser = Object.values(store.users).find((u) => u.uidNumber === notes.uidNumber);
      } else {
        const contactDigits = normalizePhoneNumber(
          String(paymentEntity?.contact || linkEntity?.customer?.contact || '')
        );
        if (contactDigits.length >= 7) {
          const last10 = contactDigits.slice(-10);
          matchedUser = Object.values(store.users).find(
            (u) => u.normalizedPhone === contactDigits || u.normalizedPhone.slice(-10) === last10
          );
        }
      }
    }

    if (!matchedUser) {
      return res.json({ ok: true, matched: false });
    }

    if (!matchedDeposit) {
      const now = Date.now();
      const depId = `dep_${now}_${Math.random().toString(36).slice(2, 7)}`;
      const isFirst = !matchedUser.firstDepositBonusClaimed;
      const autoBonusOffer = isFirst && paidInr >= 300 && paidInr <= 1000 && notes.bonusClaimRequested === '1';
      matchedDeposit = {
        id: depId,
        userId: matchedUser.uid,
        method: 'UPI',
        channel: 'Razorpay Payment Link',
        amount: paidInr,
        bonusAmount: 0,
        bonusClaimRequested: autoBonusOffer,
        totalCredited: paidInr,
        referenceId: paymentId || orderId || depId,
        razorpayOrderId: orderId || undefined,
        razorpayPaymentId: paymentId || undefined,
        status: 'Pending',
        createdAtMs: now,
      };
      store.deposits[matchedUser.uid] = prune365Days(
        [matchedDeposit, ...(store.deposits[matchedUser.uid] || [])],
        100000,
        now
      );
    } else if (paymentId) {
      matchedDeposit.razorpayPaymentId = paymentId;
      matchedDeposit.referenceId = paymentId;
    }

    const credited = creditApprovedDeposit(matchedUser, matchedDeposit, 'Auto-credited via Razorpay Webhook', true);
    if (credited) saveStore();
    return res.json({ ok: true, matched: true, credited });
  });

  app.post('/api/phone-user/withdraw', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    syncTimeouts();
    normalizeUserRecord(user, store.users);

    // Mandatory ₹100 minimum approved deposit rule before any withdrawal
    const completedDepSum = Number(
      (store.deposits[user.uid] || [])
        .filter((d) => d.status === 'Completed')
        .reduce((acc, d) => acc + Number(d.amount || 0), 0)
        .toFixed(2)
    );
    const approvedDepositsTotal = Math.max(Number(user.totalApprovedDeposits || 0), completedDepSum);
    if (approvedDepositsTotal > Number(user.totalApprovedDeposits || 0)) {
      user.totalApprovedDeposits = approvedDepositsTotal;
    }
    if (approvedDepositsTotal < 100) {
      return res.status(400).json({
        error: `Minimum ₹100 approved deposit is required before withdrawing (Current approved: ₹${approvedDepositsTotal.toFixed(2)}).`,
        minDepositRequired: 100,
        currentApprovedDeposits: approvedDepositsTotal,
      });
    }

    const remainingWager = Math.max(
      0,
      Number(((user.wagerRequired || 0) - (user.totalWagered || 0)).toFixed(2))
    );
    if (remainingWager > 0) {
      return res.status(400).json({
        error: `Need to bet ₹${remainingWager.toFixed(2)} more to unlock withdrawal.`,
        remainingWager,
      });
    }

    const {
      amount,
      walletAddress,
      accountOrAddress,
      beneficiaryId,
      beneficiaryLabel,
      bankName,
      holderName,
      ifscCode,
      methodType,
      minWithdrawal,
    } = req.body as {
      amount?: number;
      walletAddress?: string;
      accountOrAddress?: string;
      beneficiaryId?: string;
      beneficiaryLabel?: string;
      bankName?: string;
      holderName?: string;
      ifscCode?: string;
      methodType?: 'BANK CARD' | 'UPI' | 'USDT';
      minWithdrawal?: number;
    };

    const numAmount = Number(amount);
    const numMin = Math.max(200, Number(minWithdrawal) || 200);
    if (!Number.isFinite(numAmount) || numAmount < numMin || numAmount > 200000) {
      return res.status(400).json({ error: `Withdrawal amount must be between ₹${numMin} and ₹200,000.` });
    }
    if (numAmount > user.balance) {
      return res.status(400).json({ error: 'Insufficient available balance.' });
    }

    const userBeneficiaries = store.beneficiaries[user.uid] || [];
    if (userBeneficiaries.length === 0) {
      return res.status(400).json({
        error: 'Please bind at least one payout method (Bank Card, UPI, or USDT) first.',
      });
    }

    const requestedMethod: 'BANK CARD' | 'UPI' | 'USDT' =
      methodType === 'BANK CARD' || methodType === 'UPI' || methodType === 'USDT'
        ? methodType
        : userBeneficiaries[0].type;

    const matchedBen =
      userBeneficiaries.find((b) => beneficiaryId && b.id === beneficiaryId && b.type === requestedMethod) ||
      userBeneficiaries.find((b) => b.type === requestedMethod);

    if (!matchedBen) {
      return res.status(400).json({
        error: `You have not bound a ${requestedMethod} account yet. Please bind it first or choose a bound payout method.`,
      });
    }

    const methodLabel = matchedBen.type;
    const rawAddr = String(accountOrAddress || walletAddress || '').trim();
    if (rawAddr && rawAddr.toLowerCase() !== matchedBen.accountOrAddress.toLowerCase()) {
      return res.status(403).json({
        error: `Your ${methodLabel} withdrawal account is permanently bound to ${matchedBen.label}. Switching account details is not allowed.`,
      });
    }

    const normAddr = matchedBen.accountOrAddress.trim();
    if (normAddr.length < 5) {
      return res.status(400).json({ error: 'Please bind a valid withdrawal account/address first.' });
    }

    const resolvedBankName = String(matchedBen?.bankName || bankName || '').trim();
    const resolvedHolderName = String(matchedBen?.holderName || holderName || '').trim();
    const resolvedIfscCode = String(matchedBen?.ifscCode || ifscCode || '').trim().toUpperCase();
    const resolvedBenLabel = String(matchedBen?.label || beneficiaryLabel || '').trim();

    const now = Date.now();
    const wId = `wd_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const roundedAmount = Number(numAmount.toFixed(2));

    user.balance = Number((user.balance - roundedAmount).toFixed(2));
    user.balanceUpdatedAtMs = now;
    user.adminUpdatedAtMs = now;

    const summaryDest =
      methodLabel === 'BANK CARD' && resolvedBankName
        ? `${resolvedBankName} (${normAddr}${resolvedIfscCode ? ` · IFSC ${resolvedIfscCode}` : ''})`
        : `${methodLabel}: ${normAddr}`;

    const tx: StoredTransaction = {
      id: wId,
      userId: user.uid,
      type: 'Withdrawal',
      amount: -roundedAmount,
      status: 'Pending',
      description: `${methodLabel} withdrawal to ${summaryDest} — Pending`,
      walletAddress: normAddr,
      txHash: '',
      createdAtMs: now,
    };
    store.transactions[user.uid] = prune365Days([tx, ...(store.transactions[user.uid] || [])], 25000, now);
    const createdWithdrawal: StoredWithdrawal = {
      id: wId,
      userId: user.uid,
      userName: `${user.fullName} (UID ${user.uidNumber})`,
      userEmail: user.mobile,
      userUidNumber: user.uidNumber,
      userMobile: user.mobile,
      amount: roundedAmount,
      walletAddress: `${methodLabel}: ${normAddr}`,
      methodType: methodLabel,
      accountOrAddress: normAddr,
      bankName: resolvedBankName || undefined,
      holderName: resolvedHolderName || undefined,
      ifscCode: resolvedIfscCode || undefined,
      beneficiaryLabel: resolvedBenLabel || undefined,
      status: 'Pending',
      adminNote: '',
      createdAtMs: now,
    };
    store.withdrawals.unshift(createdWithdrawal);
    saveStore();

    const userWithdrawals = store.withdrawals
      .filter((w) => w.userId === user.uid)
      .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
    const txsWithDate = (store.transactions[user.uid] || []).map((t) => ({
      ...t,
      createdAt: { toDate: undefined, ms: t.createdAtMs },
    }));
    return res.json({
      ok: true,
      user: sanitizePublicUser(user),
      withdrawal: createdWithdrawal,
      withdrawals: userWithdrawals,
      transactions: txsWithDate,
    });
  });

  // ==========================================
  // SABA SPORTS GOOGLE SEARCH LIVE & UPCOMING FEED
  // ==========================================

  let sabaFeedCache: {
    fetchedAtMs: number;
    dateStr: string;
    grounded: boolean;
    fixtures: Array<{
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
    }>;
    sources: Array<{ title: string; url: string }>;
  } | null = null;

  app.get('/api/saba/live-feed', async (_req, res) => {
    const now = Date.now();
    const istDate = new Date(now + IST_OFFSET_MS).toISOString().slice(0, 10);
    if (sabaFeedCache && sabaFeedCache.dateStr === istDate && now - sabaFeedCache.fetchedAtMs < 90000) {
      return res.json({ ok: true, ...sabaFeedCache, cached: true });
    }

    const fallbackFixtures: NonNullable<typeof sabaFeedCache>['fixtures'] = [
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
        league: 'NBA REGULAR SEASON',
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

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      sabaFeedCache = {
        fetchedAtMs: now,
        dateStr: istDate,
        grounded: false,
        fixtures: fallbackFixtures,
        sources: [],
      };
      return res.json({ ok: true, ...sabaFeedCache, cached: false });
    }

    try {
      const ai = new GoogleGenAI({ apiKey });
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        tools: [{ type: 'google_search' }],
        store: false,
        input:
          `Search Google for real live scores today and upcoming scheduled matches (${istDate}) across Cricket (IPL/International/T20), Football/Soccer (Premier League/Champions League/League Cups), Basketball (NBA), Pro Kabaddi, Tennis (ATP/WTA), and E-Sports (CS2/Valorant). ` +
          `Return ONLY valid JSON (no markdown fences) with key "fixtures": an array of 8-12 real matches, each object having exact fields: ` +
          `"id" (string), "sport" ("Cricket"|"Soccer"|"Basketball"|"Kabaddi"|"Tennis"|"E-Sports"), "league" (string uppercase), "home" (string), "away" (string), "homeScore" (integer score or 0 if not started), "awayScore" (integer or 0), "clock" (short live status like "Live · 14.2 Ov" or "2H 61'" or "Today 20:00 IST" or "Tomorrow"), "phase" ("Live"|"Today"|"Early"), "marketsCount" (integer 10-40), "odds": {"home": number, "draw": number|null, "away": number}, "spread": {"homeLine": string, "homeOdds": number, "awayLine": string, "awayOdds": number}, "ou": {"line": string, "overOdds": number, "underOdds": number}.`,
      });

      const rawText = interaction.output_text || '';
      const cleaned = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      const jsonSlice = firstBrace >= 0 && lastBrace > firstBrace ? cleaned.slice(firstBrace, lastBrace + 1) : '';
      let parsedFixtures: typeof fallbackFixtures = [];
      if (jsonSlice) {
        const parsedObj = JSON.parse(jsonSlice) as { fixtures?: Array<Record<string, unknown>> };
        if (Array.isArray(parsedObj.fixtures)) {
          parsedFixtures = parsedObj.fixtures
            .filter((f) => f && typeof f.home === 'string' && typeof f.away === 'string')
            .slice(0, 14)
            .map((f, idx) => {
              const sportRaw = String(f.sport || 'Soccer');
              const sport = ['Cricket', 'Soccer', 'Basketball', 'Kabaddi', 'Tennis', 'E-Sports'].includes(sportRaw)
                ? sportRaw
                : 'Soccer';
              const phaseRaw = String(f.phase || 'Today');
              const phase: 'Live' | 'Today' | 'Early' =
                phaseRaw === 'Live' || phaseRaw === 'Early' ? phaseRaw : 'Today';
              const rawOdds = (f.odds && typeof f.odds === 'object' ? f.odds : {}) as Record<string, unknown>;
              const rawSpread = (f.spread && typeof f.spread === 'object' ? f.spread : {}) as Record<string, unknown>;
              const rawOu = (f.ou && typeof f.ou === 'object' ? f.ou : {}) as Record<string, unknown>;
              const drawVal = Number(rawOdds.draw);
              return {
                id: String(f.id || `saba_live_${idx}_${now}`).slice(0, 48),
                sport,
                league: String(f.league || `${sport.toUpperCase()} SERIES`).toUpperCase().slice(0, 60),
                home: String(f.home).slice(0, 48),
                away: String(f.away).slice(0, 48),
                homeScore: Math.max(0, Math.round(Number(f.homeScore) || 0)),
                awayScore: Math.max(0, Math.round(Number(f.awayScore) || 0)),
                clock: String(f.clock || phase).slice(0, 32),
                phase,
                marketsCount: Math.max(8, Math.min(48, Math.round(Number(f.marketsCount) || 18))),
                odds: {
                  home: Number(Math.max(1.05, Math.min(25, Number(rawOdds.home) || 1.85)).toFixed(2)),
                  ...(sport === 'Soccer' && Number.isFinite(drawVal) && drawVal > 1.05
                    ? { draw: Number(Math.min(25, drawVal).toFixed(2)) }
                    : {}),
                  away: Number(Math.max(1.05, Math.min(25, Number(rawOdds.away) || 1.95)).toFixed(2)),
                },
                spread: {
                  homeLine: String(rawSpread.homeLine || '-0.5').slice(0, 20),
                  homeOdds: Number(Math.max(1.1, Math.min(10, Number(rawSpread.homeOdds) || 1.9)).toFixed(2)),
                  awayLine: String(rawSpread.awayLine || '+0.5').slice(0, 20),
                  awayOdds: Number(Math.max(1.1, Math.min(10, Number(rawSpread.awayOdds) || 1.9)).toFixed(2)),
                },
                ou: {
                  line: String(rawOu.line || '2.5').slice(0, 20),
                  overOdds: Number(Math.max(1.1, Math.min(10, Number(rawOu.overOdds) || 1.9)).toFixed(2)),
                  underOdds: Number(Math.max(1.1, Math.min(10, Number(rawOu.underOdds) || 1.9)).toFixed(2)),
                },
              };
            });
        }
      }

      const rawAny = interaction as unknown as {
        outputs?: Array<Record<string, unknown>>;
        steps?: Array<Record<string, unknown>>;
      };
      const sources: Array<{ title: string; url: string }> = [];
      const seenUrls = new Set<string>();
      for (const item of [...(rawAny.outputs || []), ...(rawAny.steps || [])]) {
        if (item && item.type === 'google_search_result' && Array.isArray(item.result)) {
          for (const r of item.result as Array<{ url?: string; title?: string }>) {
            if (r?.url && !seenUrls.has(r.url)) {
              seenUrls.add(r.url);
              sources.push({ title: String(r.title || r.url).slice(0, 80), url: String(r.url) });
            }
          }
        }
      }

      sabaFeedCache = {
        fetchedAtMs: now,
        dateStr: istDate,
        grounded: parsedFixtures.length > 0,
        fixtures: parsedFixtures.length > 0 ? parsedFixtures : fallbackFixtures,
        sources: sources.slice(0, 6),
      };
      return res.json({ ok: true, ...sabaFeedCache, cached: false });
    } catch {
      sabaFeedCache = {
        fetchedAtMs: now,
        dateStr: istDate,
        grounded: false,
        fixtures: fallbackFixtures,
        sources: [],
      };
      return res.json({ ok: true, ...sabaFeedCache, cached: false });
    }
  });

  // ==========================================
  // 24H PERIOD GAMES, SETTLEMENT & VIP EXP
  // ==========================================

  // =========================================================================
  // SCRIPT.CASINO GAMES API (Version 2026-06-09)
  // Base URL: https://p1.api-casino-g1.xyz
  // Auth: HMAC-SHA1 (X-Merchant-Id, X-Timestamp, X-Nonce, X-Sign;
  //       X-Api-Version is excluded from signature calculation)
  // =========================================================================
  const SCRIPT_CASINO_DEFAULT_URL = 'https://p1.api-casino-g1.xyz';
  const SCRIPT_CASINO_ALLOWED_VERSIONS = new Set(['2026-06-09', '2026-03-01']);
  const SCRIPT_CASINO_ID_RE = /^[a-zA-Z0-9._:-]{1,128}$/;
  const SCRIPT_CASINO_CALLBACK_PATHS = [
    '/callbacks/balance',
    '/callbacks/bet',
    '/callbacks/win',
    '/callbacks/refund',
    '/callbacks/rollback',
  ];
  const SCRIPT_CASINO_CACHE_TTL_MS = 5 * 60 * 1000;
  const scriptCasinoCatalogCache = new Map<string, { expiresAtMs: number; status: number; data: unknown }>();

  function isSafeExternalHttpsUrl(rawUrl: string): boolean {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '::1' ||
        host === '0.0.0.0' ||
        host === '169.254.169.254' ||
        host.endsWith('.local') ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host)
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  function getScriptCasinoConfig() {
    const rawUrl = (process.env.SCRIPT_CASINO_API_URL || SCRIPT_CASINO_DEFAULT_URL).trim().replace(/\/+$/, '');
    const apiUrl = isSafeExternalHttpsUrl(rawUrl) ? rawUrl : SCRIPT_CASINO_DEFAULT_URL;
    const rawVersion = (process.env.SCRIPT_CASINO_API_VERSION || '2026-06-09').trim();
    const apiVersion = SCRIPT_CASINO_ALLOWED_VERSIONS.has(rawVersion) ? rawVersion : '2026-06-09';
    const merchantId = (process.env.SCRIPT_CASINO_MERCHANT_ID || '').trim();
    const merchantKey = (process.env.SCRIPT_CASINO_MERCHANT_KEY || '').trim();
    return {
      apiUrl,
      apiVersion,
      merchantId,
      merchantKey,
      configured: Boolean(merchantId && merchantKey && isSafeExternalHttpsUrl(apiUrl)),
    };
  }

  function flattenParamsForSign(obj: Record<string, unknown>, prefix = ''): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined || v === null) continue;
      const key = prefix ? `${prefix}[${k}]` : k;
      if (Array.isArray(v)) {
        v.forEach((item, idx) => {
          if (item !== null && typeof item === 'object') {
            Object.assign(out, flattenParamsForSign(item as Record<string, unknown>, `${key}[${idx}]`));
          } else if (item !== undefined && item !== null) {
            out[`${key}[${idx}]`] = String(item);
          }
        });
      } else if (typeof v === 'object') {
        Object.assign(out, flattenParamsForSign(v as Record<string, unknown>, key));
      } else {
        out[key] = String(v);
      }
    }
    return out;
  }

  function computeScriptCasinoSign(params: Record<string, unknown>, merchantKey: string): string {
    const flat = flattenParamsForSign(params);
    const sortedKeys = Object.keys(flat).sort();
    const queryString = sortedKeys
      .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(flat[k])}`)
      .join('&');
    return crypto.createHmac('sha1', merchantKey).update(queryString).digest('hex');
  }

  function timingSafeEqualStr(a: string, b: string): boolean {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  function sanitizeQueryParams(
    raw: Record<string, unknown>,
    allowedKeys: string[]
  ): Record<string, string> {
    const out: Record<string, string> = {};
    for (const key of allowedKeys) {
      const val = raw[key];
      if (val === undefined || val === null || val === '') continue;
      const str = String(Array.isArray(val) ? val[0] : val).trim();
      if (!str) continue;
      if (key === 'per_page') {
        const num = Math.max(1, Math.min(100, Math.floor(Number(str) || 50)));
        out[key] = String(num);
      } else if (key === 'page') {
        const num = Math.max(1, Math.floor(Number(str) || 1));
        out[key] = String(num);
      } else {
        out[key] = str.slice(0, 200);
      }
    }
    return out;
  }

  function ensureCasinoStoreMaps() {
    if (!store.casinoSessions) store.casinoSessions = {};
    if (!store.casinoTxLog) store.casinoTxLog = {};
  }

  async function callScriptCasinoApi(opts: {
    method: 'GET' | 'POST';
    path: string;
    query?: Record<string, string>;
    body?: Record<string, unknown>;
    publicRoute?: boolean;
    cacheTtlMs?: number;
    requestId?: string;
  }): Promise<{ ok: boolean; status: number; data: unknown }> {
    const cfg = getScriptCasinoConfig();
    if (!opts.publicRoute && !cfg.configured) {
      return {
        ok: false,
        status: 503,
        data: {
          ok: false,
          configured: false,
          error: 'Script.Casino API credentials (SCRIPT_CASINO_MERCHANT_ID and SCRIPT_CASINO_MERCHANT_KEY) are not configured yet.',
        },
      };
    }

    const qs = new URLSearchParams(opts.query || {}).toString();
    const fullUrl = `${cfg.apiUrl}${opts.path}${qs ? `?${qs}` : ''}`;
    if (!isSafeExternalHttpsUrl(fullUrl)) {
      return { ok: false, status: 400, data: { ok: false, error: 'Blocked unsafe upstream URL.' } };
    }

    const cacheKey = opts.method === 'GET' && opts.cacheTtlMs ? `${opts.path}?${qs}` : '';
    if (cacheKey) {
      const cached = scriptCasinoCatalogCache.get(cacheKey);
      if (cached && cached.expiresAtMs > Date.now()) {
        return { ok: cached.status >= 200 && cached.status < 300, status: cached.status, data: cached.data };
      }
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Api-Version': cfg.apiVersion,
    };
    if (opts.requestId && SCRIPT_CASINO_ID_RE.test(opts.requestId)) {
      headers['X-Request-Id'] = opts.requestId;
    }

    let requestBody: string | undefined;
    if (!opts.publicRoute) {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const nonce = crypto.randomBytes(16).toString('hex');
      const authParams: Record<string, string> = {
        'X-Merchant-Id': cfg.merchantId,
        'X-Timestamp': timestamp,
        'X-Nonce': nonce,
      };
      // X-Api-Version is intentionally excluded from HMAC-SHA1 sign calculation per OpenAPI spec
      const signPayload: Record<string, unknown> = {
        ...(opts.query || {}),
        ...(opts.body || {}),
        ...authParams,
      };
      const sign = computeScriptCasinoSign(signPayload, cfg.merchantKey);
      headers['X-Merchant-Id'] = cfg.merchantId;
      headers['X-Timestamp'] = timestamp;
      headers['X-Nonce'] = nonce;
      headers['X-Sign'] = sign;
    }

    if (opts.method === 'POST') {
      headers['Content-Type'] = 'application/json';
      requestBody = JSON.stringify(opts.body || {});
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const upstream = await fetch(fullUrl, {
        method: opts.method,
        headers,
        body: requestBody,
        signal: controller.signal,
      });
      const text = await upstream.text();
      let parsed: unknown;
      try {
        parsed = text ? JSON.parse(text) : {};
      } catch {
        parsed = { raw: text.slice(0, 500) };
      }
      if (cacheKey && upstream.ok) {
        scriptCasinoCatalogCache.set(cacheKey, {
          expiresAtMs: Date.now() + (opts.cacheTtlMs || SCRIPT_CASINO_CACHE_TTL_MS),
          status: upstream.status,
          data: parsed,
        });
      }
      return { ok: upstream.ok, status: upstream.status, data: parsed };
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'AbortError'
          ? 'Script.Casino API request timed out.'
          : err instanceof Error
          ? err.message
          : 'Unable to reach Script.Casino API.';
      return { ok: false, status: 502, data: { ok: false, error: msg } };
    } finally {
      clearTimeout(timer);
    }
  }

  function extractRequestId(req: express.Request): string | undefined {
    const val = String(req.headers['x-request-id'] || '').trim();
    return val && SCRIPT_CASINO_ID_RE.test(val) ? val : undefined;
  }

  // Public safe status endpoint (never returns secret keys or merchant IDs)
  app.get('/api/casino/status', (_req, res) => {
    const cfg = getScriptCasinoConfig();
    const publicBase = (
      process.env.CUSTOM_DOMAIN_URL ||
      process.env.RENDER_EXTERNAL_URL ||
      'https://maharajgames.online'
    ).trim().replace(/\/+$/, '');
    return res.json({
      ok: true,
      provider: 'Script.Casino',
      configured: cfg.configured,
      baseUrl: cfg.apiUrl,
      apiVersion: cfg.apiVersion,
      supportedVersions: ['2026-06-09', '2026-03-01'],
      authScheme: 'HMAC-SHA1 (X-Merchant-Id, X-Timestamp, X-Nonce, X-Sign)',
      callbackBaseUrl: isSafeExternalHttpsUrl(publicBase) ? publicBase : 'https://maharajgames.online',
      callbackEndpoints: SCRIPT_CASINO_CALLBACK_PATHS,
    });
  });

  // Monitoring endpoints (public upstream health checks)
  const ALLOWED_HEALTH_CHECKS = new Set(['status', 'providers', 'regions', 'uptime']);
  app.get('/api/casino/health/:check', async (req, res) => {
    const check = String(req.params.check || '').trim().toLowerCase();
    if (!ALLOWED_HEALTH_CHECKS.has(check)) {
      return res.status(404).json({ ok: false, error: 'Unknown health check.' });
    }
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: `/health/${check}`,
      publicRoute: true,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  // Catalog endpoints (cached locally for 5 min as recommended by Script.Casino spec)
  app.get('/api/casino/catalog/games', async (req, res) => {
    const query = sanitizeQueryParams(req.query as Record<string, unknown>, ['expand', 'page', 'per_page']);
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: '/catalog/games',
      query,
      cacheTtlMs: SCRIPT_CASINO_CACHE_TTL_MS,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/catalog/games/featured', async (req, res) => {
    const query = sanitizeQueryParams(req.query as Record<string, unknown>, ['page', 'per_page']);
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: '/catalog/games/featured',
      query,
      cacheTtlMs: SCRIPT_CASINO_CACHE_TTL_MS,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/catalog/games/recent', async (req, res) => {
    const query = sanitizeQueryParams(req.query as Record<string, unknown>, ['page', 'per_page']);
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: '/catalog/games/recent',
      query,
      cacheTtlMs: SCRIPT_CASINO_CACHE_TTL_MS,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/catalog/games/:uuid', async (req, res) => {
    const uuid = String(req.params.uuid || '').trim();
    if (!SCRIPT_CASINO_ID_RE.test(uuid)) {
      return res.status(400).json({ ok: false, error: 'Invalid game UUID.' });
    }
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: `/catalog/games/${encodeURIComponent(uuid)}`,
      cacheTtlMs: SCRIPT_CASINO_CACHE_TTL_MS,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/catalog/categories', async (req, res) => {
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: '/catalog/categories',
      cacheTtlMs: SCRIPT_CASINO_CACHE_TTL_MS,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/catalog/tags', async (req, res) => {
    const query = sanitizeQueryParams(req.query as Record<string, unknown>, ['page', 'per_page']);
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: '/catalog/tags',
      query,
      cacheTtlMs: SCRIPT_CASINO_CACHE_TTL_MS,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/catalog/providers', async (req, res) => {
    const query = sanitizeQueryParams(req.query as Record<string, unknown>, ['page', 'per_page']);
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: '/catalog/providers',
      query,
      cacheTtlMs: SCRIPT_CASINO_CACHE_TTL_MS,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/catalog/providers/:id', async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!SCRIPT_CASINO_ID_RE.test(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid provider ID.' });
    }
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: `/catalog/providers/${encodeURIComponent(id)}`,
      cacheTtlMs: SCRIPT_CASINO_CACHE_TTL_MS,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/catalog/providers/:id/games', async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!SCRIPT_CASINO_ID_RE.test(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid provider ID.' });
    }
    const query = sanitizeQueryParams(req.query as Record<string, unknown>, ['page', 'per_page']);
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: `/catalog/providers/${encodeURIComponent(id)}/games`,
      query,
      cacheTtlMs: SCRIPT_CASINO_CACHE_TTL_MS,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/catalog/providers/:id/stats', async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!SCRIPT_CASINO_ID_RE.test(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid provider ID.' });
    }
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: `/catalog/providers/${encodeURIComponent(id)}/stats`,
      cacheTtlMs: SCRIPT_CASINO_CACHE_TTL_MS,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  // Sessions endpoints
  app.get('/api/casino/sessions', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ ok: false, error: 'Admin authorization required.' });
    }
    const query = sanitizeQueryParams(req.query as Record<string, unknown>, ['page', 'per_page']);
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: '/sessions',
      query,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/sessions/lobby', async (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    if (!uid || !store.users[uid]) {
      return res.status(401).json({ ok: false, error: 'Please sign in with your mobile account.' });
    }
    const gameUuid = String(req.query.game_uuid || '').trim();
    const currency = String(req.query.currency || 'INR').trim().toUpperCase().slice(0, 8);
    if (!gameUuid || !SCRIPT_CASINO_ID_RE.test(gameUuid)) {
      return res.status(400).json({ ok: false, error: 'Valid game_uuid is required.' });
    }
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: '/sessions/lobby',
      query: { game_uuid: gameUuid, currency },
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.post('/api/casino/sessions/launch', async (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) {
      return res.status(401).json({ ok: false, error: 'Please sign in with your mobile account to launch casino games.' });
    }
    if (user.banned) {
      return res.status(403).json({ ok: false, error: 'Account suspended.' });
    }

    const gameUuid = String(req.body?.game_uuid || '').trim();
    if (!gameUuid || !SCRIPT_CASINO_ID_RE.test(gameUuid)) {
      return res.status(400).json({ ok: false, error: 'Valid game_uuid is required.' });
    }
    const currency = String(req.body?.currency || 'INR').trim().toUpperCase().slice(0, 8);
    const device: 'desktop' | 'mobile' = req.body?.device === 'mobile' ? 'mobile' : 'desktop';
    const language = String(req.body?.language || 'en').trim().toLowerCase().slice(0, 10);
    const sessionId = `sess_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    const defaultReturn = (
      process.env.CUSTOM_DOMAIN_URL ||
      process.env.RENDER_EXTERNAL_URL ||
      'https://maharajgames.online'
    ).trim();
    const rawReturn = String(req.body?.return_url || '').trim();
    const returnUrl = isSafeExternalHttpsUrl(rawReturn)
      ? rawReturn
      : isSafeExternalHttpsUrl(defaultReturn)
      ? defaultReturn
      : 'https://maharajgames.online';

    const launchBody: Record<string, unknown> = {
      game_uuid: gameUuid,
      player_id: user.uid,
      player_name: (user.fullName || `player_${user.uidNumber}`).slice(0, 64),
      currency,
      session_id: sessionId,
      device,
      language,
      return_url: returnUrl,
    };
    if (typeof req.body?.lobby_data === 'string' && req.body.lobby_data.trim()) {
      launchBody.lobby_data = req.body.lobby_data.trim().slice(0, 500);
    }

    const result = await callScriptCasinoApi({
      method: 'POST',
      path: '/sessions/launch',
      body: launchBody,
      requestId: extractRequestId(req),
    });

    if (result.ok) {
      const payload = (result.data && typeof result.data === 'object' ? result.data : {}) as Record<string, unknown>;
      const rawLaunchUrl = typeof payload.url === 'string' ? payload.url : '';
      const safeLaunchUrl = isSafeExternalHttpsUrl(rawLaunchUrl) ? rawLaunchUrl : '';
      ensureCasinoStoreMaps();
      store.casinoSessions![sessionId] = {
        sessionId,
        userId: user.uid,
        gameUuid,
        currency,
        device,
        launchUrl: safeLaunchUrl || undefined,
        closed: false,
        createdAtMs: Date.now(),
      };
      saveStore();
      return res.status(result.status).json({
        ...payload,
        session_id: sessionId,
        url: safeLaunchUrl || undefined,
      });
    }

    return res.status(result.status).json(result.data);
  });

  app.post('/api/casino/sessions/launch/demo', async (req, res) => {
    const gameUuid = String(req.body?.game_uuid || '').trim();
    if (!gameUuid || !SCRIPT_CASINO_ID_RE.test(gameUuid)) {
      return res.status(400).json({ ok: false, error: 'Valid game_uuid is required.' });
    }
    const device: 'desktop' | 'mobile' = req.body?.device === 'mobile' ? 'mobile' : 'desktop';
    const language = String(req.body?.language || 'en').trim().toLowerCase().slice(0, 10);
    const defaultReturn = (
      process.env.CUSTOM_DOMAIN_URL ||
      process.env.RENDER_EXTERNAL_URL ||
      'https://maharajgames.online'
    ).trim();
    const rawReturn = String(req.body?.return_url || '').trim();
    const returnUrl = isSafeExternalHttpsUrl(rawReturn)
      ? rawReturn
      : isSafeExternalHttpsUrl(defaultReturn)
      ? defaultReturn
      : 'https://maharajgames.online';

    const result = await callScriptCasinoApi({
      method: 'POST',
      path: '/sessions/launch/demo',
      body: { game_uuid: gameUuid, language, device, return_url: returnUrl },
      requestId: extractRequestId(req),
    });
    if (result.ok) {
      const payload = (result.data && typeof result.data === 'object' ? result.data : {}) as Record<string, unknown>;
      const rawLaunchUrl = typeof payload.url === 'string' ? payload.url : '';
      return res.status(result.status).json({
        ...payload,
        url: isSafeExternalHttpsUrl(rawLaunchUrl) ? rawLaunchUrl : undefined,
      });
    }
    return res.status(result.status).json(result.data);
  });

  app.post('/api/casino/sessions/balance/notify', async (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) {
      return res.status(401).json({ ok: false, error: 'Please sign in with your mobile account.' });
    }
    const sessionId = String(req.body?.session_id || '').trim();
    ensureCasinoStoreMaps();
    const localSession = store.casinoSessions![sessionId];
    if (!sessionId || !SCRIPT_CASINO_ID_RE.test(sessionId) || !localSession || localSession.userId !== user.uid) {
      return res.status(403).json({ ok: false, error: 'Session not found for this account.' });
    }
    const result = await callScriptCasinoApi({
      method: 'POST',
      path: '/sessions/balance/notify',
      body: {
        session_id: sessionId,
        balance: Number((user.balance || 0).toFixed(2)),
      },
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/sessions/:sessionId', async (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const isAdmin = verifyAdminToken(req.headers.authorization);
    if (!uid && !isAdmin) return res.status(401).json({ ok: false, error: 'Authentication required.' });
    const sessionId = String(req.params.sessionId || '').trim();
    if (!SCRIPT_CASINO_ID_RE.test(sessionId)) {
      return res.status(400).json({ ok: false, error: 'Invalid session ID.' });
    }
    ensureCasinoStoreMaps();
    const localSession = store.casinoSessions![sessionId];
    if (!isAdmin && (!localSession || localSession.userId !== uid)) {
      return res.status(403).json({ ok: false, error: 'Access denied for this session.' });
    }
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: `/sessions/${encodeURIComponent(sessionId)}`,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.post('/api/casino/sessions/:sessionId/close', async (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const isAdmin = verifyAdminToken(req.headers.authorization);
    if (!uid && !isAdmin) return res.status(401).json({ ok: false, error: 'Authentication required.' });
    const sessionId = String(req.params.sessionId || '').trim();
    if (!SCRIPT_CASINO_ID_RE.test(sessionId)) {
      return res.status(400).json({ ok: false, error: 'Invalid session ID.' });
    }
    ensureCasinoStoreMaps();
    const localSession = store.casinoSessions![sessionId];
    if (!isAdmin && (!localSession || localSession.userId !== uid)) {
      return res.status(403).json({ ok: false, error: 'Access denied for this session.' });
    }
    const reason = String(req.body?.reason || 'player_exit').trim().slice(0, 80);
    const result = await callScriptCasinoApi({
      method: 'POST',
      path: `/sessions/${encodeURIComponent(sessionId)}/close`,
      body: { reason },
      requestId: extractRequestId(req),
    });
    if (localSession && result.ok) {
      localSession.closed = true;
      saveStore();
    }
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/sessions/:sessionId/rounds', async (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const isAdmin = verifyAdminToken(req.headers.authorization);
    if (!uid && !isAdmin) return res.status(401).json({ ok: false, error: 'Authentication required.' });
    const sessionId = String(req.params.sessionId || '').trim();
    if (!SCRIPT_CASINO_ID_RE.test(sessionId)) {
      return res.status(400).json({ ok: false, error: 'Invalid session ID.' });
    }
    ensureCasinoStoreMaps();
    const localSession = store.casinoSessions![sessionId];
    if (!isAdmin && (!localSession || localSession.userId !== uid)) {
      return res.status(403).json({ ok: false, error: 'Access denied for this session.' });
    }
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: `/sessions/${encodeURIComponent(sessionId)}/rounds`,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  // Platform endpoints (limits, jackpots, validate)
  app.get('/api/casino/limits', async (req, res) => {
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: '/limits',
      cacheTtlMs: SCRIPT_CASINO_CACHE_TTL_MS,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/limits/freespins', async (req, res) => {
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: '/limits/freespins',
      cacheTtlMs: SCRIPT_CASINO_CACHE_TTL_MS,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/jackpots', async (req, res) => {
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: '/jackpots',
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/jackpots/:id', async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!SCRIPT_CASINO_ID_RE.test(id)) return res.status(400).json({ ok: false, error: 'Invalid jackpot ID.' });
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: `/jackpots/${encodeURIComponent(id)}`,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/jackpots/:id/winners', async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!SCRIPT_CASINO_ID_RE.test(id)) return res.status(400).json({ ok: false, error: 'Invalid jackpot ID.' });
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: `/jackpots/${encodeURIComponent(id)}/winners`,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.post('/api/casino/validate', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ ok: false, error: 'Admin authorization required.' });
    }
    const result = await callScriptCasinoApi({
      method: 'POST',
      path: '/validate',
      body: req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {},
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  // Operator, Campaigns, Reports, Players, Transactions (Admin-protected)
  const ALLOWED_OPERATOR_RESOURCES = new Set(['config', 'currencies', 'languages', 'providers']);
  app.get('/api/casino/operator/:resource', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ ok: false, error: 'Admin authorization required.' });
    }
    const resource = String(req.params.resource || '').trim().toLowerCase();
    if (!ALLOWED_OPERATOR_RESOURCES.has(resource)) {
      return res.status(404).json({ ok: false, error: 'Unknown operator resource.' });
    }
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: `/operator/${resource}`,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/campaigns/freespins/bets', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ ok: false, error: 'Admin authorization required.' });
    }
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: '/campaigns/freespins/bets',
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.post('/api/casino/campaigns/freespins', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ ok: false, error: 'Admin authorization required.' });
    }
    const result = await callScriptCasinoApi({
      method: 'POST',
      path: '/campaigns/freespins',
      body: req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {},
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/campaigns/freespins/:id', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ ok: false, error: 'Admin authorization required.' });
    }
    const id = String(req.params.id || '').trim();
    if (!SCRIPT_CASINO_ID_RE.test(id)) return res.status(400).json({ ok: false, error: 'Invalid campaign ID.' });
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: `/campaigns/freespins/${encodeURIComponent(id)}`,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.post('/api/casino/campaigns/freespins/:id/cancel', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ ok: false, error: 'Admin authorization required.' });
    }
    const id = String(req.params.id || '').trim();
    if (!SCRIPT_CASINO_ID_RE.test(id)) return res.status(400).json({ ok: false, error: 'Invalid campaign ID.' });
    const result = await callScriptCasinoApi({
      method: 'POST',
      path: `/campaigns/freespins/${encodeURIComponent(id)}/cancel`,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.post('/api/casino/campaigns/vouchers', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ ok: false, error: 'Admin authorization required.' });
    }
    const result = await callScriptCasinoApi({
      method: 'POST',
      path: '/campaigns/vouchers',
      body: req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {},
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/campaigns/vouchers/:id', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ ok: false, error: 'Admin authorization required.' });
    }
    const id = String(req.params.id || '').trim();
    if (!SCRIPT_CASINO_ID_RE.test(id)) return res.status(400).json({ ok: false, error: 'Invalid voucher ID.' });
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: `/campaigns/vouchers/${encodeURIComponent(id)}`,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.post('/api/casino/campaigns/vouchers/:id/cancel', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ ok: false, error: 'Admin authorization required.' });
    }
    const id = String(req.params.id || '').trim();
    if (!SCRIPT_CASINO_ID_RE.test(id)) return res.status(400).json({ ok: false, error: 'Invalid voucher ID.' });
    const result = await callScriptCasinoApi({
      method: 'POST',
      path: `/campaigns/vouchers/${encodeURIComponent(id)}/cancel`,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  const ALLOWED_REPORTS = new Set(['ggr', 'rounds', 'players', 'sessions', 'crypto']);
  app.get('/api/casino/reports/:type', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ ok: false, error: 'Admin authorization required.' });
    }
    const type = String(req.params.type || '').trim().toLowerCase();
    if (!ALLOWED_REPORTS.has(type)) return res.status(404).json({ ok: false, error: 'Unknown report type.' });
    const query = type === 'ggr'
      ? sanitizeQueryParams(req.query as Record<string, unknown>, ['date_from', 'date_to'])
      : {};
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: `/reports/${type}`,
      query,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/players/:playerId', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ ok: false, error: 'Admin authorization required.' });
    }
    const playerId = String(req.params.playerId || '').trim();
    if (!SCRIPT_CASINO_ID_RE.test(playerId)) return res.status(400).json({ ok: false, error: 'Invalid player ID.' });
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: `/players/${encodeURIComponent(playerId)}`,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  const ALLOWED_PLAYER_SUBRESOURCES = new Set(['balance', 'limits', 'sessions', 'transactions']);
  app.get('/api/casino/players/:playerId/:sub', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ ok: false, error: 'Admin authorization required.' });
    }
    const playerId = String(req.params.playerId || '').trim();
    const sub = String(req.params.sub || '').trim().toLowerCase();
    if (!SCRIPT_CASINO_ID_RE.test(playerId) || !ALLOWED_PLAYER_SUBRESOURCES.has(sub)) {
      return res.status(400).json({ ok: false, error: 'Invalid player lookup request.' });
    }
    const query = sub === 'transactions'
      ? sanitizeQueryParams(req.query as Record<string, unknown>, ['page', 'per_page'])
      : {};
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: `/players/${encodeURIComponent(playerId)}/${sub}`,
      query,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/transactions', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ ok: false, error: 'Admin authorization required.' });
    }
    const query = sanitizeQueryParams(req.query as Record<string, unknown>, ['page', 'per_page']);
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: '/transactions',
      query,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  app.get('/api/casino/transactions/:transactionId', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ ok: false, error: 'Admin authorization required.' });
    }
    const txId = String(req.params.transactionId || '').trim();
    if (!SCRIPT_CASINO_ID_RE.test(txId)) return res.status(400).json({ ok: false, error: 'Invalid transaction ID.' });
    const result = await callScriptCasinoApi({
      method: 'GET',
      path: `/transactions/${encodeURIComponent(txId)}`,
      requestId: extractRequestId(req),
    });
    return res.status(result.status).json(result.data);
  });

  // =========================================================================
  // SCRIPT.CASINO WALLET CALLBACKS (Implemented on Operator Server)
  // Accepts BOTH application/x-www-form-urlencoded AND application/json
  // =========================================================================
  function validateScriptCasinoCallback(
    req: express.Request
  ):
    | { ok: true; user: StoredPhoneUser; body: Record<string, unknown> }
    | { ok: false; statusCode: number; error: Record<string, unknown> } {
    const cfg = getScriptCasinoConfig();
    if (!cfg.configured) {
      return {
        ok: false,
        statusCode: 503,
        error: { error_code: 'NOT_CONFIGURED', error_description: 'Script.Casino merchant credentials are not configured.' },
      };
    }

    const merchantId = String(req.headers['x-merchant-id'] || '').trim();
    const timestamp = String(req.headers['x-timestamp'] || '').trim();
    const nonce = String(req.headers['x-nonce'] || '').trim();
    const sign = String(req.headers['x-sign'] || '').trim().toLowerCase();

    if (!merchantId || !timingSafeEqualStr(merchantId, cfg.merchantId)) {
      return {
        ok: false,
        statusCode: 401,
        error: { error_code: 'INTERNAL_ERROR', error_description: 'Invalid merchant ID.' },
      };
    }

    const tsNum = Number(timestamp);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!timestamp || !Number.isFinite(tsNum) || Math.abs(nowSec - tsNum) > 30) {
      return {
        ok: false,
        statusCode: 401,
        error: { error_code: 'INTERNAL_ERROR', error_description: 'Timestamp expired or invalid.' },
      };
    }

    if (!nonce || !sign) {
      return {
        ok: false,
        statusCode: 401,
        error: { error_code: 'INTERNAL_ERROR', error_description: 'Missing signature headers.' },
      };
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const expectedSign = computeScriptCasinoSign(
      {
        ...body,
        'X-Merchant-Id': merchantId,
        'X-Timestamp': timestamp,
        'X-Nonce': nonce,
      },
      cfg.merchantKey
    ).toLowerCase();

    if (!timingSafeEqualStr(sign, expectedSign)) {
      return {
        ok: false,
        statusCode: 401,
        error: { error_code: 'INTERNAL_ERROR', error_description: 'Invalid HMAC-SHA1 signature.' },
      };
    }

    const playerId = String(body.player_id || '').trim();
    const sessionId = String(body.session_id || '').trim();
    const user = playerId ? store.users[playerId] : undefined;
    if (!user || user.banned) {
      return {
        ok: false,
        statusCode: 404,
        error: { error_code: 'INTERNAL_ERROR', error_description: 'Player not found.' },
      };
    }

    ensureCasinoStoreMaps();
    if (sessionId) {
      const localSession = store.casinoSessions![sessionId];
      if (localSession && localSession.userId !== user.uid) {
        return {
          ok: false,
          statusCode: 401,
          error: { error_code: 'INTERNAL_ERROR', error_description: 'Session does not belong to player.' },
        };
      }
    }

    normalizeUserRecord(user, store.users);
    return { ok: true, user, body };
  }

  function parseRollbackList(raw: unknown): string[] {
    if (Array.isArray(raw)) {
      return raw.map((x) => String(x || '').trim()).filter((x) => x.length > 0 && SCRIPT_CASINO_ID_RE.test(x));
    }
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) return [];
      if (trimmed.startsWith('[')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            return parsed.map((x) => String(x || '').trim()).filter((x) => x.length > 0 && SCRIPT_CASINO_ID_RE.test(x));
          }
        } catch {
          // Fall through to comma-split
        }
      }
      return trimmed
        .split(',')
        .map((x) => x.trim())
        .filter((x) => x.length > 0 && SCRIPT_CASINO_ID_RE.test(x));
    }
    return [];
  }

  // 1) POST /callbacks/balance -> { balance }
  app.post('/callbacks/balance', (req, res) => {
    const check = validateScriptCasinoCallback(req);
    if (!check.ok) return res.status(check.statusCode).json(check.error);
    return res.json({
      balance: Number((check.user.balance || 0).toFixed(2)),
    });
  });

  // 2) POST /callbacks/bet -> { balance, transaction_id }
  app.post('/callbacks/bet', (req, res) => {
    const check = validateScriptCasinoCallback(req);
    if (!check.ok) return res.status(check.statusCode).json(check.error);
    const { user, body } = check;

    const transactionId = String(body.transaction_id || '').trim();
    const sessionId = String(body.session_id || '').trim();
    const gameUuid = String(body.game_uuid || '').trim();
    const roundId = String(body.round_id || '').trim();
    const txType = String(body.type || 'bet').trim().toLowerCase();
    const amount = Number(body.amount);

    if (!transactionId || !SCRIPT_CASINO_ID_RE.test(transactionId) || !Number.isFinite(amount) || amount < 0) {
      return res.status(400).json({ error_code: 'INTERNAL_ERROR', error_description: 'Invalid bet parameters.' });
    }
    if (txType !== 'freespin' && amount <= 0) {
      return res.status(400).json({ error_code: 'INTERNAL_ERROR', error_description: 'Bet amount must be positive.' });
    }

    ensureCasinoStoreMaps();
    const existing = store.casinoTxLog![transactionId];
    if (existing) {
      // Idempotent duplicate response
      return res.json({
        balance: Number((user.balance || 0).toFixed(2)),
        transaction_id: existing.localTxId,
      });
    }

    if (user.balance < amount) {
      return res.status(400).json({
        error_code: 'INSUFFICIENT_FUNDS',
        error_description: 'Not enough money to continue playing.',
      });
    }

    const now = Date.now();
    const localTxId = `trx_bet_${now}_${crypto.randomBytes(3).toString('hex')}`;
    ensureUserDailyStats(user, now);
    user.balance = Number((user.balance - amount).toFixed(2));
    if (amount > 0) {
      user.totalWagered = Number(((user.totalWagered || 0) + amount).toFixed(2));
      user.dailyBetAmount = Number(((user.dailyBetAmount || 0) + amount).toFixed(2));
      user.betByCategoryToday = user.betByCategoryToday || {};
      user.betByCategoryToday.casino = Number(((user.betByCategoryToday.casino || 0) + amount).toFixed(2));
      user.betByCategoryWeek = user.betByCategoryWeek || {};
      user.betByCategoryWeek.casino = Number(((user.betByCategoryWeek.casino || 0) + amount).toFixed(2));
      const rebateRate = VIP_REBATE_RATES[user.vipLevel || 0] || 0.0005;
      user.rebateAccrued = Number(((user.rebateAccrued || 0) + amount * rebateRate).toFixed(4));
      syncValidSubordinateQualification(user);
      awardVipExp(user, amount, 'roulette', now);
    }

    store.casinoTxLog![transactionId] = {
      transactionId,
      localTxId,
      sessionId,
      roundId,
      gameUuid,
      userId: user.uid,
      action: 'bet',
      txType,
      debitAmount: amount,
      creditAmount: 0,
      refundAmount: 0,
      rolledBack: false,
      createdAtMs: now,
    };

    store.gameBets[user.uid] = prune365Days(
      [
        {
          id: localTxId,
          userId: user.uid,
          gameId: 'roulette',
          periodId: roundId || String(now),
          selection: `Casino ${txType} (${gameUuid.slice(0, 8) || 'live'})`,
          amount,
          multiplier: 0,
          payout: 0,
          status: 'Pending',
          resultSummary: `Round ${roundId || transactionId.slice(0, 8)}`,
          createdAtMs: now,
        },
        ...(store.gameBets[user.uid] || []),
      ],
      25000,
      now
    );
    store.transactions[user.uid] = prune365Days(
      [
        {
          id: localTxId,
          userId: user.uid,
          type: 'Game Bet',
          amount: -amount,
          status: 'Pending',
          description: `CASINO ${txType.toUpperCase()} (${gameUuid.slice(0, 8) || 'live'})`,
          walletAddress: '',
          txHash: roundId || transactionId,
          createdAtMs: now,
        },
        ...(store.transactions[user.uid] || []),
      ],
      25000,
      now
    );
    saveStore();

    return res.json({
      balance: Number((user.balance || 0).toFixed(2)),
      transaction_id: localTxId,
    });
  });

  // 3) POST /callbacks/win -> { balance, transaction_id }
  app.post('/callbacks/win', (req, res) => {
    const check = validateScriptCasinoCallback(req);
    if (!check.ok) return res.status(check.statusCode).json(check.error);
    const { user, body } = check;

    const transactionId = String(body.transaction_id || '').trim();
    const sessionId = String(body.session_id || '').trim();
    const gameUuid = String(body.game_uuid || '').trim();
    const roundId = String(body.round_id || '').trim();
    const txType = String(body.type || 'win').trim().toLowerCase();
    const amount = Number(body.amount);

    if (!transactionId || !SCRIPT_CASINO_ID_RE.test(transactionId) || !Number.isFinite(amount) || amount < 0) {
      return res.status(400).json({ error_code: 'INTERNAL_ERROR', error_description: 'Invalid win parameters.' });
    }

    ensureCasinoStoreMaps();
    const existing = store.casinoTxLog![transactionId];
    if (existing) {
      return res.json({
        balance: Number((user.balance || 0).toFixed(2)),
        transaction_id: existing.localTxId,
      });
    }

    const now = Date.now();
    const localTxId = `trx_win_${now}_${crypto.randomBytes(3).toString('hex')}`;
    user.balance = Number((user.balance + amount).toFixed(2));

    store.casinoTxLog![transactionId] = {
      transactionId,
      localTxId,
      sessionId,
      roundId,
      gameUuid,
      userId: user.uid,
      action: 'win',
      txType,
      debitAmount: 0,
      creditAmount: amount,
      refundAmount: 0,
      rolledBack: false,
      createdAtMs: now,
    };

    store.transactions[user.uid] = prune365Days(
      [
        {
          id: localTxId,
          userId: user.uid,
          type: 'Game Win',
          amount,
          status: 'Completed',
          description: `CASINO ${txType.toUpperCase()} (${gameUuid.slice(0, 8) || 'live'})`,
          walletAddress: '',
          txHash: roundId || transactionId,
          createdAtMs: now,
        },
        ...(store.transactions[user.uid] || []),
      ],
      25000,
      now
    );

    if (roundId) {
      const roundBet = (store.gameBets[user.uid] || []).find((b) => b.periodId === roundId && b.status === 'Pending');
      if (roundBet) {
        roundBet.payout = Number(((roundBet.payout || 0) + amount).toFixed(2));
        roundBet.multiplier = roundBet.amount > 0 ? Number((roundBet.payout / roundBet.amount).toFixed(2)) : 0;
        roundBet.status = roundBet.payout >= roundBet.amount && roundBet.payout > 0 ? 'Won' : 'Lost';
        roundBet.resultSummary = roundBet.payout > 0 ? `Won ₹${roundBet.payout.toFixed(2)}` : 'Lost';
      }
    }
    saveStore();

    return res.json({
      balance: Number((user.balance || 0).toFixed(2)),
      transaction_id: localTxId,
    });
  });

  // 4) POST /callbacks/refund -> { balance, transaction_id }
  app.post('/callbacks/refund', (req, res) => {
    const check = validateScriptCasinoCallback(req);
    if (!check.ok) return res.status(check.statusCode).json(check.error);
    const { user, body } = check;

    const transactionId = String(body.transaction_id || '').trim();
    const betTransactionId = String(body.bet_transaction_id || '').trim();
    const sessionId = String(body.session_id || '').trim();
    const requestedAmount = Number(body.amount);

    if (!transactionId || !SCRIPT_CASINO_ID_RE.test(transactionId) || !Number.isFinite(requestedAmount) || requestedAmount < 0) {
      return res.status(400).json({ error_code: 'INTERNAL_ERROR', error_description: 'Invalid refund parameters.' });
    }

    ensureCasinoStoreMaps();
    const existing = store.casinoTxLog![transactionId];
    if (existing) {
      return res.json({
        balance: Number((user.balance || 0).toFixed(2)),
        transaction_id: existing.localTxId,
      });
    }

    const origBet = betTransactionId ? store.casinoTxLog![betTransactionId] : undefined;
    const now = Date.now();
    const localTxId = `trx_ref_${now}_${crypto.randomBytes(3).toString('hex')}`;
    let refundAmount = 0;

    if (origBet && origBet.action === 'bet' && origBet.userId === user.uid && !origBet.rolledBack) {
      const remainingRefundable = Math.max(0, origBet.debitAmount - origBet.refundAmount);
      refundAmount = Number(Math.min(requestedAmount, remainingRefundable).toFixed(2));
      origBet.refundAmount = Number((origBet.refundAmount + refundAmount).toFixed(2));
      if (origBet.refundAmount >= origBet.debitAmount) origBet.rolledBack = true;
      user.balance = Number((user.balance + refundAmount).toFixed(2));
    }

    store.casinoTxLog![transactionId] = {
      transactionId,
      localTxId,
      sessionId,
      userId: user.uid,
      action: 'refund',
      debitAmount: 0,
      creditAmount: 0,
      refundAmount,
      betTransactionId,
      rolledBack: true,
      createdAtMs: now,
    };

    if (refundAmount > 0) {
      store.transactions[user.uid] = prune365Days(
        [
          {
            id: localTxId,
            userId: user.uid,
            type: 'Game Win',
            amount: refundAmount,
            status: 'Completed',
            description: `CASINO REFUND (${betTransactionId.slice(0, 12)})`,
            walletAddress: '',
            txHash: transactionId,
            createdAtMs: now,
          },
          ...(store.transactions[user.uid] || []),
        ],
        25000,
        now
      );
    }
    saveStore();

    return res.json({
      balance: Number((user.balance || 0).toFixed(2)),
      transaction_id: localTxId,
    });
  });

  // 5) POST /callbacks/rollback -> { balance, transaction_id, rollback_transactions }
  app.post('/callbacks/rollback', (req, res) => {
    const check = validateScriptCasinoCallback(req);
    if (!check.ok) return res.status(check.statusCode).json(check.error);
    const { user, body } = check;

    const transactionId = String(body.transaction_id || '').trim();
    const sessionId = String(body.session_id || '').trim();
    const gameUuid = String(body.game_uuid || '').trim();
    const targetIds = parseRollbackList(body.rollback_transactions);

    if (!transactionId || !SCRIPT_CASINO_ID_RE.test(transactionId)) {
      return res.status(400).json({ error_code: 'INTERNAL_ERROR', error_description: 'Invalid rollback transaction_id.' });
    }

    ensureCasinoStoreMaps();
    const existing = store.casinoTxLog![transactionId];
    if (existing) {
      return res.json({
        balance: Number((user.balance || 0).toFixed(2)),
        transaction_id: existing.localTxId,
        rollback_transactions: existing.rollbackTransactions || targetIds,
      });
    }

    const now = Date.now();
    const localTxId = `trx_rb_${now}_${crypto.randomBytes(3).toString('hex')}`;
    const processed: string[] = [];

    for (const refId of targetIds) {
      const refTx = store.casinoTxLog![refId];
      if (!refTx || refTx.userId !== user.uid || refTx.rolledBack) continue;
      if (refTx.action === 'bet') {
        const toRefund = Math.max(0, refTx.debitAmount - refTx.refundAmount);
        user.balance = Number((user.balance + toRefund).toFixed(2));
        refTx.refundAmount = refTx.debitAmount;
        refTx.rolledBack = true;
        processed.push(refId);
      } else if (refTx.action === 'win') {
        const toDeduct = Math.min(user.balance, Math.max(0, refTx.creditAmount));
        user.balance = Number((user.balance - toDeduct).toFixed(2));
        refTx.rolledBack = true;
        processed.push(refId);
      }
    }

    store.casinoTxLog![transactionId] = {
      transactionId,
      localTxId,
      sessionId,
      gameUuid,
      userId: user.uid,
      action: 'rollback',
      debitAmount: 0,
      creditAmount: 0,
      refundAmount: 0,
      rollbackTransactions: processed,
      rolledBack: true,
      createdAtMs: now,
    };

    if (processed.length > 0) {
      store.transactions[user.uid] = prune365Days(
        [
          {
            id: localTxId,
            userId: user.uid,
            type: 'Game Bet',
            amount: 0,
            status: 'Cancelled',
            description: `CASINO ROLLBACK (${processed.length} tx)`,
            walletAddress: '',
            txHash: transactionId,
            createdAtMs: now,
          },
          ...(store.transactions[user.uid] || []),
        ],
        25000,
        now
      );
    }
    saveStore();

    return res.json({
      balance: Number((user.balance || 0).toFixed(2)),
      transaction_id: localTxId,
      rollback_transactions: processed,
    });
  });

  app.get('/api/games/history', (req, res) => {
    const gameId = String(req.query.game || req.query.gameId || 'trxwingo');
    const interval = Number(req.query.interval || req.query.intervalMinutes) || 1;
    const reqLimit = Number(req.query.limit) || 10;
    const safeInterval = [0.5, 1, 3, 5, 10].includes(interval) ? interval : 1;
    const safeLimit = Math.max(1, Math.min(500, reqLimit));
    const now = Date.now();
    const current = getPeriodInfo(gameId, safeInterval, now);
    const last10 = gameId === 'mines' ? [] : getLast10History(gameId, safeInterval, now, safeLimit);
    return res.json({
      ok: true,
      serverNowMs: now,
      current,
      last10,
    });
  });

  app.post('/api/games/bet', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Please sign in with your mobile account to place bets.' });
    if (user.banned) return res.status(403).json({ error: 'Account suspended.' });

    const {
      gameId,
      periodId,
      selection,
      amount,
      instantResult,
      aviatorAction,
      betId: reqBetId,
      crashMult,
      keralaTicketNumbers,
    } = req.body as {
      gameId?: string;
      periodId?: string;
      selection?: string;
      amount?: number;
      instantResult?: { won: boolean; multiplier: number; summary?: string };
      aviatorAction?: 'place' | 'cancel' | 'cashout' | 'crash';
      betId?: string;
      crashMult?: number;
      keralaTicketNumbers?: string[];
    };

    const now = Date.now();
    normalizeUserRecord(user, store.users);

    // 2-Phase Aviator Lifecycle: immediate deduction on Bet click, refund on Cancel, payout on Cashout, finalize on Crash
    if (gameId === 'aviator' && aviatorAction) {
      store.gameBets[user.uid] = store.gameBets[user.uid] || [];
      store.transactions[user.uid] = store.transactions[user.uid] || [];

      if (aviatorAction === 'place') {
        const betAmount = Number(amount);
        if (!Number.isFinite(betAmount) || betAmount < 10 || betAmount > 100000) {
          return res.status(400).json({ error: 'Minimum Aviator bet is ₹10 (max ₹100,000).' });
        }
        if (betAmount > user.balance) {
          return res.status(400).json({ error: 'Insufficient balance. Please deposit funds first.' });
        }
        ensureUserDailyStats(user, now);
        const newBetId = `bet_${now}_${Math.random().toString(36).slice(2, 7)}`;
        user.balance = Number((user.balance - betAmount).toFixed(2));
        user.totalWagered = Number(((user.totalWagered || 0) + betAmount).toFixed(2));
        user.dailyBetAmount = Number(((user.dailyBetAmount || 0) + betAmount).toFixed(2));
        user.betByCategoryToday = user.betByCategoryToday || {};
        user.betByCategoryToday.casino = Number(((user.betByCategoryToday.casino || 0) + betAmount).toFixed(2));
        user.betByCategoryWeek = user.betByCategoryWeek || {};
        user.betByCategoryWeek.casino = Number(((user.betByCategoryWeek.casino || 0) + betAmount).toFixed(2));

        const rebateRate = VIP_REBATE_RATES[user.vipLevel || 0] || 0.0005;
        user.rebateAccrued = Number(((user.rebateAccrued || 0) + betAmount * rebateRate).toFixed(4));
        syncValidSubordinateQualification(user);
        awardVipExp(user, betAmount, 'aviator', now);

        const betRec: StoredGameBet = {
          id: newBetId,
          userId: user.uid,
          gameId: 'aviator',
          periodId: periodId || getPeriodInfo('aviator', 1, now).periodId,
          selection: selection || 'Aviator Bet',
          amount: betAmount,
          multiplier: 0,
          payout: 0,
          status: 'Pending',
          resultSummary: 'In flight',
          createdAtMs: now,
        };
        const txRec: StoredTransaction = {
          id: newBetId,
          userId: user.uid,
          type: 'Game Bet',
          amount: -betAmount,
          status: 'Pending',
          description: `AVIATOR (${betRec.selection})`,
          walletAddress: '',
          txHash: '',
          createdAtMs: now,
        };
        store.gameBets[user.uid] = prune365Days([betRec, ...store.gameBets[user.uid]], 25000, now);
        store.transactions[user.uid] = prune365Days([txRec, ...store.transactions[user.uid]], 25000, now);
        saveStore();
        return res.json({
          ok: true,
          betId: newBetId,
          bet: betRec,
          user: sanitizePublicUser(user),
          gameBets: store.gameBets[user.uid],
          transactions: store.transactions[user.uid],
        });
      }

      if (!reqBetId) {
        return res.status(400).json({ error: 'betId is required.' });
      }
      const existingIdx = store.gameBets[user.uid].findIndex((b) => b.id === reqBetId && b.gameId === 'aviator');
      const existing = existingIdx >= 0 ? store.gameBets[user.uid][existingIdx] : undefined;
      if (!existing || existing.status !== 'Pending') {
        return res.json({
          ok: true,
          user: sanitizePublicUser(user),
          gameBets: store.gameBets[user.uid],
          transactions: store.transactions[user.uid],
        });
      }

      if (aviatorAction === 'cancel') {
        user.balance = Number((user.balance + existing.amount).toFixed(2));
        user.totalWagered = Math.max(0, Number(((user.totalWagered || 0) - existing.amount).toFixed(2)));
        user.dailyBetAmount = Math.max(0, Number(((user.dailyBetAmount || 0) - existing.amount).toFixed(2)));
        store.gameBets[user.uid].splice(existingIdx, 1);
        store.transactions[user.uid] = store.transactions[user.uid].filter((t) => t.id !== reqBetId);
        saveStore();
        return res.json({
          ok: true,
          user: sanitizePublicUser(user),
          gameBets: store.gameBets[user.uid],
          transactions: store.transactions[user.uid],
        });
      }

      if (aviatorAction === 'cashout') {
        const rawMult = Number(instantResult?.multiplier ?? crashMult ?? 1);
        const safeMult = Number.isFinite(rawMult) ? Math.min(1000, Math.max(1.01, rawMult)) : 1.01;
        const payout = Number((existing.amount * safeMult).toFixed(2));
        user.balance = Number((user.balance + payout).toFixed(2));
        existing.status = 'Won';
        existing.multiplier = safeMult;
        existing.payout = payout;
        existing.selection = selection || existing.selection;
        existing.resultSummary = instantResult?.summary || `Cashed out @ ${safeMult.toFixed(2)}x`;
        const txMatch = store.transactions[user.uid].find((t) => t.id === reqBetId);
        if (txMatch) {
          txMatch.type = 'Game Win';
          txMatch.amount = Number((payout - existing.amount).toFixed(2));
          txMatch.status = 'Completed';
          txMatch.description = `AVIATOR Cashed Out @ ${safeMult.toFixed(2)}x · +₹${payout}`;
        }
        saveStore();
        return res.json({
          ok: true,
          bet: existing,
          user: sanitizePublicUser(user),
          gameBets: store.gameBets[user.uid],
          transactions: store.transactions[user.uid],
        });
      }

      if (aviatorAction === 'crash') {
        const cMult = Number(crashMult ?? 1.0);
        existing.status = 'Lost';
        existing.multiplier = 0;
        existing.payout = 0;
        existing.resultSummary = `Flew away @ ${cMult.toFixed(2)}x`;
        user.dailyLossAmount = Number(((user.dailyLossAmount || 0) + existing.amount).toFixed(2));
        const txMatch = store.transactions[user.uid].find((t) => t.id === reqBetId);
        if (txMatch) {
          txMatch.status = 'Completed';
          txMatch.description = `AVIATOR Crashed @ ${cMult.toFixed(2)}x`;
        }
        saveStore();
        return res.json({
          ok: true,
          bet: existing,
          user: sanitizePublicUser(user),
          gameBets: store.gameBets[user.uid],
          transactions: store.transactions[user.uid],
        });
      }
    }

    const betAmount = Number(amount);
    const minBet =
      gameId === 'mines' ||
      gameId === 'wingo' ||
      gameId === 'k3' ||
      gameId === '5d' ||
      gameId === 'trxwingo'
        ? 1
        : 10;
    if (!Number.isFinite(betAmount) || betAmount < minBet || betAmount > 100000) {
      return res.status(400).json({ error: `Bet amount must be between ₹${minBet} and ₹100,000.` });
    }
    if (!gameId || !selection) {
      return res.status(400).json({ error: 'Game and selection are required.' });
    }
    if (!GAME_CODES[gameId]) {
      return res.status(400).json({ error: 'Unsupported game selected.' });
    }

    // Enforce Lottery countdown lock window (5s for 30sec games, 10s for 1m/3m/5m/10m games)
    if (!instantResult && (gameId === 'wingo' || gameId === 'trxwingo' || gameId === 'k3' || gameId === '5d')) {
      const codeStr = periodId && periodId.length >= 13 ? periodId.slice(11, 13) : '01';
      const betInterval = codeStr === '00' ? 0.5 : [1, 3, 5, 10].includes(Number(codeStr)) ? Number(codeStr) : 1;
      const curPeriod = getPeriodInfo(gameId, betInterval, now);
      const lockSec = betInterval === 0.5 ? 5 : 10;
      if (periodId && periodId !== curPeriod.periodId) {
        return res.status(400).json({ error: 'Period has already closed. Please bet on the new round.' });
      }
      if (curPeriod.secondsRemaining <= lockSec) {
        return res.status(400).json({ error: `Betting locked (${curPeriod.secondsRemaining}s remaining).` });
      }
    }

    if (betAmount > user.balance) {
      return res.status(400).json({ error: 'Insufficient balance. Please deposit funds first.' });
    }

    ensureUserDailyStats(user, now);
    const betId = `bet_${now}_${Math.random().toString(36).slice(2, 7)}`;
    user.balance = Number((user.balance - betAmount).toFixed(2));
    user.totalWagered = Number(((user.totalWagered || 0) + betAmount).toFixed(2));
    user.dailyBetAmount = Number(((user.dailyBetAmount || 0) + betAmount).toFixed(2));

    const cat = getGameCategory(gameId);
    user.betByCategoryToday = user.betByCategoryToday || {};
    user.betByCategoryToday[cat] = Number(((user.betByCategoryToday[cat] || 0) + betAmount).toFixed(2));
    user.betByCategoryWeek = user.betByCategoryWeek || {};
    user.betByCategoryWeek[cat] = Number(((user.betByCategoryWeek[cat] || 0) + betAmount).toFixed(2));

    // Real-time VIP rebate accrual
    const rebateRate = VIP_REBATE_RATES[user.vipLevel || 0] || 0.0005;
    user.rebateAccrued = Number(((user.rebateAccrued || 0) + betAmount * rebateRate).toFixed(4));
    syncValidSubordinateQualification(user);

    // Award 1 VIP EXP per ₹1 bet (3,000 EXP unlocks VIP 1)
    awardVipExp(user, betAmount, gameId, now);

    let betRecord: StoredGameBet;

    if (instantResult) {
      const rawMult = Number(instantResult.multiplier);
      const safeMult = Number.isFinite(rawMult) ? Math.min(1000, Math.max(0, rawMult)) : 0;
      const payout =
        instantResult.won && safeMult > 0
          ? Number((betAmount * safeMult).toFixed(2))
          : 0;
      if (payout > 0) {
        user.balance = Number((user.balance + payout).toFixed(2));
      } else {
        user.dailyLossAmount = Number(((user.dailyLossAmount || 0) + betAmount).toFixed(2));
      }
      if (gameId === 'wingo') {
        user.wingoWinStreak = payout > betAmount ? (user.wingoWinStreak || 0) + 1 : 0;
      }
      if (gameId === 'kerala') {
        const ticketParts = String(selection).split('|');
        const lotteryName = ticketParts[0] || 'Kerala Lottery';
        const drawCode = ticketParts[1] || 'KN';
        const sanitizedList = Array.isArray(keralaTicketNumbers)
          ? keralaTicketNumbers
              .map((t) => String(t || '').trim().toUpperCase())
              .filter((t) => /^[A-Z0-9]{4,16}$/.test(t))
              .slice(0, 100)
          : [];
        const ticketsToStore =
          sanitizedList.length > 0
            ? sanitizedList
            : [ticketParts[2] || String(Math.floor(100000 + Math.random() * 899999))];
        const perTicketAmount = Number((betAmount / ticketsToStore.length).toFixed(2));
        const perTicketPayout =
          payout > 0 ? Number((payout / ticketsToStore.length).toFixed(2)) : 0;
        const newEntries = ticketsToStore.map((tkNum, idx) => ({
          id: ticketsToStore.length === 1 ? betId : `${betId}_${idx + 1}`,
          lotteryName,
          drawCode,
          ticketNumber: tkNum,
          amount: perTicketAmount,
          status: (payout > 0 && idx === 0 ? 'Won' : payout > 0 ? 'Won' : 'Lost') as 'Won' | 'Lost',
          payout: perTicketPayout,
          createdAtMs: now,
        }));
        user.keralaTickets = prune365Days(
          [...newEntries, ...(user.keralaTickets || [])],
          5000,
          now
        );
      }
      const isProfitOrEven = payout >= betAmount && payout > 0;
      betRecord = {
        id: betId,
        userId: user.uid,
        gameId,
        periodId: periodId || String(now),
        selection,
        amount: betAmount,
        multiplier: payout > 0 ? safeMult : 0,
        payout,
        status: isProfitOrEven ? 'Won' : 'Lost',
        resultSummary: instantResult.summary || '',
        createdAtMs: now,
      };
      const netAmount = Number((payout - betAmount).toFixed(2));
      const tx: StoredTransaction = {
        id: betId,
        userId: user.uid,
        type: netAmount >= 0 ? 'Game Win' : 'Game Bet',
        amount: netAmount,
        status: 'Completed',
        description: `${gameId.toUpperCase()} (${selection}) · ${
          payout > 0 ? `Returned ₹${payout}` : 'Lost'
        }`,
        walletAddress: '',
        txHash: '',
        createdAtMs: now,
      };
      store.transactions[user.uid] = prune365Days([tx, ...(store.transactions[user.uid] || [])], 25000, now);
    } else {
      betRecord = {
        id: betId,
        userId: user.uid,
        gameId,
        periodId: periodId || getPeriodInfo(gameId, 1, now).periodId,
        selection,
        amount: betAmount,
        multiplier: 0,
        payout: 0,
        status: 'Pending',
        createdAtMs: now,
      };
      const tx: StoredTransaction = {
        id: betId,
        userId: user.uid,
        type: 'Game Bet',
        amount: -betAmount,
        status: 'Pending',
        description: `${gameId.toUpperCase()} #${betRecord.periodId.slice(-4)} · ${selection}`,
        walletAddress: '',
        txHash: '',
        createdAtMs: now,
      };
      store.transactions[user.uid] = prune365Days([tx, ...(store.transactions[user.uid] || [])], 25000, now);
    }

    store.gameBets[user.uid] = prune365Days([betRecord, ...(store.gameBets[user.uid] || [])], 25000, now);
    saveStore();

    return res.json({
      ok: true,
      bet: betRecord,
      user: sanitizePublicUser(user),
      gameBets: store.gameBets[user.uid],
      transactions: store.transactions[user.uid],
    });
  });

  app.post('/api/games/settle', (req, res) => {
    const uid = verifyUserToken(req.headers.authorization);
    const user = uid ? store.users[uid] : undefined;
    if (!user) return res.status(401).json({ error: 'Unauthorized.' });

    const { intervalMinutes } = req.body as { gameId?: string; intervalMinutes?: number };
    const safeInterval = [0.5, 1, 3, 5, 10].includes(Number(intervalMinutes)) ? Number(intervalMinutes) : 1;
    const now = Date.now();

    const settledBets = settlePendingBetsForUser(user, now, safeInterval);
    const settledCount = settledBets.length;

    if (settledCount > 0) saveStore();
    return res.json({
      ok: true,
      settledCount,
      settledBets,
      user: sanitizePublicUser(user),
      gameBets: store.gameBets[user.uid] || [],
      transactions: store.transactions[user.uid] || [],
    });
  });

  // ==========================================
  // ADMIN MONITOR, GIFT CODES & DEPOSIT / WITHDRAWAL APPROVAL
  // ==========================================

  app.get('/api/admin/stream', (req, res) => {
    const queryToken = typeof req.query.token === 'string' ? `Bearer ${req.query.token}` : '';
    const authToken = req.headers.authorization || queryToken;
    if (!verifyAdminToken(authToken)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    adminSseClients.add(res);
    res.write(
      `event: connected\ndata: ${JSON.stringify({
        ok: true,
        ts: Date.now(),
        totalUsers: Object.keys(store.users).length,
      })}\n\n`
    );

    const keepAlive = setInterval(() => {
      try {
        res.write(`: ping ${Date.now()}\n\n`);
      } catch {
        clearInterval(keepAlive);
        adminSseClients.delete(res);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      adminSseClients.delete(res);
    });
  });

  app.get('/api/admin/phone-data', (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    syncTimeouts();
    const allDeposits: Array<StoredDeposit & { userName: string; userUidNumber: string; userMobile: string }> = [];
    for (const [uid, list] of Object.entries(store.deposits)) {
      const u = store.users[uid];
      for (const dep of list) {
        allDeposits.push({
          ...dep,
          userName: u?.fullName || 'Member',
          userUidNumber: u?.uidNumber || '------',
          userMobile: u?.mobile || '',
        });
      }
    }
    allDeposits.sort((a, b) => b.createdAtMs - a.createdAtMs);
    const nowMs = Date.now();

    const trackedUsers = Object.values(store.users)
      .map((u) => {
        const pub = sanitizePublicUser(u);
        const otpEntry = resetOtpStore.get(u.normalizedPhone);
        const pendingResetOtp =
          otpEntry && otpEntry.expiresAtMs > nowMs
            ? { code: otpEntry.plainForOwnerOnly, expiresAtMs: otpEntry.expiresAtMs }
            : undefined;
        const userDeps = store.deposits[u.uid] || [];
        const submittedUtrs = Array.from(
          new Set(userDeps.map((d) => `${d.method}: ${d.referenceId} (₹${d.amount} · ${d.status})`))
        );
        const referrer = u.referredBy ? store.users[u.referredBy] : undefined;
        return {
          ...pub,
          referredByName: referrer ? `${referrer.fullName} (UID ${referrer.uidNumber})` : '',
          beneficiaries: store.beneficiaries[u.uid] || [],
          submittedUtrs,
          pendingResetOtp,
        };
      })
      .sort((a, b) => (b.lastLoginAtMs || 0) - (a.lastLoginAtMs || 0));

    const enrichedWithdrawals = store.withdrawals.map((wd) => {
      const u = store.users[wd.userId];
      const userBens = store.beneficiaries[wd.userId] || [];
      const walletStr = String(wd.walletAddress || '');
      const colonIdx = walletStr.indexOf(':');
      const parsedMethod =
        wd.methodType ||
        (colonIdx > 0 ? walletStr.slice(0, colonIdx).trim() : 'BANK CARD');
      const parsedAccount =
        wd.accountOrAddress ||
        (colonIdx > 0 ? walletStr.slice(colonIdx + 1).trim() : walletStr.trim());
      const matchedBen =
        userBens.find(
          (b) => b.accountOrAddress.toLowerCase() === parsedAccount.toLowerCase()
        ) || userBens.find((b) => b.type === parsedMethod);

      return {
        ...wd,
        userUidNumber: wd.userUidNumber || u?.uidNumber || '------',
        userMobile: wd.userMobile || u?.mobile || wd.userEmail || '',
        userBalance: u ? Number(u.balance || 0) : 0,
        totalApprovedDeposits: u ? Number(u.totalApprovedDeposits || 0) : 0,
        methodType: parsedMethod,
        accountOrAddress: parsedAccount,
        bankName: wd.bankName || matchedBen?.bankName || '',
        holderName: wd.holderName || matchedBen?.holderName || '',
        ifscCode: wd.ifscCode || matchedBen?.ifscCode || '',
        beneficiaryLabel: wd.beneficiaryLabel || matchedBen?.label || '',
        beneficiaries: userBens,
      };
    });

    const retainedAuthLogs = prune365Days(store.authLogs || [], 100000, nowMs);
    const cutoff365Ms = nowMs - RETENTION_365D_MS;
    const toIstDateStr = (ms: number) =>
      new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
    const dailyMap = new Map<
      string,
      {
        dateStr: string;
        registrations: number;
        logins: number;
        depositsCount: number;
        approvedDepositsCount: number;
        approvedDepositsAmount: number;
        withdrawalsCount: number;
        approvedWithdrawalsCount: number;
        approvedWithdrawalsAmount: number;
        betsCount: number;
        wageredAmount: number;
        payoutAmount: number;
      }
    >();
    const ensureDay = (ms: number) => {
      const dateStr = toIstDateStr(ms);
      let row = dailyMap.get(dateStr);
      if (!row) {
        row = {
          dateStr,
          registrations: 0,
          logins: 0,
          depositsCount: 0,
          approvedDepositsCount: 0,
          approvedDepositsAmount: 0,
          withdrawalsCount: 0,
          approvedWithdrawalsCount: 0,
          approvedWithdrawalsAmount: 0,
          betsCount: 0,
          wageredAmount: 0,
          payoutAmount: 0,
        };
        dailyMap.set(dateStr, row);
      }
      return row;
    };

    let registrations365 = 0;
    let logins365 = 0;
    let depositsCount365 = 0;
    let approvedDepositsCount365 = 0;
    let approvedDepositsAmount365 = 0;
    let withdrawalsCount365 = 0;
    let approvedWithdrawalsCount365 = 0;
    let approvedWithdrawalsAmount365 = 0;
    let betsCount365 = 0;
    let wageredAmount365 = 0;
    let payoutAmount365 = 0;

    for (const u of Object.values(store.users)) {
      const regMs = Number(u.createdAtMs || 0);
      if (regMs >= cutoff365Ms) {
        registrations365 += 1;
        ensureDay(regMs).registrations += 1;
      }
    }
    for (const log of retainedAuthLogs) {
      const ts = Number(log.timestampMs || 0);
      if (ts < cutoff365Ms) continue;
      if (log.event === 'login' || log.event === 'remember-login') {
        logins365 += 1;
        ensureDay(ts).logins += 1;
      }
    }
    for (const dep of allDeposits) {
      const ts = Number(dep.createdAtMs || 0);
      if (ts < cutoff365Ms) continue;
      const d = ensureDay(ts);
      depositsCount365 += 1;
      d.depositsCount += 1;
      if (dep.status === 'Completed') {
        approvedDepositsCount365 += 1;
        approvedDepositsAmount365 = Number((approvedDepositsAmount365 + dep.amount).toFixed(2));
        d.approvedDepositsCount += 1;
        d.approvedDepositsAmount = Number((d.approvedDepositsAmount + dep.amount).toFixed(2));
      }
    }
    for (const wd of enrichedWithdrawals) {
      const ts = Number(wd.createdAtMs || 0);
      if (ts < cutoff365Ms) continue;
      const d = ensureDay(ts);
      withdrawalsCount365 += 1;
      d.withdrawalsCount += 1;
      if (wd.status === 'Approved') {
        approvedWithdrawalsCount365 += 1;
        approvedWithdrawalsAmount365 = Number((approvedWithdrawalsAmount365 + wd.amount).toFixed(2));
        d.approvedWithdrawalsCount += 1;
        d.approvedWithdrawalsAmount = Number((d.approvedWithdrawalsAmount + wd.amount).toFixed(2));
      }
    }
    for (const betList of Object.values(store.gameBets || {})) {
      if (!Array.isArray(betList)) continue;
      for (const b of betList) {
        const ts = Number(b.createdAtMs || 0);
        if (ts < cutoff365Ms) continue;
        const d = ensureDay(ts);
        betsCount365 += 1;
        wageredAmount365 = Number((wageredAmount365 + Number(b.amount || 0)).toFixed(2));
        payoutAmount365 = Number((payoutAmount365 + Number(b.payout || 0)).toFixed(2));
        d.betsCount += 1;
        d.wageredAmount = Number((d.wageredAmount + Number(b.amount || 0)).toFixed(2));
        d.payoutAmount = Number((d.payoutAmount + Number(b.payout || 0)).toFixed(2));
      }
    }
    const dailyRecords = Array.from(dailyMap.values()).sort((a, b) =>
      b.dateStr.localeCompare(a.dateStr)
    );

    const recentGameBets: Array<
      StoredGameBet & { userName: string; userUidNumber: string; userMobile: string }
    > = [];
    for (const [uid, betList] of Object.entries(store.gameBets || {})) {
      if (!Array.isArray(betList)) continue;
      const u = store.users[uid];
      for (const b of betList) {
        recentGameBets.push({
          ...b,
          userName: u?.fullName || 'Member',
          userUidNumber: u?.uidNumber || '------',
          userMobile: u?.mobile || '',
        });
      }
    }
    recentGameBets.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));

    const recentReferrals: Array<{
      id: string;
      referrerUid: string;
      referrerName: string;
      referrerUidNumber: string;
      referrerMobile: string;
      referrerCode: string;
      referredUid: string;
      referredName: string;
      bonusEarned: number;
      joinedAtMs: number;
    }> = [];
    for (const [refUid, refList] of Object.entries(store.referrals || {})) {
      if (!Array.isArray(refList)) continue;
      const refUser = store.users[refUid];
      for (const r of refList) {
        recentReferrals.push({
          id: `${refUid}_${r.uid}`,
          referrerUid: refUid,
          referrerName: refUser?.fullName || 'Member',
          referrerUidNumber: refUser?.uidNumber || '------',
          referrerMobile: refUser?.mobile || '',
          referrerCode: refUser?.referralCode || '',
          referredUid: r.uid,
          referredName: r.fullName,
          bonusEarned: Number(r.bonusEarned || 0),
          joinedAtMs: Number(r.joinedAtMs || 0),
        });
      }
    }
    recentReferrals.sort((a, b) => b.joinedAtMs - a.joinedAtMs);

    const todayIstStr = toIstDateStr(nowMs);
    const todayRecord = dailyMap.get(todayIstStr);
    const liveSummary = {
      onlineCount: trackedUsers.filter((u) => Boolean(u.isOnline)).length,
      totalUsers: trackedUsers.length,
      registeredToday: todayRecord?.registrations || 0,
      betsToday: todayRecord?.betsCount || 0,
      wageredToday: todayRecord?.wageredAmount || 0,
      wageredTotal: wageredAmount365,
      totalBetsCount: betsCount365,
      totalReferrals: recentReferrals.length,
    };

    const memberRecords = trackedUsers.map((u) => {
      const userLogs365 = retainedAuthLogs.filter(
        (l) => l.userId === u.uid && Number(l.timestampMs || 0) >= cutoff365Ms
      );
      const logins365 = userLogs365.filter(
        (l) => l.event === 'login' || l.event === 'remember-login' || l.event === 'register'
      ).length;
      const userDeps365 = (store.deposits[u.uid] || []).filter(
        (d) => Number(d.createdAtMs || 0) >= cutoff365Ms
      );
      const approvedDeps365 = userDeps365.filter((d) => d.status === 'Completed');
      const pendingDeps365 = userDeps365.filter((d) => d.status === 'Pending');
      const userWds365 = enrichedWithdrawals.filter(
        (w) => w.userId === u.uid && Number(w.createdAtMs || 0) >= cutoff365Ms
      );
      const approvedWds365 = userWds365.filter((w) => w.status === 'Approved');
      const pendingWds365 = userWds365.filter((w) => w.status === 'Pending');
      const userBets365 = (store.gameBets[u.uid] || []).filter(
        (b) => Number(b.createdAtMs || 0) >= cutoff365Ms
      );
      const wagered365 = Number(
        userBets365.reduce((acc, b) => acc + Number(b.amount || 0), 0).toFixed(2)
      );
      const payout365 = Number(
        userBets365.reduce((acc, b) => acc + Number(b.payout || 0), 0).toFixed(2)
      );
      const userRefs365 = (store.referrals[u.uid] || []).filter(
        (r) => Number(r.joinedAtMs || 0) >= cutoff365Ms
      );
      const bens = store.beneficiaries[u.uid] || [];
      const beneficiariesSummary = bens
        .map((b) => `${b.type}: ${b.accountOrAddress}${b.ifscCode ? ` (${b.ifscCode})` : ''}`)
        .join(' | ');
      return {
        uid: u.uid,
        uidNumber: u.uidNumber,
        fullName: u.fullName,
        mobile: u.mobile,
        referralCode: u.referralCode,
        referredBy: u.referredBy || '',
        referredByName: u.referredByName || '',
        balance: Number(u.balance || 0),
        vipLevel: Number(u.vipLevel || 0),
        vipExp: Number(u.vipExp || 0),
        banned: Boolean(u.banned),
        isOnline: Boolean(u.isOnline),
        createdAtMs: Number(u.createdAtMs || 0),
        lastLoginAtMs: Number(u.lastLoginAtMs || 0),
        lastLogoutAtMs: Number(u.lastLogoutAtMs || 0),
        logins365,
        depositsCount365: userDeps365.length,
        approvedDepositsCount365: approvedDeps365.length,
        approvedDepositsAmount365: Number(
          approvedDeps365.reduce((acc, d) => acc + Number(d.amount || 0), 0).toFixed(2)
        ),
        pendingDepositsAmount365: Number(
          pendingDeps365.reduce((acc, d) => acc + Number(d.amount || 0), 0).toFixed(2)
        ),
        depositClicksCount: Number(u.depositClicksCount || 0),
        withdrawalsCount365: userWds365.length,
        approvedWithdrawalsCount365: approvedWds365.length,
        approvedWithdrawalsAmount365: Number(
          approvedWds365.reduce((acc, w) => acc + Number(w.amount || 0), 0).toFixed(2)
        ),
        pendingWithdrawalsAmount365: Number(
          pendingWds365.reduce((acc, w) => acc + Number(w.amount || 0), 0).toFixed(2)
        ),
        betsCount365: userBets365.length,
        wageredAmount365: wagered365,
        payoutAmount365: payout365,
        netProfitLoss365: Number((payout365 - wagered365).toFixed(2)),
        referralsCount365: userRefs365.length,
        utrsCount365: new Set(userDeps365.map((d) => d.referenceId).filter(Boolean)).size,
        beneficiariesCount: bens.length,
        beneficiariesSummary,
      };
    });

    return res.json({
      users: trackedUsers,
      deposits: allDeposits,
      withdrawals: enrichedWithdrawals,
      authLogs: retainedAuthLogs,
      recentGameBets: recentGameBets.slice(0, 2000),
      recentReferrals: recentReferrals.slice(0, 2000),
      liveSummary,
      paymentConfig: getPublicPaymentConfig(),
      giftCodes: store.giftCodes,
      appBaseUrl: (process.env.APP_URL || '').trim().replace(/\/+$/, ''),
      archive365: {
        windowDays: 365,
        fromDateStr: toIstDateStr(cutoff365Ms),
        toDateStr: toIstDateStr(nowMs),
        summary: {
          totalUsers: trackedUsers.length,
          registrations365,
          logins365,
          depositsCount365,
          approvedDepositsCount365,
          approvedDepositsAmount365,
          withdrawalsCount365,
          approvedWithdrawalsCount365,
          approvedWithdrawalsAmount365,
          betsCount365,
          wageredAmount365,
          payoutAmount365,
          activeDaysCount: dailyRecords.length,
        },
        dailyRecords,
        memberRecords,
      },
      storageStatus: getStorageStatus(),
    });
  });

  app.get('/api/admin/storage-status', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    let dailySnapshots: Array<{
      dayKey: string;
      userCount: number;
      depositCount: number;
      withdrawalCount: number;
      savedAtMs: number;
    }> = [];
    if (pgPool && pgConnected) {
      try {
        const dRes = await pgPool.query(
          `SELECT day_key, user_count, deposit_count, withdrawal_count, EXTRACT(EPOCH FROM saved_at) * 1000 AS saved_ms
           FROM maharaj_store_daily_snapshots
           ORDER BY day_key DESC
           LIMIT 365`
        );
        dailySnapshots = dRes.rows.map((r) => ({
          dayKey: String(r.day_key),
          userCount: Number(r.user_count || 0),
          depositCount: Number(r.deposit_count || 0),
          withdrawalCount: Number(r.withdrawal_count || 0),
          savedAtMs: Math.round(Number(r.saved_ms || 0)),
        }));
        pgDailyCount = dailySnapshots.length;
      } catch {
        // Keep cached count
      }
    }
    return res.json({
      ok: true,
      storageStatus: getStorageStatus(),
      dailySnapshots,
    });
  });

  app.get('/api/admin/wingo-tracker', (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    const nowMs = Date.now();
    const parts = get24hParts(nowMs);
    const slotMs = 60 * 1000;
    const currentSlotIdx = Math.floor(parts.elapsedSecondsDay / 60);
    const currentEndMs = parts.dayStartMs + (currentSlotIdx + 1) * slotMs;
    const curInfo = getPeriodInfo('wingo', 1, nowMs);
    const curEndParts = get24hParts(currentEndMs);
    const curRes = generateDeterministicResult('wingo', curInfo.periodId, curEndParts.clock24h) as {
      periodId: string;
      endTime24h: string;
      number: number;
      color: string;
      primaryColor: 'Green' | 'Red';
      hasViolet: boolean;
      size: 'Big' | 'Small';
    };

    const currentPeriod = {
      ...curRes,
      periodIndex: curInfo.periodIndex,
      endMs: currentEndMs,
      secondsRemaining: Math.max(1, Math.ceil((currentEndMs - nowMs) / 1000)),
      isLocked: Math.ceil((currentEndMs - nowMs) / 1000) <= 10,
    };

    const upcomingPeriods = [];
    for (let step = 1; step <= 15; step++) {
      const targetEndMs = currentEndMs + step * slotMs;
      const sampleMs = targetEndMs - 1000;
      const pInfo = getPeriodInfo('wingo', 1, sampleMs);
      const endParts = get24hParts(targetEndMs);
      const r = generateDeterministicResult('wingo', pInfo.periodId, endParts.clock24h) as {
        periodId: string;
        endTime24h: string;
        number: number;
        color: string;
        primaryColor: 'Green' | 'Red';
        hasViolet: boolean;
        size: 'Big' | 'Small';
      };
      upcomingPeriods.push({
        ...r,
        periodIndex: pInfo.periodIndex,
        endMs: targetEndMs,
        startsInSeconds: Math.max(0, Math.ceil((targetEndMs - slotMs - nowMs) / 1000)),
      });
    }

    const recentHistory = getLast10History('wingo', 1, nowMs, 30) as Array<{
      periodId: string;
      endTime24h: string;
      number: number;
      color: string;
      primaryColor: 'Green' | 'Red';
      hasViolet: boolean;
      size: 'Big' | 'Small';
    }>;

    const digitCounts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    let greenCount = 0;
    let redCount = 0;
    let violetCount = 0;
    let bigCount = 0;
    let smallCount = 0;
    for (const h of recentHistory) {
      if (h.number >= 0 && h.number <= 9) digitCounts[h.number]++;
      if (h.primaryColor === 'Green') greenCount++;
      else redCount++;
      if (h.hasViolet) violetCount++;
      if (h.size === 'Big') bigCount++;
      else smallCount++;
    }

    // Collect real WinGo 1-Min player bets from last 60 minutes (period code 10001)
    const cutoffMs = nowMs - 60 * 60 * 1000;
    const liveBets: Array<{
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
    }> = [];

    const bySelection = {
      Green: 0,
      Red: 0,
      Violet: 0,
      Big: 0,
      Small: 0,
      Numbers: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    };
    let currentBetCount = 0;
    let currentTotalStake = 0;
    let currentProjectedPayout = 0;

    for (const [uid, bets] of Object.entries(store.gameBets || {})) {
      if (!Array.isArray(bets)) continue;
      const u = store.users[uid];
      for (const bet of bets) {
        if (!bet || bet.gameId !== 'wingo') continue;
        const pid = String(bet.periodId || '');
        if (pid.slice(8, 13) !== '10001') continue;
        const isCurrent = pid === currentPeriod.periodId;
        if (!isCurrent && Number(bet.createdAtMs || 0) < cutoffMs) continue;
        const ev = evaluateBetPayout('wingo', pid, String(bet.selection || ''), Number(bet.amount || 0));
        liveBets.push({
          id: bet.id,
          userId: uid,
          uidNumber: u?.uidNumber || uid,
          userName: u?.fullName || 'Member',
          mobile: u?.mobile || '',
          periodId: pid,
          selection: String(bet.selection || ''),
          amount: Number(bet.amount || 0),
          status: bet.status,
          payout: Number(bet.payout || 0),
          projectedPayout: ev.payout,
          projectedWin: ev.won,
          createdAtMs: Number(bet.createdAtMs || 0),
        });
        if (isCurrent) {
          currentBetCount++;
          const amt = Number(bet.amount || 0);
          currentTotalStake += amt;
          currentProjectedPayout += ev.payout;
          if (bet.selection === 'Color:Green') bySelection.Green += amt;
          else if (bet.selection === 'Color:Red') bySelection.Red += amt;
          else if (bet.selection === 'Color:Violet') bySelection.Violet += amt;
          else if (bet.selection === 'Size:Big') bySelection.Big += amt;
          else if (bet.selection === 'Size:Small') bySelection.Small += amt;
          else if (bet.selection.startsWith('Num:')) {
            const d = Number(bet.selection.slice(4));
            if (Number.isInteger(d) && d >= 0 && d <= 9) bySelection.Numbers[d] += amt;
          }
        }
      }
    }
    liveBets.sort((a, b) => b.createdAtMs - a.createdAtMs);

    return res.json({
      ok: true,
      serverNowMs: nowMs,
      currentPeriod,
      upcomingPeriods,
      recentHistory,
      liveBets: liveBets.slice(0, 150),
      currentExposure: {
        totalBetCount: currentBetCount,
        totalStake: Number(currentTotalStake.toFixed(2)),
        projectedPayout: Number(currentProjectedPayout.toFixed(2)),
        ownerNet: Number((currentTotalStake - currentProjectedPayout).toFixed(2)),
        bySelection,
      },
      recentStats: {
        sampleCount: recentHistory.length,
        greenCount,
        redCount,
        violetCount,
        bigCount,
        smallCount,
        digitCounts,
      },
    });
  });

  app.post('/api/admin/postgres-sync', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    if (!pgPool || !pgConnected) {
      return res.status(400).json({
        error: 'DATABASE_URL is not connected on this server yet. Add a free Neon/Supabase/Render PostgreSQL DATABASE_URL environment variable.',
      });
    }
    const ok = await flushPostgresSync('force');
    if (!ok) {
      return res.status(500).json({ error: pgLastError || 'PostgreSQL save failed.' });
    }
    return res.json({ ok: true, storageStatus: getStorageStatus() });
  });

  app.post('/api/admin/postgres-restore', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    if (!pgPool || !pgConnected) {
      return res.status(400).json({ error: 'DATABASE_URL is not connected on this server.' });
    }
    const { dayKey } = (req.body || {}) as { dayKey?: string };
    try {
      const qRes = dayKey && /^\d{4}-\d{2}-\d{2}$/.test(dayKey)
        ? await pgPool.query('SELECT payload FROM maharaj_store_daily_snapshots WHERE day_key = $1', [dayKey])
        : await pgPool.query('SELECT payload FROM maharaj_store_state WHERE id = $1', ['live']);
      if (qRes.rows.length === 0 || !qRes.rows[0].payload) {
        return res.status(404).json({ error: 'No saved PostgreSQL snapshot found for that date.' });
      }
      applyParsedStoreIntoMemory(qRes.rows[0].payload as Partial<StoreState>);
      saveStore('pg_restore');
      const c = getStoreCountsForPersistence(store);
      pgUserCount = c.userCount;
      pgLastSyncAtMs = Date.now();
      return res.json({
        ok: true,
        restoredUsers: c.userCount,
        restoredDeposits: c.depositCount,
        restoredWithdrawals: c.withdrawalCount,
        storageStatus: getStorageStatus(),
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'PostgreSQL restore failed.',
      });
    }
  });

  app.get('/api/admin/member-detail/:uid', (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    const targetUid = String(req.params.uid || '').trim();
    const u = store.users[targetUid];
    if (!u) {
      return res.status(404).json({ error: 'Member not found.' });
    }
    syncTimeouts();
    const nowMs = Date.now();
    const cutoff365Ms = nowMs - RETENTION_365D_MS;
    const pub = sanitizePublicUser(u);
    const referrer = u.referredBy ? store.users[u.referredBy] : undefined;
    const userDeps = (store.deposits[u.uid] || [])
      .filter((d) => Number(d.createdAtMs || 0) >= cutoff365Ms)
      .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0))
      .map((d) => ({
        ...d,
        userName: u.fullName,
        userUidNumber: u.uidNumber,
        userMobile: u.mobile,
      }));
    const userBens = store.beneficiaries[u.uid] || [];
    const userWds = store.withdrawals
      .filter((w) => w.userId === u.uid && Number(w.createdAtMs || 0) >= cutoff365Ms)
      .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0))
      .map((wd) => {
        const walletStr = String(wd.walletAddress || '');
        const colonIdx = walletStr.indexOf(':');
        const parsedMethod =
          wd.methodType || (colonIdx > 0 ? walletStr.slice(0, colonIdx).trim() : 'BANK CARD');
        const parsedAccount =
          wd.accountOrAddress || (colonIdx > 0 ? walletStr.slice(colonIdx + 1).trim() : walletStr.trim());
        const matchedBen =
          userBens.find((b) => b.accountOrAddress.toLowerCase() === parsedAccount.toLowerCase()) ||
          userBens.find((b) => b.type === parsedMethod);
        return {
          ...wd,
          userUidNumber: wd.userUidNumber || u.uidNumber,
          userMobile: wd.userMobile || u.mobile,
          userBalance: Number(u.balance || 0),
          totalApprovedDeposits: Number(u.totalApprovedDeposits || 0),
          methodType: parsedMethod,
          accountOrAddress: parsedAccount,
          bankName: wd.bankName || matchedBen?.bankName || '',
          holderName: wd.holderName || matchedBen?.holderName || '',
          ifscCode: wd.ifscCode || matchedBen?.ifscCode || '',
          beneficiaryLabel: wd.beneficiaryLabel || matchedBen?.label || '',
          beneficiaries: userBens,
        };
      });
    const userBets = (store.gameBets[u.uid] || [])
      .filter((b) => Number(b.createdAtMs || 0) >= cutoff365Ms)
      .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
    const userTxs = (store.transactions[u.uid] || [])
      .filter((t) => Number(t.createdAtMs || 0) >= cutoff365Ms)
      .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
    const userLogs = prune365Days(store.authLogs || [], 100000, nowMs)
      .filter((l) => l.userId === u.uid && Number(l.timestampMs || 0) >= cutoff365Ms)
      .sort((a, b) => Number(b.timestampMs || 0) - Number(a.timestampMs || 0));
    const userRefs = (store.referrals[u.uid] || [])
      .filter((r) => Number(r.joinedAtMs || 0) >= cutoff365Ms)
      .sort((a, b) => Number(b.joinedAtMs || 0) - Number(a.joinedAtMs || 0));

    const approvedDeps = userDeps.filter((d) => d.status === 'Completed');
    const pendingDeps = userDeps.filter((d) => d.status === 'Pending');
    const approvedWds = userWds.filter((w) => w.status === 'Approved');
    const pendingWds = userWds.filter((w) => w.status === 'Pending');
    const wagered365 = Number(userBets.reduce((acc, b) => acc + Number(b.amount || 0), 0).toFixed(2));
    const payout365 = Number(userBets.reduce((acc, b) => acc + Number(b.payout || 0), 0).toFixed(2));
    const referredByName = referrer ? `${referrer.fullName} (UID ${referrer.uidNumber})` : '';

    return res.json({
      ok: true,
      member: {
        ...pub,
        referredByName,
        beneficiaries: userBens,
        submittedUtrs: Array.from(
          new Set(userDeps.map((d) => `${d.method}: ${d.referenceId} (₹${d.amount} · ${d.status})`))
        ),
      },
      stats365: {
        uid: u.uid,
        uidNumber: u.uidNumber,
        fullName: u.fullName,
        mobile: u.mobile,
        referralCode: u.referralCode,
        referredBy: u.referredBy || '',
        referredByName,
        balance: Number(u.balance || 0),
        vipLevel: Number(u.vipLevel || 0),
        vipExp: Number(u.vipExp || 0),
        banned: Boolean(u.banned),
        isOnline: Boolean(u.isOnline),
        createdAtMs: Number(u.createdAtMs || 0),
        lastLoginAtMs: Number(u.lastLoginAtMs || 0),
        lastLogoutAtMs: Number(u.lastLogoutAtMs || 0),
        logins365: userLogs.filter(
          (l) => l.event === 'login' || l.event === 'remember-login' || l.event === 'register'
        ).length,
        depositsCount365: userDeps.length,
        approvedDepositsCount365: approvedDeps.length,
        approvedDepositsAmount365: Number(
          approvedDeps.reduce((acc, d) => acc + Number(d.amount || 0), 0).toFixed(2)
        ),
        pendingDepositsAmount365: Number(
          pendingDeps.reduce((acc, d) => acc + Number(d.amount || 0), 0).toFixed(2)
        ),
        depositClicksCount: Number(u.depositClicksCount || 0),
        withdrawalsCount365: userWds.length,
        approvedWithdrawalsCount365: approvedWds.length,
        approvedWithdrawalsAmount365: Number(
          approvedWds.reduce((acc, w) => acc + Number(w.amount || 0), 0).toFixed(2)
        ),
        pendingWithdrawalsAmount365: Number(
          pendingWds.reduce((acc, w) => acc + Number(w.amount || 0), 0).toFixed(2)
        ),
        betsCount365: userBets.length,
        wageredAmount365: wagered365,
        payoutAmount365: payout365,
        netProfitLoss365: Number((payout365 - wagered365).toFixed(2)),
        referralsCount365: userRefs.length,
        utrsCount365: new Set(userDeps.map((d) => d.referenceId).filter(Boolean)).size,
        beneficiariesCount: userBens.length,
        beneficiariesSummary: userBens
          .map((b) => `${b.type}: ${b.accountOrAddress}${b.ifscCode ? ` (${b.ifscCode})` : ''}`)
          .join(' | '),
      },
      beneficiaries: userBens,
      deposits: userDeps,
      withdrawals: userWds,
      gameBets: userBets,
      transactions: userTxs,
      authLogs: userLogs,
      referrals: userRefs,
    });
  });

  app.post('/api/admin/reset-store', (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    store.users = {};
    store.phoneIndex = {};
    store.referralCodeIndex = {};
    store.transactions = {};
    store.referrals = {};
    store.beneficiaries = {};
    store.deposits = {};
    store.gameBets = {};
    store.withdrawals = [];
    store.authLogs = [];
    store.deletedUserUids = [];
    registeredIpHashes.clear();
    store.giftCodes = seed100GiftCodes([]);
    store.paymentConfig = {
      ...store.paymentConfig,
      upiId: store.paymentConfig.upiId || '8129383423@ibl',
      upiMerchantName: 'Maharaj Games',
      supportId: '@maharajgamessupport',
      supportChannelUrl: 'https://t.me/maharajgamessupport',
      officialChannelId: '@maharajoffical',
      officialChannelUrl: 'https://t.me/maharajoffical',
    };
    saveStore('reset');
    return res.json({ ok: true, message: 'All old player data cleared. Maharaj Games started fresh.' });
  });

  app.get('/api/admin/gift-codes', (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    const availableCount = store.giftCodes.filter((g) => !isGiftCodeFullyClaimed(g)).length;
    const claimedCount = store.giftCodes.length - availableCount;
    return res.json({
      ok: true,
      total: store.giftCodes.length,
      availableCount,
      claimedCount,
      codes: store.giftCodes,
    });
  });

  app.post('/api/admin/phone-deposit-resolve', (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    syncTimeouts();
    const { depositId, userId, decision, adminNote } = req.body as {
      depositId?: string;
      userId?: string;
      decision?: 'Approved' | 'Rejected';
      adminNote?: string;
    };

    if (!depositId || !userId || (decision !== 'Approved' && decision !== 'Rejected')) {
      return res.status(400).json({ error: 'depositId, userId, and Approved/Rejected decision are required.' });
    }

    const userDeposits = store.deposits[userId] || [];
    const dep = userDeposits.find((d) => d.id === depositId);
    const user = store.users[userId];
    if (!dep || dep.status !== 'Pending' || !user) {
      return res.status(404).json({ error: 'Pending deposit request not found.' });
    }

    normalizeUserRecord(user, store.users);

    if (decision === 'Approved') {
      creditApprovedDeposit(user, dep, adminNote || '', false);
    } else {
      dep.status = 'Rejected';
      dep.adminNote = adminNote || '';
      const matchingTx = (store.transactions[userId] || []).find((t) => t.id === dep.id);
      if (matchingTx) {
        matchingTx.status = 'Rejected';
        matchingTx.amount = dep.totalCredited;
        matchingTx.description = `${dep.method} ₹${dep.amount} — Rejected`;
      }
    }

    saveStore();
    return res.json({ ok: true, deposit: dep, user: sanitizePublicUser(user) });
  });

  app.post('/api/admin/payment-config', (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    const {
      upiId,
      upiMerchantName,
      usdtTrc20Address,
      usdtRateInr,
      supportChannelUrl,
      supportId,
      officialChannelUrl,
      officialChannelId,
      customDomainUrl,
      razorpayKeyId,
      razorpayKeySecret,
      razorpayWebhookSecret,
    } = req.body as Partial<StoredPlatformPaymentConfig>;

    if (typeof upiId === 'string' && upiId.trim()) store.paymentConfig.upiId = upiId.trim().slice(0, 120);
    if (typeof upiMerchantName === 'string' && upiMerchantName.trim()) {
      store.paymentConfig.upiMerchantName = upiMerchantName.trim().slice(0, 80);
    }
    if (typeof usdtTrc20Address === 'string' && usdtTrc20Address.trim()) {
      store.paymentConfig.usdtTrc20Address = usdtTrc20Address.trim().slice(0, 120);
    }
    if (typeof usdtRateInr === 'number' && usdtRateInr >= 10 && usdtRateInr <= 500) {
      store.paymentConfig.usdtRateInr = Number(usdtRateInr.toFixed(2));
    }
    if (typeof supportChannelUrl === 'string' && supportChannelUrl.trim()) {
      store.paymentConfig.supportChannelUrl = supportChannelUrl.trim().slice(0, 200);
    }
    if (typeof supportId === 'string' && supportId.trim()) {
      store.paymentConfig.supportId = supportId.trim().slice(0, 80);
    }
    if (typeof officialChannelUrl === 'string' && officialChannelUrl.trim()) {
      store.paymentConfig.officialChannelUrl = officialChannelUrl.trim().slice(0, 200);
    }
    if (typeof officialChannelId === 'string' && officialChannelId.trim()) {
      store.paymentConfig.officialChannelId = officialChannelId.trim().slice(0, 80);
    }
    if (typeof customDomainUrl === 'string') {
      const trimmedDomain = customDomainUrl.trim();
      if (!trimmedDomain) {
        store.paymentConfig.customDomainUrl = '';
      } else {
        const sanitized = sanitizeCustomDomainUrl(trimmedDomain);
        if (!sanitized) {
          return res.status(400).json({ error: 'Enter a valid public domain URL (e.g. https://maharajgames.in).' });
        }
        store.paymentConfig.customDomainUrl = sanitized;
      }
    }
    if (typeof (req.body as StoredPlatformPaymentConfig).shortGameUrl === 'string') {
      store.paymentConfig.shortGameUrl = String((req.body as StoredPlatformPaymentConfig).shortGameUrl).trim().slice(0, 120);
    }
    if (typeof (req.body as StoredPlatformPaymentConfig).shortDashboardUrl === 'string') {
      store.paymentConfig.shortDashboardUrl = String((req.body as StoredPlatformPaymentConfig).shortDashboardUrl).trim().slice(0, 120);
    }
    if (typeof razorpayKeyId === 'string') {
      store.paymentConfig.razorpayKeyId = razorpayKeyId.trim().slice(0, 100);
    }
    if (typeof razorpayKeySecret === 'string' && razorpayKeySecret.trim()) {
      store.paymentConfig.razorpayKeySecret = razorpayKeySecret.trim().slice(0, 120);
    }
    if (typeof razorpayWebhookSecret === 'string' && razorpayWebhookSecret.trim()) {
      store.paymentConfig.razorpayWebhookSecret = razorpayWebhookSecret.trim().slice(0, 120);
    }
    saveStore();
    const publicCfg = getPublicPaymentConfig();
    return res.json({ ok: true, config: publicCfg, paymentConfig: publicCfg });
  });

  app.post('/api/admin/shorten-urls', async (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    const { gameUrl, dashboardUrl, customAlias, provider } = req.body as {
      gameUrl?: string;
      dashboardUrl?: string;
      customAlias?: string;
      provider?: 'isgd' | 'tinyurl';
    };

    const fallbackOrigin =
      sanitizeCustomDomainUrl(store.paymentConfig.customDomainUrl) ||
      'https://maharajgames.online';
    const targetGame = sanitizeCustomDomainUrl(gameUrl) || fallbackOrigin;
    const targetDash =
      sanitizeCustomDomainUrl(dashboardUrl) || `${targetGame.replace(/\/+$/, '')}/maharaj-dashboard`;

    const cleanAlias = String(customAlias || '')
      .trim()
      .replace(/[^a-zA-Z0-9_]/g, '')
      .slice(0, 26);
    if (cleanAlias && cleanAlias.length < 5) {
      return res.status(400).json({ error: 'Custom short alias must be at least 5 characters (letters/numbers).' });
    }

    try {
      const mode: 'isgd' | 'tinyurl' = provider === 'isgd' ? 'isgd' : 'tinyurl';
      const shortGameUrl = await shortenExternalUrl(targetGame, mode, cleanAlias || undefined);
      const shortDashboardUrl = await shortenExternalUrl(
        targetDash,
        mode,
        cleanAlias ? `${cleanAlias}_adm`.slice(0, 30) : undefined
      );
      store.paymentConfig.shortGameUrl = shortGameUrl;
      store.paymentConfig.shortDashboardUrl = shortDashboardUrl;
      saveStore();
      const publicCfg = getPublicPaymentConfig();
      return res.json({
        ok: true,
        shortGameUrl,
        shortDashboardUrl,
        config: publicCfg,
        paymentConfig: publicCfg,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create short links right now.';
      return res.status(400).json({ error: msg });
    }
  });

  app.post('/api/admin/phone-user-update', (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    const { uid, updates, deltaBalance } = req.body as {
      uid: string;
      updates?: Partial<StoredPhoneUser>;
      deltaBalance?: number;
    };
    const user = store.users[uid];
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const now = Date.now();
    const oldBalance = Number(user.balance || 0);
    let adjustReason = '';
    if (typeof deltaBalance === 'number') {
      if (!Number.isFinite(deltaBalance) || deltaBalance === 0) {
        return res.status(400).json({ error: 'Enter a valid non-zero amount to add or deduct.' });
      }
      user.balance = Number(Math.max(0, oldBalance + deltaBalance).toFixed(2));
      adjustReason =
        deltaBalance > 0
          ? `Owner Added +₹${Math.abs(deltaBalance).toFixed(2)} (₹${oldBalance.toFixed(2)} → ₹${user.balance.toFixed(2)})`
          : `Owner Deducted -₹${Math.abs(deltaBalance).toFixed(2)} (₹${oldBalance.toFixed(2)} → ₹${user.balance.toFixed(2)})`;
    } else if (updates && typeof updates.balance === 'number') {
      if (!Number.isFinite(updates.balance) || updates.balance < 0) {
        return res.status(400).json({ error: 'Enter a valid non-negative balance amount.' });
      }
      user.balance = Number(Math.max(0, updates.balance).toFixed(2));
      adjustReason = `Owner set balance to ₹${user.balance.toFixed(2)} (was ₹${oldBalance.toFixed(2)})`;
    }
    if (updates && typeof updates.banned === 'boolean') user.banned = updates.banned;
    if (updates && typeof updates.vipExp === 'number' && Number.isFinite(updates.vipExp)) {
      user.vipExp = Math.max(0, Math.floor(updates.vipExp));
      user.vipLevel = calculateVipLevel(user.vipExp);
    }
    user.adminUpdatedAtMs = now;
    if (user.balance !== oldBalance) {
      user.balanceUpdatedAtMs = now;
      store.transactions[uid] = prune365Days(
        [
          {
            id: `adj_${now}_${Math.random().toString(36).slice(2, 6)}`,
            userId: uid,
            type: 'Admin Adjustment',
            amount: Number((user.balance - oldBalance).toFixed(2)),
            status: 'Completed',
            description: adjustReason || `Owner balance set to ₹${user.balance} (was ₹${oldBalance})`,
            walletAddress: '',
            txHash: '',
            createdAtMs: now,
          },
          ...(store.transactions[uid] || []),
        ],
        100000,
        now
      );
    }
    saveStore();
    return res.json({ ok: true, user: sanitizePublicUser(user) });
  });

  app.post('/api/admin/phone-user-delete', (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    const { uid } = req.body as { uid: string };
    const user = store.users[uid];
    if (user) {
      const deletedIpHash = user.registrationIpHash;
      delete store.phoneIndex[user.normalizedPhone];
      delete store.referralCodeIndex[user.referralCode];
      delete store.users[uid];
      delete store.transactions[uid];
      delete store.referrals[uid];
      delete store.deposits[uid];
      delete store.beneficiaries[uid];
      delete store.gameBets[uid];
      store.withdrawals = store.withdrawals.filter((w) => w.userId !== uid);
      store.authLogs = (store.authLogs || []).filter((l) => l.userId !== uid);
      for (const refUid of Object.keys(store.referrals)) {
        store.referrals[refUid] = (store.referrals[refUid] || []).filter((r) => r.uid !== uid);
      }
      if (
        deletedIpHash &&
        !Object.values(store.users).some((u) => u.registrationIpHash === deletedIpHash)
      ) {
        registeredIpHashes.delete(deletedIpHash);
      }
      store.deletedUserUids = Array.from(new Set([...(store.deletedUserUids || []), uid])).slice(-5000);
      saveStore('admin_delete');
    }
    return res.json({ ok: true });
  });

  app.post('/api/admin/phone-withdrawal-resolve', (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    const { withdrawalId, decision, adminNote } = req.body as {
      withdrawalId: string;
      decision: 'Approved' | 'Rejected';
      adminNote?: string;
    };
    const wd = store.withdrawals.find((w) => w.id === withdrawalId);
    if (!wd || (wd.status !== 'Pending' && wd.status !== 'Processing')) {
      return res.status(404).json({ error: 'Active withdrawal request not found.' });
    }
    const now = Date.now();
    wd.status = decision;
    wd.adminNote = adminNote || '';
    store.transactions[wd.userId] = store.transactions[wd.userId] || [];
    const txs = store.transactions[wd.userId];
    const destLabel = wd.bankName
      ? `${wd.bankName} (${wd.accountOrAddress || wd.walletAddress}${wd.ifscCode ? ` · IFSC ${wd.ifscCode}` : ''})`
      : wd.walletAddress || wd.accountOrAddress || '';
    const statusDesc =
      decision === 'Approved'
        ? `Withdrawal ₹${wd.amount} to ${destLabel} — Approved (Paid / Success)`
        : `Withdrawal ₹${wd.amount} to ${destLabel} — Rejected & Refunded`;
    const matchingTx = txs.find((t) => t.id === wd.id);
    if (matchingTx) {
      matchingTx.status = decision;
      matchingTx.amount = -Math.abs(Number(wd.amount || 0));
      matchingTx.description = statusDesc;
    } else {
      txs.unshift({
        id: wd.id,
        userId: wd.userId,
        type: 'Withdrawal',
        amount: -Math.abs(Number(wd.amount || 0)),
        status: decision,
        description: statusDesc,
        walletAddress: wd.accountOrAddress || wd.walletAddress || '',
        txHash: '',
        createdAtMs: Number(wd.createdAtMs || now),
      });
    }

    const targetUser = store.users[wd.userId];
    if (targetUser) {
      targetUser.adminUpdatedAtMs = now;
      targetUser.balanceUpdatedAtMs = now;
    }

    if (decision === 'Rejected' && targetUser) {
      const refundId = `refund_${wd.id}`;
      const alreadyRefunded = txs.some((t) => t.id === refundId);
      if (!alreadyRefunded) {
        targetUser.balance = Number((targetUser.balance + Number(wd.amount || 0)).toFixed(2));
        store.transactions[wd.userId] = prune365Days(
          [
            {
              id: refundId,
              userId: wd.userId,
              type: 'Withdrawal Refund',
              amount: Number(wd.amount || 0),
              status: 'Completed',
              description: `Refunded rejected withdrawal (+₹${wd.amount})`,
              walletAddress: wd.walletAddress,
              txHash: '',
              createdAtMs: now,
            },
            ...txs,
          ],
          100000,
          now
        );
      }
    }
    saveStore();
    return res.json({
      ok: true,
      withdrawal: wd,
      user: targetUser ? sanitizePublicUser(targetUser) : undefined,
    });
  });

  app.get('/api/admin/backup-export', (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    syncTimeouts();
    return res.json({
      ok: true,
      exportedAtMs: Date.now(),
      snapshot: {
        users: store.users,
        phoneIndex: store.phoneIndex,
        referralCodeIndex: store.referralCodeIndex,
        transactions: store.transactions,
        referrals: store.referrals,
        beneficiaries: store.beneficiaries,
        deposits: store.deposits,
        gameBets: store.gameBets,
        withdrawals: store.withdrawals,
        authLogs: store.authLogs || [],
        paymentConfig: store.paymentConfig,
        giftCodes: store.giftCodes,
        deletedUserUids: store.deletedUserUids || [],
        registeredIpHashes: Array.from(registeredIpHashes),
        sessionSecret: getSessionSecret(),
      },
    });
  });

  app.post('/api/admin/backup-restore', (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    const { snapshot, mode } = req.body as {
      snapshot?: Partial<StoreState>;
      mode?: 'merge' | 'replace';
    };
    if (!snapshot || typeof snapshot !== 'object') {
      return res.status(400).json({ error: 'Valid backup snapshot object is required.' });
    }

    const restoreMode: 'merge' | 'replace' = mode === 'replace' ? 'replace' : 'merge';

    if (restoreMode === 'replace') {
      store.users = {};
      store.transactions = {};
      store.referrals = {};
      store.beneficiaries = {};
      store.deposits = {};
      store.gameBets = {};
      store.withdrawals = [];
      store.authLogs = [];
      store.deletedUserUids = [];
      registeredIpHashes.clear();
    }

    if (Array.isArray(snapshot.deletedUserUids)) {
      store.deletedUserUids = Array.from(
        new Set([
          ...(store.deletedUserUids || []),
          ...snapshot.deletedUserUids.filter((id): id is string => typeof id === 'string' && id.length > 0),
        ])
      ).slice(-5000);
    }
    const deletedSet = new Set(store.deletedUserUids || []);

    if (snapshot.users && typeof snapshot.users === 'object') {
      for (const [uid, rawUser] of Object.entries(snapshot.users)) {
        if (!rawUser || typeof rawUser !== 'object' || !rawUser.uid) continue;
        if (restoreMode === 'merge' && deletedSet.has(uid)) continue;
        if (isLegacyOldAccount(rawUser as Partial<StoredPhoneUser>)) continue;
        const incomingUser = { ...rawUser } as StoredPhoneUser;
        normalizeUserRecord(incomingUser, store.users);
        const existing = store.users[uid];
        if (!existing || restoreMode === 'replace') {
          store.users[uid] = incomingUser;
        } else {
          const incomingTouchMs = Math.max(
            incomingUser.adminUpdatedAtMs || 0,
            incomingUser.balanceUpdatedAtMs || 0,
            incomingUser.lastLoginAtMs || 0
          );
          const existingTouchMs = Math.max(
            existing.adminUpdatedAtMs || 0,
            existing.balanceUpdatedAtMs || 0,
            existing.lastLoginAtMs || 0
          );
          const keepIncoming =
            incomingTouchMs > existingTouchMs ||
            (incomingTouchMs === existingTouchMs &&
              (incomingUser.totalApprovedDeposits || 0) > (existing.totalApprovedDeposits || 0));
          const merged = keepIncoming ? { ...existing, ...incomingUser } : { ...incomingUser, ...existing };
          // Never allow an empty field to erase a member's phone number or identity details during merge
          const keepNonEmpty = (a?: string, b?: string) =>
            (a && a.trim()) ? a : (b && b.trim()) ? b : (a || b || '');
          merged.mobile = keepNonEmpty(merged.mobile, keepIncoming ? existing.mobile : incomingUser.mobile);
          merged.normalizedPhone = keepNonEmpty(
            merged.normalizedPhone,
            keepIncoming ? existing.normalizedPhone : incomingUser.normalizedPhone
          );
          merged.email = keepNonEmpty(merged.email, keepIncoming ? existing.email : incomingUser.email);
          merged.country = keepNonEmpty(merged.country, keepIncoming ? existing.country : incomingUser.country);
          merged.fullName = keepNonEmpty(merged.fullName, keepIncoming ? existing.fullName : incomingUser.fullName);
          merged.uidNumber = keepNonEmpty(merged.uidNumber, keepIncoming ? existing.uidNumber : incomingUser.uidNumber);
          merged.referralCode = keepNonEmpty(
            merged.referralCode,
            keepIncoming ? existing.referralCode : incomingUser.referralCode
          );
          merged.referredBy = keepNonEmpty(
            merged.referredBy,
            keepIncoming ? existing.referredBy : incomingUser.referredBy
          );
          merged.totalApprovedDeposits = Math.max(
            Number(existing.totalApprovedDeposits || 0),
            Number(incomingUser.totalApprovedDeposits || 0)
          );
          store.users[uid] = merged;
          normalizeUserRecord(store.users[uid], store.users);
        }
      }
    }

    const statusRank = (status: unknown): number => {
      switch (status) {
        case 'Pending':
          return 1;
        case 'Processing':
          return 2;
        case 'Completed':
        case 'Approved':
        case 'Rejected':
        case 'Cancelled':
        case 'Won':
        case 'Lost':
          return 3;
        default:
          return 0;
      }
    };

    const mergeRecordMap = <T extends { id?: string; uid?: string; status?: string; createdAtMs?: number }>(
      target: Record<string, T[]>,
      incoming: Record<string, T[]> | undefined,
      maxPerUser: number
    ) => {
      if (!incoming || typeof incoming !== 'object') return;
      for (const [uid, list] of Object.entries(incoming)) {
        if (!Array.isArray(list)) continue;
        const current = restoreMode === 'replace' ? [] : target[uid] || [];
        const byKey = new Map<string, T>();
        for (const item of current) {
          const k = item?.id || item?.uid || JSON.stringify(item);
          byKey.set(k, item);
        }
        for (const item of list) {
          if (!item || typeof item !== 'object') continue;
          const k = item.id || item.uid || JSON.stringify(item);
          const cur = byKey.get(k);
          if (
            !cur ||
            restoreMode === 'replace' ||
            statusRank(item.status) > statusRank(cur.status)
          ) {
            byKey.set(k, item);
          }
        }
        target[uid] = prune365Days(Array.from(byKey.values()), maxPerUser);
      }
    };

    mergeRecordMap(store.transactions, snapshot.transactions, 100000);
    mergeRecordMap(store.referrals, snapshot.referrals, 10000);

    // Permanently merge beneficiaries per payout type (never pruned — kept forever)
    if (snapshot.beneficiaries && typeof snapshot.beneficiaries === 'object') {
      for (const [uid, list] of Object.entries(snapshot.beneficiaries)) {
        if (!Array.isArray(list)) continue;
        const current = restoreMode === 'replace' ? [] : store.beneficiaries[uid] || [];
        const byType = new Map<string, StoredBeneficiary>();
        for (const ben of current) {
          if (ben && ben.type && ben.accountOrAddress) {
            if (!byType.has(ben.type)) byType.set(ben.type, ben);
          }
        }
        for (const ben of list) {
          if (!ben || typeof ben !== 'object' || !ben.type || !ben.accountOrAddress) continue;
          const existing = byType.get(ben.type);
          if (!existing) {
            byType.set(ben.type, ben);
          } else {
            const existingTs = existing.boundAtMs || Number.MAX_SAFE_INTEGER;
            const incomingTs = ben.boundAtMs || Number.MAX_SAFE_INTEGER;
            if (incomingTs < existingTs) {
              byType.set(ben.type, ben);
            }
          }
        }
        if (byType.size > 0) {
          store.beneficiaries[uid] = Array.from(byType.values());
        }
      }
    }

    mergeRecordMap(store.deposits, snapshot.deposits, 100000);
    mergeRecordMap(store.gameBets, snapshot.gameBets, 100000);

    if (Array.isArray(snapshot.authLogs)) {
      const logMap = new Map<string, StoredAuthLog>();
      if (restoreMode !== 'replace') {
        for (const l of store.authLogs || []) logMap.set(l.id, l);
      }
      for (const l of snapshot.authLogs) {
        if (l && typeof l === 'object' && l.id) logMap.set(l.id, l);
      }
      store.authLogs = prune365Days(
        Array.from(logMap.values()).sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0)),
        100000
      );
    }

    if (Array.isArray(snapshot.withdrawals)) {
      const wdMap = new Map<string, StoredWithdrawal>();
      if (restoreMode !== 'replace') {
        for (const w of store.withdrawals) wdMap.set(w.id, w);
      }
      for (const w of snapshot.withdrawals) {
        if (!w || typeof w !== 'object' || !w.id) continue;
        const cur = wdMap.get(w.id);
        if (
          !cur ||
          restoreMode === 'replace' ||
          statusRank(w.status) > statusRank(cur.status)
        ) {
          wdMap.set(w.id, w);
        }
      }
      store.withdrawals = Array.from(wdMap.values()).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    }

    if (Array.isArray(snapshot.giftCodes) && snapshot.giftCodes.length > 0) {
      const codeMap = new Map<string, StoredGiftCode>();
      for (const c of store.giftCodes) codeMap.set(c.code.toUpperCase(), c);
      for (const c of snapshot.giftCodes) {
        if (!c || typeof c !== 'object' || !c.code) continue;
        const key = c.code.toUpperCase();
        const cur = codeMap.get(key);
        if (!cur || restoreMode === 'replace') {
          codeMap.set(key, c);
        } else {
          const maxClaims = Math.max(getGiftMaxClaims(cur), getGiftMaxClaims(c));
          const mergedClaimMap = new Map<string, StoredGiftCodeClaim>();
          for (const cl of [...getGiftClaims(cur), ...getGiftClaims(c)]) {
            if (cl && cl.uid) mergedClaimMap.set(cl.uid, cl);
          }
          const mergedClaims = Array.from(mergedClaimMap.values()).slice(0, maxClaims);
          const merged: StoredGiftCode = {
            ...cur,
            ...c,
            code: key,
            maxClaims: maxClaims > 1 ? maxClaims : cur.maxClaims || c.maxClaims,
            minDepositRequired: Math.max(
              cur.minDepositRequired || 0,
              c.minDepositRequired || 0
            ) || undefined,
            claims: mergedClaims,
          };
          if (mergedClaims.length >= maxClaims && mergedClaims.length > 0) {
            const last = mergedClaims[mergedClaims.length - 1];
            merged.claimedByUid = last.uid;
            merged.claimedByMobile = last.mobile;
            merged.claimedAtMs = last.claimedAtMs;
          }
          codeMap.set(key, merged);
        }
      }
      store.giftCodes = seed100GiftCodes(Array.from(codeMap.values()));
    }

    if (snapshot.paymentConfig && typeof snapshot.paymentConfig === 'object') {
      const cfg = snapshot.paymentConfig;
      if (cfg.upiId) store.paymentConfig.upiId = cfg.upiId;
      if (cfg.upiMerchantName) store.paymentConfig.upiMerchantName = cfg.upiMerchantName;
      if (cfg.usdtTrc20Address) store.paymentConfig.usdtTrc20Address = cfg.usdtTrc20Address;
      if (typeof cfg.usdtRateInr === 'number' && cfg.usdtRateInr > 0) {
        store.paymentConfig.usdtRateInr = cfg.usdtRateInr;
      }
      if (cfg.supportChannelUrl) store.paymentConfig.supportChannelUrl = cfg.supportChannelUrl;
      if (cfg.supportId) store.paymentConfig.supportId = cfg.supportId;
      if (cfg.officialChannelUrl) store.paymentConfig.officialChannelUrl = cfg.officialChannelUrl;
      if (cfg.officialChannelId) store.paymentConfig.officialChannelId = cfg.officialChannelId;
      if (typeof cfg.customDomainUrl === 'string') {
        const cleanDomain = sanitizeCustomDomainUrl(cfg.customDomainUrl);
        if (
          cleanDomain &&
          cleanDomain !== 'https://nexavip.duckdns.org' &&
          cleanDomain !== 'https://nexa-vip-347203283905.asia-southeast1.run.app' &&
          !cleanDomain.includes('maharaj-games.onrender.com') &&
          !cleanDomain.includes('ais-pre-m3senirv5jfpybiofzqbvz-216541795718.asia-southeast1.run.app')
        ) {
          store.paymentConfig.customDomainUrl = cleanDomain;
        }
      }
      if (
        typeof cfg.shortGameUrl === 'string' &&
        cfg.shortGameUrl.trim() &&
        !cfg.shortGameUrl.includes('is.gd/') &&
        cfg.shortGameUrl !== 'https://tinyurl.com/22hgjzvk' &&
        cfg.shortGameUrl !== 'https://tinyurl.com/29wvkhdy'
      ) {
        store.paymentConfig.shortGameUrl = cfg.shortGameUrl.trim();
      }
      if (
        typeof cfg.shortDashboardUrl === 'string' &&
        cfg.shortDashboardUrl.trim() &&
        !cfg.shortDashboardUrl.includes('is.gd/') &&
        cfg.shortDashboardUrl !== 'https://tinyurl.com/273dbyf9' &&
        cfg.shortDashboardUrl !== 'https://tinyurl.com/2d24aa5f'
      ) {
        store.paymentConfig.shortDashboardUrl = cfg.shortDashboardUrl.trim();
      }
    }

    if (Array.isArray(snapshot.registeredIpHashes)) {
      for (const h of snapshot.registeredIpHashes) {
        if (typeof h === 'string' && h) registeredIpHashes.add(h);
      }
    }

    if (
      !process.env.ADMIN_SESSION_SECRET &&
      typeof snapshot.sessionSecret === 'string' &&
      snapshot.sessionSecret.trim().length >= 16
    ) {
      store.sessionSecret = snapshot.sessionSecret.trim();
    }

    store.phoneIndex = {};
    store.referralCodeIndex = {};
    for (const u of Object.values(store.users)) {
      if (u.normalizedPhone) store.phoneIndex[u.normalizedPhone] = u.uid;
      if (u.referralCode) store.referralCodeIndex[u.referralCode.toUpperCase()] = u.uid;
    }

    saveStore('restore');
    const totalDeposits = Object.values(store.deposits).reduce((acc, arr) => acc + arr.length, 0);
    return res.json({
      ok: true,
      restoredUsers: Object.keys(store.users).length,
      restoredDeposits: totalDeposits,
      restoredWithdrawals: store.withdrawals.length,
      storageStatus: getStorageStatus(),
    });
  });

  // ==========================================
  // ADMIN PASSCODE AUTH ROUTES
  // ==========================================

  app.get('/api/admin/status', (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const isAuthed = verifyAdminToken(req.headers.authorization);
    res.json({
      envControlled: envPasscode.length > 0,
      needsSetup: envPasscode.length === 0 && claimedAdminCreds === null,
      authenticated: isAuthed,
      databaseConfigured: DATABASE_URL.length > 0,
      databaseConnected: pgConnected,
    });
  });

  app.post('/api/admin/claim', (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      return res.status(403).json({ error: 'Admin passcode is managed via environment secrets.' });
    }
    if (claimedAdminCreds !== null) {
      return res.status(409).json({ error: 'Admin passcode has already been claimed. Please sign in.' });
    }
    const { passcode } = req.body as { passcode?: unknown };
    if (typeof passcode !== 'string' || passcode.trim().length < 6 || passcode.length > 128) {
      return res.status(400).json({ error: 'Passcode must be between 6 and 128 characters.' });
    }
    claimedAdminCreds = hashSecret(passcode.trim());
    store.adminCreds = claimedAdminCreds;
    saveStore();
    const token = signAdminToken();
    return res.json({ ok: true, token });
  });

  app.post('/api/admin/login', (req, res) => {
    const { passcode } = req.body as { passcode?: unknown };
    if (typeof passcode !== 'string' || !passcode) {
      return res.status(400).json({ error: 'Passcode is required.' });
    }
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(401).json({ error: 'Invalid admin passcode.' });
      }
      return res.json({ ok: true, token: signAdminToken() });
    }
    if (!claimedAdminCreds) {
      return res.status(400).json({ error: 'Admin passcode is not initialized yet.' });
    }
    if (!verifySecret(passcode, claimedAdminCreds)) {
      return res.status(401).json({ error: 'Invalid admin passcode.' });
    }
    return res.json({ ok: true, token: signAdminToken() });
  });

  app.post('/api/admin/change-password', (req, res) => {
    if (!verifyAdminToken(req.headers.authorization)) {
      return res.status(401).json({ error: 'Unauthorized admin session.' });
    }
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      return res.status(400).json({
        error: 'ADMIN_PASSCODE is set in server environment secrets. Update it in AI Studio Secrets.',
      });
    }
    const { currentPasscode, newPasscode } = req.body as {
      currentPasscode?: unknown;
      newPasscode?: unknown;
    };
    if (typeof currentPasscode !== 'string' || typeof newPasscode !== 'string') {
      return res.status(400).json({ error: 'Invalid input.' });
    }
    if (newPasscode.trim().length < 6 || newPasscode.length > 128) {
      return res.status(400).json({ error: 'New passcode must be 6 to 128 characters.' });
    }
    if (!claimedAdminCreds || !verifySecret(currentPasscode, claimedAdminCreds)) {
      return res.status(401).json({ error: 'Current admin passcode is incorrect.' });
    }
    claimedAdminCreds = hashSecret(newPasscode.trim());
    store.adminCreds = claimedAdminCreds;
    saveStore();
    return res.json({ ok: true });
  });

  app.post('/api/email/send', async (req, res) => {
    const { smtpHost, smtpPort, smtpUser, smtpPass, smtpFrom, smtpSecure, to, subject, text } = req.body as {
      smtpHost?: string;
      smtpPort?: number;
      smtpUser?: string;
      smtpPass?: string;
      smtpFrom?: string;
      smtpSecure?: boolean;
      to?: string;
      subject?: string;
      text?: string;
    };

    if (typeof to !== 'string' || !to.includes('@') || typeof subject !== 'string' || typeof text !== 'string') {
      return res.status(400).json({ ok: false, error: 'Valid recipient, subject, and message are required.' });
    }
    if (!smtpHost || !smtpUser || !smtpPass) {
      return res.json({ ok: true, sent: false, simulated: true });
    }
    if (isPrivateOrBlockedHost(smtpHost)) {
      return res.status(400).json({ ok: false, error: 'SMTP host is blocked by security policy.' });
    }
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost.trim(),
        port: Number(smtpPort) || 587,
        secure: Boolean(smtpSecure),
        auth: { user: smtpUser.trim(), pass: smtpPass },
        connectionTimeout: 8000,
      });
      await transporter.sendMail({
        from: (smtpFrom || smtpUser).trim(),
        to: to.trim(),
        subject: subject.slice(0, 160),
        text: text.slice(0, 4000),
      });
      return res.json({ ok: true, sent: true });
    } catch (err) {
      return res.status(502).json({
        ok: false,
        sent: false,
        error: err instanceof Error ? err.message : 'SMTP delivery failed.',
      });
    }
  });

  // Reliable server-side referral link redirects (works for /r/CODE, /ref/CODE, /invite/CODE)
  app.get(['/r/:code', '/ref/:code', '/invite/:code'], (req, res) => {
    const rawCode = String(req.params.code || '').trim();
    const safeCode = rawCode.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
    if (!safeCode) {
      return res.redirect(302, '/');
    }
    return res.redirect(302, `/?ref=${encodeURIComponent(safeCode)}`);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Maharaj Games server running on http://0.0.0.0:${PORT}`);
  });

  // Periodic safety flush to PostgreSQL (recovers from any transient network blip)
  const pgHeartbeatTimer = setInterval(() => {
    if (pgPool && pgConnected) {
      void flushPostgresSync('heartbeat');
    }
  }, 5 * 60 * 1000);
  pgHeartbeatTimer.unref();

  // Graceful shutdown: flush any pending writes before Render/Cloud Run stops the container
  let shuttingDown = false;
  const handleShutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(pgHeartbeatTimer);
    if (pgSyncTimer) {
      clearTimeout(pgSyncTimer);
      pgSyncTimer = null;
    }
    try {
      saveStore('shutdown');
      if (pgPool && pgConnected) {
        await flushPostgresSync('shutdown');
        await pgPool.end().catch(() => undefined);
      }
    } catch (err) {
      console.error(`[maharaj_shutdown] ${signal} flush error:`, err);
    } finally {
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 4000).unref();
    }
  };
  process.on('SIGTERM', () => void handleShutdown('SIGTERM'));
  process.on('SIGINT', () => void handleShutdown('SIGINT'));
}

startServer();
