'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Eye,
  GraduationCap,
  Loader2,
  LogIn,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Timer,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  INTERVIEW_CATEGORIES,
  INTERVIEW_DEMO_QUESTION_COUNT,
  INTERVIEW_SENIORITIES,
  type InterviewCategory,
  type InterviewMockRating,
  type InterviewPhase,
  type InterviewSeniority,
  type MockInterviewEligibilityDto,
  type MockInterviewSessionDto,
} from '@techa/shared';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../components/ui/ToastProvider';
import {
  INTERVIEW_CATEGORY_LABELS,
  INTERVIEW_MOCK_RATING_META,
  INTERVIEW_PHASE_META,
  INTERVIEW_PHASE_ORDER,
  INTERVIEW_SENIORITY_META,
  formatFaNumber,
  interviewClient,
} from '../../../lib/interview-client';
import QaSafeMarkdown, { QaCodeBlockView } from '../../../components/qa/QaSafeMarkdown';
import InterviewSandbox from '../../../components/interviews/InterviewSandbox';

function formatCountdown(secondsLeft: number): string {
  const safe = Math.max(0, Math.floor(secondsLeft));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function MockInterviewClient() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [eligibility, setEligibility] = useState<MockInterviewEligibilityDto | null>(null);
  const [session, setSession] = useState<MockInterviewSessionDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Setup configuration
  const [category, setCategory] = useState<InterviewCategory | 'all'>('all');
  const [seniority, setSeniority] = useState<InterviewSeniority | 'mixed'>('mixed');
  const [phase, setPhase] = useState<InterviewPhase | 'all'>('all');
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [starting, setStarting] = useState(false);

  // Active room state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [scratchpad, setScratchpad] = useState('');
  const [ratingBusy, setRatingBusy] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const loadEligibility = useCallback(async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await interviewClient.getMockEligibility();
      setEligibility(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'دریافت وضعیت شبیه‌ساز ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (authLoading) return;
    void loadEligibility();
  }, [authLoading, loadEligibility]);

  // Live countdown timer while session is active
  useEffect(() => {
    if (!session || session.status !== 'in_progress') return;
    const updateTimer = () => {
      const ms = new Date(session.expiresAt).getTime() - Date.now();
      setSecondsLeft(Math.max(0, Math.floor(ms / 1000)));
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
  }, [session]);

  const currentItem = useMemo(() => {
    if (!session || session.items.length === 0) return null;
    return session.items[Math.min(currentIndex, session.items.length - 1)] || null;
  }, [session, currentIndex]);

  useEffect(() => {
    if (currentItem) {
      setScratchpad(currentItem.userNote || '');
      setRevealed(false);
    }
  }, [currentIndex, currentItem?.questionId]);

  const handleResumeSession = async (sessionId: string) => {
    setStarting(true);
    setError(null);
    try {
      const data = await interviewClient.getMockSession(sessionId);
      setSession(data);
      const firstUnrated = data.items.findIndex((i) => i.selfRating === 'unrated');
      setCurrentIndex(firstUnrated >= 0 ? firstUnrated : 0);
      setRevealed(false);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'بازیابی جلسه ناموفق بود.', 'error');
    } finally {
      setStarting(false);
    }
  };

  const handleStart = async () => {
    if (!eligibility) return;
    const count = eligibility.canRunFullMock ? questionCount : INTERVIEW_DEMO_QUESTION_COUNT;
    setStarting(true);
    setError(null);
    try {
      const created = await interviewClient.startMockSession({
        category,
        seniority,
        phase,
        questionCount: count,
      });
      setSession(created);
      setCurrentIndex(0);
      setRevealed(false);
      setScratchpad('');
      showToast(
        created.isDemoMode
          ? 'جلسه آزمایشی ۵ سوالی شبیه‌ساز مصاحبه شروع شد.'
          : 'جلسه شبیه‌ساز مصاحبه شروع شد. موفق باشید!',
        'success'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'شروع شبیه‌ساز ناموفق بود.');
    } finally {
      setStarting(false);
    }
  };

  const handleRate = async (rating: Exclude<InterviewMockRating, 'unrated'>) => {
    if (!session || !currentItem || ratingBusy) return;
    setRatingBusy(true);
    try {
      const updated = await interviewClient.rateMockItem(session.id, {
        questionId: currentItem.questionId,
        selfRating: rating,
        userNote: scratchpad.trim() || null,
      });
      setSession(updated);
      if (currentIndex < updated.items.length - 1) {
        setCurrentIndex((prev) => prev + 1);
      } else {
        showToast('تمام سوالات ارزیابی شدند! می‌توانید کارنامه نهایی را دریافت کنید.', 'success');
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'ثبت ارزیابی ناموفق بود.', 'error');
    } finally {
      setRatingBusy(false);
    }
  };

  const handleComplete = async () => {
    if (!session || completing) return;
    setCompleting(true);
    setConfirmFinishOpen(false);
    try {
      const completed = await interviewClient.completeMockSession(session.id);
      setSession(completed);
      await loadEligibility();
      showToast('کارنامه آمادگی مصاحبه شما آماده شد.', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'پایان جلسه ناموفق بود.', 'error');
    } finally {
      setCompleting(false);
    }
  };

  const resetToSetup = () => {
    setSession(null);
    setCurrentIndex(0);
    setRevealed(false);
    setScratchpad('');
    void loadEligibility();
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-[75vh] bg-slate-50 flex flex-col items-center justify-center gap-3 text-slate-600">
        <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
        <p className="text-sm font-medium">در حال آماده‌سازی شبیه‌ساز مصاحبه...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-[75vh] bg-slate-50 text-slate-900 flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full rounded-3xl border border-slate-200 bg-white shadow-sm p-8 text-center space-y-5">
          <div className="h-14 w-14 rounded-2xl bg-violet-50 border border-violet-200 flex items-center justify-center mx-auto">
            <Timer className="h-7 w-7 text-violet-600" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-black text-slate-900">شبیه‌ساز مصاحبه فنی زمان‌دار</h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-7">
              برای شروع جلسه مصاحبه آزمایشی، ثبت خودارزیابی و دریافت کارنامه نقاط ضعف و قوت، وارد حساب کاربری خود شوید.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href="/login?next=/interview-bank/mock"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold shadow-sm"
            >
              <LogIn className="h-4 w-4" />
              <span>ورود به حساب کاربری</span>
            </Link>
            <Link
              href="/interview-bank"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-sm font-bold"
            >
              <span>بازگشت به بانک سوالات</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // COMPLETED SCORECARD VIEW
  if (session && session.status === 'completed') {
    const score = session.readinessScorePercent;
    const gradeLabel =
      score >= 80
        ? 'آماده مصاحبه واقعی'
        : score >= 55
          ? 'در آستانه آمادگی — نیاز به جمع‌بندی'
          : 'نیاز به تمرین عمیق‌تر در مباحث پایه';

    return (
      <div className="min-h-screen bg-slate-50/70 text-slate-900 py-10 sm:py-14 px-4">
        <div className="mx-auto max-w-4xl space-y-6">
          <div className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50/80 via-white to-violet-50/50 p-7 sm:p-10 text-center space-y-5 shadow-sm">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold text-violet-700">
              <Award className="h-4 w-4 text-violet-600" />
              <span>کارنامه آمادگی مصاحبه فنی</span>
            </div>

            <div className="text-6xl sm:text-7xl font-black text-emerald-600 tabular-nums">
              {formatFaNumber(score)}٪
            </div>

            <div className="space-y-1">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900">{gradeLabel}</h1>
              <p className="text-xs sm:text-sm text-slate-600 tabular-nums">
                مدت زمان صرف‌شده: {formatFaNumber(Math.ceil(session.timeSpentSeconds / 60))} دقیقه ·{' '}
                {formatFaNumber(session.items.length)} سوال
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 max-w-lg mx-auto pt-2">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <div className="text-2xl font-black text-emerald-700 tabular-nums">
                  {formatFaNumber(session.masteredCount)}
                </div>
                <div className="text-[11px] text-emerald-800 font-bold mt-0.5">کامل مسلط</div>
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
                <div className="text-2xl font-black text-amber-700 tabular-nums">
                  {formatFaNumber(session.partialCount)}
                </div>
                <div className="text-[11px] text-amber-800 font-bold mt-0.5">پاسخ ناقص</div>
              </div>
              <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5">
                <div className="text-2xl font-black text-rose-700 tabular-nums">
                  {formatFaNumber(session.missedCount)}
                </div>
                <div className="text-[11px] text-rose-800 font-bold mt-0.5">نیاز به مرور</div>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={resetToSetup}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-extrabold shadow-sm"
              >
                <RotateCcw className="h-4 w-4" />
                <span>جلسه شبیه‌ساز جدید</span>
              </button>
              <Link
                href="/account/interviews"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 text-sm font-bold"
              >
                <span>مشاهده کارنامه و لیست مرور</span>
              </Link>
            </div>
          </div>

          {/* Weak Categories & Recommended Courses */}
          {session.weakCategories.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-6 space-y-4">
              <h2 className="text-base font-extrabold text-amber-700 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <span>مباحثی که نیاز به تقویت دارند</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {session.weakCategories.map((wc) => (
                  <div
                    key={wc.category}
                    className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-slate-900" dir="ltr">
                        {INTERVIEW_CATEGORY_LABELS[wc.category]}
                      </span>
                      <span className="text-amber-700 font-black tabular-nums">
                        {formatFaNumber(wc.scorePercent)}٪
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 tabular-nums">
                      از {formatFaNumber(wc.totalCount)} سوال، {formatFaNumber(wc.missedCount)} مورد ناقص یا بی‌پاسخ بود.
                    </p>
                    {wc.recommendedCourses.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {wc.recommendedCourses.map((course) => (
                          <Link
                            key={course.id}
                            href={`/docs/${course.slug}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold hover:bg-emerald-100"
                          >
                            <span>مرور دوره: {course.title}</span>
                            <ArrowLeft className="h-3 w-3" />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Question-by-Question Review */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-6 space-y-3">
            <h2 className="text-base font-extrabold text-slate-900">مرور عملکرد در تک‌تک سوالات</h2>
            <div className="space-y-2">
              {session.items.map((item, idx) => {
                const ratingMeta = INTERVIEW_MOCK_RATING_META[item.selfRating];
                return (
                  <div
                    key={item.questionId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-slate-500 font-bold tabular-nums">
                        {formatFaNumber(idx + 1)}.
                      </span>
                      <span className="font-bold text-slate-900 truncate">{item.title}</span>
                    </div>
                    <span className={`font-extrabold ${ratingMeta.className}`}>{ratingMeta.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ACTIVE DISTRACTION-FREE INTERVIEW ROOM
  if (session && session.status === 'in_progress' && currentItem) {
    const q = currentItem.question;
    const ratedCount = session.items.filter((i) => i.selfRating !== 'unrated').length;
    const isUrgentTime = secondsLeft > 0 && secondsLeft < 180;

    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
        {/* Minimal Sticky Room Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md shadow-sm">
          <div className="mx-auto max-w-5xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xs font-extrabold text-violet-700 tabular-nums shrink-0">
                سوال {formatFaNumber(currentIndex + 1)} از {formatFaNumber(session.items.length)}
              </span>
              <div className="hidden sm:flex items-center gap-1">
                {session.items.map((it, idx) => (
                  <button
                    key={it.questionId}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    aria-label={`رفتن به سوال ${idx + 1}`}
                    className={`h-2.5 rounded-full transition-all ${
                      idx === currentIndex
                        ? 'w-6 bg-violet-600'
                        : it.selfRating === 'mastered'
                          ? 'w-2.5 bg-emerald-500'
                          : it.selfRating === 'partial'
                            ? 'w-2.5 bg-amber-400'
                            : it.selfRating === 'missed'
                              ? 'w-2.5 bg-rose-500'
                              : 'w-2.5 bg-slate-300'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div
                dir="ltr"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-mono text-xs font-black tabular-nums ${
                  isUrgentTime
                    ? 'border-rose-300 bg-rose-50 text-rose-700'
                    : 'border-slate-200 bg-slate-50 text-slate-900'
                }`}
              >
                <Clock className={`h-3.5 w-3.5 ${isUrgentTime ? 'text-rose-600' : 'text-amber-600'}`} />
                <span>{formatCountdown(secondsLeft)}</span>
              </div>

              <button
                type="button"
                disabled={completing}
                onClick={() => {
                  if (ratedCount < session.items.length) {
                    setConfirmFinishOpen(true);
                  } else {
                    void handleComplete();
                  }
                }}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors shadow-sm"
              >
                {completing ? 'در حال ثبت...' : 'پایان و کارنامه'}
              </button>
            </div>
          </div>
        </header>

        {/* Room Body */}
        <main className="flex-1 mx-auto max-w-5xl w-full px-4 py-7 sm:py-9 space-y-6">
          <div className="rounded-3xl border border-slate-200 bg-white shadow-sm p-6 sm:p-8 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`font-black ${INTERVIEW_PHASE_META[currentItem.phase].accentClass}`}>
                فاز {INTERVIEW_PHASE_META[currentItem.phase].step}
              </span>
              <span className="text-slate-300">·</span>
              <span className="font-mono text-slate-700 font-bold" dir="ltr">
                {INTERVIEW_CATEGORY_LABELS[currentItem.category]}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md border font-bold ${
                  INTERVIEW_SENIORITY_META[currentItem.seniority].className
                }`}
              >
                {INTERVIEW_SENIORITY_META[currentItem.seniority].label}
              </span>
              {currentItem.selfRating !== 'unrated' && (
                <span className={`font-extrabold ${INTERVIEW_MOCK_RATING_META[currentItem.selfRating].className}`}>
                  · {INTERVIEW_MOCK_RATING_META[currentItem.selfRating].label}
                </span>
              )}
            </div>

            <h1 className="text-xl sm:text-3xl font-black text-slate-900 leading-snug">
              {q?.title || currentItem.title}
            </h1>

            {q?.prompt && (
              <div className="text-sm sm:text-base text-slate-700 leading-8 whitespace-pre-line">
                {q.prompt}
              </div>
            )}

            {q?.codeSnippet && q.codeSnippet.code && (
              <QaCodeBlockView code={q.codeSnippet.code} language={q.codeSnippet.language} />
            )}
          </div>

          {/* Optional Sandbox inside Mock Room */}
          {q &&
            (q.questionType === 'coding_challenge' ||
              q.questionType === 'output_prediction' ||
              Boolean(q.starterCode && (q.starterCode.js || q.starterCode.html))) && (
              <InterviewSandbox
                compact
                starterCode={
                  q.starterCode ||
                  (q.codeSnippet ? { html: '', css: '', js: q.codeSnippet.code } : { html: '', css: '', js: '' })
                }
                solutionCode={q.solutionCode || null}
                canRevealSolution={revealed}
              />
            )}

          {/* Scratchpad */}
          <div className="space-y-2">
            <label htmlFor="mock-scratchpad" className="text-xs font-bold text-slate-700 block">
              چرک‌نویس پاسخ شما (اختیاری — مثل یادداشت در مصاحبه واقعی)
            </label>
            <textarea
              id="mock-scratchpad"
              rows={3}
              maxLength={1500}
              value={scratchpad}
              onChange={(e) => setScratchpad(e.target.value)}
              placeholder="نکات کلیدی پاسختان را قبل از نمایش جواب مرجع اینجا بنویسید..."
              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600 shadow-sm"
            />
          </div>

          {/* Reveal Answer & Self-Rating */}
          {!revealed ? (
            <button
              type="button"
              onClick={() => setRevealed(true)}
              className="w-full py-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <Eye className="h-4 w-4" />
              <span>نمایش پاسخ مرجع و ثبت خودارزیابی</span>
            </button>
          ) : (
            <div className="space-y-5">
              {q?.quickAnswer30s && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-2">
                  <div className="text-xs font-extrabold text-emerald-700 flex items-center gap-1.5">
                    <Zap className="h-4 w-4 text-emerald-600" />
                    <span>پاسخ طلایی ۳۰ ثانیه‌ای</span>
                  </div>
                  <p className="text-sm text-slate-900 leading-7 whitespace-pre-line">
                    {q.quickAnswer30s}
                  </p>
                </div>
              )}

              {q?.deepExplanation && (
                <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5 sm:p-6 text-slate-800">
                  <QaSafeMarkdown content={q.deepExplanation} />
                </div>
              )}

              {q?.followUpTraps && q.followUpTraps.length > 0 && (
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 space-y-2.5">
                  <div className="text-xs font-extrabold text-indigo-800 flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4 text-indigo-600" />
                    <span>تله‌های مصاحبه‌کننده</span>
                  </div>
                  {q.followUpTraps.map((trap, i) => (
                    <div key={i} className="text-xs text-slate-700 leading-6 space-y-1">
                      <p className="font-bold text-slate-900">{trap.question}</p>
                      <p className="text-slate-600">{trap.idealAnswer}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5 space-y-3">
                <p className="text-xs font-bold text-center text-slate-700">
                  چقدر صادقانه روی این سوال مسلط بودی؟
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    disabled={ratingBusy}
                    onClick={() => void handleRate('mastered')}
                    className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs sm:text-sm font-extrabold transition-colors"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span>کامل مسلط بودم</span>
                  </button>
                  <button
                    type="button"
                    disabled={ratingBusy}
                    onClick={() => void handleRate('partial')}
                    className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 text-xs sm:text-sm font-extrabold transition-colors"
                  >
                    <RefreshCw className="h-4 w-4 text-amber-600" />
                    <span>ناقص گفتم</span>
                  </button>
                  <button
                    type="button"
                    disabled={ratingBusy}
                    onClick={() => void handleRate('missed')}
                    className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 text-xs sm:text-sm font-extrabold transition-colors"
                  >
                    <XCircle className="h-4 w-4 text-rose-600" />
                    <span>بلد نبودم</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Prev/Next Navigation */}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              disabled={currentIndex <= 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold text-slate-800 shadow-sm"
            >
              <ArrowRight className="h-4 w-4" />
              <span>سوال قبلی</span>
            </button>
            <button
              type="button"
              disabled={currentIndex >= session.items.length - 1}
              onClick={() => setCurrentIndex((i) => Math.min(session.items.length - 1, i + 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-xs font-bold text-white shadow-sm"
            >
              <span>سوال بعدی</span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>
        </main>

        {/* Declarative Confirm Modal for finishing early */}
        {confirmFinishOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setConfirmFinishOpen(false);
            }}
          >
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 space-y-4 text-slate-900 shadow-2xl">
              <h2 className="text-lg font-black text-slate-900">پایان زودهنگام جلسه شبیه‌ساز؟</h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-7">
                شما تا این لحظه به {formatFaNumber(ratedCount)} سوال از{' '}
                {formatFaNumber(session.items.length)} سوال امتیاز داده‌اید. آیا می‌خواهید کارنامه فعلی ثبت و محاسبه شود؟
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmFinishOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
                >
                  ادامه مصاحبه
                </button>
                <button
                  type="button"
                  onClick={() => void handleComplete()}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                >
                  ثبت و نمایش کارنامه
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // SETUP & ELIGIBILITY VIEW
  const canStart = Boolean(eligibility?.canRunFullMock || eligibility?.canRunDemoMock);

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-900 py-10 sm:py-14 px-4">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <Link
              href="/interview-bank"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-700 hover:underline"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span>بازگشت به بانک سوالات مصاحبه</span>
            </Link>
            <h1 className="text-2xl sm:text-4xl font-black text-slate-900">
              شبیه‌ساز مصاحبه فنی زمان‌دار
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-7 max-w-2xl">
              یک جلسه مصاحبه واقعی با تایمر، چرک‌نویس، سندباکس ایزوله و خودارزیابی بسازید تا نقاط ضعف خود را دقیق بشناسید.
            </p>
          </div>
        </div>

        {/* Eligibility Banner */}
        {eligibility && (
          <div
            className={`rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm ${
              eligibility.canRunFullMock
                ? 'border-emerald-200 bg-emerald-50/80'
                : eligibility.canRunDemoMock
                  ? 'border-indigo-200 bg-indigo-50/70'
                  : 'border-amber-200 bg-amber-50/70'
            }`}
          >
            <div className="flex items-start gap-3">
              {eligibility.canRunFullMock ? (
                <GraduationCap className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <Sparkles className="h-6 w-6 text-indigo-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <div className="text-sm font-extrabold text-slate-900">
                  {eligibility.canRunFullMock
                    ? 'دسترسی نامحدود شبیه‌ساز برای شما فعال است'
                    : eligibility.canRunDemoMock
                      ? `۱ جلسه آزمایشی رایگان (${formatFaNumber(INTERVIEW_DEMO_QUESTION_COUNT)} سوالی)`
                      : 'جلسه آزمایشی رایگان شما استفاده شده است'}
                </div>
                <p className="text-xs text-slate-600 leading-6">{eligibility.unlockHint}</p>
              </div>
            </div>

            {eligibility.inProgressSessionId && (
              <button
                type="button"
                disabled={starting}
                onClick={() => void handleResumeSession(eligibility.inProgressSessionId!)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shrink-0"
              >
                <PlayCircle className="h-4 w-4" />
                <span>ادامه جلسه نیمه‌تمام</span>
              </button>
            )}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-center gap-2.5 text-xs sm:text-sm text-rose-800">
            <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Setup Form */}
        <div className="rounded-3xl border border-slate-200 bg-white shadow-sm p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-2">
              <label className="text-xs font-extrabold text-slate-700 block">فناوری / دسته‌بندی</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as InterviewCategory | 'all')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
              >
                <option value="all">ترکیبی از همه فناوری‌ها</option>
                {INTERVIEW_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {INTERVIEW_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-extrabold text-slate-700 block">سطح مصاحبه</label>
              <select
                value={seniority}
                onChange={(e) => setSeniority(e.target.value as InterviewSeniority | 'mixed')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
              >
                <option value="mixed">ترکیبی (واقع‌گرایانه)</option>
                {INTERVIEW_SENIORITIES.map((s) => (
                  <option key={s} value={s}>
                    {INTERVIEW_SENIORITY_META[s].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-extrabold text-slate-700 block">فاز مصاحبه</label>
              <select
                value={phase}
                onChange={(e) => setPhase(e.target.value as InterviewPhase | 'all')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
              >
                <option value="all">همه فازها (شبیه‌سازی کامل)</option>
                {INTERVIEW_PHASE_ORDER.map((p) => (
                  <option key={p} value={p}>
                    {INTERVIEW_PHASE_META[p].title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-extrabold text-slate-700 block">تعداد سوالات</label>
              {eligibility?.canRunFullMock ? (
                <div className="grid grid-cols-4 gap-2">
                  {[5, 10, 15, 20].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setQuestionCount(cnt)}
                      className={`py-2.5 rounded-xl border text-xs font-extrabold tabular-nums transition-colors ${
                        questionCount === cnt
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {formatFaNumber(cnt)}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-600 tabular-nums">
                  {formatFaNumber(INTERVIEW_DEMO_QUESTION_COUNT)} سوال (نسخه آزمایشی رایگان)
                </div>
              )}
            </div>
          </div>

          <div className="pt-4 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100">
            <div className="text-xs text-slate-500 tabular-nums">
              {eligibility && (
                <span>
                  جلسات تکمیل‌شده قبلی: {formatFaNumber(eligibility.completedSessionsCount)}
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={!canStart || starting}
              onClick={() => void handleStart()}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-45 text-white text-sm font-extrabold transition-colors shadow-sm"
            >
              {starting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PlayCircle className="h-4 w-4" />
              )}
              <span>شروع جلسه شبیه‌ساز</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
