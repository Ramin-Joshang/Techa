'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Code2,
  Compass,
  Copy,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  MessageSquare,
  Phone,
  RotateCcw,
  ShoppingCart,
  Sparkles,
  Target,
  UserPlus,
} from 'lucide-react';
import type {
  PlacementAttemptResultDto,
  PlacementGuestLockedResultDto,
} from '@techa/shared';
import {
  PLACEMENT_LEVEL_META,
  clearPlacementGuestToken,
  formatCountdownDuration,
  formatPersianInt,
  formatToman,
  loadPlacementGuestToken,
  placementClient,
} from '../../../../lib/roadmaps-placement-client';
import { authClient } from '../../../../lib/auth-client';
import { useAuth } from '../../../../context/AuthContext';
import { useCart } from '../../../../context/CartContext';
import { useToast } from '../../../../components/ui/ToastProvider';
import InteractiveRoadmapExplorer from '../../../../components/roadmap/InteractiveRoadmapExplorer';

function normalizeDigits(str: string): string {
  const persian = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const arabic = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return str
    .split('')
    .map((ch) => {
      const pIdx = persian.indexOf(ch);
      if (pIdx !== -1) return String(pIdx);
      const aIdx = arabic.indexOf(ch);
      if (aIdx !== -1) return String(aIdx);
      return ch;
    })
    .join('');
}

function isGuestLockedResult(
  data: PlacementAttemptResultDto | PlacementGuestLockedResultDto
): data is PlacementGuestLockedResultDto {
  return data.isGuestLocked === true;
}

interface PlacementResultClientProps {
  attemptId: string;
}

export default function PlacementResultClient({ attemptId }: PlacementResultClientProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading, login, verifyOtp } = useAuth();
  const { addCourse, isInCart, pendingCourseId } = useCart();
  const toast = useToast();

  const [result, setResult] = useState<
    PlacementAttemptResultDto | PlacementGuestLockedResultDto | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Live coupon countdown & copy state
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [copiedCode, setCopiedCode] = useState(false);
  const [applyingCouponCta, setApplyingCouponCta] = useState(false);

  // Inline Lead Gate Auth state
  const [authTab, setAuthTab] = useState<'otp' | 'password'>('otp');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otpChallengeId, setOtpChallengeId] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpResendTimer, setOtpResendTimer] = useState(0);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadOrClaimResult = useCallback(async () => {
    if (authLoading) return;

    setErrorMessage(null);
    const guestToken = loadPlacementGuestToken(attemptId);

    // Seamless auto-claim as soon as user authenticates with a stored guestToken
    if (isAuthenticated && guestToken) {
      setClaiming(true);
      try {
        const claimed = await placementClient.claimAttempt(attemptId, guestToken);
        clearPlacementGuestToken(attemptId);
        setResult(claimed);
        toast.success('نتیجه تعیین سطح و نقشه راه اختصاصی شما با موفقیت فعال شد.');
        setLoading(false);
        setClaiming(false);
        return;
      } catch {
        // Might already be claimed — gracefully fall back to direct fetch
      } finally {
        setClaiming(false);
      }
    }

    setLoading(true);
    try {
      const fetched = await placementClient.getAttemptResult(attemptId, guestToken);
      if (!fetched.isGuestLocked && guestToken) {
        clearPlacementGuestToken(attemptId);
      }
      setResult(fetched);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'امکان دریافت نتیجه آزمون تعیین سطح وجود ندارد یا لینک منقضی شده است.'
      );
    } finally {
      setLoading(false);
    }
  }, [attemptId, authLoading, isAuthenticated, toast]);

  useEffect(() => {
    void loadOrClaimResult();
  }, [loadOrClaimResult]);

  // Live 1-second tick for welcome coupon expiration countdown
  const rewardCouponExpiresAt =
    result && !isGuestLockedResult(result) && result.rewardCoupon
      ? result.rewardCoupon.expiresAt
      : null;

  useEffect(() => {
    if (!rewardCouponExpiresAt) return;
    setNowMs(Date.now());
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [rewardCouponExpiresAt]);

  // Resend OTP countdown
  useEffect(() => {
    if (otpResendTimer <= 0) return;
    const timer = window.setTimeout(() => {
      setOtpResendTimer((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [otpResendTimer]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPhone = normalizeDigits(phone.trim());
    if (!/^09\d{9}$/.test(cleanedPhone)) {
      setAuthError('لطفاً شماره موبایل معتبر با فرمت 09123456789 وارد کنید.');
      return;
    }

    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const res = await authClient.requestOtp(cleanedPhone);
      if (res?.challengeId) {
        setOtpChallengeId(res.challengeId);
        setOtpCode('');
        setOtpResendTimer(60);
        toast.info('کد تأیید پیامکی برای شماره شما ارسال شد.');
      } else {
        setAuthError('امکان ارسال کد پیامکی فراهم نشد. می‌توانید با رمز عبور یا ثبت‌نام ادامه دهید.');
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'خطا در ارسال کد پیامکی. لطفاً دوباره تلاش کنید.';
      setAuthError(msg);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallengeId) return;
    const cleanedCode = normalizeDigits(otpCode.trim());
    if (cleanedCode.length < 4) {
      setAuthError('لطفاً کد تأیید ارسال‌شده را کامل وارد کنید.');
      return;
    }

    setAuthSubmitting(true);
    setAuthError(null);
    try {
      await verifyOtp({ challengeId: otpChallengeId, code: cleanedCode });
      // AuthContext updates isAuthenticated -> useEffect automatically triggers claimAttempt!
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'کد تأیید نامعتبر یا منقضی شده است.';
      setAuthError(msg);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (!otpChallengeId || otpResendTimer > 0) return;
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const res = await authClient.resendOtp(otpChallengeId);
      if (res?.challengeId) {
        setOtpChallengeId(res.challengeId);
      }
      setOtpResendTimer(60);
      toast.info('کد تأیید مجدداً ارسال شد.');
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'خطا در ارسال مجدد کد.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPhone = normalizeDigits(phone.trim());
    if (!cleanedPhone || !password) {
      setAuthError('شماره موبایل و رمز عبور الزامی هستند.');
      return;
    }

    setAuthSubmitting(true);
    setAuthError(null);
    try {
      await login({ phone: cleanedPhone, password });
      // AuthContext updates isAuthenticated -> useEffect automatically triggers claimAttempt!
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'شماره موبایل یا رمز عبور اشتباه است.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleCopyCoupon = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      toast.success(`کد تخفیف ${code} کپی شد.`);
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      toast.info(`کد تخفیف شما: ${code}`);
    }
  };

  const handleApplyCouponAndCheckout = async (
    targetCourseId: string | null,
    couponCode: string
  ) => {
    setApplyingCouponCta(true);
    try {
      if (targetCourseId) {
        if (!isInCart(targetCourseId)) {
          await addCourse(targetCourseId);
        }
        router.push(`/checkout?coupon=${encodeURIComponent(couponCode)}`);
        return;
      }

      router.push(`/cart?coupon=${encodeURIComponent(couponCode)}`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'خطا در افزودن دوره به سبد خرید.');
      setApplyingCouponCta(false);
    }
  };

  const handleAddRecommendedCourse = async (courseId: string) => {
    try {
      await addCourse(courseId);
      toast.success('دوره پیشنهادی به سبد خرید اضافه شد.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'خطا در افزودن دوره به سبد خرید.');
    }
  };

  // Loading & Claiming State
  if (authLoading || loading || claiming) {
    return (
      <div className="min-h-[70vh] bg-slate-50 flex items-center justify-center px-4 py-16">
        <div className="flex flex-col items-center gap-3 text-slate-600 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-700" />
          <p className="text-sm font-bold text-slate-900">
            {claiming
              ? 'در حال همگام‌سازی نتیجه و فعال‌سازی نقشه راه اختصاصی شما...'
              : 'در حال آماده‌سازی کارنامه تحلیلی تعیین سطح...'}
          </p>
        </div>
      </div>
    );
  }

  // Error State
  if (errorMessage || !result) {
    return (
      <div className="min-h-[70vh] bg-slate-50 flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-5 shadow-sm">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-black text-slate-900">نتیجه تعیین سطح در دسترس نیست</h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {errorMessage || 'این آزمون تعیین سطح یافت نشد یا به حساب کاربری دیگری تعلق دارد.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              href="/placement"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 transition-colors"
            >
              <Target className="h-4 w-4" />
              <span>مشاهده آزمون‌های تعیین سطح</span>
            </Link>
            <Link
              href="/roadmaps"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <span>نقشه‌های راه تکا</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const returnNextUrl = `/placement/result/${attemptId}`;

  // =========================================================================
  // STATE A: GUEST LEAD GATE (Safe Real Teaser + Inline Unlock)
  // =========================================================================
  if (isGuestLockedResult(result)) {
    const levelMeta = PLACEMENT_LEVEL_META[result.determinedLevel];

    return (
      <div className="min-h-screen bg-slate-50 text-slate-900">
        {/* Light Editorial Teaser Hero */}
        <section className="techa-page-hero py-10 sm:py-12">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <Link href="/placement" className="hover:text-indigo-600 transition-colors">
                آزمون‌های تعیین سطح
              </Link>
              <span>/</span>
              <span className="text-slate-900 font-semibold">{result.placementTest.title}</span>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-3 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-indigo-600">
                  <Sparkles className="h-4 w-4" />
                  <span>تحلیل مهارت‌های شما تکمیل شد</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 text-balance">
                  نتیجه تعیین سطح و نقشه راه اختصاصی شما آماده است
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  برای مشاهده نمودار کامل تسلط بر تک‌تک مهارت‌ها، نقطه شروع پیشنهادی روی نقشه راه «
                  {result.roadmap.title}» و ذخیره دائمی نتیجه در پنل کاربری، همین الان وارد شوید.
                </p>
              </div>

              {/* Safe Real Summary KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl bg-white border border-slate-200/90 shadow-sm p-4 text-center tabular-nums shrink-0">
                <div className="px-2">
                  <div className="text-base sm:text-lg font-black text-indigo-600">
                    {levelMeta.shortLabel}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">سطح تشخیص‌داده‌شده</div>
                </div>
                <div className="px-2 border-r border-slate-200">
                  <div className="text-base sm:text-lg font-black text-slate-900">
                    {formatPersianInt(result.overallScorePercent)}٪
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">امتیاز کلی</div>
                </div>
                <div className="px-2 border-r border-slate-200">
                  <div className="text-base sm:text-lg font-black text-slate-900">
                    {formatPersianInt(result.skillsAnalyzedCount)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">مهارت تحلیل‌شده</div>
                </div>
                <div className="px-2 border-r border-slate-200">
                  <div className="text-base sm:text-lg font-black text-emerald-600">
                    {formatPersianInt(result.masteredSkillsCount)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">مهارت مسلط</div>
                </div>
              </div>
            </div>

            {result.hasPotentialWelcomeCoupon && result.welcomeDiscountPercent && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex flex-wrap items-center gap-3 text-xs sm:text-sm">
                <Gift className="h-5 w-5 text-amber-600 shrink-0" />
                <p className="text-amber-950 font-medium">
                  هدیه خوش‌آمدگویی برای شما فعال است: پس از ورود،{' '}
                  <strong className="text-amber-700 font-black">
                    کد تخفیف شخصی {formatPersianInt(result.welcomeDiscountPercent)}٪
                  </strong>{' '}
                  برای اولین دوره پیشنهادی مسیرتان در اختیارتان قرار می‌گیرد.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Main Split: Blurred Analytical Preview + Inline Unlock Gate */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            {/* Sticky Unlock Auth Card (Right/First on Mobile) */}
            <div className="lg:col-span-5 lg:order-2 lg:sticky lg:top-24">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-md space-y-5">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700">
                    <Lock className="h-4 w-4" />
                    <span>باز کردن رایگان کارنامه کامل</span>
                  </div>
                  <h2 className="text-lg font-black text-slate-900">
                    ورود سریع برای مشاهده نتیجه کامل
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    بلافاصله پس از ورود، نتیجه این آزمون به‌صورت خودکار به حساب شما متصل شده و تمام
                    بخش‌ها باز می‌شوند.
                  </p>
                </div>

                {/* Auth Mode Switcher */}
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('otp');
                      setAuthError(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
                      authTab === 'otp'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-emerald-600" />
                    <span>ورود پیامکی (OTP)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('password');
                      setAuthError(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors ${
                      authTab === 'password'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <KeyRound className="h-3.5 w-3.5 text-emerald-600" />
                    <span>ورود با رمز عبور</span>
                  </button>
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 flex items-start gap-2 leading-relaxed"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{authError}</span>
                  </div>
                )}

                {authTab === 'otp' ? (
                  !otpChallengeId ? (
                    <form onSubmit={handleRequestOtp} className="space-y-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="lead-otp-phone"
                          className="block text-xs font-bold text-slate-700"
                        >
                          شماره موبایل
                        </label>
                        <div className="relative">
                          <Phone className="h-4 w-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="lead-otp-phone"
                            type="tel"
                            inputMode="numeric"
                            dir="ltr"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="09123456789"
                            autoComplete="tel"
                            className="w-full rounded-xl border border-slate-300 bg-white pr-10 pl-3.5 py-2.5 text-sm font-mono text-slate-900 text-left focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                            required
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={authSubmitting}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-3 px-4 text-xs sm:text-sm font-extrabold transition-colors shadow-sm disabled:opacity-60"
                      >
                        {authSubmitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>در حال ارسال کد...</span>
                          </>
                        ) : (
                          <>
                            <span>دریافت کد تأیید و مشاهده کارنامه</span>
                            <ArrowLeft className="h-4 w-4" />
                          </>
                        )}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyOtp} className="space-y-4">
                      <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 rounded-xl px-3.5 py-2.5 border border-slate-200">
                        <span>
                          کد به{' '}
                          <strong className="font-mono text-slate-900" dir="ltr">
                            {normalizeDigits(phone.trim())}
                          </strong>{' '}
                          ارسال شد
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setOtpChallengeId(null);
                            setOtpCode('');
                            setAuthError(null);
                          }}
                          className="text-emerald-700 hover:underline font-bold"
                        >
                          تغییر شماره
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="lead-otp-code"
                          className="block text-xs font-bold text-slate-700"
                        >
                          کد تأیید پیامکی
                        </label>
                        <input
                          id="lead-otp-code"
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          maxLength={6}
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value)}
                          placeholder="------"
                          autoComplete="one-time-code"
                          className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-lg font-mono tracking-[0.4em] text-slate-950 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                          required
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={authSubmitting}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-3 px-4 text-xs sm:text-sm font-extrabold transition-colors shadow-sm disabled:opacity-60"
                      >
                        {authSubmitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>در حال تأیید...</span>
                          </>
                        ) : (
                          <>
                            <span>تأیید و باز کردن نتیجه کامل</span>
                            <ArrowLeft className="h-4 w-4" />
                          </>
                        )}
                      </button>

                      <div className="text-center">
                        <button
                          type="button"
                          onClick={handleResendOtp}
                          disabled={otpResendTimer > 0 || authSubmitting}
                          className="text-xs font-semibold text-slate-600 hover:text-emerald-700 disabled:text-slate-400 tabular-nums"
                        >
                          {otpResendTimer > 0
                            ? `ارسال مجدد کد تا ${formatPersianInt(otpResendTimer)} ثانیه دیگر`
                            : 'ارسال مجدد کد تأیید'}
                        </button>
                      </div>
                    </form>
                  )
                ) : (
                  <form onSubmit={handlePasswordLogin} className="space-y-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="lead-pw-phone"
                        className="block text-xs font-bold text-slate-700"
                      >
                        شماره موبایل
                      </label>
                      <input
                        id="lead-pw-phone"
                        type="tel"
                        inputMode="numeric"
                        dir="ltr"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="09123456789"
                        autoComplete="tel"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 text-left focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="lead-pw-input"
                        className="block text-xs font-bold text-slate-700"
                      >
                        رمز عبور
                      </label>
                      <div className="relative">
                        <input
                          id="lead-pw-input"
                          type={showPassword ? 'text' : 'password'}
                          dir="ltr"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          autoComplete="current-password"
                          className="w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 py-2.5 text-sm text-slate-900 text-left focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={authSubmitting}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-3 px-4 text-xs sm:text-sm font-extrabold transition-colors shadow-sm disabled:opacity-60"
                    >
                      {authSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>در حال ورود...</span>
                        </>
                      ) : (
                        <>
                          <span>ورود و مشاهده نتیجه کامل</span>
                          <ArrowLeft className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </form>
                )}

                <div className="pt-3 border-t border-slate-100 space-y-2.5 text-center">
                  <p className="text-xs text-slate-500">هنوز حساب کاربری تکا ندارید؟</p>
                  <Link
                    href={`/register?next=${encodeURIComponent(returnNextUrl)}`}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 py-2.5 px-4 text-xs font-extrabold transition-colors"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>ثبت‌نام سریع در ۳۰ ثانیه و باز کردن کارنامه</span>
                  </Link>
                  <Link
                    href={`/login?next=${encodeURIComponent(returnNextUrl)}`}
                    className="block text-[11px] font-semibold text-slate-500 hover:text-emerald-700"
                  >
                    ورود از طریق صفحه استاندارد ورود
                  </Link>
                </div>
              </div>
            </div>

            {/* Blurred Analytical Preview (7 cols) */}
            <div className="lg:col-span-7 lg:order-1 relative">
              <div
                aria-hidden="true"
                className="space-y-6 blur-[5px] select-none pointer-events-none opacity-80"
              >
                {/* Blurred Skill Bars Preview */}
                <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-black text-slate-900">نمودار تسلط بر مهارت‌ها</h3>
                    <span className="text-xs text-slate-500">تحلیل تفکیک‌شده</span>
                  </div>
                  {[
                    { label: 'مبانی ساختار وب و HTML/CSS', pct: 85 },
                    { label: 'جاوااسکریپت مدرن و ESNext', pct: 68 },
                    { label: 'معماری کامپوننت در React', pct: 45 },
                    { label: 'مدیریت وضعیت و بهینه‌سازی', pct: 30 },
                  ].map((item, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <div className="flex justify-between text-xs font-bold text-slate-700">
                        <span>{item.label}</span>
                        <span>{formatPersianInt(item.pct)}٪</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-600"
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Blurred Recommended Course & Roadmap Preview */}
                <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                  <h3 className="text-base font-black text-slate-900">
                    دوره پیشنهادی و نقطه شروع نقشه راه
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2">
                      <div className="h-4 w-28 bg-emerald-200 rounded" />
                      <div className="h-3 w-full bg-emerald-100 rounded" />
                      <div className="h-3 w-3/4 bg-emerald-100 rounded" />
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                      <div className="h-4 w-32 bg-slate-200 rounded" />
                      <div className="h-3 w-full bg-slate-200/70 rounded" />
                      <div className="h-3 w-2/3 bg-slate-200/70 rounded" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Crisp Lock Notice Overlay */}
              <div className="absolute inset-0 flex items-center justify-center p-4">
                <div className="max-w-md rounded-2xl bg-white/95 backdrop-blur-md text-slate-900 border border-slate-200 p-6 text-center shadow-xl space-y-3">
                  <div className="mx-auto h-11 w-11 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
                    <Lock className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-black text-slate-900">کارنامه تحلیلی شما آماده باز شدن است</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    پس از ورود از کادر کنار، نمودار مهارت‌ها، دوره پیشنهادی شروع و نقشه راه
                    همگام‌سازی‌شده شما بدون محدودیت نمایش داده می‌شود.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // STATE B: UNLOCKED FULL ANALYTICAL RESULT
  // =========================================================================
  const levelMeta = PLACEMENT_LEVEL_META[result.determinedLevel];
  const countdown = result.rewardCoupon
    ? formatCountdownDuration(result.rewardCoupon.expiresAt, nowMs)
    : null;
  const recommendedCourse = result.recommendedCourse;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-20">
      {/* Light Editorial Hero Summary Banner */}
      <section className="techa-page-hero py-10 sm:py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <Link href="/placement" className="hover:text-indigo-600 transition-colors">
                آزمون‌های تعیین سطح
              </Link>
              <span>/</span>
              <Link
                href={`/placement/${result.placementTest.slug}`}
                className="hover:text-indigo-600 transition-colors"
              >
                {result.placementTest.title}
              </Link>
              <span>/</span>
              <span className="text-slate-900 font-semibold">کارنامه تحلیلی</span>
            </div>

            <Link
              href="/account/roadmap"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800 transition-colors"
            >
              <Compass className="h-4 w-4" />
              <span>مشاهده در «نقشه راه من»</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-3.5">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-indigo-600">
                <Award className="h-4 w-4" />
                <span>
                  {result.isZeroExperienceFastTrack
                    ? 'مسیر شروع از صفر اختصاصی شما آماده شد'
                    : 'نتیجه تحلیل هوشمند مهارت‌های شما'}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-900 text-balance">
                سطح پیشنهادی شما: <span className="text-emerald-600">{levelMeta.label}</span>
              </h1>

              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                {result.isZeroExperienceFastTrack
                  ? `بر اساس انتخاب شما، مسیر استاندارد «${result.roadmap.title}» از اولین گام پایه‌ای برایتان چیده شده است تا بدون هیچ پیش‌نیازی با اطمینان شروع کنید.`
                  : levelMeta.description}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href={`/roadmaps/${result.roadmap.slug}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-xs sm:text-sm font-extrabold transition-colors shadow-sm"
                >
                  <Compass className="h-4 w-4" />
                  <span>مشاهده صفحه کامل نقشه راه</span>
                </Link>
                <Link
                  href={`/placement/${result.placementTest.slug}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-4 py-2.5 text-xs sm:text-sm font-bold transition-colors"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>صفحه آزمون تعیین سطح</span>
                </Link>
              </div>
            </div>

            {/* Numeric Metrics Summary */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-5 space-y-4 tabular-nums">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                  <span className="text-xs text-slate-600 font-medium">امتیاز کل تعیین سطح</span>
                  <span className="text-3xl font-black text-indigo-600">
                    {formatPersianInt(result.overallScorePercent)}٪
                  </span>
                </div>

                {result.isZeroExperienceFastTrack ? (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    شروع سریع از صفر (Fast-Track) — بدون نیاز به پاسخ‌گویی به سوالات کدنویسی، تمام
                    مراحل مسیر از پایه برایتان تنظیم شده است.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                      <div className="text-lg font-black text-slate-900">
                        {formatPersianInt(result.totalQuestions)}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">کل سوالات</div>
                    </div>
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                      <div className="text-lg font-black text-emerald-700">
                        {formatPersianInt(result.correctAnswersCount)}
                      </div>
                      <div className="text-[11px] text-emerald-700/80 mt-0.5">پاسخ صحیح</div>
                    </div>
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                      <div className="text-lg font-black text-amber-700">
                        {formatPersianInt(result.dontKnowCount)}
                      </div>
                      <div className="text-[11px] text-amber-700/80 mt-0.5">نمی‌دانم</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 mt-8 space-y-8">
        {/* Celebratory Personal Welcome Discount Coupon Card (Emerald + Amber) */}
        {result.rewardCoupon && countdown && (() => {
          const coupon = result.rewardCoupon;
          const isUsed = Boolean(coupon.isUsed);
          const isExpired = Boolean(coupon.isExpired) || countdown.expired;
          const isRoadmapWide = Boolean(coupon.isRoadmapWide) || !coupon.courseId;
          const isUsable = !isUsed && !isExpired;
          const targetCourseId =
            coupon.courseId ||
            (recommendedCourse && !recommendedCourse.isFree && !result.recommendedCourseAlreadyEnrolled
              ? recommendedCourse.id
              : null);

          return (
            <section
              aria-label="کد تخفیف اختصاصی خوش‌آمدگویی"
              className="rounded-2xl bg-gradient-to-l from-emerald-50/90 via-white to-amber-50/80 text-slate-900 border border-amber-200/90 p-6 shadow-sm"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-2.5 max-w-2xl">
                  <div className="inline-flex items-center gap-2 text-xs font-extrabold text-amber-700">
                    <Gift className="h-4 w-4" />
                    <span>هدیه اختصاصی شروع مسیر شما</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
                    {isRoadmapWide
                      ? `${formatPersianInt(coupon.discountPercent)}٪ تخفیف شخصی روی دوره‌های تخصصی این مسیر`
                      : `${formatPersianInt(coupon.discountPercent)}٪ تخفیف شخصی برای دوره «${coupon.courseTitle}»`}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    این کد تخفیف منحصراً برای حساب کاربری شما ساخته شده، در بخش «نقشه راه من» و
                    «اعلان‌ها» نیز ذخیره می‌شود و فقط یک‌بار قابل استفاده است.
                    {coupon.maxDiscountAmount
                      ? ` سقف تخفیف: ${formatToman(coupon.maxDiscountAmount)}.`
                      : ''}
                  </p>

                  {/* Live Status / Expiration Countdown */}
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-slate-700">
                      <Clock className="h-4 w-4 text-amber-600" />
                      {isUsed ? (
                        <span className="text-emerald-700 font-bold">
                          این کد تخفیف قبلاً استفاده شده است
                        </span>
                      ) : isExpired ? (
                        <span className="text-rose-600 font-bold">مهلت استفاده به پایان رسید</span>
                      ) : (
                        <span>
                          زمان باقی‌مانده:{' '}
                          <strong className="font-mono text-amber-700 text-sm font-black" dir="ltr">
                            {countdown.formatted}
                          </strong>
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row lg:flex-col items-stretch gap-3 shrink-0 lg:min-w-[270px]">
                  {/* Code Box + 1-Click Copy */}
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-white border border-amber-300 px-3.5 py-2.5 shadow-sm">
                    <code
                      dir="ltr"
                      className={`font-mono text-sm sm:text-base font-black tracking-wider ${
                        isUsable ? 'text-slate-900' : 'text-slate-400 line-through'
                      }`}
                    >
                      {coupon.code}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopyCoupon(coupon.code)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100 hover:bg-amber-200/80 px-2.5 py-1.5 text-xs font-bold text-amber-900 transition-colors shrink-0"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          <span>کپی شد</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>کپی کد</span>
                        </>
                      )}
                    </button>
                  </div>

                  {isUsable && (
                    <button
                      type="button"
                      disabled={
                        applyingCouponCta ||
                        Boolean(targetCourseId && pendingCourseId === targetCourseId)
                      }
                      onClick={() => handleApplyCouponAndCheckout(targetCourseId, coupon.code)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-3 text-xs sm:text-sm font-extrabold transition-colors shadow-sm disabled:opacity-60"
                    >
                      {applyingCouponCta ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>در حال انتقال...</span>
                        </>
                      ) : (
                        <>
                          <ShoppingCart className="h-4 w-4" />
                          <span>
                            {targetCourseId
                              ? 'ثبت‌نام در دوره با اعمال تخفیف'
                              : 'استفاده از کد تخفیف در سبد خرید'}
                          </span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </section>
          );
        })()}

        {/* Recommended Starting Course + Skill Mastery Breakdown Grid */}
        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Skill Mastery Breakdown Chart */}
          <section
            aria-label="تحلیل مهارت‌ها به تفکیک سرفصل"
            className={`${recommendedCourse ? 'lg:col-span-7' : 'lg:col-span-12'} rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div className="space-y-0.5">
                <h2 className="text-base sm:text-lg font-black text-slate-950">
                  نمودار تسلط بر مهارت‌های مسیر
                </h2>
                <p className="text-xs text-slate-500">
                  خط عمودی روی هر نوار، حد نصاب تسلط استاندارد آن مهارت را نشان می‌دهد.
                </p>
              </div>
              <span className="text-xs font-bold text-slate-600 tabular-nums">
                {formatPersianInt(result.skillBreakdown.length)} مهارت
              </span>
            </div>

            {result.skillBreakdown.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                در حالت «شروع از صفر» تمام مهارت‌های پایه به‌عنوان نقاط شروع یادگیری شما در نقشه راه
                زیر علامت‌گذاری شده‌اند.
              </div>
            ) : (
              <div className="space-y-5">
                {result.skillBreakdown.map((item) => (
                  <div key={item.skillKey} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {item.isMastered ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        ) : (
                          <Target className="h-4 w-4 text-amber-600 shrink-0" />
                        )}
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {item.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-xs tabular-nums shrink-0">
                        <span
                          className={`font-bold ${
                            item.isMastered ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {item.isMastered ? 'مسلط' : 'نیازمند یادگیری'}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-black text-slate-950">
                          {formatPersianInt(item.scorePercent)}٪
                        </span>
                      </div>
                    </div>

                    {/* Visual Mastery Bar with Threshold Line */}
                    <div className="relative h-3 rounded-full bg-slate-100 overflow-visible">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          item.isMastered ? 'bg-emerald-600' : 'bg-amber-500'
                        }`}
                        style={{ width: `${Math.max(4, Math.min(100, item.scorePercent))}%` }}
                      />
                      <div
                        title={`حد نصاب تسلط: ${formatPersianInt(item.masteryThresholdPercent)}٪`}
                        className="absolute -top-1 -bottom-1 w-0.5 bg-slate-900/70 rounded-full"
                        style={{ right: `${Math.min(98, Math.max(2, item.masteryThresholdPercent))}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
                      <span>
                        پاسخ صحیح: {formatPersianInt(item.correctCount)} از{' '}
                        {formatPersianInt(item.totalCount)}
                        {item.dontKnowCount > 0
                          ? ` · گزینه «نمی‌دانم»: ${formatPersianInt(item.dontKnowCount)}`
                          : ''}
                      </span>
                      <span>حد نصاب تسلط: {formatPersianInt(item.masteryThresholdPercent)}٪</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recommended Starting Course Spotlight */}
          {recommendedCourse && (
            <aside
              aria-label="دوره پیشنهادی برای شروع"
              className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5"
            >
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700">
                  <Compass className="h-4 w-4" />
                  <span>بهترین نقطه شروع برای شما</span>
                </div>
                <h2 className="text-lg font-black text-slate-950 leading-snug">
                  {recommendedCourse.title}
                </h2>
                {recommendedCourse.summary && (
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                    {recommendedCourse.summary}
                  </p>
                )}
              </div>

              {/* Course Metadata Strip */}
              <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs text-slate-700 tabular-nums">
                <div className="flex items-center gap-2">
                  <Layers className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                  <span>{formatPersianInt(recommendedCourse.totalChapters)} فصل</span>
                </div>
                <div className="flex items-center gap-2">
                  <BookOpen className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                  <span>{formatPersianInt(recommendedCourse.totalLessons)} درس</span>
                </div>
                <div className="flex items-center gap-2">
                  <Code2 className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                  <span>{formatPersianInt(recommendedCourse.exercisesCount)} تمرین</span>
                </div>
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                  <span>{formatPersianInt(recommendedCourse.examsCount)} آزمون</span>
                </div>
              </div>

              {/* Pricing Summary */}
              <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                <span className="text-xs text-slate-500 font-medium">شهریه دوره:</span>
                {recommendedCourse.isFree ? (
                  <span className="text-sm font-black text-emerald-700">رایگان</span>
                ) : (
                  <div className="text-left tabular-nums">
                    {recommendedCourse.discountPrice !== null &&
                      recommendedCourse.discountPrice < recommendedCourse.price && (
                        <span className="block text-[11px] text-slate-400 line-through">
                          {formatToman(recommendedCourse.price)}
                        </span>
                      )}
                    <span className="text-sm font-black text-slate-950">
                      {formatToman(recommendedCourse.effectivePrice)}
                    </span>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="space-y-2.5">
                {result.recommendedCourseAlreadyEnrolled ? (
                  <Link
                    href={`/docs/${recommendedCourse.slug}`}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-3 px-4 text-xs sm:text-sm font-extrabold transition-colors shadow-sm"
                  >
                    <BookOpen className="h-4 w-4" />
                    <span>شما در این دوره عضو هستید — ادامه یادگیری</span>
                  </Link>
                ) : (
                  <>
                    <Link
                      href={`/docs/${recommendedCourse.slug}`}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-3 px-4 text-xs sm:text-sm font-extrabold transition-colors shadow-sm"
                    >
                      <span>مشاهده جزئیات و سرفصل دوره</span>
                      <ArrowLeft className="h-4 w-4" />
                    </Link>

                    {!recommendedCourse.isFree &&
                      (isInCart(recommendedCourse.id) ? (
                        <Link
                          href="/cart"
                          className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 py-2.5 px-4 text-xs font-bold transition-colors"
                        >
                          <ShoppingCart className="h-4 w-4" />
                          <span>موجود در سبد خرید — رفتن به سبد</span>
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled={pendingCourseId === recommendedCourse.id}
                          onClick={() => handleAddRecommendedCourse(recommendedCourse.id)}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 py-2.5 px-4 text-xs font-bold transition-colors disabled:opacity-60"
                        >
                          {pendingCourseId === recommendedCourse.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <ShoppingCart className="h-4 w-4 text-emerald-700" />
                          )}
                          <span>افزودن دوره به سبد خرید</span>
                        </button>
                      ))}
                  </>
                )}
              </div>
            </aside>
          )}
        </div>

        {/* Embedded Live Personalized Interactive Roadmap */}
        <section aria-label="نقشه راه شخصی‌سازی‌شده" className="space-y-4 pt-2">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700">
                <Compass className="h-4 w-4" />
                <span>همگام‌سازی خودکار با نتیجه تعیین سطح شما</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-950 tracking-tight">
                نقشه راه شخصی‌سازی‌شده «{result.syncedRoadmap.title}»
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                روی هر مهارت کلیک کنید تا جزئیات کامل، خروجی‌های یادگیری و دوره مرتبط با آن را
                مشاهده کنید.
              </p>
            </div>
            <Link
              href="/roadmaps"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 shrink-0"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span>مشاهده تمام نقشه‌های راه</span>
            </Link>
          </div>

          <InteractiveRoadmapExplorer roadmap={result.syncedRoadmap} compactHeader />
        </section>
      </div>
    </div>
  );
}
