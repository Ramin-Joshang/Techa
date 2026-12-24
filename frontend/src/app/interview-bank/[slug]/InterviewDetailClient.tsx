'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Code2,
  Eye,
  EyeOff,
  Flame,
  GraduationCap,
  HelpCircle,
  Loader2,
  Lock,
  LogIn,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
  StickyNote,
  Terminal,
  Zap,
} from 'lucide-react';
import type {
  InterviewProgressStatus,
  InterviewQuestionDetailDto,
  InterviewSandboxCodeDto,
} from '@techa/shared';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../components/ui/ToastProvider';
import {
  INTERVIEW_ACCESS_META,
  INTERVIEW_CATEGORY_LABELS,
  INTERVIEW_PHASE_META,
  INTERVIEW_SENIORITY_META,
  INTERVIEW_TYPE_LABELS,
  formatFaNumber,
  formatInterviewPrice,
  interviewClient,
} from '../../../lib/interview-client';
import QaSafeMarkdown, { QaCodeBlockView } from '../../../components/qa/QaSafeMarkdown';
import InterviewSandbox from '../../../components/interviews/InterviewSandbox';
import ContentReportButton from '../../../components/docs/ContentReportButton';

const KEEP_EXPANDED_STORAGE_KEY = 'techa_interview_keep_answer_expanded';

export default function InterviewDetailClient({ slug }: { slug: string }) {
  const { isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const [detail, setDetail] = useState<InterviewQuestionDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [answerRevealed, setAnswerRevealed] = useState(false);
  const [keepExpanded, setKeepExpanded] = useState(false);
  const [openTrapIndex, setOpenTrapIndex] = useState<number | null>(0);
  const [noteOpen, setNoteOpen] = useState(false);
  const [personalNote, setPersonalNote] = useState('');
  const [savingProgress, setSavingProgress] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(KEEP_EXPANDED_STORAGE_KEY);
      if (saved === '1') {
        setKeepExpanded(true);
        setAnswerRevealed(true);
      }
    } catch {
      // Storage unavailable
    }
  }, []);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await interviewClient.getQuestionBySlug(slug);
      setDetail(data);
      setPersonalNote(data.userProgress?.personalNote || '');
      setOpenTrapIndex(0);
      setAnswerRevealed((prev) => (keepExpanded ? true : prev));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'سوال مصاحبه مورد نظر یافت نشد.');
    } finally {
      setLoading(false);
    }
  }, [slug, keepExpanded]);

  useEffect(() => {
    setAnswerRevealed(keepExpanded);
    void loadDetail();
  }, [slug, loadDetail, keepExpanded]);

  const toggleKeepExpanded = () => {
    const next = !keepExpanded;
    setKeepExpanded(next);
    if (next) setAnswerRevealed(true);
    try {
      window.localStorage.setItem(KEEP_EXPANDED_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Storage unavailable
    }
  };

  const requireLoginToast = () => {
    showToast('برای ذخیره وضعیت تسلط و یادداشت شخصی، ابتدا وارد حساب خود شوید.', 'info');
  };

  const handleUpdateStatus = async (status: InterviewProgressStatus) => {
    if (!detail) return;
    if (!isAuthenticated) {
      requireLoginToast();
      return;
    }
    setSavingProgress(true);
    try {
      const nextStatus: InterviewProgressStatus =
        detail.userProgress?.status === status ? 'unseen' : status;
      const updated = await interviewClient.updateProgress(detail.id, { status: nextStatus });
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              userProgress: updated,
            }
          : prev
      );
      showToast(
        nextStatus === 'mastered'
          ? 'به عنوان «مسلط شدم» ثبت شد.'
          : nextStatus === 'needs_review'
            ? 'به لیست «مرور شب مصاحبه» اضافه شد.'
            : 'وضعیت مطالعه بازنشانی شد.',
        'success'
      );
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'ذخیره وضعیت ناموفق بود.', 'error');
    } finally {
      setSavingProgress(false);
    }
  };

  const handleToggleBookmark = async () => {
    if (!detail) return;
    if (!isAuthenticated) {
      requireLoginToast();
      return;
    }
    setSavingProgress(true);
    try {
      const nextBookmarked = !detail.userProgress?.isBookmarked;
      const updated = await interviewClient.updateProgress(detail.id, {
        isBookmarked: nextBookmarked,
      });
      setDetail((prev) => (prev ? { ...prev, userProgress: updated } : prev));
      showToast(nextBookmarked ? 'سوال نشانک‌گذاری شد.' : 'نشانک سوال برداشته شد.', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر نشانک.', 'error');
    } finally {
      setSavingProgress(false);
    }
  };

  const handleSaveNote = async () => {
    if (!detail) return;
    if (!isAuthenticated) {
      requireLoginToast();
      return;
    }
    setSavingProgress(true);
    try {
      const updated = await interviewClient.updateProgress(detail.id, {
        personalNote: personalNote.trim() || null,
      });
      setDetail((prev) => (prev ? { ...prev, userProgress: updated } : prev));
      showToast('یادداشت شخصی شما ذخیره شد.', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره یادداشت.', 'error');
    } finally {
      setSavingProgress(false);
    }
  };

  const handleSaveDraft = async (draft: InterviewSandboxCodeDto) => {
    if (!detail) return;
    if (!isAuthenticated) {
      requireLoginToast();
      return;
    }
    try {
      const updated = await interviewClient.updateProgress(detail.id, {
        lastDraftCode: draft,
      });
      setDetail((prev) => (prev ? { ...prev, userProgress: updated } : prev));
      showToast('پیش‌نویس کد شما ذخیره شد.', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره پیش‌نویس کد.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="min-h-[75vh] bg-slate-50 flex flex-col items-center justify-center gap-3 text-slate-600">
        <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
        <p className="text-sm font-medium">در حال بارگذاری سوال مصاحبه...</p>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="min-h-[75vh] bg-slate-50 flex items-center justify-center px-4 py-16 text-slate-900">
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-8 max-w-md w-full text-center space-y-4">
          <AlertCircle className="h-9 w-9 text-amber-500 mx-auto" />
          <h1 className="text-lg font-black text-slate-900">سوال مصاحبه یافت نشد</h1>
          <p className="text-xs sm:text-sm text-slate-600">{error}</p>
          <Link
            href="/interview-bank"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-extrabold"
          >
            بازگشت به بانک سوالات مصاحبه
          </Link>
        </div>
      </div>
    );
  }

  const phaseMeta = INTERVIEW_PHASE_META[detail.phase];
  const seniorityMeta = INTERVIEW_SENIORITY_META[detail.seniority];
  const accessMeta = INTERVIEW_ACCESS_META[detail.accessPolicy];
  const status = detail.userProgress?.status || 'unseen';
  const isBookmarked = Boolean(detail.userProgress?.isBookmarked);
  const showSandbox =
    detail.questionType === 'coding_challenge' ||
    detail.questionType === 'output_prediction' ||
    Boolean(detail.starterCode && (detail.starterCode.js || detail.starterCode.html));

  const unlockReason = detail.unlockGuidance?.reason;

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-900">
      {/* Top Hero / Breadcrumb */}
      <section className="border-b border-slate-200 bg-gradient-to-b from-violet-50/60 via-white to-white">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-5">
          <nav aria-label="مسیر صفحه" className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <Link href="/interview-bank" className="hover:text-violet-700 transition-colors font-medium">
              بانک سوالات مصاحبه
            </Link>
            <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
            <Link
              href={`/interview-bank?phase=${detail.phase}`}
              className="hover:text-violet-700 transition-colors font-medium"
            >
              {phaseMeta.title}
            </Link>
            <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-slate-900 font-bold truncate max-w-[260px]">{detail.title}</span>
          </nav>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`font-black ${phaseMeta.accentClass}`}>فاز {phaseMeta.step}</span>
              <span className="text-slate-300">·</span>
              <span className="font-mono text-slate-700 font-bold" dir="ltr">
                {INTERVIEW_CATEGORY_LABELS[detail.category]}
              </span>
              <span className={`px-2 py-0.5 rounded-md border font-bold ${seniorityMeta.className}`}>
                {seniorityMeta.label}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-medium">
                {detail.questionType === 'coding_challenge' ? (
                  <Code2 className="h-3.5 w-3.5 text-indigo-600" />
                ) : detail.questionType === 'output_prediction' ? (
                  <Terminal className="h-3.5 w-3.5 text-amber-600" />
                ) : null}
                <span>{INTERVIEW_TYPE_LABELS[detail.questionType]}</span>
              </span>
              {detail.isHot && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700 font-bold">
                  <Flame className="h-3.5 w-3.5 text-amber-500" />
                  <span>پرتکرار مصاحبه</span>
                </span>
              )}
              <span className={`px-2 py-0.5 rounded-md border font-semibold ${accessMeta.className}`}>
                {accessMeta.shortLabel}
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black text-slate-900 leading-[1.25] text-balance">
              {detail.title}
            </h1>

            {detail.summary && (
              <p className="text-sm sm:text-base text-slate-600 leading-7 max-w-3xl">
                {detail.summary}
              </p>
            )}
          </div>

          {/* Personal Mastery Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200/80">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={savingProgress}
                onClick={() => void handleUpdateStatus('mastered')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-all ${
                  status === 'mastered'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>مسلط شدم</span>
              </button>

              <button
                type="button"
                disabled={savingProgress}
                onClick={() => void handleUpdateStatus('needs_review')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-all ${
                  status === 'needs_review'
                    ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                    : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200'
                }`}
              >
                <RefreshCw className="h-4 w-4" />
                <span>نیاز به مرور</span>
              </button>

              <button
                type="button"
                disabled={savingProgress}
                onClick={() => void handleToggleBookmark()}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                  isBookmarked
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-300'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} />
                <span>{isBookmarked ? 'نشانک‌شده' : 'نشانک'}</span>
              </button>

              <button
                type="button"
                onClick={() => setNoteOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors"
              >
                <StickyNote className="h-4 w-4 text-violet-600" />
                <span>یادداشت شخصی</span>
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Eye className="h-3.5 w-3.5" />
                {formatFaNumber(detail.viewsCount)} بازدید
              </span>
              {detail.relatedLesson && (
                <ContentReportButton
                  courseId={detail.relatedLesson.courseId}
                  lessonId={detail.relatedLesson.id}
                  lessonTitle={detail.relatedLesson.title}
                  variant="inline"
                />
              )}
            </div>
          </div>

          {noteOpen && (
            <div className="rounded-2xl border border-violet-200 bg-violet-50/50 p-4 space-y-2.5">
              <label htmlFor="interview-personal-note" className="text-xs font-bold text-violet-800 block">
                یادداشت و جمع‌بندی شخصی شما برای مرور شب مصاحبه
              </label>
              <textarea
                id="interview-personal-note"
                rows={3}
                maxLength={3000}
                value={personalNote}
                onChange={(e) => setPersonalNote(e.target.value)}
                placeholder="نکات کلیدی یا مثال شخصی خود را اینجا بنویسید..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingProgress}
                  onClick={() => void handleSaveNote()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>ذخیره یادداشت</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Main Content */}
      <main className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
        {/* Prompt Card (always visible for SEO & challenge context) */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm p-6 sm:p-7 space-y-4">
          <div className="flex items-center gap-2 text-xs font-extrabold text-violet-700">
            <HelpCircle className="h-4 w-4 text-violet-600" />
            <span>صورت سوال مصاحبه</span>
          </div>
          <div className="text-sm sm:text-base text-slate-800 leading-8 whitespace-pre-line">
            {detail.prompt}
          </div>
          {detail.codeSnippet && detail.codeSnippet.code && (
            <QaCodeBlockView
              code={detail.codeSnippet.code}
              language={detail.codeSnippet.language}
            />
          )}
          {detail.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-2">
              {detail.tags.map((tag) => (
                <Link
                  key={tag}
                  href={`/interview-bank?search=${encodeURIComponent(tag)}`}
                  dir="ltr"
                  className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-mono text-slate-700"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Isolated Live Sandbox for Output Prediction / Coding Challenges */}
        {showSandbox && (
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Terminal className="h-4 w-4 text-indigo-600" />
              <span>محیط اجرای زنده و ایزوله (سندباکس)</span>
            </div>
            <InterviewSandbox
              starterCode={detail.starterCode || (detail.codeSnippet ? { html: '', css: '', js: detail.codeSnippet.code } : { html: '', css: '', js: '' })}
              initialDraftCode={detail.userProgress?.lastDraftCode || null}
              solutionCode={!detail.locked ? detail.solutionCode || null : null}
              canRevealSolution={!detail.locked && answerRevealed}
              onSaveDraft={isAuthenticated ? handleSaveDraft : undefined}
            />
          </section>
        )}

        {/* Answer Area OR Transparent Paywall */}
        {detail.locked ? (
          <section className="rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50/75 via-white to-slate-50 p-6 sm:p-8 space-y-6 shadow-sm">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-2xl bg-amber-100/80 border border-amber-200 flex items-center justify-center shrink-0">
                {unlockReason === 'LOGIN_REQUIRED' ? (
                  <LogIn className="h-6 w-6 text-indigo-600" />
                ) : unlockReason === 'GRADUATE_REQUIRED' ? (
                  <GraduationCap className="h-6 w-6 text-violet-600" />
                ) : (
                  <Lock className="h-6 w-6 text-amber-600" />
                )}
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg sm:text-xl font-black text-slate-900">
                  {unlockReason === 'LOGIN_REQUIRED'
                    ? 'برای مشاهده پاسخ استاندارد وارد حساب خود شوید'
                    : unlockReason === 'PROGRESS_REQUIRED'
                      ? 'برای باز شدن این سوال، پیشرفت دوره را تکمیل کنید'
                      : unlockReason === 'GRADUATE_REQUIRED'
                        ? 'ویژه فارغ‌التحصیلان دوره و کارآموزان تاییدشده تکا'
                        : 'این پاسخ و تله‌های مصاحبه مخصوص دانشجویان دوره است'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-7">
                  {detail.unlockGuidance?.message}
                </p>
              </div>
            </div>

            {unlockReason === 'PROGRESS_REQUIRED' &&
              typeof detail.unlockGuidance?.requiredProgressPercent === 'number' && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                    <span className="text-slate-600">پیشرفت فعلی شما</span>
                    <span className="text-emerald-700">
                      {formatFaNumber(detail.unlockGuidance.currentProgressPercent ?? 0)}٪ از{' '}
                      {formatFaNumber(detail.unlockGuidance.requiredProgressPercent)}٪ مورد نیاز
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            ((detail.unlockGuidance.currentProgressPercent ?? 0) /
                              Math.max(1, detail.unlockGuidance.requiredProgressPercent)) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

            {unlockReason === 'LOGIN_REQUIRED' && (
              <div className="flex flex-wrap gap-3">
                <Link
                  href={`/login?next=${encodeURIComponent(`/interview-bank/${detail.slug}`)}`}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold transition-colors shadow-sm"
                >
                  <LogIn className="h-4 w-4" />
                  <span>ورود به حساب کاربری</span>
                </Link>
                <Link
                  href={`/register?next=${encodeURIComponent(`/interview-bank/${detail.slug}`)}`}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 text-sm font-bold transition-colors"
                >
                  <span>ثبت‌نام رایگان</span>
                </Link>
              </div>
            )}

            {detail.unlockGuidance?.requiredCourses &&
              detail.unlockGuidance.requiredCourses.length > 0 && (
                <div className="space-y-3">
                  <div className="text-xs font-bold text-slate-600">دوره‌های مرتبط برای بازگشایی:</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {detail.unlockGuidance.requiredCourses.map((course) => (
                      <Link
                        key={course.id}
                        href={`/docs/${course.slug}`}
                        className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white hover:border-emerald-400 p-4 transition-all shadow-sm"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="text-sm font-extrabold text-slate-900 group-hover:text-emerald-700 truncate">
                            {course.title}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums">
                            {course.isEnrolled
                              ? `ثبت‌نام شده · پیشرفت ${formatFaNumber(course.progressPercent ?? 0)}٪`
                              : formatInterviewPrice(course.effectivePrice)}
                          </div>
                        </div>
                        <ArrowLeft className="h-4 w-4 text-emerald-600 shrink-0" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}

            {unlockReason === 'GRADUATE_REQUIRED' && (
              <div className="rounded-xl border border-violet-200 bg-violet-50 p-4 text-xs text-violet-900 leading-6">
                اگر دوره کارآموزی تکا را به پایان رسانده‌اید، تیم آموزش پس از تایید نهایی دسترسی کامل بخش فارغ‌التحصیلان و شبیه‌ساز را برای حساب شما فعال می‌کند.
              </div>
            )}
          </section>
        ) : (
          /* Active Recall Mode + 4-Part Answer Card */
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <Sparkles className="h-4 w-4 text-violet-600" />
                <span>پاسخ استاندارد و تله‌های مصاحبه‌کننده</span>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none font-medium">
                <input
                  type="checkbox"
                  checked={keepExpanded}
                  onChange={toggleKeepExpanded}
                  className="rounded border-slate-300 accent-violet-600"
                />
                <span>پاسخ‌ها همیشه باز بمانند</span>
              </label>
            </div>

            {!answerRevealed ? (
              <div className="relative rounded-3xl border border-violet-200 bg-gradient-to-b from-violet-50/70 via-white to-slate-50 p-8 sm:p-10 text-center space-y-4 overflow-hidden shadow-sm">
                <div className="pointer-events-none select-none blur-md opacity-30 text-sm text-slate-600 max-w-xl mx-auto leading-7">
                  قبل از دیدن پاسخ استاندارد، سعی کن جواب را در ۳۰ ثانیه برای خودت بلند توضیح بدهی. این تکنیک Active Recall بیشترین تاثیر را در موفقیت مصاحبه فنی دارد.
                </div>
                <div className="relative z-10 space-y-3">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-700">
                    <EyeOff className="h-4 w-4" />
                    <span>حالت یادآوری فعال (Active Recall)</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto leading-7">
                    ابتدا در ذهن خودت یا با صدای بلند پاسخ بده، سپس دکمه زیر را بزن تا جواب ۳۰ ثانیه‌ای، تحلیل عمیق و تله‌های مصاحبه‌کننده نمایش داده شود.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAnswerRevealed(true)}
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-extrabold transition-colors shadow-sm"
                  >
                    <Eye className="h-4 w-4" />
                    <span>مشاهده پاسخ استاندارد و تله‌های مصاحبه</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Part 1: 30-Second Golden Answer */}
                {detail.quickAnswer30s && (
                  <div className="rounded-2xl border border-emerald-200 bg-gradient-to-l from-emerald-50/90 via-emerald-50/40 to-white p-6 space-y-2.5 shadow-sm">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-700">
                      <Zap className="h-4 w-4 text-emerald-600" />
                      <span>پاسخ طلایی ۳۰ ثانیه‌ای (خلاصه‌ای که باید اول بگویی)</span>
                    </div>
                    <p className="text-sm sm:text-base text-slate-900 leading-8 font-medium whitespace-pre-line">
                      {detail.quickAnswer30s}
                    </p>
                  </div>
                )}

                {/* Expected Output (for output_prediction) */}
                {detail.expectedOutput && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 space-y-2">
                    <div className="text-xs font-extrabold text-amber-800 flex items-center gap-1.5">
                      <Terminal className="h-4 w-4 text-amber-600" />
                      <span>خروجی مورد انتظار</span>
                    </div>
                    <pre
                      dir="ltr"
                      className="rounded-xl bg-[#0d131a] border border-slate-800 p-3.5 text-xs sm:text-sm font-mono text-amber-200 overflow-x-auto whitespace-pre-wrap"
                    >
                      {detail.expectedOutput}
                    </pre>
                  </div>
                )}

                {/* Part 2: Deep Explanation */}
                {detail.deepExplanation && (
                  <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-6 sm:p-7 text-slate-800 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                      <BookOpen className="h-4 w-4 text-emerald-600" />
                      <span>تحلیل عمیق و علمی</span>
                    </div>
                    <QaSafeMarkdown content={detail.deepExplanation} />
                  </div>
                )}

                {/* Part 3: Follow-up Interviewer Traps */}
                {detail.followUpTraps && detail.followUpTraps.length > 0 && (
                  <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/45 p-5 sm:p-6 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-indigo-800">
                      <ShieldAlert className="h-4 w-4 text-indigo-600" />
                      <span>سوالات پیگیری و تله‌های مصاحبه‌کننده</span>
                    </div>
                    <div className="space-y-2.5">
                      {detail.followUpTraps.map((trap, idx) => {
                        const open = openTrapIndex === idx;
                        return (
                          <div
                            key={idx}
                            className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm"
                          >
                            <button
                              type="button"
                              onClick={() => setOpenTrapIndex(open ? null : idx)}
                              className="w-full flex items-center justify-between gap-3 px-4 py-3 text-right hover:bg-slate-50 transition-colors"
                            >
                              <span className="text-xs sm:text-sm font-bold text-slate-900">
                                {trap.question}
                              </span>
                              {open ? (
                                <ChevronUp className="h-4 w-4 text-indigo-600 shrink-0" />
                              ) : (
                                <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                              )}
                            </button>
                            {open && (
                              <div className="px-4 pb-4 pt-3 border-t border-slate-100 text-xs sm:text-sm text-slate-700 leading-7 whitespace-pre-line">
                                {trap.idealAnswer}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Part 4: Common Mistakes */}
                {detail.commonMistakes && detail.commonMistakes.length > 0 && (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5 sm:p-6 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-rose-800">
                      <AlertTriangle className="h-4 w-4 text-rose-600" />
                      <span>اشتباهات رایج که باعث رد شدن می‌شوند</span>
                    </div>
                    <ul className="space-y-2">
                      {detail.commonMistakes.map((mistake, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 text-xs sm:text-sm text-rose-900/90 leading-7"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-rose-500 mt-2.5 shrink-0" />
                          <span>{mistake}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Related Lesson / Course Bridge */}
        {(detail.relatedLesson || detail.relatedCourses.length > 0) && (
          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-emerald-600" />
              <span>برای تسلط عمیق‌تر روی این مبحث</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {detail.relatedLesson && (
                <Link
                  href={`/docs/${detail.relatedLesson.courseSlug}/${detail.relatedLesson.slug}`}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50 p-4 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <span className="text-[11px] font-bold text-emerald-700 block">درس مرتبط</span>
                    <span className="text-sm font-extrabold text-slate-900 truncate block">
                      {detail.relatedLesson.title}
                    </span>
                    <span className="text-[11px] text-slate-600 truncate block">
                      دوره {detail.relatedLesson.courseTitle}
                    </span>
                  </div>
                  <ArrowLeft className="h-4 w-4 text-emerald-600 shrink-0" />
                </Link>
              )}
              {detail.relatedCourses.slice(0, detail.relatedLesson ? 1 : 2).map((course) => (
                <Link
                  key={course.id}
                  href={`/docs/${course.slug}`}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-emerald-300 hover:bg-white p-4 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <span className="text-[11px] font-bold text-slate-500 block">دوره مرتبط</span>
                    <span className="text-sm font-extrabold text-slate-900 group-hover:text-emerald-700 truncate block">
                      {course.title}
                    </span>
                    <span className="text-[11px] text-slate-600 tabular-nums block">
                      {formatInterviewPrice(course.effectivePrice)}
                    </span>
                  </div>
                  <ArrowLeft className="h-4 w-4 text-slate-400 group-hover:text-emerald-600 shrink-0" />
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Prev / Next Question Navigation */}
        <footer className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-200">
          {detail.prevQuestion ? (
            <Link
              href={`/interview-bank/${detail.prevQuestion.slug}`}
              className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white hover:border-violet-300 p-4 transition-colors shadow-sm"
            >
              <ArrowRight className="h-5 w-5 text-violet-600 shrink-0" />
              <div className="min-w-0 space-y-0.5">
                <span className="text-[11px] font-bold text-slate-500 block">سوال قبلی</span>
                <span className="text-sm font-bold text-slate-900 truncate block">
                  {detail.prevQuestion.title}
                </span>
              </div>
            </Link>
          ) : (
            <div />
          )}

          {detail.nextQuestion ? (
            <Link
              href={`/interview-bank/${detail.nextQuestion.slug}`}
              className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white hover:border-violet-300 p-4 transition-colors shadow-sm"
            >
              <div className="min-w-0 space-y-0.5">
                <span className="text-[11px] font-bold text-slate-500 block">سوال بعدی</span>
                <span className="text-sm font-bold text-slate-900 truncate block">
                  {detail.nextQuestion.title}
                </span>
              </div>
              <ArrowLeft className="h-5 w-5 text-violet-600 shrink-0" />
            </Link>
          ) : (
            <Link
              href="/interview-bank/mock"
              className="group flex items-center justify-between gap-3 rounded-2xl border border-violet-200 bg-violet-50/70 hover:bg-violet-100/70 p-4 transition-colors shadow-sm"
            >
              <div className="min-w-0 space-y-0.5">
                <span className="text-[11px] font-bold text-violet-700 block">گام بعدی</span>
                <span className="text-sm font-extrabold text-slate-900 truncate block">
                  آزمون خود در شبیه‌ساز مصاحبه
                </span>
              </div>
              <ArrowLeft className="h-5 w-5 text-violet-600 shrink-0" />
            </Link>
          )}
        </footer>
      </main>
    </div>
  );
}
