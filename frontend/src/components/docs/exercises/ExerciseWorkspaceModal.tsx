'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type {
  ExerciseCodeBundle,
  ExerciseSolutionDto,
  StudentExerciseWorkspaceDto,
} from '@techa/shared';
import {
  AlertTriangle,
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
  Eye,
  Lightbulb,
  Link2,
  Loader2,
  Lock,
  MessageSquareText,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Star,
  Terminal,
  X,
} from 'lucide-react';
import {
  EXERCISE_DIFFICULTY_META,
  EXERCISE_REVIEW_MODE_META,
  EXERCISE_STATUS_META,
  buildIsolatedExerciseSrcDoc,
  exercisesClient,
} from '../../../lib/exercises-client';
import { formatPersianDate } from '../../../lib/learning-client';
import { useToast } from '../../ui/ToastProvider';
import ExerciseRichDescription from './ExerciseRichDescription';
import SolutionCompareModal from './SolutionCompareModal';

const CodeMirrorPane = dynamic(() => import('../content/CodeMirrorPane'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-[#0d131a] text-xs text-slate-400">
      <Loader2 className="h-4 w-4 animate-spin ml-2 text-emerald-400" />
      <span>در حال آماده‌سازی ویرایشگر کد...</span>
    </div>
  ),
});

type CodeTabKey = 'html' | 'css' | 'js';
type MobileTabKey = 'problem' | 'editor' | 'preview';
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

interface ConsoleEntry {
  id: string;
  level: 'log' | 'warn' | 'error';
  message: string;
}

const CODE_TABS: { key: CodeTabKey; label: string; filePath: string }[] = [
  { key: 'html', label: 'HTML', filePath: 'index.html' },
  { key: 'css', label: 'CSS', filePath: 'styles.css' },
  { key: 'js', label: 'JS', filePath: 'script.js' },
];

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '';

function resolveExerciseImageUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/api/')) return `${API_BASE_URL}${trimmed}`;
  return `${API_BASE_URL}/api/v1/public/media/${encodeURIComponent(trimmed)}`;
}

function isValidHttpUrlInput(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

interface ExerciseWorkspaceModalProps {
  exerciseId: string;
  onClose: () => void;
  onProgressChanged?: () => void;
}

export default function ExerciseWorkspaceModal({
  exerciseId,
  onClose,
  onProgressChanged,
}: ExerciseWorkspaceModalProps) {
  const toast = useToast();
  const channelId = useId();

  const [workspace, setWorkspace] = useState<StudentExerciseWorkspaceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Editor & Submission Draft State
  const [code, setCode] = useState<ExerciseCodeBundle>({ html: '', css: '', js: '' });
  const [externalLink, setExternalLink] = useState('');
  const [studentNote, setStudentNote] = useState('');
  const [checkedRubricItems, setCheckedRubricItems] = useState<string[]>([]);
  const [activeCodeTab, setActiveCodeTab] = useState<CodeTabKey>('html');
  const [mobileTab, setMobileTab] = useState<MobileTabKey>('problem');

  // Preview & Console State
  const [previewCode, setPreviewCode] = useState<ExerciseCodeBundle>({ html: '', css: '', js: '' });
  const [previewVersion, setPreviewVersion] = useState(0);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [expectedImgFailed, setExpectedImgFailed] = useState(false);

  // Auto-save & Actions State
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [unlockingHintIdx, setUnlockingHintIdx] = useState<number | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [togglingComplete, setTogglingComplete] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingSolution, setLoadingSolution] = useState(false);
  const [solutionData, setSolutionData] = useState<ExerciseSolutionDto | null>(null);
  const [solutionModalOpen, setSolutionModalOpen] = useState(false);
  const [copiedSuggestedRev, setCopiedSuggestedRev] = useState<number | null>(null);

  // Track hydration so initial load does not trigger an immediate draft save
  const hydratedRef = useRef(false);
  const draftDirtyRef = useRef(false);
  const onProgressChangedRef = useRef(onProgressChanged);
  onProgressChangedRef.current = onProgressChanged;

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    hydratedRef.current = false;
    draftDirtyRef.current = false;
    setExpectedImgFailed(false);

    try {
      const data = await exercisesClient.getWorkspace(exerciseId);
      setWorkspace(data);
      const initialCode: ExerciseCodeBundle = {
        html: data.submission.draftCode?.html ?? data.exercise.starterCode?.html ?? '',
        css: data.submission.draftCode?.css ?? data.exercise.starterCode?.css ?? '',
        js: data.submission.draftCode?.js ?? data.exercise.starterCode?.js ?? '',
      };
      setCode(initialCode);
      setPreviewCode(initialCode);
      setExternalLink(data.submission.draftLink || '');
      setStudentNote(data.submission.draftNote || '');
      setCheckedRubricItems([]);
      setConsoleLogs([]);
      setPreviewVersion((v) => v + 1);
      setSaveState('idle');

      // Pick first non-empty file tab if starter HTML is empty
      if (!initialCode.html.trim() && initialCode.css.trim()) {
        setActiveCodeTab('css');
      } else if (!initialCode.html.trim() && !initialCode.css.trim() && initialCode.js.trim()) {
        setActiveCodeTab('js');
      } else {
        setActiveCodeTab('html');
      }

      hydratedRef.current = true;
      // Refresh parent list in case unread feedback badge was just cleared on workspace open
      onProgressChangedRef.current?.();
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'امکان بارگذاری فضای کاری تمرین وجود ندارد.'
      );
    } finally {
      setLoading(false);
    }
  }, [exerciseId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  // Body scroll lock & Escape handler
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !solutionModalOpen && !resetConfirmOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, resetConfirmOpen, solutionModalOpen]);

  // Listen to isolated iframe console messages
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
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
      const message = typeof payload.message === 'string' ? payload.message : String(payload.message ?? '');
      setConsoleLogs((prev) => [
        ...prev.slice(-49),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          level,
          message,
        },
      ]);
      if (level === 'error') {
        setConsoleOpen(true);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [channelId]);

  // 1.5s Debounced Auto-Save for draftCode / draftLink / draftNote
  useEffect(() => {
    if (!hydratedRef.current || !draftDirtyRef.current || !workspace) return;

    const trimmedLink = externalLink.trim();
    const linkPayload =
      trimmedLink.length === 0
        ? null
        : isValidHttpUrlInput(trimmedLink)
          ? trimmedLink
          : undefined;

    const timer = window.setTimeout(async () => {
      setSaveState('saving');
      try {
        const res = await exercisesClient.saveDraft(exerciseId, {
          draftCode: code,
          ...(linkPayload !== undefined ? { draftLink: linkPayload } : {}),
          draftNote: studentNote.trim() ? studentNote : null,
        });
        draftDirtyRef.current = false;
        setSaveState('saved');
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                submission: {
                  ...prev.submission,
                  status: res.status,
                  draftCode: res.draftCode,
                  draftLink: res.draftLink,
                  draftNote: res.draftNote,
                },
              }
            : prev
        );
      } catch {
        setSaveState('error');
      }
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [code, externalLink, studentNote, exerciseId, workspace]);

  // Fast 450ms debounce for live preview update
  useEffect(() => {
    if (!hydratedRef.current) return;
    const timer = window.setTimeout(() => {
      setConsoleLogs([]);
      setPreviewCode(code);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [code]);

  const previewSrcDoc = useMemo(
    () =>
      buildIsolatedExerciseSrcDoc(previewCode, channelId, {
        enableInteractiveDialogs: true,
      }),
    [previewCode, channelId]
  );

  const handleRunPreview = useCallback(() => {
    setConsoleLogs([]);
    setPreviewCode({ ...code });
    setPreviewVersion((v) => v + 1);
  }, [code]);

  const handleCodeChange = useCallback(
    (nextVal: string) => {
      draftDirtyRef.current = true;
      setSaveState('idle');
      setCode((prev) => ({
        ...prev,
        [activeCodeTab]: nextVal,
      }));
    },
    [activeCodeTab]
  );

  const handleResetDraft = async () => {
    setResetting(true);
    try {
      const res = await exercisesClient.resetDraft(exerciseId);
      draftDirtyRef.current = false;
      setCode(res.draftCode);
      setPreviewCode(res.draftCode);
      setConsoleLogs([]);
      setPreviewVersion((v) => v + 1);
      setSaveState('saved');
      setResetConfirmOpen(false);
      toast.info('کد شما به نسخه اولیه تمرین بازگردانی شد.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در بازگردانی کد اولیه');
    } finally {
      setResetting(false);
    }
  };

  const handleUnlockHint = async (hintIndex: number) => {
    setUnlockingHintIdx(hintIndex);
    try {
      const unlocked = await exercisesClient.unlockHint(exerciseId, hintIndex);
      setWorkspace((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          exercise: {
            ...prev.exercise,
            hints: prev.exercise.hints.map((h) =>
              h.index === unlocked.index
                ? { ...h, unlocked: true, content: unlocked.content }
                : h
            ),
          },
          submission: {
            ...prev.submission,
            unlockedHintsCount: unlocked.unlockedHintsCount,
          },
        };
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در باز کردن راهنما');
    } finally {
      setUnlockingHintIdx(null);
    }
  };

  const handleToggleSelfComplete = async () => {
    if (!workspace) return;
    const nextCompleted = workspace.submission.status !== 'completed';
    setTogglingComplete(true);
    try {
      const res = await exercisesClient.completeSelfGuided(exerciseId, nextCompleted);
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              submission: {
                ...prev.submission,
                status: res.status,
              },
            }
          : prev
      );
      toast.success(
        nextCompleted
          ? 'آفرین! این تمرین به‌عنوان حل‌شده ثبت شد.'
          : 'وضعیت حل‌شده این تمرین برداشته شد.'
      );
      onProgressChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در ثبت وضعیت تمرین');
    } finally {
      setTogglingComplete(false);
    }
  };

  const handleSubmitForReview = async () => {
    if (!workspace) return;
    const { submissionType, checklist } = workspace.exercise;

    if (checklist.length > 0 && checkedRubricItems.length < checklist.length) {
      toast.error('لطفاً پیش از ارسال، تمام موارد چک‌لیست کنترل کیفیت را بررسی و تیک بزنید.');
      return;
    }

    const trimmedLink = externalLink.trim();
    if (submissionType === 'link' && !trimmedLink) {
      toast.error('برای این تمرین وارد کردن لینک پروژه یا گیت‌هاب الزامی است.');
      return;
    }
    if (trimmedLink && !isValidHttpUrlInput(trimmedLink)) {
      toast.error('لینک واردشده معتبر نیست؛ باید با http:// یا https:// شروع شود.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await exercisesClient.submitForMentorReview(exerciseId, {
        ...(submissionType === 'sandbox' || submissionType === 'both' ? { code } : {}),
        externalLink: trimmedLink || null,
        studentNote: studentNote.trim() || null,
        checkedRubricItems,
      });

      draftDirtyRef.current = false;
      setSaveState('saved');
      setWorkspace((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          exercise: {
            ...prev.exercise,
            canViewSolution: prev.exercise.hasSolution ? true : prev.exercise.canViewSolution,
          },
          submission: {
            ...prev.submission,
            status: res.status,
            currentRevision: res.currentRevision,
            latestSubmittedAt: res.latestSubmittedAt,
            revisions: [...prev.submission.revisions, res.revision],
            hasUnreadFeedback: false,
          },
        };
      });
      toast.success(
        `نسخه ${res.currentRevision.toLocaleString('fa-IR')} تمرین با موفقیت برای بازبینی استاد ارسال شد.`
      );
      onProgressChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در ارسال تمرین برای بازبینی');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenSolution = async () => {
    if (!workspace) return;
    if (!workspace.exercise.canViewSolution) {
      toast.info('راه‌حل استاندارد پس از اولین ارسال تمرین برای شما باز می‌شود.');
      return;
    }

    if (solutionData) {
      setSolutionModalOpen(true);
      return;
    }

    setLoadingSolution(true);
    try {
      const data = await exercisesClient.getSolution(exerciseId);
      setSolutionData(data);
      setSolutionModalOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در دریافت راه‌حل استاندارد');
    } finally {
      setLoadingSolution(false);
    }
  };

  const handleCopySuggestedCode = async (revisionNumber: number, suggestedCode: string) => {
    try {
      await navigator.clipboard.writeText(suggestedCode);
      setCopiedSuggestedRev(revisionNumber);
      window.setTimeout(() => setCopiedSuggestedRev(null), 1800);
    } catch {
      toast.error('امکان کپی خودکار وجود ندارد.');
    }
  };

  const toggleChecklistItem = (item: string) => {
    setCheckedRubricItems((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const ex = workspace?.exercise;
  const sub = workspace?.submission;
  const hasSandbox = ex ? ex.submissionType === 'sandbox' || ex.submissionType === 'both' : true;
  const hasLinkInput = ex ? ex.submissionType === 'link' || ex.submissionType === 'both' : false;
  const resolvedExpectedImg = resolveExerciseImageUrl(ex?.expectedOutputImage);
  const orderedRevisions = useMemo(
    () => (sub?.revisions ? [...sub.revisions].sort((a, b) => b.revisionNumber - a.revisionNumber) : []),
    [sub?.revisions]
  );

  const checklistRemaining = ex ? Math.max(0, ex.checklist.length - checkedRubricItems.length) : 0;
  const canSubmitMentor =
    Boolean(ex && ex.reviewMode === 'mentor_review') &&
    checklistRemaining === 0 &&
    !submitting &&
    (ex?.submissionType !== 'link' || isValidHttpUrlInput(externalLink));

  const errorCount = consoleLogs.filter((l) => l.level === 'error').length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ex ? `فضای کاری تمرین: ${ex.title}` : 'فضای کاری تمرین'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm lg:p-4"
    >
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-white lg:h-[94vh] lg:max-w-[1440px] lg:rounded-2xl lg:border lg:border-slate-200 lg:shadow-2xl">
        {/* Top Workspace Header */}
        <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-white px-4 py-3 sm:px-5 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
              <Code2 className="h-[18px] w-[18px]" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-950 truncate max-w-[220px] sm:max-w-md">
                  {ex?.title || 'فضای کاری تمرین'}
                </h2>
                {ex && (
                  <>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                        EXERCISE_DIFFICULTY_META[ex.difficulty].badgeClass
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          EXERCISE_DIFFICULTY_META[ex.difficulty].dotClass
                        }`}
                      />
                      {EXERCISE_DIFFICULTY_META[ex.difficulty].label}
                    </span>
                    <span
                      className={`hidden sm:inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                        EXERCISE_REVIEW_MODE_META[ex.reviewMode].className
                      }`}
                    >
                      {EXERCISE_REVIEW_MODE_META[ex.reviewMode].shortLabel}
                    </span>
                  </>
                )}
                {sub && (
                  <span
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                      EXERCISE_STATUS_META[sub.status].className
                    }`}
                  >
                    {EXERCISE_STATUS_META[sub.status].label}
                  </span>
                )}
              </div>
              {ex && (
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {ex.courseTitle} · {ex.lessonTitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Auto-save status */}
            {!loading && !loadError && (
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold">
                {saveState === 'saving' && (
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-700" />
                    در حال ذخیره خودکار...
                  </span>
                )}
                {saveState === 'saved' && (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <Check className="h-3.5 w-3.5" />
                    پیش‌نویس ذخیره شد
                  </span>
                )}
                {saveState === 'error' && (
                  <span className="inline-flex items-center gap-1 text-rose-600">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    خطا در ذخیره خودکار
                  </span>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="بستن فضای کاری تمرین"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <X className="h-[18px] w-[18px]" />
            </button>
          </div>
        </header>

        {/* Body */}
        {loading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-slate-50/70 p-8 text-slate-500">
            <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
            <p className="text-sm font-semibold">در حال بارگذاری فضای کاری تمرین...</p>
          </div>
        ) : loadError || !workspace || !ex || !sub ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 bg-slate-50/70 p-8 text-center">
            <AlertTriangle className="h-9 w-9 text-rose-500" />
            <p className="text-sm font-bold text-slate-900">
              {loadError || 'امکان بارگذاری تمرین وجود ندارد.'}
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => void loadWorkspace()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition-colors"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                تلاش مجدد
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                بستن
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile / Tablet Tab Switcher */}
            <div className="flex lg:hidden border-b border-slate-200 bg-slate-50 px-3 py-2 shrink-0">
              <div
                className={`grid w-full gap-1 rounded-xl bg-slate-200/70 p-1 ${
                  hasSandbox ? 'grid-cols-3' : 'grid-cols-2'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setMobileTab('problem')}
                  className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
                    mobileTab === 'problem'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  صورت تمرین
                </button>
                <button
                  type="button"
                  onClick={() => setMobileTab('editor')}
                  className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
                    mobileTab === 'editor'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  {hasSandbox ? 'ویرایشگر کد' : 'ارسال پاسخ'}
                </button>
                {hasSandbox && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileTab('preview');
                      handleRunPreview();
                    }}
                    className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
                      mobileTab === 'preview'
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    پیش‌نمایش
                  </button>
                )}
              </div>
            </div>

            {/* Split-Screen Main Workspace */}
            <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 overflow-hidden">
              {/* RIGHT COLUMN (Start in RTL): Problem Statement, Expected Output, Progressive Hints, Revision History */}
              <aside
                className={`lg:col-span-5 flex-col min-h-0 overflow-y-auto border-l border-slate-200 bg-slate-50/50 p-4 sm:p-5 space-y-5 ${
                  mobileTab === 'problem' ? 'flex flex-1' : 'hidden lg:flex'
                }`}
              >
                {/* Revision Needed Callout */}
                {sub.status === 'needs_revision' && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-rose-800">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>نیازمند اصلاح بر اساس بازخورد استاد</span>
                    </div>
                    <p className="text-xs leading-6 text-rose-700">
                      بازخورد استاد را در بخش «تاریخچه ارسال‌ها» مطالعه کنید، کد خود را اصلاح نمایید و
                      نسخه {(sub.currentRevision + 1).toLocaleString('fa-IR')} را مجدداً ارسال کنید.
                    </p>
                  </div>
                )}

                {/* Problem Statement */}
                <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold text-slate-900">شرح کامل تمرین</h3>
                    {ex.isFreePreview && (
                      <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                        تمرین نمونه رایگان
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-emerald-900 bg-emerald-50/60 border border-emerald-100 rounded-xl px-3 py-2 leading-6">
                    {ex.summary}
                  </p>
                  <ExerciseRichDescription content={ex.description} />
                </section>

                {/* Expected Output Reference */}
                {(resolvedExpectedImg || ex.expectedOutputNote) && (
                  <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 space-y-3">
                    <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                      <Eye className="h-4 w-4 text-emerald-700" />
                      <span>خروجی مورد انتظار</span>
                    </h3>
                    {resolvedExpectedImg && !expectedImgFailed && (
                      <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                        <img
                          src={resolvedExpectedImg}
                          alt={`خروجی مورد انتظار تمرین ${ex.title}`}
                          referrerPolicy="no-referrer"
                          onError={() => setExpectedImgFailed(true)}
                          className="w-full max-h-64 object-contain"
                        />
                      </div>
                    )}
                    {ex.expectedOutputNote && (
                      <p className="text-xs leading-6 text-slate-600 whitespace-pre-line">
                        {ex.expectedOutputNote}
                      </p>
                    )}
                  </section>
                )}

                {/* Progressive Hints */}
                {ex.hints.length > 0 && (
                  <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                        <Lightbulb className="h-4 w-4 text-amber-500" />
                        <span>راهنماهای مرحله‌ای</span>
                      </h3>
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        {sub.unlockedHintsCount.toLocaleString('fa-IR')} از{' '}
                        {ex.hints.length.toLocaleString('fa-IR')} باز شده
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {ex.hints.map((hint, idx) => {
                        const isNextLocked =
                          !hint.unlocked &&
                          (idx === 0 || Boolean(ex.hints[idx - 1]?.unlocked));

                        if (hint.unlocked) {
                          return (
                            <div
                              key={hint.index}
                              className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-amber-950">
                                  راهنمای {(idx + 1).toLocaleString('fa-IR')}: {hint.title}
                                </span>
                                <span className="text-[10px] font-bold text-amber-700">
                                  باز شده ✓
                                </span>
                              </div>
                              <p className="text-xs leading-6 text-slate-700 whitespace-pre-line">
                                {hint.content}
                              </p>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={hint.index}
                            className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                                <Lock className="h-3.5 w-3.5 text-slate-400" />
                                <span>
                                  راهنمای {(idx + 1).toLocaleString('fa-IR')} از{' '}
                                  {ex.hints.length.toLocaleString('fa-IR')}: {hint.title}
                                </span>
                              </span>
                            </div>
                            <p
                              aria-hidden="true"
                              className="select-none text-xs text-slate-400 blur-[4px]"
                            >
                              متن این راهنما تا زمان باز کردن توسط شما مخفی نگه داشته شده است.
                            </p>
                            {isNextLocked ? (
                              <button
                                type="button"
                                onClick={() => void handleUnlockHint(hint.index)}
                                disabled={unlockingHintIdx !== null}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-50 disabled:opacity-50 transition-colors"
                              >
                                {unlockingHintIdx === hint.index ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                                )}
                                <span>مشاهده راهنمای {(idx + 1).toLocaleString('fa-IR')}</span>
                              </button>
                            ) : (
                              <p className="text-[11px] text-slate-400">
                                ابتدا راهنمای قبلی را مشاهده کنید.
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Revision History & Mentor Feedback Timeline */}
                {orderedRevisions.length > 0 && (
                  <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                        <MessageSquareText className="h-4 w-4 text-emerald-700" />
                        <span>تاریخچه ارسال‌ها و بازخورد استاد</span>
                      </h3>
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        {orderedRevisions.length.toLocaleString('fa-IR')} نسخه
                      </span>
                    </div>

                    <div className="space-y-3">
                      {orderedRevisions.map((rev) => (
                        <div
                          key={rev.revisionNumber}
                          className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-slate-900">
                              نسخه {rev.revisionNumber.toLocaleString('fa-IR')}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                              <Clock className="h-3 w-3" />
                              {formatPersianDate(rev.submittedAt, true)}
                            </span>
                          </div>

                          {rev.externalLink && isValidHttpUrlInput(rev.externalLink) && (
                            <a
                              href={rev.externalLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-900 break-all"
                              dir="ltr"
                            >
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                              <span>{rev.externalLink}</span>
                            </a>
                          )}

                          {rev.studentNote && (
                            <p className="text-xs leading-6 text-slate-600 bg-white border border-slate-200/80 rounded-lg px-3 py-2">
                              <span className="font-bold text-slate-800 ml-1">توضیح شما:</span>
                              {rev.studentNote}
                            </p>
                          )}

                          {rev.review ? (
                            <div
                              className={`rounded-xl border p-3.5 space-y-2.5 ${
                                rev.review.verdict === 'approved'
                                  ? 'border-emerald-200 bg-emerald-50/70'
                                  : 'border-rose-200 bg-rose-50/70'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span
                                  className={`text-xs font-extrabold ${
                                    rev.review.verdict === 'approved'
                                      ? 'text-emerald-900'
                                      : 'text-rose-900'
                                  }`}
                                >
                                  {rev.review.verdict === 'approved'
                                    ? 'تایید استاد ✓'
                                    : 'نیازمند اصلاح'}
                                  {rev.review.reviewerName ? ` · ${rev.review.reviewerName}` : ''}
                                </span>

                                <div className="flex items-center gap-2">
                                  {typeof rev.review.score === 'number' && (
                                    <span className="rounded-md bg-white/90 border border-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-800 tabular-nums">
                                      نمره: {rev.review.score.toLocaleString('fa-IR')} از ۱۰۰
                                    </span>
                                  )}
                                  {typeof rev.review.rating === 'number' && (
                                    <span
                                      className="inline-flex items-center gap-0.5 text-amber-500"
                                      aria-label={`امتیاز ${rev.review.rating} از ۵`}
                                    >
                                      {Array.from({ length: 5 }).map((_, starIdx) => (
                                        <Star
                                          key={starIdx}
                                          className={`h-3.5 w-3.5 ${
                                            starIdx < (rev.review?.rating ?? 0)
                                              ? 'fill-amber-400 text-amber-500'
                                              : 'text-slate-300'
                                          }`}
                                        />
                                      ))}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {rev.review.quickTags.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {rev.review.quickTags.map((tag) => (
                                    <span
                                      key={tag}
                                      className="rounded-md bg-white/90 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              )}

                              <p className="text-xs leading-6 text-slate-800 whitespace-pre-line">
                                {rev.review.feedback}
                              </p>

                              {rev.review.suggestedCode && (
                                <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0d131a]">
                                  <div className="flex items-center justify-between border-b border-slate-800 px-3 py-1.5">
                                    <span className="text-[11px] font-bold text-emerald-400">
                                      کد پیشنهادی استاد
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleCopySuggestedCode(
                                          rev.revisionNumber,
                                          rev.review?.suggestedCode || ''
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-300 hover:bg-slate-800 transition-colors"
                                    >
                                      {copiedSuggestedRev === rev.revisionNumber ? (
                                        <>
                                          <Check className="h-3 w-3 text-emerald-400" />
                                          کپی شد
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="h-3 w-3" />
                                          کپی
                                        </>
                                      )}
                                    </button>
                                  </div>
                                  <pre
                                    dir="ltr"
                                    className="max-h-48 overflow-auto p-3 text-left font-mono text-[11px] leading-5 text-slate-200"
                                  >
                                    <code>{rev.review.suggestedCode}</code>
                                  </pre>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                              <Clock className="h-3.5 w-3.5" />
                              <span>در صف بررسی توسط استاد</span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </aside>

              {/* LEFT COLUMN (End in RTL): Live Sandbox Editor + Isolated Preview + Link/Note + Action Footer */}
              <div
                className={`lg:col-span-7 flex-col min-h-0 overflow-hidden bg-white ${
                  mobileTab === 'problem' ? 'hidden lg:flex' : 'flex flex-1'
                }`}
              >
                {/* Sandbox + Preview Stack */}
                {hasSandbox && (
                  <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                    {/* Code Editor Pane */}
                    <div
                      className={`flex-col min-h-0 border-b border-slate-200 ${
                        mobileTab === 'preview'
                          ? 'hidden lg:flex lg:h-[52%]'
                          : 'flex flex-1 lg:flex-none lg:h-[52%]'
                      }`}
                    >
                      {/* Editor Toolbar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0a0f15] px-3 py-2 shrink-0">
                        <div className="flex items-center gap-1" dir="ltr">
                          {CODE_TABS.map((tab) => {
                            const active = activeCodeTab === tab.key;
                            const hasContent = (code[tab.key] || '').trim().length > 0;
                            return (
                              <button
                                key={tab.key}
                                type="button"
                                onClick={() => setActiveCodeTab(tab.key)}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-mono font-semibold transition-colors ${
                                  active
                                    ? 'bg-slate-800 text-emerald-400 ring-1 ring-emerald-500/40'
                                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                                }`}
                              >
                                <span>{tab.filePath}</span>
                                {hasContent && (
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      active ? 'bg-emerald-400' : 'bg-slate-500'
                                    }`}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setResetConfirmOpen(true)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>بازگردانی اولیه</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleRunPreview}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-emerald-500 transition-colors"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            <span>اجرا</span>
                          </button>
                        </div>
                      </div>

                      {/* CodeMirror Editor */}
                      <div className="flex-1 min-h-0">
                        <CodeMirrorPane
                          value={code[activeCodeTab]}
                          filePath={
                            CODE_TABS.find((t) => t.key === activeCodeTab)?.filePath || 'index.html'
                          }
                          wordWrap
                          onChange={handleCodeChange}
                          onRun={handleRunPreview}
                        />
                      </div>
                    </div>

                    {/* Isolated Live Preview + Console */}
                    <div
                      className={`flex-col min-h-0 bg-slate-100 ${
                        mobileTab === 'preview'
                          ? 'flex flex-1'
                          : 'hidden lg:flex lg:flex-1'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1.5 shrink-0">
                        <span className="text-[11px] font-bold text-slate-700">
                          پیش‌نمایش زنده (محیط ایزوله امن)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConsoleOpen((prev) => !prev)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                              errorCount > 0
                                ? 'border-rose-200 bg-rose-50 text-rose-700'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <Terminal className="h-3.5 w-3.5" />
                            <span>کنسول</span>
                            {consoleLogs.length > 0 && (
                              <span className="tabular-nums font-bold">
                                ({consoleLogs.length.toLocaleString('fa-IR')})
                              </span>
                            )}
                            {consoleOpen ? (
                              <ChevronDown className="h-3 w-3" />
                            ) : (
                              <ChevronUp className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={handleRunPreview}
                            aria-label="بروزرسانی پیش‌نمایش"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 transition-colors"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Strict XSS-Isolated Iframe: allow-scripts allow-modals ONLY, NEVER allow-same-origin */}
                      <div className="flex-1 min-h-0 bg-white">
                        <iframe
                          key={previewVersion}
                          title="پیش‌نمایش زنده کد تمرین"
                          sandbox="allow-scripts allow-modals"
                          srcDoc={previewSrcDoc}
                          className="h-full w-full border-0 bg-white"
                        />
                      </div>

                      {/* Collapsible Console Output */}
                      {consoleOpen && (
                        <div className="h-32 shrink-0 border-t border-slate-800 bg-[#0a0f15] flex flex-col">
                          <div className="flex items-center justify-between border-b border-slate-800 px-3 py-1 text-[11px] text-slate-400">
                            <span>خروجی Console</span>
                            <button
                              type="button"
                              onClick={() => setConsoleLogs([])}
                              className="text-[11px] text-slate-400 hover:text-white transition-colors"
                            >
                              پاک کردن
                            </button>
                          </div>
                          <div
                            dir="ltr"
                            className="flex-1 overflow-y-auto px-3 py-2 font-mono text-[11px] space-y-1 text-left"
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
                  </div>
                )}

                {/* External Link & Student Note Form (for link / both / mentor_review) */}
                {(hasLinkInput || ex.reviewMode === 'mentor_review') && (
                  <div
                    className={`border-t border-slate-200 bg-slate-50/80 px-4 py-3 space-y-2.5 shrink-0 ${
                      !hasSandbox ? 'flex-1 overflow-y-auto py-5' : ''
                    } ${mobileTab === 'preview' ? 'hidden lg:block' : ''}`}
                  >
                    {hasLinkInput && (
                      <div className="space-y-1">
                        <label
                          htmlFor="exercise-external-link"
                          className="flex items-center gap-1.5 text-xs font-bold text-slate-800"
                        >
                          <Link2 className="h-3.5 w-3.5 text-emerald-700" />
                          <span>
                            لینک ریپازیتوری گیت‌هاب یا دمو آنلاین
                            {ex.submissionType === 'link' ? ' (الزامی)' : ' (اختیاری)'}
                          </span>
                        </label>
                        <input
                          id="exercise-external-link"
                          type="url"
                          dir="ltr"
                          value={externalLink}
                          onChange={(e) => {
                            draftDirtyRef.current = true;
                            setSaveState('idle');
                            setExternalLink(e.target.value);
                          }}
                          placeholder="https://github.com/username/project"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
                        />
                      </div>
                    )}

                    {ex.reviewMode === 'mentor_review' && (
                      <div className="space-y-1">
                        <label
                          htmlFor="exercise-student-note"
                          className="text-xs font-bold text-slate-800 block"
                        >
                          توضیح یا سوال شما برای استاد (اختیاری)
                        </label>
                        <textarea
                          id="exercise-student-note"
                          rows={hasSandbox ? 2 : 4}
                          value={studentNote}
                          onChange={(e) => {
                            draftDirtyRef.current = true;
                            setSaveState('idle');
                            setStudentNote(e.target.value);
                          }}
                          placeholder="اگر نکته‌ای درباره پیاده‌سازی خود دارید یا در بخشی چالش داشتید بنویسید..."
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs leading-6 text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 resize-none"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Action Footer (Checklist + Submit / Self-Guided Complete + Compare Solution) */}
                <footer className="border-t border-slate-200 bg-white px-4 py-3 sm:px-5 space-y-3 shrink-0">
                  {/* Required Rubric Checklist for Mentor Review */}
                  {ex.reviewMode === 'mentor_review' && ex.checklist.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-extrabold text-slate-800">
                          چک‌لیست الزامی پیش از ارسال به استاد
                        </span>
                        <span
                          className={`font-bold tabular-nums ${
                            checklistRemaining === 0 ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {checklistRemaining === 0
                            ? 'همه موارد تایید شد ✓'
                            : `${checklistRemaining.toLocaleString('fa-IR')} مورد باقی مانده`}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-28 overflow-y-auto">
                        {ex.checklist.map((item) => {
                          const checked = checkedRubricItems.includes(item);
                          return (
                            <button
                              key={item}
                              type="button"
                              onClick={() => toggleChecklistItem(item)}
                              className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-right text-xs transition-colors ${
                                checked
                                  ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950 font-semibold'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                              }`}
                            >
                              {checked ? (
                                <CheckSquare className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                              ) : (
                                <Square className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                              )}
                              <span className="leading-5">{item}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Footer CTA Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {ex.hasSolution && (
                        <button
                          type="button"
                          onClick={() => void handleOpenSolution()}
                          disabled={loadingSolution}
                          title={
                            ex.canViewSolution
                              ? 'مقایسه کد شما با راه‌حل استاندارد'
                              : 'پس از اولین ارسال باز می‌شود'
                          }
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                            ex.canViewSolution
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                              : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          {loadingSolution ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : ex.canViewSolution ? (
                            <BookOpenCheck className="h-3.5 w-3.5" />
                          ) : (
                            <Lock className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {ex.canViewSolution
                              ? 'مقایسه با راه‌حل استاندارد'
                              : 'راه‌حل استاندارد (پس از اولین ارسال)'}
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {ex.reviewMode === 'self_guided' ? (
                        <button
                          type="button"
                          onClick={() => void handleToggleSelfComplete()}
                          disabled={togglingComplete}
                          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-extrabold transition-colors disabled:opacity-50 ${
                            sub.status === 'completed'
                              ? 'border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          {togglingComplete ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4" />
                          )}
                          <span>
                            {sub.status === 'completed'
                              ? 'حل‌شده ثبت شد ✓ (لغو)'
                              : 'علامت‌گذاری به‌عنوان حل‌شده ✓'}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleSubmitForReview()}
                          disabled={!canSubmitMentor}
                          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                        >
                          {submitting ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Send className="h-4 w-4" />
                          )}
                          <span>
                            {sub.currentRevision > 0
                              ? `ارسال نسخه ${(sub.currentRevision + 1).toLocaleString('fa-IR')} برای بازبینی استاد`
                              : 'ارسال برای بازبینی استاد'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </footer>
              </div>
            </div>
          </>
        )}

        {/* In-App Confirm Modal for Reset to Starter Code (Zero window.confirm) */}
        {resetConfirmOpen && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="تایید بازگردانی کد اولیه"
            className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          >
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <RotateCcw className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold text-slate-950">
                    بازگردانی به کد اولیه تمرین؟
                  </h3>
                  <p className="text-xs leading-6 text-slate-600">
                    تمام تغییرات فعلی شما در ویرایشگر پاک شده و کد اولیه تمرین جایگزین می‌شود. نسخه‌هایی
                    که قبلاً برای استاد ارسال کرده‌اید همچنان در تاریخچه حفظ خواهند شد.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetConfirmOpen(false)}
                  disabled={resetting}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  انصراف
                </button>
                <button
                  type="button"
                  onClick={() => void handleResetDraft()}
                  disabled={resetting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50 transition-colors"
                >
                  {resetting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>بله، بازگردانی کن</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Solution Comparison Modal */}
      {solutionData && ex && (
        <SolutionCompareModal
          isOpen={solutionModalOpen}
          exerciseTitle={ex.title}
          studentCode={code}
          solution={solutionData}
          onClose={() => setSolutionModalOpen(false)}
        />
      )}
    </div>
  );
}
