'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import type {
  ExerciseCodeBundle,
  ExerciseSolutionDto,
  StudentExerciseWorkspaceDto,
} from '@techa/shared';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Lightbulb,
  Link2,
  Loader2,
  Lock,
  LogIn,
  Maximize2,
  MessageSquareText,
  Minimize2,
  Monitor,
  PanelRightClose,
  PanelRightOpen,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Smartphone,
  Sparkles,
  Square,
  Star,
  Tablet,
  Terminal,
  Trash2,
  WrapText,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import {
  EXERCISE_DIFFICULTY_META,
  EXERCISE_REVIEW_MODE_META,
  EXERCISE_STATUS_META,
  buildIsolatedExerciseSrcDoc,
  exercisesClient,
} from '../../../lib/exercises-client';
import { formatPersianDate } from '../../../lib/learning-client';
import { formatSandboxCode } from '../content/sandbox-formatter';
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
type IdeViewMode = 'split' | 'code' | 'preview';
type ViewportPreset = 'desktop' | 'tablet' | 'mobile';
type ConsoleFilter = 'all' | 'log' | 'warn' | 'error';
type SidePanelTab = 'statement' | 'hints' | 'history';
type MobileSectionTab = 'problem' | 'editor' | 'preview';
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

interface ConsoleEntry {
  id: string;
  level: 'log' | 'warn' | 'error';
  message: string;
}

const CODE_TABS: { key: CodeTabKey; label: string; filePath: string; badge: string }[] = [
  { key: 'html', label: 'HTML', filePath: 'index.html', badge: 'HTML' },
  { key: 'css', label: 'CSS', filePath: 'styles.css', badge: 'CSS' },
  { key: 'js', label: 'JS', filePath: 'script.js', badge: 'JS' },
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

interface ExerciseWorkspaceStudioProps {
  exerciseId: string;
}

export default function ExerciseWorkspaceStudio({ exerciseId }: ExerciseWorkspaceStudioProps) {
  const toast = useToast();
  const channelId = useId();
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  // Workspace Data State
  const [workspace, setWorkspace] = useState<StudentExerciseWorkspaceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ message: string; status?: number } | null>(null);

  // Code & Submission State
  const [code, setCode] = useState<ExerciseCodeBundle>({ html: '', css: '', js: '' });
  const [externalLink, setExternalLink] = useState('');
  const [studentNote, setStudentNote] = useState('');
  const [checkedRubricItems, setCheckedRubricItems] = useState<string[]>([]);
  const [activeCodeTab, setActiveCodeTab] = useState<CodeTabKey>('html');

  // IDE Layout & Preferences (matches InteractiveSandbox in lessons)
  const [ideViewMode, setIdeViewMode] = useState<IdeViewMode>('split');
  const [viewportPreset, setViewportPreset] = useState<ViewportPreset>('desktop');
  const [wordWrap, setWordWrap] = useState(false);
  const [fontSize, setFontSize] = useState(13);
  const [autoRun, setAutoRun] = useState(true);
  const [isStopped, setIsStopped] = useState(false);
  const [problemPanelOpen, setProblemPanelOpen] = useState(true);
  const [sideTab, setSideTab] = useState<SidePanelTab>('statement');
  const [mobileTab, setMobileTab] = useState<MobileSectionTab>('problem');
  const [submissionDetailsOpen, setSubmissionDetailsOpen] = useState(true);
  const [isFullscreenIde, setIsFullscreenIde] = useState(false);

  // Editor Utilities State
  const [isFormatting, setIsFormatting] = useState(false);
  const [formatNotice, setFormatNotice] = useState<string | null>(null);
  const [copiedFile, setCopiedFile] = useState(false);
  const [expectedImgFailed, setExpectedImgFailed] = useState(false);
  const [imageZoomOpen, setImageZoomOpen] = useState(false);

  // Preview & Console State
  const [previewCode, setPreviewCode] = useState<ExerciseCodeBundle>({ html: '', css: '', js: '' });
  const [previewVersion, setPreviewVersion] = useState(0);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [consoleFilter, setConsoleFilter] = useState<ConsoleFilter>('all');
  const [consoleOpen, setConsoleOpen] = useState(false);

  // Actions & Auto-Save State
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

  const hydratedRef = useRef(false);
  const draftDirtyRef = useRef(false);
  const hasWorkspaceRef = useRef(false);

  // Stable one-shot workspace fetcher strictly keyed by exerciseId & auth state (ZERO infinite loops)
  const fetchWorkspace = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    hydratedRef.current = false;
    draftDirtyRef.current = false;
    hasWorkspaceRef.current = false;
    setExpectedImgFailed(false);

    try {
      const data = await exercisesClient.getWorkspace(exerciseId);
      setWorkspace(data);
      hasWorkspaceRef.current = true;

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
      setIsStopped(false);
      setPreviewVersion((v) => v + 1);
      setSaveState('idle');

      if (!initialCode.html.trim() && initialCode.css.trim()) {
        setActiveCodeTab('css');
      } else if (!initialCode.html.trim() && !initialCode.css.trim() && initialCode.js.trim()) {
        setActiveCodeTab('js');
      } else {
        setActiveCodeTab('html');
      }

      // If student came back with mentor feedback or needs revision, show feedback tab indicator
      if (data.submission.status === 'needs_revision' || data.submission.hasUnreadFeedback) {
        setSideTab('history');
      } else {
        setSideTab('statement');
      }

      hydratedRef.current = true;
    } catch (err) {
      const typedErr = err as Error & { status?: number };
      setLoadError({
        message: typedErr?.message || 'امکان بارگذاری فضای کاری تمرین وجود ندارد.',
        status: typedErr?.status,
      });
    } finally {
      setLoading(false);
    }
  }, [exerciseId]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    void fetchWorkspace();
  }, [authLoading, isAuthenticated, fetchWorkspace]);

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
      const message =
        typeof payload.message === 'string' ? payload.message : String(payload.message ?? '');
      setConsoleLogs((prev) => [
        ...prev.slice(-79),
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

  // Escape key closes lightbox / fullscreen
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (imageZoomOpen) setImageZoomOpen(false);
        else if (isFullscreenIde) setIsFullscreenIde(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [imageZoomOpen, isFullscreenIde]);

  // 1.5s Debounced Auto-Save for draftCode / draftLink / draftNote
  useEffect(() => {
    if (!hydratedRef.current || !draftDirtyRef.current || !hasWorkspaceRef.current) return;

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
  }, [code, externalLink, studentNote, exerciseId]);

  // Fast 400ms debounce for live preview when Auto-Run is enabled
  useEffect(() => {
    if (!hydratedRef.current || !autoRun || isStopped) return;
    const timer = window.setTimeout(() => {
      setConsoleLogs([]);
      setPreviewCode(code);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [code, autoRun, isStopped]);

  const previewSrcDoc = useMemo(
    () =>
      buildIsolatedExerciseSrcDoc(previewCode, channelId, {
        enableInteractiveDialogs: true,
      }),
    [previewCode, channelId]
  );

  const activeFileMeta = useMemo(
    () => CODE_TABS.find((t) => t.key === activeCodeTab) || CODE_TABS[0],
    [activeCodeTab]
  );
  const currentCode = code[activeCodeTab] || '';
  const lineCount = useMemo(() => Math.max(1, currentCode.split('\n').length), [currentCode]);

  const handleRunPreview = useCallback(() => {
    setIsStopped(false);
    setConsoleLogs([]);
    setPreviewCode({ ...code });
    setPreviewVersion((v) => v + 1);
  }, [code]);

  const handleStopPreview = () => {
    setIsStopped(true);
    setConsoleLogs([]);
  };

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

  const handleFormatCode = useCallback(async () => {
    if (isFormatting || !currentCode.trim()) return;
    setIsFormatting(true);
    setFormatNotice(null);
    try {
      const res = await formatSandboxCode(currentCode, activeFileMeta.filePath);
      if (res.ok && res.formatted !== currentCode) {
        draftDirtyRef.current = true;
        setSaveState('idle');
        setCode((prev) => ({
          ...prev,
          [activeCodeTab]: res.formatted,
        }));
        setFormatNotice('مرتب شد');
        window.setTimeout(() => setFormatNotice(null), 2000);
      } else if (!res.ok) {
        setFormatNotice(res.errorMessage || 'خطای نحوی در کد');
        window.setTimeout(() => setFormatNotice(null), 3200);
      } else {
        setFormatNotice('کد مرتب است');
        window.setTimeout(() => setFormatNotice(null), 1600);
      }
    } catch {
      setFormatNotice('خطا در مرتب‌سازی');
      window.setTimeout(() => setFormatNotice(null), 2500);
    } finally {
      setIsFormatting(false);
    }
  }, [activeCodeTab, activeFileMeta.filePath, currentCode, isFormatting]);

  const handleCopyActiveFile = async () => {
    try {
      await navigator.clipboard.writeText(currentCode);
      setCopiedFile(true);
      window.setTimeout(() => setCopiedFile(false), 1600);
    } catch {
      toast.error('امکان کپی خودکار در این مرورگر وجود ندارد.');
    }
  };

  const handleDownloadHtml = () => {
    const docHtml = buildIsolatedExerciseSrcDoc(code, channelId);
    const blob = new Blob([docHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${workspace?.exercise.title ? 'techa-exercise' : 'exercise'}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleResetDraft = async () => {
    setResetting(true);
    try {
      const res = await exercisesClient.resetDraft(exerciseId);
      draftDirtyRef.current = false;
      setCode(res.draftCode);
      setPreviewCode(res.draftCode);
      setIsStopped(false);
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
      setSideTab('history');
      toast.success(
        `نسخه ${res.currentRevision.toLocaleString('fa-IR')} تمرین با موفقیت برای بازبینی استاد ارسال شد.`
      );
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

  // Filtered Console Entries
  const filteredConsoleLogs = useMemo(() => {
    if (consoleFilter === 'all') return consoleLogs;
    return consoleLogs.filter((l) => l.level === consoleFilter);
  }, [consoleLogs, consoleFilter]);

  const errorCount = useMemo(
    () => consoleLogs.filter((l) => l.level === 'error').length,
    [consoleLogs]
  );

  // Guest Guard Screen
  if (!authLoading && !isAuthenticated) {
    return (
      <div className="min-h-dvh bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700">
            <Code2 className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-lg font-extrabold text-slate-950">
              ورود برای دسترسی به محیط کدنویسی تمرین
            </h1>
            <p className="text-sm leading-7 text-slate-600">
              برای باز کردن ویرایشگر کد زنده، ذخیره خودکار پاسخ‌ها و دریافت بازخورد مستقیم استاد،
              ابتدا وارد حساب کاربری خود شوید.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
            <Link
              href={`/login?redirect=${encodeURIComponent(`/exercises/${exerciseId}`)}`}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 transition-colors"
            >
              <LogIn className="h-4 w-4 text-white" />
              <span>ورود / ثبت‌نام</span>
            </Link>
            <Link
              href="/docs"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <ArrowRight className="h-4 w-4" />
              <span>بازگشت به دوره‌ها</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Loading State
  if (authLoading || loading) {
    return (
      <div className="h-dvh bg-slate-50 flex flex-col items-center justify-center gap-4 p-6 text-slate-600">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
        <p className="text-sm font-semibold">در حال آماده‌سازی استودیو تمرین...</p>
      </div>
    );
  }

  // Error / Locked Paywall State
  if (loadError || !workspace) {
    const isLockedError = loadError?.status === 403;
    return (
      <div className="min-h-dvh bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-5">
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${
              isLockedError ? 'bg-amber-50 text-amber-600' : 'bg-rose-50 text-rose-600'
            }`}
          >
            {isLockedError ? <Lock className="h-7 w-7" /> : <AlertTriangle className="h-7 w-7" />}
          </div>
          <div className="space-y-2">
            <h1 className="text-lg font-extrabold text-slate-950">
              {isLockedError ? 'این تمرین ویژه دانشجویان دوره است' : 'خطا در بارگذاری تمرین'}
            </h1>
            <p className="text-sm leading-7 text-slate-600">
              {loadError?.message || 'امکان دریافت اطلاعات این تمرین وجود ندارد.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            {!isLockedError && (
              <button
                type="button"
                onClick={() => void fetchWorkspace()}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 transition-colors"
              >
                <RefreshCw className="h-4 w-4" />
                <span>تلاش مجدد</span>
              </button>
            )}
            <Link
              href="/docs"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <BookOpen className="h-4 w-4 text-emerald-700" />
              <span>مشاهده دوره‌ها</span>
            </Link>
            <Link
              href="/account/exercises"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
            >
              <span>تمرین‌های من</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const ex = workspace.exercise;
  const sub = workspace.submission;
  const hasSandbox = ex.submissionType === 'sandbox' || ex.submissionType === 'both';
  const hasLinkInput = ex.submissionType === 'link' || ex.submissionType === 'both';
  const resolvedExpectedImg = resolveExerciseImageUrl(ex.expectedOutputImage);
  const orderedRevisions = [...(sub.revisions || [])].sort(
    (a, b) => b.revisionNumber - a.revisionNumber
  );

  const checklistRemaining = Math.max(0, ex.checklist.length - checkedRubricItems.length);
  const canSubmitMentor =
    ex.reviewMode === 'mentor_review' &&
    checklistRemaining === 0 &&
    !submitting &&
    (ex.submissionType !== 'link' || isValidHttpUrlInput(externalLink));

  const lessonBackHref = `/docs/${ex.courseSlug}/${ex.lessonSlug}`;

  const previewFrameWidthClass =
    viewportPreset === 'mobile'
      ? 'w-[375px] max-w-full h-full rounded-xl border border-slate-300 shadow-lg'
      : viewportPreset === 'tablet'
        ? 'w-[768px] max-w-full h-full rounded-xl border border-slate-300 shadow-lg'
        : 'w-full h-full';

  return (
    <div className="h-dvh w-full flex flex-col overflow-hidden bg-[#0d131a] text-right">
      {/* Studio Top Bar */}
      <header className="h-14 bg-white text-slate-900 border-b border-slate-200 px-3 sm:px-4 flex items-center justify-between gap-3 shrink-0 z-20">
        {/* Start (Right): Back to Lesson + Exercise Identity */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <Link
            href={lessonBackHref}
            className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowRight className="h-4 w-4 text-emerald-600 shrink-0" />
            <span className="hidden sm:inline">بازگشت به درس</span>
          </Link>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">{ex.title}</h1>
              <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] text-slate-500 shrink-0">
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-violet-700">
                  {EXERCISE_DIFFICULTY_META[ex.difficulty].label}
                </span>
                <span aria-hidden="true">·</span>
                <span>{EXERCISE_REVIEW_MODE_META[ex.reviewMode].shortLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 font-semibold">
                  {EXERCISE_STATUS_META[sub.status].label}
                </span>
              </span>
            </div>
            <p className="text-[11px] text-slate-500 truncate hidden sm:block">
              {ex.courseTitle} / {ex.lessonTitle}
            </p>
          </div>
        </div>

        {/* End (Left): Auto-save Status + Panel Toggle + Account Exercises Link */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Auto-Save Status */}
          <div className="hidden md:flex items-center gap-1.5 text-[11px] font-medium px-2">
            {saveState === 'saving' && (
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                <span>در حال ذخیره...</span>
              </span>
            )}
            {saveState === 'saved' && (
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <Check className="h-3.5 w-3.5" />
                <span>ذخیره شد</span>
              </span>
            )}
            {saveState === 'error' && (
              <span className="inline-flex items-center gap-1 text-rose-600">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>خطای ذخیره</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setProblemPanelOpen((prev) => !prev)}
            title={problemPanelOpen ? 'مخفی کردن صورت تمرین' : 'نمایش صورت تمرین'}
            className="hidden lg:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            {problemPanelOpen ? (
              <>
                <PanelRightClose className="h-3.5 w-3.5 text-emerald-600" />
                <span>تمرکز روی کد</span>
              </>
            ) : (
              <>
                <PanelRightOpen className="h-3.5 w-3.5 text-emerald-600" />
                <span>نمایش صورت تمرین</span>
              </>
            )}
          </button>

          <Link
            href="/account/exercises"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Code2 className="h-3.5 w-3.5 text-emerald-600" />
            <span className="hidden sm:inline">تمرین‌های من</span>
          </Link>
        </div>
      </header>

      {/* Mobile / Tablet Section Switcher */}
      <div className="flex lg:hidden border-b border-slate-800 bg-[#131b24] px-3 py-2 shrink-0">
        <div
          className={`grid w-full gap-1 rounded-xl bg-[#090d12] p-1 border border-slate-800 ${
            hasSandbox ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          <button
            type="button"
            onClick={() => setMobileTab('problem')}
            className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
              mobileTab === 'problem' ? 'bg-emerald-600 text-white' : 'text-slate-400'
            }`}
          >
            صورت تمرین
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('editor')}
            className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
              mobileTab === 'editor' ? 'bg-emerald-600 text-white' : 'text-slate-400'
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
                mobileTab === 'preview' ? 'bg-emerald-600 text-white' : 'text-slate-400'
              }`}
            >
              پیش‌نمایش زنده
            </button>
          )}
        </div>
      </div>

      {/* Main Split Studio Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* RIGHT SIDEBAR (Start in RTL): Problem Statement, Progressive Hints & Mentor Feedback */}
        {!isFullscreenIde && (
          <aside
            className={`${
              mobileTab === 'problem' ? 'flex flex-1' : 'hidden'
            } ${
              problemPanelOpen ? 'lg:flex lg:w-[390px] xl:w-[440px] lg:flex-none' : 'lg:hidden'
            } flex-col min-h-0 bg-white border-l border-slate-200 overflow-hidden`}
          >
            {/* Right Panel Segmented Tabs */}
            <div className="px-3 py-2.5 border-b border-slate-200 bg-slate-50 shrink-0">
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-200/70 p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setSideTab('statement')}
                  className={`rounded-lg py-1.5 transition-colors whitespace-nowrap ${
                    sideTab === 'statement'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  صورت تمرین
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab('hints')}
                  className={`rounded-lg py-1.5 transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                    sideTab === 'hints'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>راهنماها</span>
                  {ex.hints.length > 0 && (
                    <span className="text-[10px] text-amber-700 tabular-nums">
                      ({ex.hints.length.toLocaleString('fa-IR')})
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab('history')}
                  className={`rounded-lg py-1.5 transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                    sideTab === 'history'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>بازخوردها</span>
                  {orderedRevisions.length > 0 && (
                    <span className="text-[10px] text-emerald-700 tabular-nums">
                      ({orderedRevisions.length.toLocaleString('fa-IR')})
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Scrollable Panel Content */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-5">
              {/* Revision Needed Callout */}
              {sub.status === 'needs_revision' && (
                <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 space-y-1">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-rose-800">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>نیازمند اصلاح بر اساس بازخورد استاد</span>
                  </div>
                  <p className="text-xs leading-6 text-rose-700">
                    بازخورد استاد را در تب «بازخوردها» مطالعه کرده و نسخه{' '}
                    {(sub.currentRevision + 1).toLocaleString('fa-IR')} را مجدداً ارسال کنید.
                  </p>
                </div>
              )}

              {/* Tab 1: Statement & Expected Output */}
              {sideTab === 'statement' && (
                <>
                  <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-sm font-extrabold text-slate-950">شرح کامل تمرین</h2>
                      {ex.isFreePreview && (
                        <span className="text-[11px] font-bold text-emerald-700">
                          تمرین نمونه رایگان
                        </span>
                      )}
                    </div>

                    <div className="rounded-xl bg-emerald-50/60 border border-emerald-200/70 px-3.5 py-2.5 text-xs font-semibold text-emerald-950 leading-6">
                      {ex.summary}
                    </div>

                    <ExerciseRichDescription content={ex.description} />
                  </section>

                  {(resolvedExpectedImg || ex.expectedOutputNote) && (
                    <section className="pt-4 border-t border-slate-200 space-y-3">
                      <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                        <Eye className="h-4 w-4 text-emerald-700" />
                        <span>خروجی مورد انتظار</span>
                      </h3>
                      {resolvedExpectedImg && !expectedImgFailed && (
                        <button
                          type="button"
                          onClick={() => setImageZoomOpen(true)}
                          className="group relative block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-right"
                          title="کلیک برای بزرگ‌نمایی تصویر"
                        >
                          <img
                            src={resolvedExpectedImg}
                            alt={`خروجی مورد انتظار تمرین ${ex.title}`}
                            referrerPolicy="no-referrer"
                            onError={() => setExpectedImgFailed(true)}
                            className="w-full max-h-64 object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                          />
                          <span className="absolute bottom-2 left-2 rounded-lg bg-slate-950/75 px-2 py-1 text-[10px] font-semibold text-white">
                            بزرگ‌نمایی
                          </span>
                        </button>
                      )}
                      {ex.expectedOutputNote && (
                        <p className="text-xs leading-6 text-slate-600 whitespace-pre-line">
                          {ex.expectedOutputNote}
                        </p>
                      )}
                    </section>
                  )}
                </>
              )}

              {/* Tab 2: Progressive Hints */}
              {sideTab === 'hints' && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-950">
                      <Lightbulb className="h-4 w-4 text-amber-500" />
                      <span>راهنماهای مرحله‌ای</span>
                    </h2>
                    <span className="text-xs font-semibold text-slate-500 tabular-nums">
                      {sub.unlockedHintsCount.toLocaleString('fa-IR')} از{' '}
                      {ex.hints.length.toLocaleString('fa-IR')} باز شده
                    </span>
                  </div>

                  {ex.hints.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                      برای این تمرین راهنمای مرحله‌ای ثبت نشده است.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {ex.hints.map((hint, idx) => {
                        const isNextLocked =
                          !hint.unlocked && (idx === 0 || Boolean(ex.hints[idx - 1]?.unlocked));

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
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                              <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                              <span>
                                راهنمای {(idx + 1).toLocaleString('fa-IR')}: {hint.title}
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
                  )}
                </section>
              )}

              {/* Tab 3: Submission History & Mentor Feedback */}
              {sideTab === 'history' && (
                <section className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-950">
                      <MessageSquareText className="h-4 w-4 text-emerald-700" />
                      <span>تاریخچه ارسال‌ها و بازخورد استاد</span>
                    </h2>
                    <span className="text-xs font-semibold text-slate-500 tabular-nums">
                      {orderedRevisions.length.toLocaleString('fa-IR')} نسخه
                    </span>
                  </div>

                  {orderedRevisions.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center space-y-1.5">
                      <p className="text-xs font-bold text-slate-700">هنوز نسخه‌ای ارسال نکرده‌اید</p>
                      <p className="text-[11px] text-slate-500 leading-5">
                        پس از نوشتن کد و ارسال تمرین، تاریخچه نسخه‌ها و بازخورد استاد اینجا ثبت می‌شود.
                      </p>
                    </div>
                  ) : (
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
                                    <span className="text-[11px] font-bold text-slate-800 tabular-nums">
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
                                <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-slate-700">
                                  {rev.review.quickTags.join(' · ')}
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
                                    className="max-h-48 overflow-auto p-3 text-left font-mono text-[11px] leading-5 text-slate-200 techa-dark-scrollbar"
                                  >
                                    <code>{rev.review.suggestedCode}</code>
                                  </pre>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
                              <Clock className="h-3.5 w-3.5" />
                              <span>در صف بررسی توسط استاد</span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          </aside>
        )}

        {/* LEFT / MAIN WORKSPACE: Lesson-Grade Interactive CodeMirror IDE + Live Preview + Submission Footer */}
        <main
          className={`flex-1 min-w-0 min-h-0 flex-col overflow-hidden bg-[#0d131a] ${
            mobileTab === 'problem' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {hasSandbox && (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {/* IDE Primary Toolbar (Matching InteractiveSandbox in Lessons) */}
              <div className="px-3 py-2 bg-[#131b24] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                {/* File Tabs */}
                <div className="flex items-center gap-1.5 font-mono" dir="ltr">
                  {CODE_TABS.map((tab) => {
                    const active = activeCodeTab === tab.key;
                    const hasContent = (code[tab.key] || '').trim().length > 0;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveCodeTab(tab.key)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-slate-800 text-emerald-400 border border-emerald-500/40'
                            : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200 border border-transparent'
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

                {/* IDE Actions Strip */}
                <div className="flex flex-wrap items-center gap-1.5" dir="ltr">
                  {/* View Mode Switcher (Desktop) */}
                  <div className="hidden lg:flex items-center bg-[#090d12] p-0.5 rounded-lg border border-slate-800 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setIdeViewMode('split')}
                      className={`px-2 py-1 rounded-md transition-colors ${
                        ideViewMode === 'split'
                          ? 'bg-emerald-600 text-white font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      دوستونه
                    </button>
                    <button
                      type="button"
                      onClick={() => setIdeViewMode('code')}
                      className={`px-2 py-1 rounded-md transition-colors ${
                        ideViewMode === 'code'
                          ? 'bg-emerald-600 text-white font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      کد
                    </button>
                    <button
                      type="button"
                      onClick={() => setIdeViewMode('preview')}
                      className={`px-2 py-1 rounded-md transition-colors ${
                        ideViewMode === 'preview'
                          ? 'bg-emerald-600 text-white font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      خروجی
                    </button>
                  </div>

                  {/* Auto-run toggle */}
                  <button
                    type="button"
                    onClick={() => setAutoRun((v) => !v)}
                    title="اجرای خودکار هنگام ویرایش"
                    className={`px-2 py-1.5 rounded-lg border transition-colors inline-flex items-center gap-1 text-[11px] ${
                      autoRun
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-slate-800/70 border-slate-700/80 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Zap className="w-3 h-3" />
                    <span className="hidden xl:inline">خودکار</span>
                  </button>

                  {/* Prettier Format */}
                  <button
                    type="button"
                    onClick={() => void handleFormatCode()}
                    disabled={isFormatting}
                    title="مرتب‌سازی و زیباسازی کد (Ctrl+S)"
                    className="px-2 py-1.5 rounded-lg bg-slate-800/70 hover:bg-slate-800 disabled:opacity-45 text-slate-300 hover:text-emerald-300 transition-colors border border-slate-700/80 inline-flex items-center gap-1 text-[11px]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span className="hidden xl:inline">{isFormatting ? '...' : 'مرتب‌سازی'}</span>
                  </button>

                  {/* Word Wrap */}
                  <button
                    type="button"
                    onClick={() => setWordWrap((v) => !v)}
                    title="شکستن خطوط طولانی (Word Wrap)"
                    className={`px-1.5 py-1.5 rounded-lg border transition-colors ${
                      wordWrap
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-slate-800/70 border-slate-700/80 text-slate-400 hover:text-white'
                    }`}
                  >
                    <WrapText className="w-3.5 h-3.5" />
                  </button>

                  {/* Font Size */}
                  <div className="hidden sm:inline-flex items-center border border-slate-700/80 rounded-lg bg-[#090d12] text-[11px] text-slate-300">
                    <button
                      type="button"
                      onClick={() => setFontSize((s) => Math.max(11, s - 1))}
                      title="کوچک‌تر کردن فونت"
                      className="px-1.5 py-1 hover:text-white"
                    >
                      A-
                    </button>
                    <span className="px-1 text-[10px] font-mono text-slate-500 tabular-nums">
                      {fontSize}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFontSize((s) => Math.min(18, s + 1))}
                      title="بزرگ‌تر کردن فونت"
                      className="px-1.5 py-1 hover:text-white"
                    >
                      A+
                    </button>
                  </div>

                  {/* Copy */}
                  <button
                    type="button"
                    onClick={() => void handleCopyActiveFile()}
                    title="کپی فایل فعال"
                    className="px-2 py-1.5 rounded-lg bg-slate-800/70 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors border border-slate-700/80 inline-flex items-center gap-1 text-[11px]"
                  >
                    {copiedFile ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {/* Download HTML */}
                  <button
                    type="button"
                    onClick={handleDownloadHtml}
                    title="دانلود فایل HTML کامل"
                    className="px-2 py-1.5 rounded-lg bg-slate-800/70 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors border border-slate-700/80 inline-flex items-center"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>

                  {/* Reset to Starter */}
                  <button
                    type="button"
                    onClick={() => setResetConfirmOpen(true)}
                    title="بازگردانی به کد اولیه تمرین"
                    className="px-2 py-1.5 rounded-lg bg-slate-800/70 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors border border-slate-700/80 inline-flex items-center gap-1 text-[11px]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden 2xl:inline">بازگردانی</span>
                  </button>

                  {/* Fullscreen IDE Toggle */}
                  <button
                    type="button"
                    onClick={() => setIsFullscreenIde((v) => !v)}
                    title={isFullscreenIde ? 'خروج از تمام‌صفحه' : 'تمام‌صفحه کد و پیش‌نمایش'}
                    className="hidden lg:inline-flex items-center px-2 py-1.5 rounded-lg bg-slate-800/70 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors border border-slate-700/80"
                  >
                    {isFullscreenIde ? (
                      <Minimize2 className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Maximize2 className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {/* Stop */}
                  {!isStopped && (
                    <button
                      type="button"
                      onClick={handleStopPreview}
                      title="توقف پیش‌نمایش"
                      className="px-2 py-1.5 rounded-lg bg-slate-800/70 hover:bg-red-950/60 text-slate-300 hover:text-red-300 transition-colors border border-slate-700/80 inline-flex items-center"
                    >
                      <Square className="w-3 h-3 fill-current" />
                    </button>
                  )}

                  {/* Run */}
                  <button
                    type="button"
                    onClick={handleRunPreview}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg transition-colors inline-flex items-center gap-1.5 text-xs"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>اجرا</span>
                  </button>
                </div>
              </div>

              {/* Split Code Editor & Live Preview Grid (Code strictly LEFT, Preview strictly RIGHT) */}
              <div
                dir="ltr"
                className={`flex-1 min-h-0 overflow-hidden grid grid-cols-1 ${
                  ideViewMode === 'split' ? 'lg:grid-cols-2' : 'lg:grid-cols-1'
                }`}
              >
                {/* CodeMirror Editor Pane */}
                {(ideViewMode === 'split' || ideViewMode === 'code') && (
                  <div
                    className={`flex-col min-h-0 bg-[#0d131a] lg:border-r border-slate-800 text-left ${
                      mobileTab === 'preview' ? 'hidden lg:flex' : 'flex flex-1'
                    }`}
                  >
                    <div className="flex-1 min-h-0 overflow-hidden relative">
                      <CodeMirrorPane
                        value={currentCode}
                        filePath={activeFileMeta.filePath}
                        wordWrap={wordWrap}
                        fontSize={fontSize}
                        onChange={handleCodeChange}
                        onRun={handleRunPreview}
                        onFormat={() => void handleFormatCode()}
                      />
                    </div>

                    {/* IDE Status Bar */}
                    <div className="px-3 py-1 bg-[#090d12] border-t border-slate-800/90 flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400 shrink-0">
                      <div className="flex items-center gap-2.5">
                        <span className="text-emerald-400 font-semibold">
                          {activeFileMeta.filePath}
                        </span>
                        <span className="tabular-nums">{lineCount} lines</span>
                        <span className="tabular-nums">{currentCode.length} chars</span>
                        {formatNotice && (
                          <span className="text-emerald-300 font-sans font-semibold">
                            · {formatNotice}
                          </span>
                        )}
                      </div>
                      <span className="hidden sm:inline text-slate-500">
                        Ctrl+Enter Run · Ctrl+S Format
                      </span>
                    </div>
                  </div>
                )}

                {/* Isolated Live Preview + Interactive Console Pane */}
                {(ideViewMode === 'split' || ideViewMode === 'preview') && (
                  <div
                    dir="rtl"
                    className={`flex-col min-h-0 bg-slate-100 overflow-hidden ${
                      mobileTab === 'preview' ? 'flex flex-1' : 'hidden lg:flex'
                    }`}
                  >
                    {/* Preview Header Toolbar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1.5 shrink-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-700">پیش‌نمایش زنده</span>
                        {/* Viewport Switcher */}
                        <div
                          className="hidden sm:inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5"
                          dir="ltr"
                        >
                          <button
                            type="button"
                            onClick={() => setViewportPreset('desktop')}
                            title="نمای دسکتاپ"
                            className={`p-1 rounded transition-colors ${
                              viewportPreset === 'desktop'
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-500 hover:text-slate-900'
                            }`}
                          >
                            <Monitor className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewportPreset('tablet')}
                            title="نمای تبلت (768px)"
                            className={`p-1 rounded transition-colors ${
                              viewportPreset === 'tablet'
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-500 hover:text-slate-900'
                            }`}
                          >
                            <Tablet className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewportPreset('mobile')}
                            title="نمای موبایل (375px)"
                            className={`p-1 rounded transition-colors ${
                              viewportPreset === 'mobile'
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-500 hover:text-slate-900'
                            }`}
                          >
                            <Smartphone className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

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

                    {/* Preview Frame Area (Strictly Isolated sandbox="allow-scripts allow-modals", NEVER allow-same-origin) */}
                    <div
                      className={`flex-1 min-h-0 flex items-center justify-center overflow-auto ${
                        viewportPreset === 'desktop' ? 'bg-white' : 'bg-slate-200/80 p-3'
                      }`}
                    >
                      {isStopped ? (
                        <div className="flex flex-col items-center justify-center gap-2.5 text-center p-6">
                          <p className="text-xs font-bold text-slate-600">پیش‌نمایش متوقف شده است</p>
                          <button
                            type="button"
                            onClick={handleRunPreview}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white transition-colors"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>اجرای مجدد</span>
                          </button>
                        </div>
                      ) : (
                        <iframe
                          key={previewVersion}
                          title="پیش‌نمایش زنده کد تمرین"
                          sandbox="allow-scripts allow-modals"
                          srcDoc={previewSrcDoc}
                          className={`${previewFrameWidthClass} border-0 bg-white`}
                        />
                      )}
                    </div>

                    {/* Interactive Console Drawer with Level Filters */}
                    {consoleOpen && (
                      <div className="h-36 shrink-0 border-t border-slate-800 bg-[#0a0f15] flex flex-col">
                        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3 py-1 text-[11px] text-slate-400">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-300">Console</span>
                            <div className="inline-flex items-center gap-0.5 rounded bg-slate-900 p-0.5 text-[10px]">
                              {(
                                [
                                  { id: 'all', label: 'همه' },
                                  { id: 'log', label: 'Log' },
                                  { id: 'warn', label: 'Warn' },
                                  { id: 'error', label: 'Error' },
                                ] as const
                              ).map((f) => (
                                <button
                                  key={f.id}
                                  type="button"
                                  onClick={() => setConsoleFilter(f.id)}
                                  className={`px-1.5 py-0.5 rounded transition-colors ${
                                    consoleFilter === f.id
                                      ? 'bg-slate-700 text-white font-semibold'
                                      : 'text-slate-400 hover:text-slate-200'
                                  }`}
                                >
                                  {f.label}
                                </button>
                              ))}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setConsoleLogs([])}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>پاک کردن</span>
                          </button>
                        </div>
                        <div
                          dir="ltr"
                          className="flex-1 overflow-y-auto px-3 py-2 font-mono text-[11px] space-y-1 text-left techa-dark-scrollbar"
                        >
                          {filteredConsoleLogs.length === 0 ? (
                            <p className="text-slate-500">خروجی یا خطایی ثبت نشده است.</p>
                          ) : (
                            filteredConsoleLogs.map((entry) => (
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
              </div>
            </div>
          )}

          {/* Submission Details (External Link / Student Note / Rubric Checklist) */}
          {!isFullscreenIde && (hasLinkInput || ex.reviewMode === 'mentor_review') && (
            <div
              className={`border-t border-slate-200 bg-slate-50 shrink-0 ${
                !hasSandbox ? 'flex-1 overflow-y-auto p-5' : ''
              } ${mobileTab === 'preview' ? 'hidden lg:block' : ''}`}
            >
              {hasSandbox && (
                <button
                  type="button"
                  onClick={() => setSubmissionDetailsOpen((v) => !v)}
                  className="w-full px-4 py-2 flex items-center justify-between text-xs font-bold text-slate-700 hover:bg-slate-100/80 transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <Send className="w-3.5 h-3.5 text-emerald-700" />
                    <span>تنظیمات ارسال پاسخ و چک‌لیست ارزیابی</span>
                    {ex.reviewMode === 'mentor_review' && ex.checklist.length > 0 && (
                      <span
                        className={`text-[11px] tabular-nums ${
                          checklistRemaining === 0 ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        (
                        {checklistRemaining === 0
                          ? 'چک‌لیست تکمیل شد ✓'
                          : `${checklistRemaining.toLocaleString('fa-IR')} مورد باقی‌مانده`}
                        )
                      </span>
                    )}
                  </span>
                  {submissionDetailsOpen ? (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  )}
                </button>
              )}

              {(submissionDetailsOpen || !hasSandbox) && (
                <div className="px-4 pb-3 pt-1 space-y-3 border-t border-slate-200/70">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
                      <div className={`space-y-1 ${!hasLinkInput ? 'md:col-span-2' : ''}`}>
                        <label
                          htmlFor="exercise-student-note"
                          className="text-xs font-bold text-slate-800 block"
                        >
                          توضیح یا سوال شما برای استاد (اختیاری)
                        </label>
                        <input
                          id="exercise-student-note"
                          type="text"
                          value={studentNote}
                          onChange={(e) => {
                            draftDirtyRef.current = true;
                            setSaveState('idle');
                            setStudentNote(e.target.value);
                          }}
                          placeholder="اگر نکته‌ای درباره پیاده‌سازی خود دارید بنویسید..."
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
                        />
                      </div>
                    )}
                  </div>

                  {ex.reviewMode === 'mentor_review' && ex.checklist.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-1.5 max-h-24 overflow-y-auto">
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
                  )}
                </div>
              )}
            </div>
          )}

          {/* Action Footer Bar */}
          {!isFullscreenIde && (
            <footer className="border-t border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                {ex.hasSolution && (
                  <button
                    type="button"
                    onClick={() => void handleOpenSolution()}
                    disabled={loadingSolution}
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
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition-colors disabled:opacity-50 ${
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
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-sm font-extrabold text-white hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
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
            </footer>
          )}
        </main>
      </div>

      {/* Confirm Reset to Starter Code Modal (Zero window.confirm) */}
      {resetConfirmOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="تایید بازگردانی کد اولیه"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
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
                  که قبلاً ارسال کرده‌اید در تاریخچه حفظ خواهند شد.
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

      {/* Expected Output Image Lightbox */}
      {imageZoomOpen && resolvedExpectedImg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="بزرگ‌نمایی تصویر خروجی مورد انتظار"
          onClick={() => setImageZoomOpen(false)}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/80 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-5xl max-h-[90vh] rounded-2xl bg-white p-2 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setImageZoomOpen(false)}
              aria-label="بستن"
              className="absolute -top-3 -left-3 h-9 w-9 rounded-full bg-slate-900 text-white flex items-center justify-center shadow-lg hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={resolvedExpectedImg}
              alt={`خروجی مورد انتظار تمرین ${ex.title}`}
              referrerPolicy="no-referrer"
              className="max-h-[84vh] max-w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}

      {/* Solution Comparison Modal */}
      {solutionData && (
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
