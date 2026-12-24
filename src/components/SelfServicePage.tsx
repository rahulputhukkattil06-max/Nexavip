import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  CreditCard,
  ExternalLink,
  Gamepad2,
  Headphones,
  KeyRound,
  Lock,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { SupportChat } from './SupportChat';
import {
  AppearanceSettings,
  BeneficiaryInfo,
  PlatformPaymentConfig,
  UserProfile,
} from '../types';

interface SelfServicePageProps {
  user: UserProfile;
  phoneToken: string | null;
  appearance: AppearanceSettings;
  paymentConfig: PlatformPaymentConfig;
  beneficiaries: BeneficiaryInfo[];
  onBack: () => void;
  onBeneficiariesUpdated?: (rows: BeneficiaryInfo[]) => void;
}

export function SelfServicePage({
  user,
  phoneToken,
  appearance,
  paymentConfig,
  beneficiaries,
  onBack,
}: SelfServicePageProps) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [otpSending, setOtpSending] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [newPwd, setNewPwd] = useState('');
  const [pwdUpdating, setPwdUpdating] = useState(false);
  const [copiedSupport, setCopiedSupport] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const supportId = paymentConfig.supportId || '@maharajgamessupport';
  const supportUrl = paymentConfig.supportChannelUrl || 'https://t.me/maharajgamessupport';

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = window.setInterval(() => {
      setOtpCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [otpCooldown]);

  const copySupportId = async () => {
    try {
      await navigator.clipboard.writeText(supportId);
      setCopiedSupport(true);
      window.setTimeout(() => setCopiedSupport(false), 1500);
    } catch {
      // Safe fallback
    }
  };

  const handleSendOtp = async () => {
    setNotice(null);
    setOtpSending(true);
    try {
      const resp = await fetch('/api/phone-auth/send-reset-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: user.mobile }),
      });
      const d = (await resp.json()) as { ok?: boolean; message?: string; error?: string };
      if (!resp.ok || !d.ok) {
        setNotice({ type: 'error', text: d.error || 'Unable to send OTP.' });
        return;
      }
      setOtpCooldown(30);
      setNotice({
        type: 'success',
        text: d.message || `Verification OTP sent to ${user.mobile}. Enter the 6-digit code below.`,
      });
    } catch {
      setNotice({ type: 'error', text: 'Network error while sending OTP.' });
    } finally {
      setOtpSending(false);
    }
  };

  const handlePasswordChange = async () => {
    setNotice(null);
    if (!/^\d{6}$/.test(otp.trim())) {
      setNotice({ type: 'error', text: 'Please enter the 6-digit OTP verification code.' });
      return;
    }
    if (newPwd.length < 6) {
      setNotice({ type: 'error', text: 'New password must be at least 6 characters.' });
      return;
    }
    setPwdUpdating(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (phoneToken) {
        headers.Authorization = `Bearer ${phoneToken}`;
      }
      const resp = await fetch('/api/phone-auth/reset-password', {
        method: 'POST',
        headers,
        body: JSON.stringify({ mobile: user.mobile, otp: otp.trim(), newPassword: newPwd }),
      });
      const d = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !d.ok) {
        setNotice({ type: 'error', text: d.error || 'Failed to update password.' });
        return;
      }
      setOtp('');
      setNewPwd('');
      setNotice({ type: 'success', text: 'OTP verified & login password updated successfully!' });
    } catch {
      setNotice({ type: 'error', text: 'Network error while updating password.' });
    } finally {
      setPwdUpdating(false);
    }
  };

  const items = [
    { key: 'dep', label: 'Deposit Not Received', icon: Wallet },
    { key: 'wd', label: 'Withdrawal problem', icon: Wallet },
    { key: 'bound', label: 'Bound Withdrawal Accounts (All 3 · Permanent)', icon: CreditCard },
    { key: 'pwd', label: 'Change ID Login Password (OTP Verified)', icon: Lock },
    { key: 'bot', label: `Telegram Support (${supportId})`, icon: Headphones },
    { key: 'game', label: 'Game Problems', icon: Gamepad2 },
  ];

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-[#EA580C] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Self Service Center
        </button>
        <span className="text-xs font-mono font-semibold text-[#EA580C]">UID {user.uidNumber}</span>
      </div>

      {/* Welcome Banner */}
      <div className="royal-blue-gradient rounded-2xl p-5 flex items-center gap-4 text-white shadow-md">
        <img
          src={appearance.logoUrl}
          alt={appearance.siteName}
          referrerPolicy="no-referrer"
          className="w-14 h-14 rounded-2xl object-cover border-2 border-white shrink-0 bg-white"
        />
        <div>
          <div className="text-xs font-bold tracking-wider text-orange-100 uppercase">
            Settings &amp; Support Services
          </div>
          <div className="text-base font-extrabold text-white mt-0.5">
            {appearance.siteName} Customer Support
          </div>
        </div>
      </div>

      <SupportChat phoneToken={phoneToken} />

      {/* Direct @maharajgamessupport Telegram Support Box */}
      <div className="bg-white border border-orange-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
        <div className="space-y-0.5">
          <div className="text-xs font-bold text-[#EA580C]">Telegram Online Customer Support</div>
          <div className="text-sm font-mono font-bold text-slate-900 flex items-center gap-2">
            <span>{supportId}</span>
            <button
              type="button"
              onClick={() => void copySupportId()}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[11px] text-slate-700 hover:text-[#EA580C] cursor-pointer"
            >
              {copiedSupport ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              {copiedSupport ? 'Copied' : 'Copy ID'}
            </button>
          </div>
          <div className="text-[11px] text-slate-500">
            Deposit/withdrawal support — click below to open Telegram directly.
          </div>
        </div>
        <a
          href={supportUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl royal-blue-gradient text-white font-extrabold text-xs whitespace-nowrap shadow-sm"
        >
          <Headphones className="w-4 h-4" />
          Open Telegram
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* White Self Service Menu Card */}
      <div className="bg-white text-slate-900 border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-slate-200 font-bold text-slate-900 text-base">
          Self Service
        </div>

        <div className="divide-y divide-slate-100">
          {items.map((item) => {
            const Icon = item.icon;
            const open = activeKey === item.key;
            return (
              <div key={item.key}>
                <button
                  type="button"
                  onClick={() => setActiveKey(open ? null : item.key)}
                  className="w-full px-5 py-4 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer text-left"
                >
                  <span className="inline-flex items-center gap-3 text-sm font-medium text-slate-800">
                    <span className="w-8 h-8 rounded-full bg-orange-50 text-[#EA580C] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    {item.label}
                  </span>
                  <ChevronRight className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-90' : ''}`} />
                </button>

                {open && (
                  <div className="px-5 pb-4 pt-1 bg-slate-50 text-xs text-slate-600 space-y-2.5">
                    {item.key === 'dep' && (
                      <p>
                        Deposits usually credit within <strong>1–5 minutes</strong> once approved. Need help? Contact Telegram{' '}
                        <a href={supportUrl} target="_blank" rel="noopener noreferrer" className="text-[#EA580C] font-bold underline">
                          {supportId}
                        </a>.
                      </p>
                    )}
                    {item.key === 'wd' && (
                      <p>
                        Minimum ₹100 approved deposit is required to unlock withdrawals. Approved withdrawals usually credit within <strong>10–30 minutes</strong> (up to <strong>24 hours maximum</strong> if a bank issue occurs). Any issue? Contact Telegram{' '}
                        <a href={supportUrl} target="_blank" rel="noopener noreferrer" className="text-[#EA580C] font-bold underline">
                          {supportId}
                        </a>.
                      </p>
                    )}
                    {item.key === 'bound' && (
                      <div className="space-y-2">
                        <p className="text-slate-700 font-semibold">
                          You can bind Bank Card, UPI, and USDT once each on UID {user.uidNumber}. Every bound method stays saved permanently forever and cannot be edited or removed.
                        </p>
                        <div className="space-y-2 font-mono text-[11px]">
                          {(['BANK CARD', 'UPI', 'USDT'] as const).map((method) => {
                            const ben = beneficiaries.find((b) => b.type === method);
                            return (
                              <div
                                key={method}
                                className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-0.5"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-[#EA580C]">{method}</span>
                                  <span
                                    className={
                                      ben
                                        ? 'text-emerald-600 font-bold'
                                        : 'text-slate-400 font-semibold'
                                    }
                                  >
                                    {ben ? 'Bound & Locked' : 'Not bound yet'}
                                  </span>
                                </div>
                                {ben && (
                                  <>
                                    <div className="text-slate-900 font-semibold break-all">
                                      {ben.accountOrAddress}
                                    </div>
                                    {ben.type === 'BANK CARD' && (
                                      <div className="text-slate-500">
                                        {ben.bankName || '—'} · {ben.holderName || '—'} · IFSC {ben.ifscCode || '—'}
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {item.key === 'pwd' && (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
                          <span>
                            Registered Mobile: <strong className="font-mono text-slate-900">{user.mobile}</strong>
                          </span>
                          <button
                            type="button"
                            disabled={otpSending || otpCooldown > 0}
                            onClick={() => void handleSendOtp()}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {otpSending
                              ? 'Sending...'
                              : otpCooldown > 0
                              ? `Resend (${otpCooldown}s)`
                              : 'Send OTP'}
                          </button>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <div className="relative flex-1">
                            <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={otp}
                              onChange={(e) => setOtp(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                              placeholder="6-digit OTP"
                              className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-mono"
                            />
                          </div>
                          <input
                            type="password"
                            value={newPwd}
                            onChange={(e) => setNewPwd(e.target.value)}
                            placeholder="New password (min 6 chars)"
                            className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900"
                          />
                          <button
                            type="button"
                            disabled={pwdUpdating}
                            onClick={() => void handlePasswordChange()}
                            className="px-4 py-2 rounded-lg bg-orange-700 hover:bg-orange-800 text-white font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {pwdUpdating ? 'Updating...' : 'Verify & Update'}
                          </button>
                        </div>
                      </div>
                    )}
                    {(item.key === 'bot' || item.key === 'game') && (
                      <div className="space-y-2">
                        <p>
                          Provide your UID ({user.uidNumber}) when contacting Telegram Support{' '}
                          <strong>{supportId}</strong>.
                        </p>
                        <a
                          href={supportUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-700 hover:bg-orange-800 text-white font-semibold"
                        >
                          Contact {supportId} on Telegram
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
