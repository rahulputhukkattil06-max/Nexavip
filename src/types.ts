export type AppLanguage = 'en' | 'hi';

export type TransactionType =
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

export type TransactionStatus =
  | 'Completed'
  | 'Pending'
  | 'Processing'
  | 'Approved'
  | 'Rejected'
  | 'Cancelled';

export interface BeneficiaryInfo {
  id: string;
  type: 'BANK CARD' | 'UPI' | 'USDT';
  label: string;
  accountOrAddress: string;
  bankName?: string;
  holderName?: string;
  ifscCode?: string;
  boundAtMs?: number;
}

export interface DepositRecord {
  id: string;
  userId: string;
  userName?: string;
  userUidNumber?: string;
  userMobile?: string;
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

export interface GameBetRecord {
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

export interface GiftClaimEntry {
  code: string;
  amount: number;
  claimedAtMs: number;
}

export interface GiftCodeClaimEntry {
  uid: string;
  uidNumber?: string;
  mobile?: string;
  claimedAtMs: number;
}

export interface GiftCodeRecord {
  code: string;
  amount: number;
  minDepositRequired?: number;
  maxClaims?: number;
  claims?: GiftCodeClaimEntry[];
  label?: string;
  claimedByUid?: string;
  claimedByMobile?: string;
  claimedAtMs?: number;
}

export interface VipHistoryEntry {
  id: string;
  title: string;
  subtitle: string;
  expChange: number;
  createdAtMs: number;
}

export interface PlatformPaymentConfig {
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
  razorpayEnabled?: boolean;
  razorpayKeyId?: string;
  hasRazorpaySecret?: boolean;
  hasRazorpayWebhookSecret?: boolean;
}

export interface AuthLogEntry {
  id: string;
  userId: string;
  uidNumber: string;
  phoneNumber: string;
  fullName: string;
  event: 'register' | 'login' | 'remember-login' | 'logout';
  timestampMs: number;
  ipHash?: string;
}

export interface DailyArchiveRecord {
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

export interface Member365Record {
  uid: string;
  uidNumber: string;
  fullName: string;
  mobile: string;
  referralCode: string;
  referredBy?: string;
  referredByName?: string;
  balance: number;
  vipLevel: number;
  vipExp: number;
  banned: boolean;
  isOnline: boolean;
  createdAtMs: number;
  lastLoginAtMs: number;
  lastLogoutAtMs: number;
  logins365: number;
  depositsCount365: number;
  approvedDepositsCount365: number;
  approvedDepositsAmount365: number;
  pendingDepositsAmount365: number;
  depositClicksCount: number;
  withdrawalsCount365: number;
  approvedWithdrawalsCount365: number;
  approvedWithdrawalsAmount365: number;
  pendingWithdrawalsAmount365: number;
  betsCount365: number;
  wageredAmount365: number;
  payoutAmount365: number;
  netProfitLoss365: number;
  referralsCount365: number;
  utrsCount365: number;
  beneficiariesCount: number;
  beneficiariesSummary: string;
}

export interface Member365DetailPayload {
  member: UserProfile;
  stats365: Member365Record;
  beneficiaries: Array<{
    id: string;
    type: string;
    label?: string;
    bankName?: string;
    holderName?: string;
    accountOrAddress: string;
    ifscCode?: string;
    createdAtMs?: number;
  }>;
  deposits: DepositRecord[];
  withdrawals: WithdrawalRequest[];
  gameBets: Array<{
    id: string;
    gameId: string;
    periodId: string;
    selection: string;
    amount: number;
    multiplier: number;
    payout: number;
    status: 'Won' | 'Lost' | 'Pending';
    resultSummary?: string;
    createdAtMs: number;
  }>;
  transactions: Array<{
    id: string;
    type: string;
    amount: number;
    status: string;
    notes?: string;
    createdAtMs: number;
  }>;
  authLogs: AuthLogEntry[];
  referrals: Array<{
    uid: string;
    fullName: string;
    bonusEarned: number;
    joinedAtMs: number;
  }>;
}

export interface Archive365Payload {
  windowDays: number;
  fromDateStr: string;
  toDateStr: string;
  summary: {
    totalUsers: number;
    registrations365: number;
    logins365: number;
    depositsCount365: number;
    approvedDepositsCount365: number;
    approvedDepositsAmount365: number;
    withdrawalsCount365: number;
    approvedWithdrawalsCount365: number;
    approvedWithdrawalsAmount365: number;
    betsCount365: number;
    wageredAmount365: number;
    payoutAmount365: number;
    activeDaysCount: number;
  };
  dailyRecords: DailyArchiveRecord[];
  memberRecords?: Member365Record[];
}

export interface AdminLiveBetEntry {
  id: string;
  userId: string;
  userName: string;
  userUidNumber: string;
  userMobile: string;
  gameId: string;
  periodId: string;
  selection: string;
  amount: number;
  multiplier: number;
  payout: number;
  status: 'Won' | 'Lost' | 'Pending';
  resultSummary?: string;
  createdAtMs: number;
}

export interface AdminReferralActivityEntry {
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
}

export interface AdminLiveSummary {
  onlineCount: number;
  totalUsers: number;
  registeredToday: number;
  betsToday: number;
  wageredToday: number;
  wageredTotal: number;
  totalBetsCount: number;
  totalReferrals: number;
}

export interface WeeklyCardState {
  tier: 300 | 1000 | 3000;
  dailyReward: number;
  purchasedAtMs: number;
  daysClaimed: number;
  lastClaimDate: string;
}

export interface KeralaTicketEntry {
  id: string;
  lotteryName: string;
  drawCode: string;
  ticketNumber: string;
  amount: number;
  status: 'Won' | 'Lost' | 'Pending';
  payout: number;
  createdAtMs: number;
}

export interface UserProfile {
  uid: string;
  uidNumber: string;
  fullName: string;
  email: string;
  country: string;
  mobile: string;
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
  isOnline?: boolean;
  lastAuthEvent?: 'register' | 'login' | 'remember-login' | 'logout';
  preferredLanguage?: AppLanguage;
  depositClicksCount: number;
  lastDepositClickMs: number;
  vipExp: number;
  vipLevel: number;
  vipHistory: VipHistoryEntry[];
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
  validSubordinatesCount?: number;
  points?: number;
  claimedPointChests?: number[];
  completedSocialMissions?: string[];
  claimedWeeklyDepositTiers?: number[];
  weeklyDepositAmount?: number;
  weeklyCard?: WeeklyCardState | null;
  claimedAgentInviteTiers?: number[];
  claimedBettingTasks?: string[];
  betByCategoryToday?: Record<string, number>;
  betByCategoryWeek?: Record<string, number>;
  dailyLossAmount?: number;
  lossReliefLastDate?: string;
  rebateAccrued?: number;
  totalRebateClaimed?: number;
  rebateTodayAmount?: number;
  wingoWinStreak?: number;
  claimedStreakTiers?: string[];
  keralaTickets?: KeralaTicketEntry[];
  apkBonusClaimed?: boolean;
  dailyGiftLastDate: string;
  giftClaims?: GiftClaimEntry[];
  referralCode: string;
  referredBy: string;
  referralCount: number;
  referralEarnings: number;
  boostCountToday: number;
  boostLastDate: string;
  banned: boolean;
  emailVerified: boolean;
  registrationIpHash: string;
  createdAt?: unknown;
  createdAtMs?: number;
  updatedAt?: unknown;
  beneficiaries?: BeneficiaryInfo[];
  submittedUtrs?: string[];
  pendingResetOtp?: { code: string; expiresAtMs: number };
  referredByName?: string;
}

export interface TransactionItem {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  status: TransactionStatus;
  description: string;
  walletAddress: string;
  txHash: string;
  createdAt?: unknown;
  createdAtMs?: number;
  updatedAt?: unknown;
}

export interface ReferralEntry {
  uid: string;
  uidNumber?: string;
  fullName: string;
  bonusEarned: number;
  totalApprovedDeposits?: number;
  totalWagered?: number;
  qualifiedValidSubordinate?: boolean;
  vipLevel?: number;
  joinedAt?: unknown;
  joinedAtMs?: number;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  targetAudience: string;
  priceUsd: number;
  priceBnb: number;
  durationDays: number;
  miningSpeed: number;
  adFree: boolean;
  dailyBoostLimit: number;
  features: string[];
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WithdrawalRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userUidNumber?: string;
  userMobile?: string;
  userBalance?: number;
  totalApprovedDeposits?: number;
  amount: number;
  walletAddress: string;
  methodType?: 'BANK CARD' | 'UPI' | 'USDT' | string;
  accountOrAddress?: string;
  bankName?: string;
  holderName?: string;
  ifscCode?: string;
  beneficiaryLabel?: string;
  beneficiaries?: BeneficiaryInfo[];
  status: 'Pending' | 'Processing' | 'Approved' | 'Rejected';
  adminNote: string;
  createdAt?: unknown;
  createdAtMs?: number;
  updatedAt?: unknown;
}

export interface PaymentProof {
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
  createdAt?: unknown;
  createdAtMs?: number;
  updatedAt?: unknown;
}

export interface GlobalSettings {
  baseMiningReward: number;
  miningCycleHours: number;
  referralBonus: number;
  minWithdrawal: number;
  boostMinReward: number;
  boostMaxReward: number;
  dailyBoostLimit: number;
  requireEmailVerification: boolean;
  ipRegistrationLimit: boolean;
  unityAdsEnabled: boolean;
  unityAndroidGameId: string;
  unityIosGameId: string;
  unityRewardedPlacementId: string;
  unityInterstitialPlacementId: string;
  unityTestMode: boolean;
  customWebAdCode: string;
  adDurationSeconds: number;
  updatedAt?: unknown;
}

export interface AppearanceSettings {
  siteName: string;
  tokenSymbol: string;
  footerText: string;
  logoUrl: string;
  bannerUrl: string;
  updatedAt?: unknown;
}

export interface ManualGateway {
  id: string;
  name: string;
  network: string;
  address: string;
  instructions: string;
  enabled: boolean;
}

export interface PaymentGatewaysSettings {
  metamaskEnabled: boolean;
  bscRecipientAddress: string;
  bscChainId: string;
  bscNetworkName: string;
  manualGateways: ManualGateway[];
  updatedAt?: unknown;
}

export interface AdminCredentialsSettings {
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
  smtpSecure: boolean;
  unityS2sSecret: string;
  bscScanApiKey: string;
  totalRevenueUsd: number;
  updatedAt?: unknown;
}

export type AppPage =
  | 'home'
  | 'activity'
  | 'wheel'
  | 'promotion'
  | 'account'
  | 'vip'
  | 'wallet'
  | 'service'
  | 'gifts'
  | 'notifications'
  | 'guide'
  | 'about'
  | 'admin';

export const DEFAULT_GLOBAL_SETTINGS: GlobalSettings = {
  baseMiningReward: 50,
  miningCycleHours: 6,
  referralBonus: 0,
  minWithdrawal: 200,
  boostMinReward: 1,
  boostMaxReward: 5,
  dailyBoostLimit: 3,
  requireEmailVerification: false,
  ipRegistrationLimit: false,
  unityAdsEnabled: false,
  unityAndroidGameId: '',
  unityIosGameId: '',
  unityRewardedPlacementId: 'Rewarded_Android',
  unityInterstitialPlacementId: 'Interstitial_Android',
  unityTestMode: true,
  customWebAdCode: '',
  adDurationSeconds: 30,
};

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = {
  siteName: 'Maharaj Games',
  tokenSymbol: 'INR',
  footerText: '© 2026 Maharaj Games. All rights reserved.',
  logoUrl: '/assets/aistudio/image_4243d2a8_e88c2b70.jpg',
  bannerUrl: '/src/assets/images/maharaj_welcome_banner_1797422718678.jpg',
};

export const DEFAULT_PLATFORM_PAYMENT_CONFIG: PlatformPaymentConfig = {
  upiId: '8129383423@ibl',
  upiMerchantName: 'Maharaj Games',
  usdtTrc20Address: '0xe6583E5874F9A52a4A622F8b28Ba6fFB9E8f79Ec',
  usdtRateInr: 86,
  supportChannelUrl: 'https://t.me/maharajgamessupport',
  supportId: '@maharajgamessupport',
  officialChannelUrl: 'https://t.me/maharajoffical',
  officialChannelId: '@maharajoffical',
  customDomainUrl: 'https://maharajgames.online',
  shortGameUrl: 'https://tinyurl.com/28npyrta',
  shortDashboardUrl: 'https://tinyurl.com/2dncghqg',
  razorpayEnabled: false,
  razorpayKeyId: '',
  hasRazorpaySecret: false,
  hasRazorpayWebhookSecret: false,
};

export const DEFAULT_PAYMENT_GATEWAYS: PaymentGatewaysSettings = {
  metamaskEnabled: false,
  bscRecipientAddress: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
  bscChainId: '0x38',
  bscNetworkName: 'BNB Smart Chain Mainnet',
  manualGateways: [],
};

export const DEFAULT_ADMIN_CREDENTIALS: AdminCredentialsSettings = {
  smtpHost: '',
  smtpPort: 587,
  smtpUser: '',
  smtpPass: '',
  smtpFrom: 'noreply@maharajgames.app',
  smtpSecure: false,
  unityS2sSecret: '',
  bscScanApiKey: '',
  totalRevenueUsd: 0,
};

export const DEFAULT_PLANS: Omit<SubscriptionPlan, 'createdAt' | 'updatedAt'>[] = [];
