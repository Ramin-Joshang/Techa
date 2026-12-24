'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Phone, Lock, Eye, EyeOff, Loader2, AlertCircle, ArrowLeft, MessageSquare, KeyRound, UserPlus } from 'lucide-react';
import { hasAnyAdminAccess } from '@techa/shared';
import { useAuth } from '../../context/AuthContext';
import { authClient } from '../../lib/auth-client';

function getSafeNextPath(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('next');
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) {
    return null;
  }
  return raw;
}

function normalizePersianDigits(str: string): string {
  const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return str
    .split('')
    .map((c) => {
      const pIdx = persianDigits.indexOf(c);
      if (pIdx !== -1) return String(pIdx);
      const aIdx = arabicDigits.indexOf(c);
      if (aIdx !== -1) return String(aIdx);
      return c;
    })
    .join('');
}

export default function LoginForm() {
  const router = useRouter();
  const { login } = useAuth();

  const [mode, setMode] = useState<'password' | 'otp'>('password');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSendingVerificationOtp, setIsSendingVerificationOtp] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsPhoneVerification, setNeedsPhoneVerification] = useState(false);
  const [redirectingToRegisterUrl, setRedirectingToRegisterUrl] = useState<string | null>(null);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearRedirectTimer = () => {
    if (redirectTimerRef.current) {
      clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearRedirectTimer();
    };
  }, []);

  const handleRequestRegistrationVerification = async () => {
    const trimmedPhone = normalizePersianDigits(phone.trim());
    if (!trimmedPhone) {
      setErrorMessage('لطفاً شماره موبایل خود را وارد کنید.');
      return;
    }

    setIsSendingVerificationOtp(true);
    setErrorMessage(null);
    try {
      const res = await authClient.requestRegistrationOtp(trimmedPhone);
      const challengeId = res?.challengeId;
      if (challengeId) {
        router.push(
          `/verify-otp?challengeId=${encodeURIComponent(challengeId)}&phone=${encodeURIComponent(trimmedPhone)}&purpose=registration`
        );
      } else {
        setErrorMessage('امکان ارسال کد تأیید فراهم نشد. لطفاً مجدداً تلاش کنید.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطا در ارسال کد تأیید شماره موبایل';
      setErrorMessage(msg);
    } finally {
      setIsSendingVerificationOtp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearRedirectTimer();
    setErrorMessage(null);
    setNeedsPhoneVerification(false);
    setRedirectingToRegisterUrl(null);

    const trimmedPhone = normalizePersianDigits(phone.trim());
    if (!trimmedPhone) {
      setErrorMessage('لطفاً شماره موبایل خود را وارد کنید.');
      return;
    }

    if (mode === 'password') {
      if (!password) {
        setErrorMessage('لطفاً رمز عبور خود را وارد کنید.');
        return;
      }

      setIsLoading(true);
      try {
        const loggedInUser = await login({ phone: trimmedPhone, password });
        const safeNext = getSafeNextPath();
        if (safeNext) {
          router.push(safeNext);
        } else if (loggedInUser && hasAnyAdminAccess(loggedInUser.roles)) {
          router.push('/admin');
        } else {
          router.push('/');
        }
      } catch (err: unknown) {
        const errCode = (err as { code?: string })?.code;
        const msg = err instanceof Error ? err.message : 'شماره موبایل یا رمز عبور صحیح نیست';
        setErrorMessage(msg);
        if (errCode === 'PHONE_NOT_VERIFIED' || msg.includes('تأیید نشده')) {
          setNeedsPhoneVerification(true);
        }
      } finally {
        setIsLoading(false);
      }
    } else {
      // OTP Login Mode
      setIsLoading(true);
      try {
        const res = await authClient.requestOtp(trimmedPhone);
        const challengeId = res?.challengeId;
        if (challengeId) {
          router.push(
            `/verify-otp?challengeId=${encodeURIComponent(challengeId)}&phone=${encodeURIComponent(trimmedPhone)}&purpose=login`
          );
        } else {
          setErrorMessage('خطایی در درخواست کد رخ داد. لطفاً مجدداً تلاش نمایید.');
        }
      } catch (err: unknown) {
        const errCode = (err as { code?: string })?.code;
        const errStatus = (err as { status?: number })?.status;
        const msg = err instanceof Error ? err.message : 'خطا در ارسال کد اعتبارسنجی';

        if (
          errCode === 'ACCOUNT_NOT_FOUND' ||
          errStatus === 404 ||
          msg.includes('حساب کاربری ندارید')
        ) {
          const registerUrl = `/register?phone=${encodeURIComponent(trimmedPhone)}&reason=no_account`;
          setErrorMessage('شما حساب کاربری ندارید. در حال هدایت به صفحه ثبت‌نام...');
          setRedirectingToRegisterUrl(registerUrl);
          clearRedirectTimer();
          redirectTimerRef.current = setTimeout(() => {
            router.push(registerUrl);
          }, 1800);
        } else if (errCode === 'PHONE_NOT_VERIFIED' || msg.includes('تأیید نشده')) {
          setErrorMessage(msg);
          setNeedsPhoneVerification(true);
        } else {
          setErrorMessage(msg);
        }
      } finally {
        setIsLoading(false);
      }
    }
  };

  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-8 shadow-xl shadow-slate-900/5">
      {/* Brand & Heading */}
      <div className="text-center mb-6">
        <Link href="/" className="inline-block text-2xl font-black text-slate-950 tracking-wider mb-2">
          TECH<span className="text-emerald-600">A</span>
        </Link>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 mb-2">ورود به حساب کاربری</h1>
        <p className="text-xs sm:text-sm text-slate-500">
          برای دسترسی به دوره‌ها، یادداشت‌ها و تمرین‌ها وارد شوید
        </p>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200/70 mb-6">
        <button
          type="button"
          onClick={() => {
            clearRedirectTimer();
            setMode('password');
            setErrorMessage(null);
            setNeedsPhoneVerification(false);
            setRedirectingToRegisterUrl(null);
          }}
          className={`py-2 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            mode === 'password'
              ? 'bg-white text-slate-950 shadow-sm'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <KeyRound className={`w-3.5 h-3.5 shrink-0 ${mode === 'password' ? 'text-emerald-600' : ''}`} />
          <span className="truncate">ورود با رمز عبور</span>
        </button>
        <button
          type="button"
          onClick={() => {
            clearRedirectTimer();
            setMode('otp');
            setErrorMessage(null);
            setNeedsPhoneVerification(false);
            setRedirectingToRegisterUrl(null);
          }}
          className={`py-2 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            mode === 'otp'
              ? 'bg-white text-slate-950 shadow-sm'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <MessageSquare className={`w-3.5 h-3.5 shrink-0 ${mode === 'otp' ? 'text-emerald-600' : ''}`} />
          <span className="truncate">ورود با پیامک (OTP)</span>
        </button>
      </div>

      {/* Error Alert */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-6 p-3.5 sm:p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm space-y-3"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="leading-relaxed">{errorMessage}</div>
          </div>
          {redirectingToRegisterUrl && (
            <Link
              href={redirectingToRegisterUrl}
              onClick={() => clearRedirectTimer()}
              className="w-full py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>انتقال به صفحه ثبت‌نام</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </Link>
          )}
          {needsPhoneVerification && (
            <button
              type="button"
              onClick={handleRequestRegistrationVerification}
              disabled={isSendingVerificationOtp}
              className="w-full py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isSendingVerificationOtp ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>در حال ارسال کد تأیید...</span>
                </>
              ) : (
                <>
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>ارسال کد تأیید و فعال‌سازی حساب</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {/* Phone Input */}
        <div>
          <label htmlFor="login-phone" className="block text-xs font-semibold text-slate-700 mb-2 text-right">
            شماره موبایل
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
              <Phone className="w-4 h-4" />
            </div>
            <input
              id="login-phone"
              name="phone"
              type="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => {
                clearRedirectTimer();
                if (redirectingToRegisterUrl) {
                  setRedirectingToRegisterUrl(null);
                  setErrorMessage(null);
                }
                setPhone(e.target.value);
              }}
              placeholder="09123456789"
              autoComplete="tel"
              disabled={isLoading}
              className="w-full bg-slate-50/70 border border-slate-200 rounded-xl py-3 pr-10 pl-4 text-slate-900 text-sm placeholder-slate-400 focus:bg-white focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-all disabled:opacity-50"
            />
          </div>
          <p className="text-[11px] text-slate-500 mt-1 text-right">فرمت‌های معتبر: 09123456789 یا 989123456789+</p>
        </div>

        {/* Password Input (only in password mode) */}
        {mode === 'password' && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700">
                رمز عبور
              </label>
              <Link
                href="/forgot-password"
                className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
              >
                فراموشی رمز عبور؟
              </Link>
            </div>
            <div className="relative">
              <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
                <Lock className="w-4 h-4" />
              </div>
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                autoComplete="current-password"
                disabled={isLoading}
                className="w-full bg-slate-50/70 border border-slate-200 rounded-xl py-3 pr-10 pl-11 text-slate-900 text-sm placeholder-slate-400 focus:bg-white focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-all disabled:opacity-50 font-mono"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                disabled={isLoading}
                className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 hover:text-slate-700 transition-colors focus:outline-none"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full mt-2 py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-bold text-sm rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{mode === 'password' ? 'در حال ورود...' : 'در حال ارسال کد...'}</span>
            </>
          ) : (
            <span>{mode === 'password' ? 'ورود به سامانه' : 'ارسال کد یکبارمصرف (OTP)'}</span>
          )}
        </button>
      </form>

      {/* Switch to Register */}
      <div className="mt-8 pt-6 border-t border-slate-100 text-center">
        <p className="text-xs text-slate-600">
          حساب کاربری ندارید؟{' '}
          <Link
            href="/register"
            className="text-emerald-700 hover:text-emerald-800 hover:underline font-bold inline-flex items-center gap-1"
          >
            <span>ثبت‌نام در تکا</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </Link>
        </p>
      </div>
    </div>
  );
}
