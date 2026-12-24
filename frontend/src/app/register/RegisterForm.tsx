'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  User,
  Phone,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  ShieldCheck,
  Info,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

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

export default function RegisterForm() {
  const router = useRouter();
  const { register } = useAuth();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isRequestingOtp, setIsRequestingOtp] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [registeredPhone, setRegisteredPhone] = useState('');
  const [noAccountNotice, setNoAccountNotice] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const phoneParam = params.get('phone');
    const reasonParam = params.get('reason');
    if (phoneParam) {
      setPhone((prev) => prev || normalizePersianDigits(phoneParam));
    }
    if (reasonParam === 'no_account') {
      setNoAccountNotice(true);
    }
  }, []);

  const handleRetryVerificationOtp = async () => {
    if (!registeredPhone || isRequestingOtp) return;
    setIsRequestingOtp(true);
    setErrorMessage(null);
    try {
      const res = await (await import('../../lib/auth-client')).authClient.requestRegistrationOtp(
        registeredPhone
      );
      if (res?.challengeId) {
        router.push(
          `/verify-otp?challengeId=${encodeURIComponent(res.challengeId)}&phone=${encodeURIComponent(registeredPhone)}&purpose=registration`
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطا در ارسال کد تأیید پیامکی';
      setErrorMessage(msg);
    } finally {
      setIsRequestingOtp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedFirstName = firstName.trim();
    const trimmedLastName = lastName.trim();
    const trimmedPhone = normalizePersianDigits(phone.trim());

    if (!trimmedFirstName) {
      setErrorMessage('لطفاً نام خود را وارد کنید.');
      return;
    }

    if (!trimmedPhone) {
      setErrorMessage('لطفاً شماره موبایل خود را وارد کنید.');
      return;
    }

    if (!password) {
      setErrorMessage('لطفاً رمز عبور خود را تعیین کنید.');
      return;
    }

    if (password.length < 12) {
      setErrorMessage('رمز عبور باید حداقل ۱۲ کاراکتر باشد.');
      return;
    }

    const hasLetters = /[a-zA-Z]/.test(password);
    const hasNumbers = /[0-9]/.test(password);
    if (!hasLetters || !hasNumbers) {
      setErrorMessage('رمز عبور باید شامل ترکیب حروف انگلیسی و اعداد باشد.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('رمز عبور و تکرار آن یکسان نیستند.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await register({
        phone: trimmedPhone,
        password,
        firstName: trimmedFirstName,
        lastName: trimmedLastName || undefined,
      });

      if (res?.challengeId) {
        router.push(
          `/verify-otp?challengeId=${encodeURIComponent(res.challengeId)}&phone=${encodeURIComponent(res.phoneE164 || trimmedPhone)}&purpose=registration`
        );
        return;
      }

      setRegisteredPhone(res.phoneE164 || trimmedPhone);
      setIsSuccess(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطا در ثبت‌نام کاربر';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-8 shadow-xl shadow-slate-900/5 text-center">
        <div className="w-16 h-16 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-center mx-auto mb-5 text-emerald-600">
          <CheckCircle2 className="w-9 h-9" />
        </div>

        <h1 className="text-xl sm:text-2xl font-black text-slate-950 mb-3">ثبت‌نام با موفقیت انجام شد</h1>

        <p className="text-slate-600 text-sm leading-relaxed mb-6">
          حساب کاربری شما با شماره <span className="font-mono text-emerald-700 font-bold" dir="ltr">{registeredPhone}</span> با موفقیت ایجاد شد.
        </p>

        {errorMessage && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs text-right flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-4 mb-6 text-right space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>وضعیت حساب: در انتظار تأیید شماره موبایل</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            برای فعال‌سازی حساب کاربری، می‌توانید همین حالا کد تأیید پیامکی را دریافت کنید یا از صفحه ورود اقدام نمایید.
          </p>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            onClick={handleRetryVerificationOtp}
            disabled={isRequestingOtp}
            className="inline-flex items-center justify-center gap-2 w-full py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-sm transition-all cursor-pointer disabled:opacity-60"
          >
            {isRequestingOtp ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>در حال ارسال کد تأیید...</span>
              </>
            ) : (
              <span>دریافت کد تأیید پیامکی</span>
            )}
          </button>

          <Link
            href="/login"
            className="inline-flex items-center justify-center gap-2 w-full py-3 px-4 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm rounded-xl border border-slate-200 transition-all"
          >
            <span>رفتن به صفحه ورود</span>
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-8 shadow-xl shadow-slate-900/5">
      {/* Brand & Heading */}
      <div className="text-center mb-8">
        <Link href="/" className="inline-block text-2xl font-black text-slate-950 tracking-wider mb-2">
          TECH<span className="text-emerald-600">A</span>
        </Link>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 mb-2">ثبت‌نام در سامانه تکا</h1>
        <p className="text-xs sm:text-sm text-slate-500">
          برای یادگیری عمیق، مطالعه مستندات و کدنویسی به جامعه ما بپیوندید
        </p>
      </div>

      {/* Notice when redirected from OTP login */}
      {noAccountNotice && !errorMessage && (
        <div
          role="status"
          className="mb-6 p-3.5 sm:p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex items-start gap-3"
        >
          <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            شما هنوز حساب کاربری با این شماره نداشتید. لطفاً فرم زیر را تکمیل کرده و ثبت‌نام کنید.
          </div>
        </div>
      )}

      {/* Error Alert */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="leading-relaxed">{errorMessage}</div>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Name Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="reg-first-name" className="block text-xs font-semibold text-slate-700 mb-1.5 text-right">
              نام <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
                <User className="w-4 h-4" />
              </div>
              <input
                id="reg-first-name"
                name="firstName"
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="سهراب"
                disabled={isLoading}
                className="w-full bg-slate-50/70 border border-slate-200 rounded-xl py-2.5 pr-10 pl-3 text-slate-900 text-sm placeholder-slate-400 focus:bg-white focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-all disabled:opacity-50"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-last-name" className="block text-xs font-semibold text-slate-700 mb-1.5 text-right">
              نام خانوادگی <span className="text-slate-400">(اختیاری)</span>
            </label>
            <input
              id="reg-last-name"
              name="lastName"
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="سپهری"
              disabled={isLoading}
              className="w-full bg-slate-50/70 border border-slate-200 rounded-xl py-2.5 px-3 text-slate-900 text-sm placeholder-slate-400 focus:bg-white focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-all disabled:opacity-50"
            />
          </div>
        </div>

        {/* Phone Input */}
        <div>
          <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-700 mb-1.5 text-right">
            شماره موبایل <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
              <Phone className="w-4 h-4" />
            </div>
            <input
              id="reg-phone"
              name="phone"
              type="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="09123456789"
              autoComplete="tel"
              disabled={isLoading}
              className="w-full bg-slate-50/70 border border-slate-200 rounded-xl py-2.5 pr-10 pl-4 text-slate-900 text-sm placeholder-slate-400 focus:bg-white focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-all disabled:opacity-50"
            />
          </div>
          <p className="text-[11px] text-slate-500 mt-1 text-right">شماره موبایل برای احراز هویت و ورود یکتا استفاده می‌شود.</p>
        </div>

        {/* Password */}
        <div>
          <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-700 mb-1.5 text-right">
            رمز عبور <span className="text-rose-500">*</span> <span className="text-[11px] text-slate-400">(حداقل ۱۲ کاراکتر شامل حروف و اعداد)</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
              <Lock className="w-4 h-4" />
            </div>
            <input
              id="reg-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="حداقل ۱۲ کاراکتر امن"
              autoComplete="new-password"
              disabled={isLoading}
              className="w-full bg-slate-50/70 border border-slate-200 rounded-xl py-2.5 pr-10 pl-11 text-slate-900 text-sm placeholder-slate-400 focus:bg-white focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-all disabled:opacity-50 font-mono"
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

        {/* Confirm Password */}
        <div>
          <label htmlFor="reg-confirm-password" className="block text-xs font-semibold text-slate-700 mb-1.5 text-right">
            تکرار رمز عبور <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
              <Lock className="w-4 h-4" />
            </div>
            <input
              id="reg-confirm-password"
              name="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              dir="ltr"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="تکرار همان رمز عبور"
              autoComplete="new-password"
              disabled={isLoading}
              className="w-full bg-slate-50/70 border border-slate-200 rounded-xl py-2.5 pr-10 pl-4 text-slate-900 text-sm placeholder-slate-400 focus:bg-white focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-all disabled:opacity-50 font-mono"
            />
          </div>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full mt-4 py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-bold text-sm rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>در حال ثبت اطلاعات...</span>
            </>
          ) : (
            <span>ایجاد حساب کاربری</span>
          )}
        </button>
      </form>

      {/* Switch to Login */}
      <div className="mt-6 pt-5 border-t border-slate-100 text-center">
        <p className="text-xs text-slate-600">
          قبلاً ثبت‌نام کرده‌اید؟{' '}
          <Link
            href="/login"
            className="text-emerald-700 hover:text-emerald-800 hover:underline font-bold inline-flex items-center gap-1"
          >
            <span>ورود به حساب کاربری</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </Link>
        </p>
      </div>
    </div>
  );
}
