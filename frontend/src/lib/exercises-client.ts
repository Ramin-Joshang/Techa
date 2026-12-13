import type {
  AccountExercisesQuery,
  AccountExercisesResponseDto,
  CourseExercisesSummaryDto,
  ExerciseCodeBundle,
  ExerciseDifficulty,
  ExerciseReviewMode,
  ExerciseRevisionDto,
  ExerciseSolutionDto,
  ExerciseSubmissionStatus,
  LessonExercisesResponseDto,
  QuizAttemptItemDto,
  QuizCheckRequest,
  QuizCheckResultDto,
  SaveExerciseDraftRequest,
  StudentExerciseWorkspaceDto,
  SubmitExerciseRequest,
} from '@techa/shared';
import { fetchWithAuth } from './auth-client';
import {
  buildInteractiveDialogRuntimeScript,
  transformInteractiveDialogs,
} from '../components/docs/content/sandbox-dialogs';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '';

// ---------------------------------------------------------------------------
// 1. UI Metadata Helpers (4-Level Difficulty, Review Mode, Status Labels)
// ---------------------------------------------------------------------------

export const EXERCISE_DIFFICULTY_META: Record<
  ExerciseDifficulty,
  {
    label: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  easy: {
    label: 'آسان',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-600',
  },
  medium: {
    label: 'متوسط',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    dotClass: 'bg-sky-600',
  },
  hard: {
    label: 'سخت',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-600',
  },
  challenge: {
    label: 'چالشی',
    badgeClass: 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200',
    dotClass: 'bg-fuchsia-600',
  },
};

export const EXERCISE_REVIEW_MODE_META: Record<
  ExerciseReviewMode,
  {
    label: string;
    shortLabel: string;
    className: string;
  }
> = {
  self_guided: {
    label: 'تمرین خودآموز',
    shortLabel: 'خودآموز',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  mentor_review: {
    label: 'با بازبینی استاد',
    shortLabel: 'بازبینی استاد',
    className: 'bg-emerald-950 text-[#7AE36A] border-emerald-900',
  },
};

export const EXERCISE_STATUS_META: Record<
  ExerciseSubmissionStatus,
  {
    label: string;
    className: string;
  }
> = {
  not_started: {
    label: 'شروع نشده',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  in_progress: {
    label: 'در حال حل',
    className: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  submitted: {
    label: 'در انتظار بررسی استاد',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  needs_revision: {
    label: 'نیازمند اصلاح',
    className: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  approved: {
    label: 'تایید استاد ✓',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  completed: {
    label: 'حل‌شده ✓',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
};

// ---------------------------------------------------------------------------
// 2. Strictly Isolated HTML/CSS/JS Live Preview Builder (Zero Same-Origin)
// ---------------------------------------------------------------------------

/**
 * Builds a self-contained HTML document for an isolated `<iframe sandbox="allow-scripts" ... />`
 * (or `sandbox="allow-scripts allow-modals"` for student workspaces when `enableInteractiveDialogs` is true).
 * NEVER grants `allow-same-origin` or `allow-top-navigation`.
 * Captures runtime console logs & errors and posts sanitized text back via window.parent.postMessage.
 */
export function buildIsolatedExerciseSrcDoc(
  code: Partial<ExerciseCodeBundle>,
  channelId: string,
  options?: { enableInteractiveDialogs?: boolean }
): string {
  const html = typeof code?.html === 'string' ? code.html : '';
  const css = typeof code?.css === 'string' ? code.css : '';
  const js = typeof code?.js === 'string' ? code.js : '';
  const enableInteractiveDialogs = Boolean(options?.enableInteractiveDialogs);

  // Prevent breaking out of <style> or <script> tags
  const safeCss = css.replace(/<\/style/gi, '<\\/style');
  const transformed =
    enableInteractiveDialogs && js.trim()
      ? transformInteractiveDialogs(js)
      : { code: js, hasAsyncDialogs: false, transformedCount: 0 };
  const safeJs = transformed.code.replace(/<\/script/gi, '<\\/script');
  const safeChannel = JSON.stringify(channelId);
  const dialogScript = enableInteractiveDialogs
    ? `<script>${buildInteractiveDialogRuntimeScript("function(msg) { console.log(msg); }")}</script>`
    : '';
  const runScript = transformed.hasAsyncDialogs
    ? `<script>
    (async function () {
      try {
        ${safeJs}
      } catch (err) {
        console.error(err && err.message ? err.message : String(err));
      }
    })();
  </script>`
    : `<script>
    try {
      ${safeJs}
    } catch (err) {
      console.error(err && err.message ? err.message : String(err));
    }
  </script>`;

  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, sans-serif;
      color: #0f172a;
      background: #ffffff;
      line-height: 1.6;
    }
    ${safeCss}
  </style>
</head>
<body>
  ${html}
  <script>
    (function () {
      var CHANNEL = ${safeChannel};
      function formatArg(arg) {
        if (arg === null) return 'null';
        if (arg === undefined) return 'undefined';
        if (typeof arg === 'string') return arg;
        try { return JSON.stringify(arg); } catch (e) { return String(arg); }
      }
      function emit(level, args) {
        try {
          window.parent.postMessage({
            type: 'techa-exercise-console',
            channel: CHANNEL,
            level: level,
            message: Array.prototype.slice.call(args).map(formatArg).join(' ')
          }, '*');
        } catch (e) {}
      }
      var origLog = console.log;
      var origWarn = console.warn;
      var origError = console.error;
      console.log = function () { emit('log', arguments); origLog && origLog.apply(console, arguments); };
      console.warn = function () { emit('warn', arguments); origWarn && origWarn.apply(console, arguments); };
      console.error = function () { emit('error', arguments); origError && origError.apply(console, arguments); };
      window.addEventListener('error', function (evt) {
        emit('error', [evt && evt.message ? evt.message : 'خطای اجرای جاوااسکریپت']);
      });
      window.addEventListener('unhandledrejection', function (evt) {
        var reason = evt && evt.reason ? (evt.reason.message || String(evt.reason)) : 'Promise rejected';
        emit('error', ['UnhandledRejection:', reason]);
      });
    })();
  </script>
  ${dialogScript}
  ${runScript}
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// 3. Quiz & Exercise API Clients
// ---------------------------------------------------------------------------

function buildQueryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      search.set(key, String(value).trim());
    }
  }
  const serialized = search.toString();
  return serialized ? `?${serialized}` : '';
}

export const quizClient = {
  async checkAnswer(payload: QuizCheckRequest): Promise<QuizCheckResultDto> {
    return (await fetchWithAuth('/api/v1/quizzes/check', {
      method: 'POST',
      body: JSON.stringify(payload),
    })) as QuizCheckResultDto;
  },

  async getLessonAttempts(lessonId: string): Promise<QuizAttemptItemDto[]> {
    const data = (await fetchWithAuth(
      `/api/v1/lessons/${encodeURIComponent(lessonId)}/quiz-attempts`,
      { method: 'GET' }
    )) as { lessonId: string; attempts: QuizAttemptItemDto[] };
    return Array.isArray(data?.attempts) ? data.attempts : [];
  },
};

export const exercisesClient = {
  /**
   * Uses native fetch with credentials so guests receive locked teaser metadata cleanly
   * without triggering an unnecessary 401 refresh cycle.
   */
  async getLessonExercises(lessonId: string): Promise<LessonExercisesResponseDto> {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/lessons/${encodeURIComponent(lessonId)}/exercises`,
      {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      const err = new Error(json?.error?.message || 'خطا در دریافت تمرین‌های این درس') as Error & {
        status?: number;
        code?: string;
      };
      err.status = res.status;
      err.code = json?.error?.code;
      throw err;
    }
    return json.data as LessonExercisesResponseDto;
  },

  async getCourseExercisesSummary(courseSlug: string): Promise<CourseExercisesSummaryDto> {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/public/courses/${encodeURIComponent(courseSlug)}/exercises-summary`,
      {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      const err = new Error(json?.error?.message || 'خطا در دریافت خلاصه تمرین‌های دوره') as Error & {
        status?: number;
        code?: string;
      };
      err.status = res.status;
      err.code = json?.error?.code;
      throw err;
    }
    return json.data as CourseExercisesSummaryDto;
  },

  async getWorkspace(exerciseId: string): Promise<StudentExerciseWorkspaceDto> {
    return (await fetchWithAuth(`/api/v1/exercises/${encodeURIComponent(exerciseId)}`, {
      method: 'GET',
    })) as StudentExerciseWorkspaceDto;
  },

  async unlockHint(
    exerciseId: string,
    hintIndex: number
  ): Promise<{
    index: number;
    order: number;
    title: string;
    unlocked: true;
    content: string;
    unlockedHintsCount: number;
  }> {
    return (await fetchWithAuth(
      `/api/v1/exercises/${encodeURIComponent(exerciseId)}/hints/${hintIndex}/unlock`,
      { method: 'POST' }
    )) as {
      index: number;
      order: number;
      title: string;
      unlocked: true;
      content: string;
      unlockedHintsCount: number;
    };
  },

  async saveDraft(
    exerciseId: string,
    payload: SaveExerciseDraftRequest
  ): Promise<{
    status: ExerciseSubmissionStatus;
    draftCode: ExerciseCodeBundle;
    draftLink: string | null;
    draftNote: string | null;
    savedAt: string;
  }> {
    return (await fetchWithAuth(`/api/v1/exercises/${encodeURIComponent(exerciseId)}/draft`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })) as {
      status: ExerciseSubmissionStatus;
      draftCode: ExerciseCodeBundle;
      draftLink: string | null;
      draftNote: string | null;
      savedAt: string;
    };
  },

  async resetDraft(
    exerciseId: string
  ): Promise<{ draftCode: ExerciseCodeBundle; resetAt: string }> {
    return (await fetchWithAuth(
      `/api/v1/exercises/${encodeURIComponent(exerciseId)}/reset-draft`,
      { method: 'POST' }
    )) as { draftCode: ExerciseCodeBundle; resetAt: string };
  },

  async completeSelfGuided(
    exerciseId: string,
    completed = true
  ): Promise<{ status: ExerciseSubmissionStatus; updatedAt: string }> {
    return (await fetchWithAuth(`/api/v1/exercises/${encodeURIComponent(exerciseId)}/complete`, {
      method: 'POST',
      body: JSON.stringify({ completed }),
    })) as { status: ExerciseSubmissionStatus; updatedAt: string };
  },

  async submitForMentorReview(
    exerciseId: string,
    payload: SubmitExerciseRequest
  ): Promise<{
    status: 'submitted';
    currentRevision: number;
    latestSubmittedAt: string;
    revision: ExerciseRevisionDto;
  }> {
    return (await fetchWithAuth(`/api/v1/exercises/${encodeURIComponent(exerciseId)}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })) as {
      status: 'submitted';
      currentRevision: number;
      latestSubmittedAt: string;
      revision: ExerciseRevisionDto;
    };
  },

  async getSolution(exerciseId: string): Promise<ExerciseSolutionDto> {
    return (await fetchWithAuth(`/api/v1/exercises/${encodeURIComponent(exerciseId)}/solution`, {
      method: 'GET',
    })) as ExerciseSolutionDto;
  },

  async getAccountExercises(
    query?: Partial<AccountExercisesQuery>
  ): Promise<AccountExercisesResponseDto> {
    const qs = buildQueryString({
      courseId: query?.courseId,
      status: query?.status,
      difficulty: query?.difficulty,
      page: query?.page,
      limit: query?.limit,
    });
    return (await fetchWithAuth(`/api/v1/account/exercises${qs}`, {
      method: 'GET',
    })) as AccountExercisesResponseDto;
  },
};
