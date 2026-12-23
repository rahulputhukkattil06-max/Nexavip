import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Headphones,
  KeyRound,
  Lock,
  Phone,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { AppearanceSettings, AppLanguage, GlobalSettings, UserProfile } from '../types';
import { getCopy } from '../utils/i18n';

const COUNTRY_CODES = [
  { code: '+91', label: '+91 (IN)' },
  { code: '+1', label: '+1 (US/CA)' },
  { code: '+44', label: '+44 (UK)' },
  { code: '+971', label: '+971 (UAE)' },
  { code: '+65', label: '+65 (SG)' },
  { code: '+62', label: '+62 (ID)' },
  { code: '+63', label: '+63 (PH)' },
  { code: '+234', label: '+234 (NG)' },
  { code: '+55', label: '+55 (BR)' },
  { code: '+49', label: '+49 (DE)' },
  { code: '+61', label: '+61 (AU)' },
  { code: '+81', label: '+81 (JP)' },
];

interface AuthViewProps {
  appearance: AppearanceSettings;
  globalSettings: GlobalSettings;
  referralCodeFromUrl: string;
  referrerUidFromUrl?: string;
  supportChannelUrl?: string;
  language: AppLanguage;
  onToggleLanguage: () => void;
  onPhoneAuthSuccess: (token: string, user: UserProfile, rememberToken?: string) => void;
}

export function AuthView({
  appearance,
  globalSettings,
  referralCodeFromUrl,
  referrerUidFromUrl = '',
  supportChannelUrl = 'https://t.me/maharajgamessupport',
  language,
  onToggleLanguage,
  onPhoneAuthSuccess,
}: AuthViewProps) {
  const t = getCopy(language).auth;
  const [mode, setMode] = useState<'register' | 'login' | 'reset'>(
    referralCodeFromUrl || referrerUidFromUrl ? 'register' : 'login'
  );
  const [countryCode, setCountryCode] = useState('+91');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSending, setOtpSending] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [newPassword, setNewPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [refCode, setRefCode] = useState(
    referralCodeFromUrl || (referrerUidFromUrl ? `MG${referrerUidFromUrl}` : '')
  );
  const [agreedPrivacy, setAgreedPrivacy] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (referralCodeFromUrl || referrerUidFromUrl) {
      setRefCode(referralCodeFromUrl || (referrerUidFromUrl ? `MG${referrerUidFromUrl}` : ''));
      setMode((prev) => (prev === 'reset' ? prev : 'register'));
    }
  }, [referralCodeFromUrl, referrerUidFromUrl]);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

  const switchMode = (nextMode: 'register' | 'login' | 'reset') => {
    setMode(nextMode);
    setError(null);
    setInfoMessage(null);
  };

  const getFullPhoneNumber = () => {
    const cleaned = mobile.trim();
    if (cleaned.startsWith('+')) return cleaned;
    return `${countryCode}${cleaned.replace(/^0+/, '')}`;
  };

  const handlePhoneLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (mobile.replace(/[^\d]/g, '').length < 7) {
      setError('Please enter your registered mobile number.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const resp = await fetch('/api/phone-auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobile: getFullPhoneNumber(),
          password,
          rememberMe,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        token?: string;
        rememberToken?: string;
        user?: UserProfile;
        error?: string;
      };
      if (!resp.ok || !data.token || !data.user) {
        setError(data.error || 'Unable to sign in.');
        return;
      }
      onPhoneAuthSuccess(data.token, data.user, rememberMe ? data.rememberToken : undefined);
    } catch {
      setError('Network error while signing in. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handlePhoneRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (mobile.replace(/[^\d]/g, '').length < 7) {
      setError('Please enter a valid mobile number (7–15 digits).');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!agreedPrivacy) {
      setError('Please accept the Privacy Agreement to register.');
      return;
    }

    const selectedCountry = COUNTRY_CODES.find((c) => c.code === countryCode)?.label || '+91 (IN)';
    setLoading(true);
    try {
      const resp = await fetch('/api/phone-auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobile: getFullPhoneNumber(),
          country: selectedCountry,
          password,
          referralCode: refCode.trim(),
          referrerUid: referrerUidFromUrl.trim(),
          rememberMe,
          enforceIpLimit: globalSettings.ipRegistrationLimit,
          referralBonus: globalSettings.referralBonus,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        token?: string;
        rememberToken?: string;
        user?: UserProfile;
        error?: string;
      };
      if (!resp.ok || !data.token || !data.user) {
        setError(data.error || 'Unable to register.');
        return;
      }
      onPhoneAuthSuccess(data.token, data.user, rememberMe ? data.rememberToken : undefined);
    } catch {
      setError('Network error while registering. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetOtp = async () => {
    setError(null);
    setInfoMessage(null);

    if (mobile.replace(/[^\d]/g, '').length < 7) {
      setError('Please enter your registered mobile number first.');
      return;
    }

    setOtpSending(true);
    try {
      const resp = await fetch('/api/phone-auth/send-reset-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: getFullPhoneNumber() }),
      });
      const data = (await resp.json()) as { ok?: boolean; message?: string; error?: string };
      if (!resp.ok || !data.ok) {
        setError(data.error || 'Unable to send OTP.');
        return;
      }
      setOtpCooldown(30);
      setInfoMessage(
        data.message || `6-digit OTP sent to ${getFullPhoneNumber()}. Enter the OTP to reset password.`
      );
    } catch {
      setError('Network error while sending OTP.');
    } finally {
      setOtpSending(false);
    }
  };

  const handlePhoneResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (mobile.replace(/[^\d]/g, '').length < 7) {
      setError('Please enter your registered mobile number.');
      return;
    }
    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Please enter the 6-digit OTP sent to your number.');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const resp = await fetch('/api/phone-auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobile: getFullPhoneNumber(),
          otp: otp.trim(),
          newPassword,
        }),
      });
      const data = (await resp.json()) as { ok?: boolean; message?: string; error?: string };
      if (!resp.ok || !data.ok) {
        setError(data.error || 'Unable to update password.');
        return;
      }
      setInfoMessage(data.message || 'Password updated! Sign in with your mobile number.');
      setOtp('');
      setNewPassword('');
      setMode('login');
    } catch {
      setError('Network error while resetting password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF7ED] text-[#0F172A] flex flex-col">
      {/* Royal Blue Top Header */}
      <div className="bg-gradient-to-r from-[#9A3412] via-[#EA580C] to-[#F97316] py-5 px-4 sm:px-6 shadow-md">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {mode !== 'login' ? (
              <button
                type="button"
                onClick={() => switchMode('login')}
                aria-label="Back to Login"
                className="p-1.5 rounded-lg text-orange-100 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : null}
            <img
              src={appearance.logoUrl}
              alt={appearance.siteName}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover border-2 border-white/70 shrink-0 bg-white shadow"
            />
            <div>
              <div className="text-lg font-extrabold tracking-tight text-white">
                {appearance.siteName}
              </div>
              <div className="text-[11px] text-orange-100 font-medium">
                {mode === 'register'
                  ? t.registerHeadline
                  : mode === 'login'
                  ? t.loginHeadline
                  : t.resetHeadline}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleLanguage}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 border border-white/30 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{language === 'en' ? 'EN' : 'हिन्दी'}</span>
          </button>
        </div>

        <div className="max-w-md mx-auto mt-3">
          <p className="text-xs text-orange-100">
            {mode === 'register'
              ? t.registerSub
              : mode === 'login'
              ? t.loginSub
              : t.resetSub}
          </p>
        </div>
      </div>

      {/* Main Centered Mobile-First Card */}
      <div className="flex-1 max-w-md w-full mx-auto px-4 py-6 flex flex-col justify-start space-y-5">
        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-2xl shadow-xs">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'login' || mode === 'reset'
                ? 'royal-blue-gradient text-white shadow-xs'
                : 'text-slate-500 hover:text-[#EA580C]'
            }`}
          >
            {t.loginTab}
          </button>
          <button
            type="button"
            onClick={() => switchMode('register')}
            className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'register'
                ? 'royal-blue-gradient text-white shadow-xs'
                : 'text-slate-500 hover:text-[#EA580C]'
            }`}
          >
            {t.registerTab}
          </button>
        </div>

        {mode === 'register' && (
          <div className="space-y-2">
            {(referralCodeFromUrl || referrerUidFromUrl) && (
              <div className="px-4 py-2.5 rounded-xl bg-orange-50 border border-orange-200 text-[#C2410C] text-xs font-semibold flex items-center justify-between gap-2">
                <span>
                  Invited by Referral {referralCodeFromUrl || `MG${referrerUidFromUrl}`}
                </span>
                <span className="font-mono text-[11px] bg-orange-100 px-2 py-0.5 rounded text-[#EA580C]">
                  Invite Linked
                </span>
              </div>
            )}
            <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{t.signupBonusTag}</span>
            </div>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5 leading-relaxed">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
            <span>{error}</span>
          </div>
        )}

        {infoMessage && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5 leading-relaxed">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{infoMessage}</span>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-lg">
          {mode === 'register' && (
            <form noValidate onSubmit={handlePhoneRegister} className="space-y-4">
              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-1.5">
                  <Phone className="w-4 h-4 text-[#EA580C]" />
                  <span>{t.phoneLabel}</span>
                </label>
                <div className="flex gap-2">
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="w-28 px-2.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[#F97316]"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder={t.phonePlaceholder}
                    className="flex-1 px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#F97316]"
                  />
                </div>
              </div>

              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-1.5">
                  <Lock className="w-4 h-4 text-[#EA580C]" />
                  <span>{t.setPasswordLabel}</span>
                </label>
                <div className="relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.setPasswordPlaceholder}
                    className="w-full pl-3.5 pr-10 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#F97316]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-1.5">
                  <Lock className="w-4 h-4 text-[#EA580C]" />
                  <span>{t.confirmPasswordLabel}</span>
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPwd ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t.confirmPasswordPlaceholder}
                    className="w-full pl-3.5 pr-10 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#F97316]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPwd((v) => !v)}
                    aria-label="Toggle confirm password visibility"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showConfirmPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-1.5">
                  <ShoppingBag className="w-4 h-4 text-[#EA580C]" />
                  <span>{t.inviteCodeLabel}</span>
                </label>
                <input
                  type="text"
                  value={refCode}
                  onChange={(e) => setRefCode(e.target.value)}
                  placeholder={t.inviteCodePlaceholder}
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#F97316]"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-600 cursor-pointer select-none">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={agreedPrivacy}
                  onClick={() => setAgreedPrivacy((v) => !v)}
                  className={`w-5 h-5 rounded flex items-center justify-center border transition-colors ${
                    agreedPrivacy
                      ? 'bg-[#EA580C] border-[#EA580C] text-white'
                      : 'bg-white border-slate-300 text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <span>
                  {t.agreePrefix}{' '}
                  <span className="text-[#EA580C] font-semibold">{t.privacyLink}</span>
                </span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-full royal-blue-gradient text-white font-extrabold text-sm hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer shadow-lg"
              >
                {loading ? t.registeringBtn : t.registerBtn}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {mode === 'login' && (
            <form noValidate onSubmit={handlePhoneLogin} className="space-y-4">
              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-1.5">
                  <Phone className="w-4 h-4 text-[#EA580C]" />
                  <span>{t.phoneLabel}</span>
                </label>
                <div className="flex gap-2">
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="w-28 px-2.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[#F97316]"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder={t.phonePlaceholder}
                    className="flex-1 px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#F97316]"
                  />
                </div>
              </div>

              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-1.5">
                  <Lock className="w-4 h-4 text-[#EA580C]" />
                  <span>{t.passwordLabel}</span>
                </label>
                <div className="relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.passwordPlaceholder}
                    className="w-full pl-3.5 pr-10 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#F97316]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-600 cursor-pointer select-none">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={rememberMe}
                  onClick={() => setRememberMe((v) => !v)}
                  className={`w-5 h-5 rounded-full flex items-center justify-center border transition-colors ${
                    rememberMe
                      ? 'bg-[#EA580C] border-[#EA580C] text-white'
                      : 'bg-white border-slate-300 text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <span>{t.rememberPassword}</span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-full royal-blue-gradient text-white font-extrabold text-sm hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer shadow-lg"
              >
                {loading ? t.loggingInBtn : t.loginBtn}
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => switchMode('register')}
                className="w-full py-3 rounded-full border border-orange-300 text-[#EA580C] hover:bg-orange-50 text-sm font-bold cursor-pointer"
              >
                {t.registerTab}
              </button>

              <div className="pt-2 grid grid-cols-2 gap-4 text-center">
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="flex flex-col items-center gap-1.5 text-xs text-slate-600 hover:text-[#EA580C] cursor-pointer"
                >
                  <span className="w-10 h-10 rounded-full bg-orange-50 border border-orange-200 flex items-center justify-center text-[#EA580C]">
                    <Lock className="w-4 h-4" />
                  </span>
                  <span>{t.forgotPasswordLink}</span>
                </button>

                <a
                  href={supportChannelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center gap-1.5 text-xs text-slate-600 hover:text-[#EA580C]"
                >
                  <span className="w-10 h-10 rounded-full bg-orange-50 border border-orange-200 flex items-center justify-center text-[#EA580C]">
                    <Headphones className="w-4 h-4" />
                  </span>
                  <span>{t.customerService}</span>
                </a>
              </div>
            </form>
          )}

          {mode === 'reset' && (
            <form noValidate onSubmit={handlePhoneResetPassword} className="space-y-4">
              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-1.5">
                  <Phone className="w-4 h-4 text-[#EA580C]" />
                  <span>{t.phoneLabel}</span>
                </label>
                <div className="flex gap-2">
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="w-28 px-2.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[#F97316]"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder={t.phonePlaceholder}
                    className="flex-1 px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#F97316]"
                  />
                </div>
              </div>

              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#EA580C]" />
                  <span>{language === 'hi' ? 'OTP सत्यापन कोड' : 'OTP Verification Code'}</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                    placeholder={language === 'hi' ? '6-अंकों का OTP दर्ज करें' : 'Enter 6-digit OTP'}
                    className="flex-1 px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#F97316]"
                  />
                  <button
                    type="button"
                    disabled={otpSending || otpCooldown > 0}
                    onClick={() => void handleSendResetOtp()}
                    className="px-4 py-3 rounded-xl bg-orange-50 border border-orange-200 text-xs font-bold text-[#EA580C] hover:bg-orange-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    {otpSending
                      ? language === 'hi'
                        ? 'भेजा जा रहा है...'
                        : 'Sending...'
                      : otpCooldown > 0
                      ? `${otpCooldown}s`
                      : language === 'hi'
                      ? 'OTP भेजें'
                      : 'Send OTP'}
                  </button>
                </div>
              </div>

              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-1.5">
                  <KeyRound className="w-4 h-4 text-[#EA580C]" />
                  <span>{t.newPasswordLabel}</span>
                </label>
                <div className="relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={t.newPasswordPlaceholder}
                    className="w-full pl-3.5 pr-10 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#F97316]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-full royal-blue-gradient text-white font-extrabold text-sm hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer shadow-lg"
              >
                <KeyRound className="w-4 h-4" />
                {loading ? t.resettingBtn : t.resetBtn}
              </button>
            </form>
          )}
        </div>
      </div>

      <footer className="py-4 px-6 border-t border-slate-200 bg-white text-center text-xs text-slate-500">
        {appearance.footerText}
      </footer>
    </div>
  );
}
