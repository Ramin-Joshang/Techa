'use client';

import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpenCheck,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Copy,
  ExternalLink,
  Loader2,
  Monitor,
  RefreshCw,
  Send,
  Smartphone,
  Star,
  Tablet,
  Terminal,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  AdminExerciseReviewDetailDto,
  AdminSubmitExerciseReviewDtoSchema,
  ExerciseReviewVerdict,
} from '@techa/shared';
import { adminClient } from '../../../lib/admin/admin-client';
import {
  formatPersianDateTime,
  formatPersianNumber,
} from '../../../lib/admin/admin-formatters';
import {
  EXERCISE_DIFFICULTY_META,
  EXERCISE_STATUS_META,
  buildIsolatedExerciseSrcDoc,
} from '../../../lib/exercises-client';
import { AdminField, AdminInput, AdminTextarea } from '../ui/AdminFormFields';
import { AdminButton } from '../ui/AdminPrimitives';
import { useAdminToast } from '../ui/ToastProvider';

type ViewportMode = 'desktop' | 'tablet' | 'mobile';
type CodeTabKey = 'html' | 'css' | 'js';
type MobileStudioPane = 'preview' | 'code' | 'review';

interface ConsoleEntry {
  id: string;
  level: 'log' | 'warn' | 'error';
  message: string;
}

const CODE_TABS: { key: CodeTabKey; label: string }[] = [
  { key: 'html', label: 'index.html' },
  { key: 'css', label: 'styles.css' },
  { key: 'js', label: 'script.js' },
];

const QUICK_FEEDBACK_SNIPPETS: Array<{ tag: string; sentence: string }> = [
  {
    tag: 'کدنویسی تمیز و خوانا',
    sentence: 'ساختار و خوانایی کد بسیار خوب و استاندارد پیاده‌سازی شده است.',
  },
  {
    tag: 'ساختار Semantic HTML عالی',
    sentence: 'استفاده از تگ‌های معنایی HTML به‌درستی انجام شده است.',
  },
  {
    tag: 'مطابق خروجی مورد انتظار',
    sentence: 'خروجی نهایی دقیقاً با مشخصات و هدف تمرین منطبق است.',
  },
  {
    tag: 'ریسپانسیو موبایل نیاز به اصلاح دارد',
    sentence: 'لطفاً چیدمان صفحه را در عرض موبایل (375px) بررسی و اصلاح کنید.',
  },
  {
    tag: 'بهبود نام‌گذاری و ساختار CSS/JS',
    sentence: 'نام‌گذاری کلاس‌ها/متغیرها و جداسازی منطق کد می‌تواند تمیزتر شود.',
  },
  {
    tag: 'مدیریت Edge Case تکمیل شود',
    sentence: 'لطفاً حالت‌های مرزی (ورودی خالی یا خطای احتمالی) را هم پوشش دهید.',
  },
];

function isValidHttpUrl(val: string | null | undefined): boolean {
  if (!val) return false;
  try {
    const parsed = new URL(val.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

interface ExerciseReviewStudioModalProps {
  submissionId: string;
  canManage: boolean;
  onClose: () => void;
  onSubmissionReviewed: () => void;
  onNavigateSubmission: (nextSubmissionId: string) => void;
}

export default function ExerciseReviewStudioModal({
  submissionId,
  canManage,
  onClose,
  onSubmissionReviewed,
  onNavigateSubmission,
}: ExerciseReviewStudioModalProps) {
  const toast = useAdminToast();
  const channelId = useId();

  const [detail, setDetail] = useState<AdminExerciseReviewDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Inspection State
  const [selectedRevisionNumber, setSelectedRevisionNumber] = useState<number>(1);
  const [viewport, setViewport] = useState<ViewportMode>('desktop');
  const [codeSource, setCodeSource] = useState<'student' | 'solution'>('student');
  const [activeCodeTab, setActiveCodeTab] = useState<CodeTabKey>('html');
  const [mobilePane, setMobilePane] = useState<MobileStudioPane>('preview');
  const [previewVersion, setPreviewVersion] = useState(0);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showExerciseBrief, setShowExerciseBrief] = useState(false);

  // Grading Form State
  const [verdict, setVerdict] = useState<ExerciseReviewVerdict>('approved');
  const [score, setScore] = useState<string>('100');
  const [rating, setRating] = useState<number>(5);
  const [quickTags, setQuickTags] = useState<string[]>([]);
  const [feedback, setFeedback] = useState('');
  const [suggestedCode, setSuggestedCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setConsoleLogs([]);
    setCodeSource('student');
    setShowExerciseBrief(false);

    try {
      const data = await adminClient.getExerciseReviewDetail(submissionId);
      setDetail(data);

      const latestRev =
        data.revisions.length > 0
          ? data.revisions[data.revisions.length - 1]
          : null;
      setSelectedRevisionNumber(latestRev?.revisionNumber ?? data.currentRevision ?? 1);
      setPreviewVersion((v) => v + 1);

      // Hydrate grading form from existing review if already reviewed, else crisp defaults
      if (latestRev?.review) {
        setVerdict(latestRev.review.verdict);
        setScore(
          typeof latestRev.review.score === 'number' ? String(latestRev.review.score) : ''
        );
        setRating(latestRev.review.rating ?? 5);
        setQuickTags(latestRev.review.quickTags || []);
        setFeedback(latestRev.review.feedback || '');
        setSuggestedCode(latestRev.review.suggestedCode || '');
      } else {
        setVerdict('approved');
        setScore('100');
        setRating(5);
        setQuickTags([]);
        setFeedback('');
        setSuggestedCode('');
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'خطا در بارگذاری جزئیات ارسال دانشجو');
    } finally {
      setLoading(false);
    }
  }, [submissionId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  // Body scroll lock & Escape handler
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  // Listen to isolated iframe console logs
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const payload = event.data;
      if (
        !payload ||
        typeof payload !== 'object' ||
        payload.type !== 'techa-exercise-console' ||
        payload.channel !== channelId
      ) {
        return;
      }
      const level =
        payload.level === 'error' || payload.level === 'warn' ? payload.level : 'log';
      const message =
        typeof payload.message === 'string' ? payload.message : String(payload.message ?? '');
      setConsoleLogs((prev) => [
        ...prev.slice(-49),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          level,
          message,
        },
      ]);
      if (level === 'error') setConsoleOpen(true);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [channelId]);

  const activeRevision = useMemo(() => {
    if (!detail || detail.revisions.length === 0) return null;
    return (
      detail.revisions.find((r) => r.revisionNumber === selectedRevisionNumber) ||
      detail.revisions[detail.revisions.length - 1]
    );
  }, [detail, selectedRevisionNumber]);

  const studentCode = activeRevision?.code || detail?.draftCode || { html: '', css: '', js: '' };
  const solutionCode = detail?.exercise.solutionCode || { html: '', css: '', js: '' };
  const displayedCodeBundle = codeSource === 'solution' ? solutionCode : studentCode;
  const displayedCodeText = displayedCodeBundle[activeCodeTab] || '';

  const previewSrcDoc = useMemo(
    () => buildIsolatedExerciseSrcDoc(studentCode, channelId),
    [studentCode, channelId]
  );

  const toggleQuickSnippet = (snippet: { tag: string; sentence: string }) => {
    const exists = quickTags.includes(snippet.tag);
    if (exists) {
      setQuickTags((prev) => prev.filter((t) => t !== snippet.tag));
    } else {
      setQuickTags((prev) => [...prev, snippet.tag]);
      setFeedback((prev) => {
        const trimmed = prev.trim();
        if (!trimmed) return snippet.sentence;
        if (trimmed.includes(snippet.sentence)) return prev;
        return `${trimmed}\n${snippet.sentence}`;
      });
    }
  };

  const handleCopyDisplayedCode = async () => {
    if (!displayedCodeText) return;
    try {
      await navigator.clipboard.writeText(displayedCodeText);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard errors in restricted contexts
    }
  };

  const handleSubmitReview = async (advanceToNext: boolean) => {
    if (!detail || !canManage) return;

    const trimmedScore = score.trim();
    const numericScore = trimmedScore === '' ? null : Number(trimmedScore);
    if (
      numericScore !== null &&
      (Number.isNaN(numericScore) || numericScore < 0 || numericScore > 100)
    ) {
      toast.error('نمره باید عددی بین ۰ تا ۱۰۰ باشد.');
      return;
    }

    const parsed = AdminSubmitExerciseReviewDtoSchema.safeParse({
      verdict,
      score: numericScore === null ? null : Math.round(numericScore),
      rating: rating >= 1 && rating <= 5 ? rating : null,
      feedback: feedback.trim(),
      suggestedCode: suggestedCode.trim() ? suggestedCode : null,
      quickTags,
    });

    if (!parsed.success) {
      toast.error(
        'خطای اعتبارسنجی فرم بازبینی',
        parsed.error.issues[0]?.message || 'لطفاً متن بازخورد برای دانشجو را وارد کنید.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const updated = await adminClient.submitExerciseReview(detail.submissionId, parsed.data);
      setDetail(updated);
      onSubmissionReviewed();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('techa:admin-review-stats-updated'));
      }
      toast.success(
        verdict === 'approved'
          ? 'تمرین تایید و بازخورد برای دانشجو ارسال شد.'
          : 'درخواست اصلاح و بازخورد برای دانشجو ارسال شد.'
      );

      if (advanceToNext) {
        const nextId = updated.nextPendingSubmissionId || detail.nextPendingSubmissionId;
        if (nextId && nextId !== detail.submissionId) {
          onNavigateSubmission(nextId);
        } else {
          toast.info('صف تمرین‌های در انتظار بررسی خالی شد!');
          onClose();
        }
      }
    } catch (err) {
      toast.error('خطا در ثبت بازبینی', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const studentFullName = detail
    ? [detail.student.firstName, detail.student.lastName].filter(Boolean).join(' ').trim() ||
      detail.student.maskedPhone
    : '';

  const errorCount = consoleLogs.filter((l) => l.level === 'error').length;
  const hasSandboxCode = Boolean(
    detail && (detail.exercise.submissionType === 'sandbox' || detail.exercise.submissionType === 'both')
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="استودیوی بازبینی کد دانشجو"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs lg:p-4"
      dir="rtl"
    >
      <div className="flex h-full w-full flex-col overflow-hidden bg-white lg:h-[94vh] lg:max-w-[1520px] lg:rounded-2xl lg:border lg:border-slate-200 lg:shadow-2xl">
        {/* Top Studio Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-5 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#042A1B] text-[#7AE36A]">
              <Code2 className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-950 truncate max-w-[240px] sm:max-w-md">
                  {detail?.exercise.title || 'استودیوی بازبینی تمرین'}
                </h2>
                {detail && (
                  <>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                        EXERCISE_DIFFICULTY_META[detail.exercise.difficulty].badgeClass
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          EXERCISE_DIFFICULTY_META[detail.exercise.difficulty].dotClass
                        }`}
                      />
                      {EXERCISE_DIFFICULTY_META[detail.exercise.difficulty].label}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                        EXERCISE_STATUS_META[detail.status].className
                      }`}
                    >
                      {EXERCISE_STATUS_META[detail.status].label}
                    </span>
                  </>
                )}
              </div>
              {detail && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                    <UserIcon className="w-3 h-3 text-slate-400" />
                    {studentFullName}
                  </span>
                  <span>·</span>
                  <span className="font-mono" dir="ltr">
                    {detail.student.maskedPhone}
                  </span>
                  <span>·</span>
                  <span className="truncate">
                    {detail.course.title} / {detail.lesson.title}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {detail && detail.revisions.length > 0 && (
              <select
                aria-label="انتخاب نسخه ارسالی دانشجو"
                value={selectedRevisionNumber}
                onChange={(e) => {
                  setSelectedRevisionNumber(Number(e.target.value));
                  setConsoleLogs([]);
                  setPreviewVersion((v) => v + 1);
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 focus:border-emerald-600 focus:outline-none"
              >
                {[...detail.revisions].reverse().map((rev) => (
                  <option key={rev.revisionNumber} value={rev.revisionNumber}>
                    نسخه {formatPersianNumber(rev.revisionNumber)} ({formatPersianDateTime(rev.submittedAt)})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="بستن استودیوی بازبینی"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </header>

        {/* Body */}
        {loading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-slate-50 p-8 text-slate-500">
            <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
            <p className="text-sm font-semibold">در حال آماده‌سازی استودیوی بازبینی...</p>
          </div>
        ) : loadError || !detail ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 bg-slate-50 p-8 text-center">
            <AlertTriangle className="h-9 w-9 text-rose-500" />
            <p className="text-sm font-bold text-slate-900">
              {loadError || 'امکان بارگذاری این تمرین وجود ندارد.'}
            </p>
            <div className="flex items-center gap-2">
              <AdminButton variant="primary" size="sm" onClick={() => void loadDetail()}>
                تلاش مجدد
              </AdminButton>
              <AdminButton variant="outline" size="sm" onClick={onClose}>
                بستن
              </AdminButton>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Switcher */}
            <div className="flex lg:hidden border-b border-slate-200 bg-slate-50 px-3 py-2 shrink-0">
              <div className="grid w-full grid-cols-3 gap-1 rounded-xl bg-slate-200/70 p-1">
                <button
                  type="button"
                  onClick={() => setMobilePane('preview')}
                  className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
                    mobilePane === 'preview' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  خروجی زنده
                </button>
                <button
                  type="button"
                  onClick={() => setMobilePane('code')}
                  className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
                    mobilePane === 'code' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  کد دانشجو
                </button>
                <button
                  type="button"
                  onClick={() => setMobilePane('review')}
                  className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
                    mobilePane === 'review'
                      ? 'bg-[#042A1B] text-white shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  ارزیابی استاد
                </button>
              </div>
            </div>

            {/* Split-Screen Studio Canvas */}
            <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 overflow-hidden">
              {/* RIGHT/START (7 cols): Live Isolated Preview + Student Code Inspector */}
              <div
                className={`lg:col-span-7 flex-col min-h-0 overflow-hidden border-l border-slate-200 bg-slate-100 ${
                  mobilePane === 'review' ? 'hidden lg:flex' : 'flex flex-1'
                }`}
              >
                {/* Live Isolated Preview Pane */}
                {hasSandboxCode && (
                  <div
                    className={`flex-col min-h-0 border-b border-slate-200 ${
                      mobilePane === 'code'
                        ? 'hidden lg:flex lg:h-[52%]'
                        : 'flex flex-1 lg:flex-none lg:h-[52%]'
                    }`}
                  >
                    {/* Preview Toolbar with Viewport Toggles */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3.5 py-2 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-800 ml-2">
                          اجرای زنده کد دانشجو (ایزوله)
                        </span>
                        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                          {(
                            [
                              { key: 'desktop', label: 'دسکتاپ (100%)', icon: Monitor },
                              { key: 'tablet', label: 'تبلت (768px)', icon: Tablet },
                              { key: 'mobile', label: 'موبایل (375px)', icon: Smartphone },
                            ] as const
                          ).map((vp) => {
                            const Icon = vp.icon;
                            const active = viewport === vp.key;
                            return (
                              <button
                                key={vp.key}
                                type="button"
                                title={vp.label}
                                onClick={() => setViewport(vp.key)}
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold transition-colors ${
                                  active
                                    ? 'bg-[#042A1B] text-[#7AE36A]'
                                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                                <span className="hidden xl:inline">{vp.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConsoleOpen((v) => !v)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors ${
                            errorCount > 0
                              ? 'border-rose-200 bg-rose-50 text-rose-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <Terminal className="w-3.5 h-3.5" />
                          <span>کنسول</span>
                          {consoleLogs.length > 0 && (
                            <span className="tabular-nums">({formatPersianNumber(consoleLogs.length)})</span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConsoleLogs([]);
                            setPreviewVersion((v) => v + 1);
                          }}
                          title="اجرای مجدد پیش‌نمایش"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Strictly Isolated Iframe Stage (ONLY allow-scripts, NEVER allow-same-origin) */}
                    <div className="flex-1 min-h-0 flex items-stretch justify-center overflow-auto bg-slate-200/70 p-2">
                      <div
                        className={`h-full bg-white shadow-sm border border-slate-200 transition-all duration-200 overflow-hidden ${
                          viewport === 'desktop'
                            ? 'w-full rounded-lg'
                            : viewport === 'tablet'
                              ? 'w-full max-w-[768px] rounded-xl'
                              : 'w-full max-w-[375px] rounded-2xl'
                        }`}
                      >
                        <iframe
                          key={previewVersion}
                          title="پیش‌نمایش ایزوله کد دانشجو"
                          sandbox="allow-scripts"
                          srcDoc={previewSrcDoc}
                          className="h-full w-full border-0 bg-white"
                        />
                      </div>
                    </div>

                    {/* Console Drawer */}
                    {consoleOpen && (
                      <div className="h-28 shrink-0 border-t border-slate-800 bg-[#0a0f15] flex flex-col">
                        <div className="flex items-center justify-between border-b border-slate-800 px-3 py-1 text-[11px] text-slate-400">
                          <span>خروجی Console</span>
                          <button
                            type="button"
                            onClick={() => setConsoleLogs([])}
                            className="hover:text-white"
                          >
                            پاک کردن
                          </button>
                        </div>
                        <div
                          dir="ltr"
                          className="flex-1 overflow-y-auto px-3 py-1.5 font-mono text-[11px] space-y-1 text-left"
                        >
                          {consoleLogs.length === 0 ? (
                            <p className="text-slate-500">خروجی یا خطایی ثبت نشده است.</p>
                          ) : (
                            consoleLogs.map((entry) => (
                              <div
                                key={entry.id}
                                className={
                                  entry.level === 'error'
                                    ? 'text-rose-400'
                                    : entry.level === 'warn'
                                      ? 'text-amber-300'
                                      : 'text-slate-200'
                                }
                              >
                                <span className="opacity-60 mr-1.5">[{entry.level}]</span>
                                <span>{entry.message}</span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Read-Only Code & Submission Metadata Inspector */}
                <div
                  className={`flex-col min-h-0 bg-[#0d131a] ${
                    mobilePane === 'preview' && hasSandboxCode
                      ? 'hidden lg:flex lg:flex-1'
                      : 'flex flex-1'
                  }`}
                >
                  {/* External Link & Student Note Strip */}
                  {(activeRevision?.externalLink || activeRevision?.studentNote) && (
                    <div className="border-b border-slate-800 bg-slate-900/90 px-4 py-2.5 space-y-1.5 text-xs shrink-0">
                      {activeRevision?.externalLink && isValidHttpUrl(activeRevision.externalLink) && (
                        <div className="flex items-center gap-2 text-emerald-300">
                          <span className="font-bold text-slate-300 shrink-0">لینک ارسال‌شده:</span>
                          <a
                            href={activeRevision.externalLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            dir="ltr"
                            className="inline-flex items-center gap-1 font-mono hover:underline truncate"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{activeRevision.externalLink}</span>
                          </a>
                        </div>
                      )}
                      {activeRevision?.studentNote && (
                        <p className="text-slate-200 leading-6">
                          <span className="font-bold text-[#7AE36A] ml-1.5">توضیح دانشجو:</span>
                          {activeRevision.studentNote}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Code Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0a0f15] px-3 py-2 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <div className="inline-flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5">
                        <button
                          type="button"
                          onClick={() => setCodeSource('student')}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            codeSource === 'student'
                              ? 'bg-[#042A1B] text-[#7AE36A]'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          کد دانشجو
                        </button>
                        <button
                          type="button"
                          onClick={() => setCodeSource('solution')}
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            codeSource === 'solution'
                              ? 'bg-emerald-700 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <BookOpenCheck className="w-3 h-3" />
                          <span>راه‌حل استاندارد</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1" dir="ltr">
                        {CODE_TABS.map((tab) => {
                          const active = activeCodeTab === tab.key;
                          const nonEmpty = (displayedCodeBundle[tab.key] || '').trim().length > 0;
                          return (
                            <button
                              key={tab.key}
                              type="button"
                              onClick={() => setActiveCodeTab(tab.key)}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-mono font-semibold transition-colors ${
                                active
                                  ? 'bg-slate-800 text-white'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              <span>{tab.label}</span>
                              {nonEmpty && <span className="h-1.5 w-1.5 rounded-full bg-[#7AE36A]" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleCopyDisplayedCode()}
                      disabled={!displayedCodeText}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-800 disabled:opacity-40"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#7AE36A]" />
                          <span>کپی شد</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>کپی</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Read-only Code Content */}
                  <pre
                    dir="ltr"
                    className="flex-1 min-h-0 overflow-auto p-4 text-left font-mono text-xs leading-6 text-slate-100"
                  >
                    <code>{displayedCodeText || '// فایلی برای این بخش ثبت نشده است'}</code>
                  </pre>
                </div>
              </div>

              {/* LEFT/END (5 cols): 30-Second Grading & Quick Feedback Panel */}
              <aside
                className={`lg:col-span-5 flex-col min-h-0 overflow-hidden bg-slate-50/70 ${
                  mobilePane === 'review' ? 'flex flex-1' : 'hidden lg:flex'
                }`}
              >
                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                  {/* Collapsible Exercise Brief & Rubric Reference */}
                  <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowExerciseBrief((v) => !v)}
                      className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-extrabold text-slate-800 hover:bg-slate-50 transition-colors"
                    >
                      <span>صورت تمرین و چک‌لیست تاییدشده توسط دانشجو</span>
                      {showExerciseBrief ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </button>
                    {showExerciseBrief && (
                      <div className="border-t border-slate-100 px-4 py-3 space-y-3 text-xs text-slate-700">
                        <p className="leading-6 whitespace-pre-line">
                          {detail.exercise.description}
                        </p>
                        {activeRevision && activeRevision.checkedRubricItems.length > 0 && (
                          <div className="space-y-1.5 pt-2 border-t border-slate-100">
                            <span className="font-bold text-emerald-900 block">
                              موارد تیک‌خورده چک‌لیست توسط دانشجو:
                            </span>
                            {activeRevision.checkedRubricItems.map((item) => (
                              <div key={item} className="flex items-start gap-1.5 text-slate-700">
                                <CheckSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                <span>{item}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Verdict Selection */}
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                    <span className="text-xs font-extrabold text-slate-900 block">
                      نتیجه بازبینی استاد
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => setVerdict('approved')}
                        className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-extrabold transition-all ${
                          verdict === 'approved'
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-500/20'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>تایید استاد ✓</span>
                      </button>
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => setVerdict('needs_revision')}
                        className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-extrabold transition-all ${
                          verdict === 'needs_revision'
                            ? 'border-rose-500 bg-rose-50 text-rose-900 ring-2 ring-rose-500/20'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <AlertTriangle className="w-4 h-4 text-rose-600" />
                        <span>نیازمند اصلاح</span>
                      </button>
                    </div>

                    {/* Score & Star Rating */}
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <AdminField label="نمره (۰ تا ۱۰۰)">
                        <AdminInput
                          type="number"
                          min={0}
                          max={100}
                          dir="ltr"
                          disabled={!canManage}
                          value={score}
                          onChange={(e) => setScore(e.target.value)}
                          placeholder="100"
                        />
                      </AdminField>

                      <div className="space-y-1.5">
                        <span className="text-xs font-semibold text-slate-700 block">
                          امتیاز ستاره‌ای
                        </span>
                        <div className="flex items-center gap-1 min-h-[40px] px-2.5 rounded-lg border border-slate-200 bg-slate-50/70">
                          {[1, 2, 3, 4, 5].map((starVal) => (
                            <button
                              key={starVal}
                              type="button"
                              disabled={!canManage}
                              onClick={() => setRating(starVal)}
                              aria-label={`${starVal} ستاره`}
                              className="p-0.5 transition-transform hover:scale-110 disabled:opacity-50"
                            >
                              <Star
                                className={`w-5 h-5 ${
                                  starVal <= rating
                                    ? 'fill-amber-400 text-amber-500'
                                    : 'text-slate-300'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Quick Feedback Snippets */}
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                    <span className="text-xs font-extrabold text-slate-900 block">
                      برچسب‌ها و پاسخ‌های آماده سریع
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_FEEDBACK_SNIPPETS.map((snippet) => {
                        const selected = quickTags.includes(snippet.tag);
                        return (
                          <button
                            key={snippet.tag}
                            type="button"
                            disabled={!canManage}
                            onClick={() => toggleQuickSnippet(snippet)}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                              selected
                                ? 'border-[#042A1B] bg-[#042A1B] text-[#7AE36A]'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-400 hover:bg-emerald-50/50'
                            }`}
                          >
                            {selected ? '✓ ' : '+ '}
                            {snippet.tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Feedback & Suggested Code */}
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3.5">
                    <AdminField
                      label="متن بازخورد استاد برای دانشجو"
                      required
                      counter={`${feedback.length}/5000`}
                    >
                      <AdminTextarea
                        rows={4}
                        maxLength={5000}
                        disabled={!canManage}
                        value={feedback}
                        onChange={(e) => setFeedback(e.target.value)}
                        placeholder="نقاط قوت پیاده‌سازی و نکات پیشنهادی برای بهبود کد را بنویسید..."
                      />
                    </AdminField>

                    <AdminField label="کد پیشنهادی / اصلاح‌شده استاد (اختیاری)">
                      <AdminTextarea
                        dir="ltr"
                        rows={4}
                        spellCheck={false}
                        disabled={!canManage}
                        value={suggestedCode}
                        onChange={(e) => setSuggestedCode(e.target.value)}
                        placeholder="// قطعه کد پیشنهادی برای کمک به دانشجو..."
                        className="font-mono text-xs bg-slate-950 text-slate-100 border-slate-800"
                      />
                    </AdminField>
                  </div>

                  {/* Previous Reviews Timeline */}
                  {detail.revisions.some((r) => r.review) && (
                    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                      <span className="text-xs font-extrabold text-slate-900 block">
                        سوابق بازبینی‌های قبلی این تمرین
                      </span>
                      <div className="space-y-2">
                        {[...detail.revisions]
                          .reverse()
                          .filter((r) => r.review)
                          .map((rev) => (
                            <div
                              key={rev.revisionNumber}
                              className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-900">
                                  نسخه {formatPersianNumber(rev.revisionNumber)} ·{' '}
                                  {rev.review?.verdict === 'approved' ? 'تایید شد ✓' : 'نیازمند اصلاح'}
                                </span>
                                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                                  <Clock className="w-3 h-3" />
                                  {formatPersianDateTime(rev.review?.reviewedAt)}
                                </span>
                              </div>
                              <p className="text-slate-700 leading-5 whitespace-pre-line">
                                {rev.review?.feedback}
                              </p>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Sticky Studio Footer */}
                {canManage && (
                  <footer className="border-t border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <AdminButton
                      variant="outline"
                      size="sm"
                      isLoading={submitting}
                      onClick={() => void handleSubmitReview(false)}
                      icon={<Send className="w-3.5 h-3.5" />}
                    >
                      ثبت بازبینی
                    </AdminButton>

                    <AdminButton
                      variant="primary"
                      size="sm"
                      isLoading={submitting}
                      onClick={() => void handleSubmitReview(true)}
                      icon={<ArrowLeft className="w-4 h-4" />}
                    >
                      {detail.nextPendingSubmissionId
                        ? 'ثبت و رفتن به تمرین بعدی'
                        : 'ثبت بازبینی و بستن'}
                    </AdminButton>
                  </footer>
                )}
              </aside>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
