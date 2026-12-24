import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Banknote,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  CreditCard,
  History,
  Lock,
  PlayCircle,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  Wallet as WalletIcon,
  Zap,
} from 'lucide-react';
import {
  BeneficiaryInfo,
  DEFAULT_PLATFORM_PAYMENT_CONFIG,
  DepositRecord,
  PlatformPaymentConfig,
  TransactionItem,
  UserProfile,
  WithdrawalRequest,
} from '../types';
import { getDepositBonusForAmount } from '../utils/depositBonus';

interface WalletPageProps {
  user: UserProfile;
  phoneToken: string | null;
  tokenSymbol: string;
  transactions: TransactionItem[];
  beneficiaries: BeneficiaryInfo[];
  deposits: DepositRecord[];
  withdrawals?: WithdrawalRequest[];
  paymentConfig: PlatformPaymentConfig;
  initialTab?: 'deposit' | 'withdraw' | 'ledger';
  onUserUpdated: (partial: Partial<UserProfile>) => void;
  onBeneficiariesUpdated: (rows: BeneficiaryInfo[]) => void;
  onDepositsUpdated: (rows: DepositRecord[]) => void;
  onWithdrawalsUpdated?: (rows: WithdrawalRequest[]) => void;
  onTransactionsUpdated?: (rows: TransactionItem[]) => void;
  onRefreshTransactions: () => Promise<void>;
}

const QUICK_DEPOSIT_AMOUNTS = [100, 200, 300, 500, 1000, 2000, 3000, 5000];

interface RazorpaySuccessPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayWindow {
  Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if ((window as unknown as RazorpayWindow).Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector('script[data-razorpay-sdk="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpaySdk = '1';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

// Deterministic pure-SVG QR Matrix generator (zero external image host dependencies)
function DeterministicQrSvg({ payload, size = 180 }: { payload: string; size?: number }) {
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
        const inTopLeft = r < 8 && c < 8;
        const inTopRight = r < 8 && c >= grid - 8;
        const inBotLeft = r >= grid - 8 && c < 8;
        if (inTopLeft || inTopRight || inBotLeft) continue;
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
      width={size}
      height={size}
      viewBox={`0 0 ${vb} ${vb}`}
      className="bg-white p-2.5 rounded-xl border border-slate-200 mx-auto"
      role="img"
      aria-label="Payment QR Code"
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
              fill="#0F172A"
            />
          ) : null
        )
      )}
    </svg>
  );
}

function formatDate(ts: unknown, fallbackMs?: number): string {
  if (typeof fallbackMs === 'number' && fallbackMs > 0) {
    return new Date(fallbackMs).toLocaleString();
  }
  if (!ts) return 'Just now';
  if (typeof ts === 'object' && ts !== null && 'ms' in ts && typeof (ts as { ms?: number }).ms === 'number') {
    return new Date((ts as { ms: number }).ms).toLocaleString();
  }
  return new Date().toLocaleString();
}

export function WalletPage({
  user,
  phoneToken,
  tokenSymbol,
  transactions,
  beneficiaries,
  deposits,
  withdrawals = [],
  paymentConfig = DEFAULT_PLATFORM_PAYMENT_CONFIG,
  initialTab = 'deposit',
  onUserUpdated,
  onBeneficiariesUpdated,
  onDepositsUpdated,
  onWithdrawalsUpdated,
  onTransactionsUpdated,
  onRefreshTransactions,
}: WalletPageProps) {
  const [subTab, setSubTab] = useState<'deposit' | 'withdraw' | 'ledger'>(initialTab);

  // Strictly 2 deposit methods: App Payment (PhonePe / GPay) & CRYPTO
  const [depMethod, setDepMethod] = useState<'UPI' | 'CRYPTO'>('UPI');
  const [upiApp, setUpiApp] = useState<'PhonePe' | 'GPay'>('PhonePe');
  const [depAmount, setDepAmount] = useState<string>('300');
  const [withDepositBonus, setWithDepositBonus] = useState<boolean>(true);
  const [checkoutOpen, setCheckoutOpen] = useState<boolean>(false);
  const [orderSecondsLeft, setOrderSecondsLeft] = useState<number>(900);
  const [cryptoOrderNo, setCryptoOrderNo] = useState<string>('');
  const [depRefId, setDepRefId] = useState<string>('');
  const [depSubmitting, setDepSubmitting] = useState(false);
  const [rzpLoading, setRzpLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Withdraw state — all 3 methods can be bound once each (permanently locked forever)
  const boundByMethod = useMemo(() => {
    const map: Partial<Record<'BANK CARD' | 'UPI' | 'USDT', BeneficiaryInfo>> = {};
    for (const b of beneficiaries) {
      if (!map[b.type]) map[b.type] = b;
    }
    return map;
  }, [beneficiaries]);
  const [wdMethod, setWdMethod] = useState<'BANK CARD' | 'UPI' | 'USDT'>(
    () => beneficiaries[0]?.type || 'BANK CARD'
  );
  const [wdAmount, setWdAmount] = useState<string>('');
  const [wdSubmitting, setWdSubmitting] = useState(false);
  const [showBenForm, setShowBenForm] = useState<boolean>(false);
  const [benAccount, setBenAccount] = useState('');
  const [benBankName, setBenBankName] = useState('');
  const [benHolderName, setBenHolderName] = useState('');
  const [benIfsc, setBenIfsc] = useState('');
  const [benSaving, setBenSaving] = useState(false);
  const [showDepositPopup, setShowDepositPopup] = useState(false);

  // Feedback & Ledger filters
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'Completed' | 'Pending' | 'Processing' | 'Approved' | 'Rejected' | 'Cancelled'
  >('ALL');
  const lastLoggedDepositTabRef = useRef<number>(0);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (boundByMethod[wdMethod]) {
      setShowBenForm(false);
    }
  }, [boundByMethod, wdMethod]);

  const totalApprovedDep = Number(user.totalApprovedDeposits || 0);
  const withdrawUnlocked = totalApprovedDep >= 100;

  // Detect & log when a member clicks Deposit so Admin sees it live
  const notifyDepositClick = async () => {
    if (!phoneToken) return;
    const now = Date.now();
    if (now - lastLoggedDepositTabRef.current < 4000) return;
    lastLoggedDepositTabRef.current = now;
    try {
      const resp = await fetch('/api/phone-user/deposit-click', {
        method: 'POST',
        headers: { Authorization: `Bearer ${phoneToken}` },
      });
      if (resp.ok) {
        const d = (await resp.json()) as { depositClicksCount?: number; lastDepositClickMs?: number };
        onUserUpdated({
          depositClicksCount: d.depositClicksCount,
          lastDepositClickMs: d.lastDepositClickMs,
        });
      }
    } catch {
      // Non-blocking
    }
  };

  useEffect(() => {
    if (subTab === 'deposit') {
      void notifyDepositClick();
    }
  }, [subTab]);

  useEffect(() => {
    if (!phoneToken || (subTab !== 'withdraw' && subTab !== 'deposit')) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void onRefreshTransactions();
      }
    }, 20000);
    return () => window.clearInterval(timer);
  }, [phoneToken, subTab, onRefreshTransactions]);

  useEffect(() => {
    if (!checkoutOpen) return;
    const timer = window.setInterval(() => {
      setOrderSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [checkoutOpen]);

  const activeBeneficiary = useMemo(
    () => boundByMethod[wdMethod] || null,
    [boundByMethod, wdMethod]
  );

  const handleOpenCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const numAmount = Number(depAmount);
    if (!Number.isFinite(numAmount) || numAmount < 100 || numAmount > 50000) {
      setError('Deposit amount must be between ₹100.00 and ₹50,000.00.');
      return;
    }

    void notifyDepositClick();
    setDepRefId('');
    setOrderSecondsLeft(depMethod === 'UPI' ? 15 * 60 : 60 * 60);
    setCryptoOrderNo(`RC${Date.now()}${Math.floor(1000 + Math.random() * 8999)}`);
    setCheckoutOpen(true);
  };

  const handleRazorpayCheckout = async () => {
    setError(null);
    setSuccess(null);

    const numAmount = Number(depAmount);
    if (!Number.isFinite(numAmount) || numAmount < 100 || numAmount > 50000) {
      setError('Deposit amount must be between ₹100.00 and ₹50,000.00.');
      return;
    }

    if (!phoneToken) {
      setError('Please sign in with your mobile account.');
      return;
    }

    setRzpLoading(true);
    try {
      void notifyDepositClick();
      const loaded = await loadRazorpayCheckoutScript();
      const RzpCtor = (window as unknown as RazorpayWindow).Razorpay;
      if (!loaded || !RzpCtor) {
        throw new Error('Unable to load Razorpay Checkout. Please disable blockers or use UPI Scanner.');
      }

      const orderResp = await fetch('/api/razorpay/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${phoneToken}`,
        },
        body: JSON.stringify({
          amount: numAmount,
          bonusClaimRequested: false,
          bonusOptOut: !withDepositBonus,
        }),
      });
      const orderData = (await orderResp.json()) as {
        ok?: boolean;
        keyId?: string;
        orderId?: string;
        amountPaise?: number;
        currency?: string;
        error?: string;
      };
      if (!orderResp.ok || !orderData.ok || !orderData.orderId || !orderData.keyId) {
        throw new Error(orderData.error || 'Could not initialize Razorpay deposit.');
      }

      const rzp = new RzpCtor({
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency || 'INR',
        name: 'Maharaj Games',
        description: `Wallet Deposit ₹${numAmount.toLocaleString()}`,
        order_id: orderData.orderId,
        prefill: {
          contact: user.mobile || '',
          name: user.fullName || `Member ${user.uidNumber}`,
        },
        theme: { color: '#EA580C' },
        handler: async (response: RazorpaySuccessPayload) => {
          try {
            const verifyResp = await fetch('/api/razorpay/verify-payment', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${phoneToken}`,
              },
              body: JSON.stringify(response),
            });
            const verifyData = (await verifyResp.json()) as {
              ok?: boolean;
              deposit?: DepositRecord;
              user?: UserProfile;
              deposits?: DepositRecord[];
              error?: string;
            };
            if (!verifyResp.ok || !verifyData.ok) {
              throw new Error(verifyData.error || 'Payment verification pending webhook confirmation.');
            }
            if (verifyData.user) {
              onUserUpdated(verifyData.user);
            }
            if (verifyData.deposits) {
              onDepositsUpdated(verifyData.deposits);
            }
            await onRefreshTransactions();
            setCheckoutOpen(false);
            setSuccess(
              `Razorpay deposit confirmed! ₹${(
                verifyData.deposit?.totalCredited ?? numAmount
              ).toLocaleString()} added to your wallet.`
            );
          } catch (verifyErr) {
            setError(
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Payment received; automatic credit is syncing.'
            );
          } finally {
            setRzpLoading(false);
          }
        },
        modal: {
          ondismiss: () => {
            setRzpLoading(false);
          },
        },
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Razorpay payment.');
      setRzpLoading(false);
    }
  };

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const numAmount = Number(depAmount);
    if (!Number.isFinite(numAmount) || numAmount < 100 || numAmount > 50000) {
      setError('Deposit amount must be between ₹100.00 and ₹50,000.00.');
      return;
    }

    const cleanRef = depRefId.trim();
    if (depMethod === 'UPI' && !/^\d{12}$/.test(cleanRef)) {
      setError('Enter the exact 12-digit UPI UTR reference number.');
      return;
    }
    if (depMethod === 'CRYPTO' && cleanRef.length < 10) {
      setError('Enter a valid Tron TRC20 transaction hash (min 10 chars).');
      return;
    }

    setDepSubmitting(true);
    try {
      if (!phoneToken) {
        throw new Error('Please sign in with your mobile account.');
      }
      const resp = await fetch('/api/phone-user/deposit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${phoneToken}`,
        },
        body: JSON.stringify({
          method: depMethod,
          channel: depMethod === 'UPI' ? `${upiApp} Scanner` : 'USDT · Tron (TRC20)',
          amount: numAmount,
          referenceId: cleanRef,
          bonusClaimRequested: false,
          bonusOptOut: !withDepositBonus,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        deposit?: DepositRecord;
        user?: UserProfile;
        deposits?: DepositRecord[];
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.deposit) {
        throw new Error(data.error || 'Deposit submission failed.');
      }
      if (data.deposits) onDepositsUpdated(data.deposits);
      await onRefreshTransactions();
      setCheckoutOpen(false);
      setDepRefId('');
      setSuccess(
        `Deposit request submitted (₹${data.deposit.amount.toLocaleString()}${
          data.deposit.bonusAmount > 0 ? ` + ₹${data.deposit.bonusAmount.toLocaleString()} deposit bonus` : ''
        }). Deposits usually credit within 1–5 minutes.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit deposit proof.');
    } finally {
      setDepSubmitting(false);
    }
  };

  const handleSaveBeneficiary = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const existingOfMethod = boundByMethod[wdMethod];
    if (existingOfMethod) {
      setError(`Your ${wdMethod} account (${existingOfMethod.label}) is already permanently bound and locked forever.`);
      return;
    }

    if (!phoneToken) {
      setError('Sign in with your mobile account to bind a beneficiary.');
      return;
    }
    if (benAccount.trim().length < 5) {
      setError('Enter a valid account number, UPI ID, or USDT wallet address.');
      return;
    }

    setBenSaving(true);
    try {
      const resp = await fetch('/api/phone-user/beneficiary', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${phoneToken}`,
        },
        body: JSON.stringify({
          type: wdMethod,
          accountOrAddress: benAccount.trim(),
          bankName: wdMethod === 'BANK CARD' ? benBankName.trim() : undefined,
          holderName: wdMethod === 'BANK CARD' ? benHolderName.trim() : undefined,
          ifscCode: wdMethod === 'BANK CARD' ? benIfsc.trim() : undefined,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        beneficiaries?: BeneficiaryInfo[];
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.beneficiaries) {
        throw new Error(data.error || 'Unable to save beneficiary.');
      }
      onBeneficiariesUpdated(data.beneficiaries);
      setShowBenForm(false);
      setBenAccount('');
      setBenBankName('');
      setBenHolderName('');
      setBenIfsc('');
      setSuccess(`${wdMethod} beneficiary permanently bound & locked.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save beneficiary.');
    } finally {
      setBenSaving(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!withdrawUnlocked) {
      setShowDepositPopup(true);
      return;
    }

    const numAmount = Number(wdAmount);
    const minWithdraw = 200;
    if (!Number.isFinite(numAmount) || numAmount < minWithdraw || numAmount > 200000) {
      setError('Withdrawal amount must be between ₹200.00 and ₹200,000.00.');
      return;
    }
    if (numAmount > user.balance) {
      setError('Requested amount exceeds your withdrawable balance.');
      return;
    }
    if (!phoneToken || !activeBeneficiary) {
      setError(`Please bind your ${wdMethod} payout method first.`);
      return;
    }

    setWdSubmitting(true);
    try {
      const resp = await fetch('/api/phone-user/withdraw', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${phoneToken}`,
        },
        body: JSON.stringify({
          amount: numAmount,
          walletAddress: activeBeneficiary.accountOrAddress,
          accountOrAddress: activeBeneficiary.accountOrAddress,
          beneficiaryId: activeBeneficiary.id,
          beneficiaryLabel: activeBeneficiary.label,
          bankName: activeBeneficiary.bankName,
          holderName: activeBeneficiary.holderName,
          ifscCode: activeBeneficiary.ifscCode,
          methodType: activeBeneficiary.type,
          minWithdrawal: minWithdraw,
          tokenSymbol,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        user?: UserProfile;
        withdrawal?: WithdrawalRequest;
        withdrawals?: WithdrawalRequest[];
        transactions?: TransactionItem[];
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.user) {
        throw new Error(data.error || 'Unable to submit withdrawal.');
      }
      onUserUpdated(data.user);
      if (data.withdrawals) {
        onWithdrawalsUpdated?.(data.withdrawals);
      }
      if (data.transactions) {
        onTransactionsUpdated?.(data.transactions);
      }
      setWdAmount('');
      await onRefreshTransactions();
      setSuccess(
        `Withdrawal request for ₹${numAmount.toLocaleString()} submitted (Pending). Tracking live below.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit withdrawal.');
    } finally {
      setWdSubmitting(false);
    }
  };

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Fallback safely
    }
  };

  const pasteUtrFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const digits = text.replace(/[^\d]/g, '').slice(0, 12);
      if (digits) setDepRefId(digits);
    } catch {
      setError('Clipboard read blocked. Please paste or type the 12-digit UTR manually.');
    }
  };

  const txMs = (item: { createdAt?: unknown; createdAtMs?: number }) => {
    if (typeof item.createdAtMs === 'number' && item.createdAtMs > 0) return item.createdAtMs;
    if (
      item.createdAt &&
      typeof item.createdAt === 'object' &&
      'ms' in item.createdAt &&
      typeof (item.createdAt as { ms?: number }).ms === 'number'
    ) {
      return (item.createdAt as { ms: number }).ms;
    }
    return 0;
  };

  const mergedLedgerRows = useMemo(() => {
    type DisplayTx = TransactionItem & { adminNote?: string };
    const statusRank = (s: string) => {
      if (s === 'Approved' || s === 'Completed' || s === 'Rejected' || s === 'Cancelled') return 3;
      if (s === 'Processing') return 2;
      return 1;
    };
    const byId = new Map<string, DisplayTx>();
    for (const tx of transactions) {
      byId.set(tx.id, { ...tx });
    }
    for (const wd of withdrawals) {
      const dest =
        wd.accountOrAddress ||
        wd.walletAddress ||
        wd.beneficiaryLabel ||
        wd.methodType ||
        'Bank/UPI';
      const existing = byId.get(wd.id);
      const wdMs = wd.createdAtMs || txMs(wd);
      if (!existing) {
        byId.set(wd.id, {
          id: wd.id,
          userId: wd.userId,
          type: 'Withdrawal',
          amount: -Math.abs(wd.amount),
          status: wd.status,
          description: `Withdrawal (${wd.methodType || 'Payout'}) to ${dest}`,
          walletAddress: dest,
          txHash: wd.id,
          createdAt: wd.createdAt || { ms: wdMs },
          createdAtMs: wdMs,
          adminNote: wd.adminNote || undefined,
        });
      } else {
        const useWdStatus = statusRank(wd.status) >= statusRank(existing.status);
        byId.set(wd.id, {
          ...existing,
          amount: -Math.abs(wd.amount),
          status: useWdStatus ? wd.status : existing.status,
          description: existing.description || `Withdrawal (${wd.methodType || 'Payout'}) to ${dest}`,
          walletAddress: existing.walletAddress || dest,
          createdAtMs: existing.createdAtMs || wdMs,
          adminNote: wd.adminNote || undefined,
        });
      }
    }
    return Array.from(byId.values()).sort((a, b) => txMs(b) - txMs(a));
  }, [transactions, withdrawals]);

  const withdrawalRows = useMemo(
    () =>
      mergedLedgerRows.filter(
        (t) => t.type === 'Withdrawal' || t.type === 'Withdrawal Refund'
      ),
    [mergedLedgerRows]
  );

  const filteredTransactions = useMemo(() => {
    return mergedLedgerRows.filter((tx) => {
      const matchesStatus = statusFilter === 'ALL' || tx.status === statusFilter;
      const q = searchTerm.trim().toLowerCase();
      const matchesSearch =
        !q ||
        tx.type.toLowerCase().includes(q) ||
        tx.description.toLowerCase().includes(q) ||
        (tx.adminNote || '').toLowerCase().includes(q) ||
        tx.walletAddress.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [mergedLedgerRows, statusFilter, searchTerm]);

  const numericDepAmount = Number(depAmount) || 0;
  const rawTierBonus = getDepositBonusForAmount(numericDepAmount);
  const selectedDepositBonus = withDepositBonus ? rawTierBonus : 0;
  const estimatedTotalCredit = numericDepAmount >= 100 ? Number((numericDepAmount + selectedDepositBonus).toFixed(2)) : 0;
  const estimatedWagerAdded = numericDepAmount >= 100 ? Number((numericDepAmount + selectedDepositBonus).toFixed(2)) : 0;
  const wagerLeft = Math.max(0, Number(((user.wagerRequired || 0) - (user.totalWagered || 0)).toFixed(2)));
  const usdtAmount = (numericDepAmount / Math.max(1, paymentConfig.usdtRateInr)).toFixed(2);
  const usdtDepositAddress =
    paymentConfig.usdtTrc20Address || '0xe6583E5874F9A52a4A622F8b28Ba6fFB9E8f79Ec';
  const supportUrl = paymentConfig.supportChannelUrl || 'https://t.me/maharajgamessupport';
  const supportId = paymentConfig.supportId || '@maharajgamessupport';

  const formatTimer = (sec: number) => {
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Sub-Navigation: Deposit / Withdraw / History */}
      <div className="bg-white border border-slate-200 rounded-2xl p-2 grid grid-cols-3 gap-2 shadow-sm">
        {(
          [
            { id: 'deposit', label: 'Deposit', icon: ArrowDownToLine },
            {
              id: 'withdraw',
              label:
                withdrawals.length > 0 ? `Withdraw (${withdrawals.length})` : 'Withdraw',
              icon: ArrowUpFromLine,
            },
            { id: 'ledger', label: 'History', icon: History },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSubTab(tab.id);
                setCheckoutOpen(false);
                setError(null);
                setSuccess(null);
              }}
              className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                active ? 'royal-blue-gradient text-white shadow' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Royal Blue Balance Card */}
      <div className="royal-blue-gradient text-white rounded-2xl p-6 flex flex-col justify-between min-h-[124px] shadow-md">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-orange-100">
            <WalletIcon className="w-4 h-4" />
            <span>{subTab === 'withdraw' ? 'Available balance' : 'Balance'}</span>
          </div>
          <button
            type="button"
            onClick={() => void onRefreshTransactions()}
            className="p-2 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            title="Refresh balance"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-end justify-between mt-3">
          <div className="text-3xl sm:text-4xl font-mono font-bold tabular-nums">
            ₹{user.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="font-mono text-xs font-semibold text-orange-100">UID {user.uidNumber}</div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      {/* ======================================================= */}
      {/* DEPOSIT VIEW — STRICTLY 2 WAYS (UPI & CRYPTO PAYMENT)   */}
      {/* ======================================================= */}
      {subTab === 'deposit' && !checkoutOpen && (
        <form onSubmit={handleOpenCheckout} className="space-y-5">
          {/* Separate Christmas Deposit Video Guide (with AI voice) */}
          <div className="rounded-2xl overflow-hidden border border-amber-300/70 bg-[#101c16] text-white shadow-md">
            <div className="px-4 py-2.5 flex items-center justify-between gap-2 border-b border-amber-400/20">
              <div className="flex items-center gap-2 min-w-0">
                <PlayCircle className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="text-xs font-bold tracking-tight truncate">
                  Christmas Deposit Guide (With Voice)
                </span>
              </div>
              <span className="text-[11px] font-medium text-amber-200 whitespace-nowrap shrink-0">
                UPI · USDT · Bonus
              </span>
            </div>
            <video
              controls
              playsInline
              preload="metadata"
              poster="/src/assets/images/xmas_deposit_scene_1_1798076141070.jpg"
              className="w-full aspect-video bg-black block"
            >
              <source src="/assets/videos/deposit_guide_xmas.mp4" type="video/mp4" />
              Your browser does not support video playback.
            </video>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setDepMethod('UPI')}
              className={`relative rounded-2xl p-5 flex flex-col items-center justify-center gap-2.5 border transition-all cursor-pointer ${
                depMethod === 'UPI'
                  ? 'royal-blue-gradient text-white border-blue-700 font-bold shadow-lg'
                  : 'bg-white text-slate-900 border-slate-200 hover:border-orange-400 shadow-sm'
              }`}
            >
              <div className="w-12 h-12 rounded-2xl bg-sky-600 text-white font-bold text-sm flex items-center justify-center shadow">
                UPI
              </div>
              <span className="text-sm font-bold">App Payment</span>
              <span className={`text-[11px] ${depMethod === 'UPI' ? 'text-orange-100' : 'text-slate-500'}`}>
                PhonePe / GPay QR Scanners
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDepMethod('CRYPTO')}
              className={`relative rounded-2xl p-5 flex flex-col items-center justify-center gap-2.5 border transition-all cursor-pointer ${
                depMethod === 'CRYPTO'
                  ? 'royal-blue-gradient text-white border-blue-700 font-bold shadow-lg'
                  : 'bg-white text-slate-900 border-slate-200 hover:border-orange-400 shadow-sm'
              }`}
            >
              <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white font-mono font-bold text-lg flex items-center justify-center shadow">
                ₮
              </div>
              <span className="text-sm font-bold">Crypto Payment</span>
              <span className={`text-[11px] ${depMethod === 'CRYPTO' ? 'text-orange-100' : 'text-slate-500'}`}>
                USDT Scanner &amp; Copy Address
              </span>
            </button>
          </div>

          {/* Deposit Amount & Quick Chips */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Banknote className="w-4 h-4 text-orange-700" />
                <span>Deposit amount</span>
              </div>
              {depMethod === 'CRYPTO' && (
                <span className="text-xs font-mono font-bold text-emerald-700 tabular-nums">
                  ≈ {usdtAmount} USDT (1 USDT = ₹{paymentConfig.usdtRateInr})
                </span>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2.5">
              {QUICK_DEPOSIT_AMOUNTS.map((amt) => {
                const selected = Number(depAmount) === amt;
                const tierBonus = getDepositBonusForAmount(amt);
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setDepAmount(String(amt))}
                    className={`relative py-2 px-1.5 rounded-xl font-mono border cursor-pointer transition-colors tabular-nums flex flex-col items-center justify-center gap-0.5 ${
                      selected
                        ? 'royal-blue-gradient text-white border-orange-700 shadow'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-orange-400'
                    }`}
                  >
                    <span className="text-xs font-bold">
                      ₹{amt >= 1000 ? `${amt / 1000}K` : amt}
                    </span>
                      <span
                        className={`text-[10px] font-bold leading-none ${
                          !withDepositBonus
                            ? selected
                              ? 'text-orange-100/75'
                              : 'text-slate-400'
                            : selected
                            ? 'text-amber-100'
                            : 'text-emerald-700'
                        }`}
                      >
                        {withDepositBonus ? `+₹${tierBonus.toLocaleString()}` : 'No bonus'}
                      </span>
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-orange-700">₹</span>
              <input
                type="number"
                min={100}
                max={50000}
                step="1"
                required
                value={depAmount}
                onChange={(e) => setDepAmount(e.target.value)}
                placeholder="100.00 - 50,000.00"
                className="w-full pl-9 pr-4 py-3 rounded-xl bg-slate-50 border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:border-orange-600"
              />
            </div>

            {/* Bonus Option Toggle: With Deposit Bonus vs Without Bonus */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-700">Choose Deposit Bonus Option</div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setWithDepositBonus(true)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    withDepositBonus
                      ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-400 text-emerald-950 shadow-xs'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-extrabold">With Deposit Bonus</span>
                    <span className="text-[11px] font-mono font-black text-emerald-700 tabular-nums">
                      +₹{rawTierBonus.toLocaleString()}
                    </span>
                  </div>
                  <div className="text-[11px] text-emerald-800/80 mt-0.5">
                    Extra bonus cash · 1× wager on total
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setWithDepositBonus(false)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    !withDepositBonus
                      ? 'bg-orange-50 border-orange-500 ring-1 ring-orange-400 text-orange-950 shadow-xs'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-extrabold">Without Bonus</span>
                    <span className="text-[11px] font-mono font-bold text-orange-700">
                      +₹0
                    </span>
                  </div>
                  <div className="text-[11px] text-orange-900/75 mt-0.5">
                    Lower wager · Deposit amount only
                  </div>
                </button>
              </div>
            </div>

            {/* Pre-Deposit Wager & Credit Breakdown */}
            {numericDepAmount >= 100 && (
              <div className="grid grid-cols-2 gap-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="space-y-0.5">
                  <div className="text-[11px] font-semibold text-slate-500">Total Credited</div>
                  <div className="text-base font-mono font-black text-emerald-700 tabular-nums">
                    ₹{estimatedTotalCredit.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                    ₹{numericDepAmount.toLocaleString()} + ₹{selectedDepositBonus.toLocaleString()} bonus
                  </div>
                </div>
                <div className="space-y-0.5 border-l border-slate-200 pl-3">
                  <div className="text-[11px] font-semibold text-slate-500">Wager Added After Deposit</div>
                  <div className="text-base font-mono font-black text-amber-700 tabular-nums">
                    ₹{estimatedWagerAdded.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-[10px] text-slate-500 tabular-nums">
                    Total wager left after: ₹{(wagerLeft + estimatedWagerAdded).toFixed(2)}
                  </div>
                </div>
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1.5 leading-relaxed">
              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-orange-700" />
                <span>Deposit Rules &amp; Bonus Tiers</span>
              </div>
              <p>
                Deposits are usually credited within <strong className="text-slate-900">1–5 minutes</strong>. Minimum ₹100 total approved deposit unlocks withdrawals. Bonus tiers:{' '}
                <strong className="text-slate-900 tabular-nums">
                  ₹100→+₹28 · ₹200→+₹56 · ₹300→+₹80 · ₹500→+₹100 · ₹1K→+₹200 · ₹2K→+₹350 · ₹3K→+₹500 · ₹5K→+₹1,250
                </strong>
                .
              </p>
              <p>
                Any deposit issue? Contact Telegram{' '}
                <a
                  href={supportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-orange-700 font-bold underline"
                >
                  {supportId}
                </a>
                .
              </p>
            </div>

            {depMethod === 'UPI' && paymentConfig.razorpayEnabled ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={rzpLoading}
                  onClick={() => void handleRazorpayCheckout()}
                  className="w-full py-3.5 px-4 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-lg"
                >
                  <Zap className="w-4 h-4" />
                  {rzpLoading
                    ? 'Opening Razorpay...'
                    : `Instant Pay ₹${numericDepAmount.toLocaleString()} (Auto-Credit)`}
                </button>
                <button
                  type="submit"
                  className="w-full py-3.5 px-4 rounded-full royal-blue-gradient text-white font-bold text-sm hover:opacity-95 cursor-pointer shadow"
                >
                  UPI QR Scanner (₹{numericDepAmount.toLocaleString()})
                </button>
              </div>
            ) : (
              <button
                type="submit"
                className="w-full py-3.5 rounded-full royal-blue-gradient text-white font-bold text-sm hover:opacity-95 cursor-pointer shadow"
              >
                Proceed to {depMethod === 'UPI' ? 'App Payment' : 'Crypto Payment'} (₹{numericDepAmount.toLocaleString()})
              </button>
            )}
          </div>

          {/* Deposit History */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Deposit history</h3>
              <span className="text-xs text-slate-500">{deposits.length} records</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4">UTR / TxHash</th>
                    <th className="py-3 px-4 text-right">Total Credit</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {deposits.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-500">
                        No deposits submitted yet.
                      </td>
                    </tr>
                  ) : (
                    deposits.slice(0, 12).map((d) => (
                      <tr key={d.id}>
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {d.method} <span className="text-slate-500 font-normal">({d.channel})</span>
                        </td>
                        <td className="py-3 px-4 font-mono text-orange-700 max-w-[160px] truncate">{d.referenceId}</td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                          ₹{d.totalCredited.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold">
                          <span
                            className={
                              d.status === 'Completed'
                                ? 'text-emerald-600'
                                : d.status === 'Pending'
                                ? 'text-amber-600'
                                : d.status === 'Cancelled'
                                ? 'text-slate-500'
                                : 'text-red-600'
                            }
                          >
                            {d.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </form>
      )}

      {/* ======================================================= */}
      {/* CHECKOUT SCREEN 1: APP PAYMENT (PHONEPE / GPAY SCANNER) */}
      {/* ======================================================= */}
      {subTab === 'deposit' && checkoutOpen && depMethod === 'UPI' && (
        <form onSubmit={handleDepositSubmit} className="max-w-md mx-auto bg-white border border-slate-200 rounded-2xl p-5 space-y-5 text-slate-900 shadow-xl">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setCheckoutOpen(false)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <span className="text-sm font-bold text-slate-900">App Payment</span>
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 rounded-full bg-orange-50 border border-orange-200 text-orange-700 text-[10px] font-bold hover:bg-orange-100"
            >
              Customer Service
            </a>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-2xl font-mono font-bold text-slate-900 tabular-nums">
              <span>₹{numericDepAmount.toFixed(2)}</span>
              <button
                type="button"
                onClick={() => void copyText('amount', numericDepAmount.toFixed(2))}
                className="text-slate-500 hover:text-orange-700 cursor-pointer"
                title="Copy amount"
              >
                {copiedKey === 'amount' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <span className="font-mono font-bold text-sm text-rose-600 tabular-nums">
              {formatTimer(orderSecondsLeft)}
            </span>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-800">• Select App Payment Method</div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { id: 'PhonePe' as const, label: 'PhonePe' },
                { id: 'GPay' as const, label: 'GPay' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setUpiApp(m.id)}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    upiApp === m.id
                      ? m.id === 'PhonePe'
                        ? 'bg-[#5F259F] text-white border-[#5F259F] shadow'
                        : 'royal-blue-gradient text-white border-blue-700 shadow'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:text-slate-900'
                  }`}
                >
                  <QrCode className="w-4 h-4 shrink-0" />
                  <span className="truncate">{m.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-800">
              • App Payment Scanner ({upiApp})
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 sm:p-5 text-center space-y-3 text-white">
              {upiApp === 'PhonePe' ? (
                <div className="bg-black rounded-2xl inline-block overflow-hidden border border-purple-500/30 shadow-xl">
                  <img
                    src="/assets/aistudio/IMG_20261217_143921_134_23efa147.jpg"
                    alt="PhonePe App Payment Scanner — Mr Thejus M"
                    referrerPolicy="no-referrer"
                    className="w-60 max-h-[380px] object-contain rounded-xl mx-auto bg-black"
                  />
                </div>
              ) : (
                <div className="bg-black rounded-2xl inline-block overflow-hidden">
                  <img
                    src="/assets/aistudio/image_f2047f20_badb91ba.jpg"
                    alt="GPay App Payment Scanner"
                    referrerPolicy="no-referrer"
                    className="w-60 h-68 object-contain rounded-xl mx-auto bg-black"
                  />
                </div>
              )}
              <div className="flex items-center justify-center gap-2 text-xs font-mono text-white bg-slate-900 py-2 px-3 rounded-lg border border-slate-700">
                <span className="truncate">{paymentConfig.upiId || '8129383423@ibl'}</span>
                <button
                  type="button"
                  onClick={() => void copyText('upi', paymentConfig.upiId || '8129383423@ibl')}
                  className="text-slate-300 hover:text-white shrink-0 cursor-pointer"
                >
                  {copiedKey === 'upi' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="text-[11px] text-slate-300 space-y-1 leading-relaxed">
                <div>1. Scan this {upiApp} QR or copy the UPI ID above ({paymentConfig.upiId || '8129383423@ibl'}).</div>
                <div>2. Pay exact ₹{numericDepAmount.toFixed(2)}, then paste the 12-digit UTR below.</div>
                <div>3. Deposits usually credit within 1–5 minutes. Help: {supportId}</div>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-800">• Input UTR / Paste UTR</div>
            <div className="text-[11px] text-rose-600 font-medium">
              Please enter or paste the exact 12-digit UTR number to verify your payment.
            </div>
            <div className="flex items-center gap-2 bg-slate-50 rounded-full p-1.5 pl-4 border border-slate-300">
              <input
                type="text"
                inputMode="numeric"
                maxLength={12}
                required
                value={depRefId}
                onChange={(e) => setDepRefId(e.target.value.replace(/[^\d]/g, '').slice(0, 12))}
                placeholder="Input 12 digits here"
                className="flex-1 bg-transparent text-xs font-mono text-slate-900 placeholder-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void pasteUtrFromClipboard()}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-orange-700 hover:bg-orange-600 text-white text-xs font-bold cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                Paste
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <div className="text-[10px] font-semibold text-slate-500">
                {withDepositBonus ? 'Credit (With Bonus)' : 'Credit (No Bonus)'}
              </div>
              <div className="font-mono font-black text-emerald-700 tabular-nums">
                ₹{estimatedTotalCredit.toFixed(2)}
              </div>
            </div>
            <div className="border-l border-slate-200 pl-3">
              <div className="text-[10px] font-semibold text-slate-500">Wager Added</div>
              <div className="font-mono font-black text-amber-700 tabular-nums">
                ₹{estimatedWagerAdded.toFixed(2)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCheckoutOpen(false)}
              className="col-span-1 py-3 rounded-xl bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={depSubmitting || depRefId.length !== 12}
              className="col-span-2 py-3 rounded-xl royal-blue-gradient text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {depSubmitting
                ? 'Submitting...'
                : depRefId.length === 12
                ? 'Submit UTR Proof'
                : 'Submit (Enter 12-digit UTR)'}
            </button>
          </div>
        </form>
      )}

      {/* ======================================================= */}
      {/* CHECKOUT SCREEN 2: CRYPTO USDT TRC20                    */}
      {/* ======================================================= */}
      {subTab === 'deposit' && checkoutOpen && depMethod === 'CRYPTO' && (
        <form onSubmit={handleDepositSubmit} className="max-w-md mx-auto bg-white border border-slate-200 text-slate-900 rounded-2xl p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-teal-600 text-white font-bold text-sm flex items-center justify-center">
                ₮
              </span>
              <span className="font-bold text-slate-900">USDT</span>
            </div>
            <button
              type="button"
              onClick={() => setCheckoutOpen(false)}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              ← Back
            </button>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Order No:</span>
            <span className="font-mono font-semibold text-slate-800">{cryptoOrderNo}</span>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-center space-y-3">
            <div className="flex items-baseline justify-center gap-1.5">
              <span className="text-4xl font-mono font-bold text-slate-900 tabular-nums">{usdtAmount}</span>
              <span className="text-xs font-semibold text-orange-700">(USDT)</span>
            </div>
            <button
              type="button"
              onClick={() => void copyText('usdtAmt', usdtAmount)}
              className="w-full py-2.5 rounded-lg royal-blue-gradient text-white text-xs font-semibold cursor-pointer"
            >
              {copiedKey === 'usdtAmt' ? 'Copied USDT Amount!' : 'Copy'}
            </button>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-center space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-600" />
              USDT Deposit Scanner
            </div>

            <DeterministicQrSvg payload={usdtDepositAddress} size={176} />

            <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 break-all">
              {usdtDepositAddress}
            </div>

            <button
              type="button"
              onClick={() => void copyText('trcAddr', usdtDepositAddress)}
              className="w-full py-2.5 rounded-lg royal-blue-gradient text-white text-xs font-bold cursor-pointer"
            >
              {copiedKey === 'trcAddr'
                ? 'Address Copied — Complete Payment & Paste TxHash!'
                : 'Copy Address & Pay'}
            </button>

            <div className="pt-2 border-t border-slate-200">
              <div className="text-2xl font-mono font-bold text-slate-800 tabular-nums">
                {formatTimer(orderSecondsLeft)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Usually credits within 1–5 minutes
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Enter Tron TRC20 TxHash
            </label>
            <input
              type="text"
              required
              value={depRefId}
              onChange={(e) => setDepRefId(e.target.value)}
              placeholder="Paste TRC20 Transaction Hash..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:border-orange-600"
            />
            <div className="grid grid-cols-2 gap-2 text-xs p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <div className="text-[10px] font-semibold text-slate-500">
                  {withDepositBonus ? 'Credit (With Bonus)' : 'Credit (No Bonus)'}
                </div>
                <div className="font-mono font-black text-emerald-700 tabular-nums">
                  ₹{estimatedTotalCredit.toFixed(2)}
                </div>
              </div>
              <div className="border-l border-slate-200 pl-3">
                <div className="text-[10px] font-semibold text-slate-500">Wager Added</div>
                <div className="font-mono font-black text-amber-700 tabular-nums">
                  ₹{estimatedWagerAdded.toFixed(2)}
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={depSubmitting}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {depSubmitting ? 'Submitting Proof...' : `Submit USDT Proof (₹${numericDepAmount.toLocaleString()})`}
            </button>
          </div>
        </form>
      )}

      {/* ======================================================= */}
      {/* WITHDRAW VIEW (₹100 DEPOSIT RULE + SINGLE LOCKED METHOD)*/}
      {/* ======================================================= */}
      {subTab === 'withdraw' && (
        <div className="space-y-5">
          {/* Separate Christmas Withdrawal Video Guide (with AI voice) */}
          <div className="rounded-2xl overflow-hidden border border-amber-300/70 bg-[#101c16] text-white shadow-md">
            <div className="px-4 py-2.5 flex items-center justify-between gap-2 border-b border-amber-400/20">
              <div className="flex items-center gap-2 min-w-0">
                <PlayCircle className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="text-xs font-bold tracking-tight truncate">
                  Christmas Withdrawal Guide (With Voice)
                </span>
              </div>
              <span className="text-[11px] font-medium text-amber-200 whitespace-nowrap shrink-0">
                Bank · UPI · USDT
              </span>
            </div>
            <video
              controls
              playsInline
              preload="metadata"
              poster="/src/assets/images/xmas_withdraw_scene_1_1798076138991.jpg"
              className="w-full aspect-video bg-black block"
            >
              <source src="/assets/videos/withdrawal_guide_xmas.mp4" type="video/mp4" />
              Your browser does not support video playback.
            </video>
          </div>

          {/* 3 Method Tabs: BANK CARD / UPI / USDT (Bind each 1 time, permanently locked) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-orange-800 bg-orange-50 border border-orange-200 rounded-xl px-3.5 py-2">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-orange-700 shrink-0" />
                Bind all 3 payout methods (1 time each, permanently locked forever). Choose any bound method below to withdraw.
              </span>
              <span className="font-mono text-orange-700">
                {Object.keys(boundByMethod).length}/3 bound
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {(['BANK CARD', 'UPI', 'USDT'] as const).map((method) => {
                const active = wdMethod === method;
                const isBound = Boolean(boundByMethod[method]);
                return (
                  <button
                    key={method}
                    type="button"
                    onClick={() => {
                      setWdMethod(method);
                      setShowBenForm(false);
                      setBenAccount('');
                      setBenBankName('');
                      setBenHolderName('');
                      setBenIfsc('');
                      setError(null);
                    }}
                    className={`py-4 px-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      active
                        ? 'royal-blue-gradient text-white border-blue-700 font-bold shadow'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-orange-400 shadow-sm'
                    }`}
                  >
                    <CreditCard className="w-5 h-5" />
                    <span className="text-xs font-bold tracking-wide">{method}</span>
                    <span
                      className={`text-[10px] font-semibold inline-flex items-center gap-1 ${
                        active
                          ? 'text-orange-100'
                          : isBound
                          ? 'text-emerald-600'
                          : 'text-slate-400'
                      }`}
                    >
                      {isBound ? (
                        <>
                          <Lock className="w-2.5 h-2.5" />
                          Bound
                        </>
                      ) : (
                        'Not bound'
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Beneficiary Card (Per-Method Permanent One-Time Binding) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
            {activeBeneficiary ? (
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs text-slate-500 font-semibold">
                    Locked {activeBeneficiary.type} Beneficiary
                  </div>
                  <div className="text-sm font-bold text-slate-900">{activeBeneficiary.label}</div>
                  {activeBeneficiary.type === 'BANK CARD' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono text-slate-700 pt-1">
                      <div>
                        <span className="text-slate-500">Bank:</span>{' '}
                        <span className="text-slate-900 font-semibold">{activeBeneficiary.bankName || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Holder:</span>{' '}
                        <span className="text-slate-900 font-semibold">{activeBeneficiary.holderName || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">A/C No:</span>{' '}
                        <span className="text-orange-700 font-bold">{activeBeneficiary.accountOrAddress}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">IFSC:</span>{' '}
                        <span className="text-slate-900 font-bold">{activeBeneficiary.ifscCode || '—'}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs font-mono font-bold text-orange-700">
                      {activeBeneficiary.accountOrAddress}
                    </div>
                  )}
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
                  <Lock className="w-3.5 h-3.5" />
                  Permanently Bound &amp; Locked
                </span>
              </div>
            ) : !showBenForm ? (
              <div className="text-center space-y-2 py-2">
                <button
                  type="button"
                  onClick={() => setShowBenForm(true)}
                  className="w-full py-6 rounded-xl border border-dashed border-orange-300 hover:border-orange-600 bg-orange-50/40 flex flex-col items-center justify-center gap-2 text-orange-700 cursor-pointer"
                >
                  <Plus className="w-6 h-6" />
                  <span className="text-xs font-bold">
                    {wdMethod === 'BANK CARD'
                      ? 'Bind your Bank Account (Permanent)'
                      : wdMethod === 'UPI'
                      ? 'Bind your UPI ID (Permanent)'
                      : 'Bind your USDT TRC20 Address (Permanent)'}
                  </span>
                </button>
                <p className="text-[11px] text-rose-600 font-medium">
                  Bind carefully: each method (Bank Card, UPI, USDT) can be saved only 1 time permanently and cannot be edited or removed later.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSaveBeneficiary} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900">Bind {wdMethod} Beneficiary (One-Time Lock)</h4>
                  <button
                    type="button"
                    onClick={() => setShowBenForm(false)}
                    className="text-xs text-slate-500 hover:text-slate-900 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                {wdMethod === 'BANK CARD' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={benBankName}
                      onChange={(e) => setBenBankName(e.target.value)}
                      placeholder="Bank Name"
                      className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-orange-600"
                    />
                    <input
                      type="text"
                      required
                      value={benHolderName}
                      onChange={(e) => setBenHolderName(e.target.value)}
                      placeholder="Account Holder Name"
                      className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-orange-600"
                    />
                    <input
                      type="text"
                      required
                      value={benIfsc}
                      onChange={(e) => setBenIfsc(e.target.value)}
                      placeholder="IFSC Code"
                      className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-slate-900 uppercase focus:outline-none focus:border-orange-600"
                    />
                  </div>
                )}

                <input
                  type="text"
                  required
                  value={benAccount}
                  onChange={(e) => setBenAccount(e.target.value)}
                  placeholder={
                    wdMethod === 'BANK CARD'
                      ? 'Bank Account Number'
                      : wdMethod === 'UPI'
                      ? 'UPI ID (e.g. name@okaxis)'
                      : 'USDT Wallet Address (TRC20)'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:border-orange-600"
                />

                <button
                  type="submit"
                  disabled={benSaving}
                  className="px-5 py-2.5 rounded-xl royal-blue-gradient text-white font-bold text-xs cursor-pointer shadow"
                >
                  {benSaving ? 'Locking Method...' : `Save & Lock ${wdMethod}`}
                </button>
              </form>
            )}
          </div>

          <form onSubmit={handleWithdrawSubmit} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm">
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-orange-700">₹</span>
              <input
                type="number"
                min={200}
                max={200000}
                step="0.01"
                required
                value={wdAmount}
                onChange={(e) => setWdAmount(e.target.value)}
                placeholder="Please enter the amount"
                className="w-full pl-9 pr-4 py-3.5 rounded-full bg-slate-50 border border-slate-300 text-sm font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-600"
              />
            </div>

            {/* Side-by-side Withdrawable Balance & Wager Amount Left */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-slate-500 truncate">Withdrawable balance</div>
                  <div className="text-base font-mono font-black text-slate-900 tabular-nums">
                    ₹{user.balance.toFixed(2)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setWdAmount(String(user.balance))}
                  className="px-3 py-1 rounded-lg border border-orange-600 text-orange-700 hover:bg-orange-50 text-xs font-bold cursor-pointer shrink-0"
                >
                  All
                </button>
              </div>

              <div
                className={`p-3 rounded-xl border ${
                  wagerLeft > 0
                    ? 'bg-amber-50 border-amber-300'
                    : 'bg-emerald-50 border-emerald-300'
                }`}
              >
                <div className={`text-[11px] font-semibold truncate ${wagerLeft > 0 ? 'text-amber-800' : 'text-emerald-800'}`}>
                  Wager amount left
                </div>
                <div className="flex items-baseline justify-between gap-1.5">
                  <span
                    className={`text-base font-mono font-black tabular-nums ${
                      wagerLeft > 0 ? 'text-amber-900' : 'text-emerald-700'
                    }`}
                  >
                    ₹{wagerLeft.toFixed(2)}
                  </span>
                  <span
                    className={`text-[10px] font-bold shrink-0 ${
                      wagerLeft > 0 ? 'text-amber-700' : 'text-emerald-600'
                    }`}
                  >
                    {wagerLeft > 0 ? 'Pending' : 'Ready'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-0.5">
              <span className="text-slate-600">Withdrawal amount received</span>
              <span className="font-mono font-bold text-orange-700 tabular-nums">
                ₹{(Number(wdAmount) || 0).toFixed(2)}
              </span>
            </div>

            {wagerLeft > 0 && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                <div className="font-bold text-amber-800">Wager Requirement Active</div>
                <div>
                  Need to bet{' '}
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    ₹{wagerLeft.toFixed(2)}
                  </span>{' '}
                  more across games before withdrawing.
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={wdSubmitting || !activeBeneficiary}
              className="w-full py-3.5 rounded-full royal-blue-gradient text-white font-bold text-sm hover:opacity-95 disabled:opacity-50 cursor-pointer shadow"
            >
              {wdSubmitting
                ? 'Submitting Withdrawal...'
                : !activeBeneficiary
                ? 'Bind Payout Method First'
                : 'Withdraw'}
            </button>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1.5 leading-relaxed">
              <div>◆ Withdraw time: <span className="text-orange-700 font-mono font-bold">00:00–23:59</span> · Range: <span className="text-orange-700 font-mono font-bold">₹200.00–₹200,000.00</span></div>
              <div>◆ Bind Bank Card, UPI, or USDT once each — permanently locked forever. Choose any bound method above to withdraw.</div>
              <div>◆ Binding a Bank Account or UPI ID is also required before redeeming any gift code.</div>
              <div>◆ Withdrawals are usually credited within <strong className="text-slate-900">10–30 minutes</strong> (up to 24h max for bank delays).</div>
              <div>
                ◆ Customer Support:{' '}
                <a
                  href={supportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-orange-700 font-bold underline"
                >
                  {supportId}
                </a>
              </div>
            </div>
          </form>

          {/* Withdrawal History */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Withdrawal history</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Destination</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {withdrawalRows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-500">
                        No withdrawal requests yet.
                      </td>
                    </tr>
                  ) : (
                    withdrawalRows.map((tx) => {
                      const isRefund = tx.type === 'Withdrawal Refund' || tx.amount > 0;
                      const statusLabel =
                        tx.status === 'Approved'
                          ? 'Approved (Paid)'
                          : tx.status === 'Rejected'
                          ? 'Rejected (Refunded)'
                          : tx.status;
                      return (
                        <tr key={tx.id}>
                          <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                            {formatDate(tx.createdAt, tx.createdAtMs)}
                          </td>
                          <td className="py-3 px-4 text-slate-900">
                            <div>{tx.description}</div>
                            {tx.adminNote && (
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Note: {tx.adminNote}
                              </div>
                            )}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                              isRefund ? 'text-emerald-600' : 'text-orange-700'
                            }`}
                          >
                            {isRefund ? '+' : '-'}₹
                            {Math.abs(tx.amount).toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold whitespace-nowrap">
                            <span
                              className={
                                tx.status === 'Approved' || tx.status === 'Completed'
                                  ? 'text-emerald-600'
                                  : tx.status === 'Processing'
                                  ? 'text-orange-600'
                                  : tx.status === 'Pending'
                                  ? 'text-amber-600'
                                  : tx.status === 'Cancelled'
                                  ? 'text-slate-500'
                                  : 'text-red-600'
                              }
                            >
                              {statusLabel}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* FULL HISTORY LEDGER                                     */}
      {/* ======================================================= */}
      {subTab === 'ledger' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900">Transaction History</h2>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search..."
                  className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-orange-600"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
                {(['ALL', 'Completed', 'Pending', 'Processing', 'Approved', 'Rejected', 'Cancelled'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      statusFilter === status
                        ? 'royal-blue-gradient text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {status === 'ALL' ? 'All' : status}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                  <th className="py-3 px-6 font-medium">Date</th>
                  <th className="py-3 px-6 font-medium">Type</th>
                  <th className="py-3 px-6 font-medium">Details</th>
                  <th className="py-3 px-6 font-medium text-right">Amount</th>
                  <th className="py-3 px-6 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500 text-sm">
                      No matching transactions found.
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-6 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                        {formatDate(tx.createdAt, tx.createdAtMs)}
                      </td>
                      <td className="py-3 px-6 font-medium text-slate-900 whitespace-nowrap">{tx.type}</td>
                      <td className="py-3 px-6 text-xs text-slate-600 max-w-xs truncate">{tx.description}</td>
                      <td
                        className={`py-3 px-6 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          tx.amount > 0 ? 'text-emerald-600' : tx.amount < 0 ? 'text-rose-600' : 'text-slate-600'
                        }`}
                      >
                        {tx.amount > 0
                          ? `+₹${Math.abs(tx.amount).toFixed(2)}`
                          : tx.amount < 0
                          ? `-₹${Math.abs(tx.amount).toFixed(2)}`
                          : '₹0.00'}
                      </td>
                      <td className="py-3 px-6 text-right whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            tx.status === 'Completed' || tx.status === 'Approved'
                              ? 'text-emerald-600'
                              : tx.status === 'Processing'
                              ? 'text-orange-600'
                              : tx.status === 'Pending'
                              ? 'text-amber-600'
                              : tx.status === 'Cancelled'
                              ? 'text-slate-500'
                              : 'text-red-600'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {/* Centered Deposit Verification Popup Modal on Withdraw */}
      {showDepositPopup && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="withdraw-deposit-modal-title"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white border border-slate-200 p-6 text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 mx-auto rounded-full bg-amber-50 border-4 border-amber-100 text-amber-500 flex items-center justify-center">
              <span className="text-3xl font-black leading-none">!</span>
            </div>
            <div className="space-y-1.5">
              <h3 id="withdraw-deposit-modal-title" className="text-lg font-extrabold text-slate-900">
                Withdrawal Verification Required
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                To verify your payout channel and unlock instant withdrawals, a minimum deposit of{' '}
                <strong className="text-[#EA580C] font-mono">₹100.00</strong> is required first.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setShowDepositPopup(false)}
                className="py-2.5 rounded-full border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                Later
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDepositPopup(false);
                  setSubTab('deposit');
                  setDepAmount('100');
                }}
                className="py-2.5 rounded-full royal-blue-gradient text-white text-xs font-bold shadow hover:opacity-95 cursor-pointer"
              >
                Deposit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
