import {
  AdminBulkImportQuestionItemSchema,
  type AccountExamsQuery,
  type AccountExamsResponseDto,
  type ActiveExamAttemptDto,
  type AdminBulkImportQuestionItemDto,
  type AdminBulkImportValidationErrorItem,
  type AdminCreateExamDto,
  type AdminCreateExamQuestionDto,
  type AdminExamAnalyticsDto,
  type AdminExamAnalyticsQuery,
  type AdminExamDto,
  type AdminExamListQuery,
  type AdminExamOverrideDto,
  type AdminExamQuestionDto,
  type AdminGrantExtraAttemptDto,
  type AdminUpdateExamDto,
  type AdminUpdateExamQuestionDto,
  type CourseExamsSummaryDto,
  type ExamAttemptViewDto,
  type ExamBriefingDto,
  type ExamNegativeMarkingRatio,
  type ExamQuestionDifficulty,
  type ExamQuestionType,
  type ExamReviewPolicy,
  type ExamType,
  type FinalizedExamAttemptDto,
  type SaveExamAnswerRequest,
} from '@techa/shared';
import { fetchWithAuth } from './auth-client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '';

// ---------------------------------------------------------------------------
// 1. UI Metadata & Persian Formatting Helpers
// ---------------------------------------------------------------------------

export const EXAM_TYPE_META: Record<
  ExamType,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
  }
> = {
  chapter: {
    label: 'آزمون پایان فصل',
    shortLabel: 'آزمون فصلی',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  final: {
    label: 'آزمون جامع دوره',
    shortLabel: 'آزمون جامع',
    badgeClass: 'bg-[#042A1B] text-[#7AE36A] border-[#042A1B]',
  },
};

export const EXAM_QUESTION_TYPE_LABELS: Record<ExamQuestionType, string> = {
  single_choice: 'تک‌گزینه‌ای',
  multiple_choice: 'چندگزینه‌ای (چند پاسخ صحیح)',
  true_false: 'صحیح / غلط',
};

export const EXAM_QUESTION_DIFFICULTY_META: Record<
  ExamQuestionDifficulty,
  { label: string; badgeClass: string }
> = {
  easy: { label: 'آسان', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  medium: { label: 'متوسط', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  hard: { label: 'سخت', badgeClass: 'bg-rose-50 text-rose-800 border-rose-200' },
};

export const EXAM_REVIEW_POLICY_META: Record<
  ExamReviewPolicy,
  { label: string; description: string }
> = {
  always: {
    label: 'نمایش کامل پاسخ‌نامه پس از ثبت',
    description: 'بلافاصله پس از ثبت آزمون، پاسخ‌های صحیح و تشریح هر سوال قابل مشاهده است.',
  },
  after_pass_or_exhausted: {
    label: 'نمایش پاسخ‌نامه پس از قبولی یا پایان فرصت‌ها',
    description:
      'پس از قبولی در آزمون یا استفاده از تمامی فرصت‌های مجاز، پاسخ‌نامه تشریحی باز می‌شود.',
  },
  score_only: {
    label: 'فقط کارنامه نمره و تحلیل مباحث',
    description: 'در این آزمون تنها نمره نهایی و درصد تسلط بر هر درس نمایش داده می‌شود.',
  },
};

export function formatNegativeMarkingLabel(ratio: ExamNegativeMarkingRatio | number): string {
  if (!ratio || ratio <= 0) return 'بدون نمره منفی';
  if (ratio === 0.25) return 'نمره منفی ¼ (هر ۴ غلط، ۱ صحیح)';
  if (ratio === 0.33) return 'نمره منفی ⅓ (هر ۳ غلط، ۱ صحیح)';
  if (ratio === 0.5) return 'نمره منفی ½ (هر ۲ غلط، ۱ صحیح)';
  return `ضریب نمره منفی ${ratio.toLocaleString('fa-IR')}`;
}

export function formatPersianNumber(value: number, maxFractionDigits = 2): string {
  if (!Number.isFinite(value)) return '۰';
  return value.toLocaleString('fa-IR', { maximumFractionDigits: maxFractionDigits });
}

/**
 * Formats seconds as Persian human duration (e.g., "۱۲ دقیقه و ۳۰ ثانیه" or "۴۵ ثانیه").
 */
export function formatExamDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours.toLocaleString('fa-IR')} ساعت`);
  if (minutes > 0) parts.push(`${minutes.toLocaleString('fa-IR')} دقیقه`);
  if (seconds > 0 || parts.length === 0) {
    parts.push(`${seconds.toLocaleString('fa-IR')} ثانیه`);
  }
  return parts.join(' و ');
}

/**
 * Formats milliseconds into digital MM:SS or HH:MM:SS for exam countdown timers.
 */
export function formatCountdownMs(remainingMs: number): string {
  const safeSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Formats cooldown remaining time concisely in Persian (e.g., "۳ ساعت و ۱۵ دقیقه").
 */
export function formatCooldownRemaining(cooldownEndsAt: string | null | undefined, nowMs = Date.now()): string | null {
  if (!cooldownEndsAt) return null;
  const endMs = new Date(cooldownEndsAt).getTime();
  if (Number.isNaN(endMs) || endMs <= nowMs) return null;

  const diffSeconds = Math.ceil((endMs - nowMs) / 1000);
  const hours = Math.floor(diffSeconds / 3600);
  const minutes = Math.floor((diffSeconds % 3600) / 60);
  const seconds = diffSeconds % 60;

  if (hours > 0) {
    return minutes > 0
      ? `${hours.toLocaleString('fa-IR')} ساعت و ${minutes.toLocaleString('fa-IR')} دقیقه`
      : `${hours.toLocaleString('fa-IR')} ساعت`;
  }
  if (minutes > 0) {
    return `${minutes.toLocaleString('fa-IR')} دقیقه و ${seconds.toLocaleString('fa-IR')} ثانیه`;
  }
  return `${seconds.toLocaleString('fa-IR')} ثانیه`;
}

export function formatJalaliDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fa-IR', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

// ---------------------------------------------------------------------------
// 2. Student Exam API Client
// ---------------------------------------------------------------------------

let inflightExamRefresh: Promise<boolean> | null = null;

async function refreshExamSessionOnce(): Promise<boolean> {
  if (!inflightExamRefresh) {
    inflightExamRefresh = (async () => {
      try {
        await fetchWithAuth('/api/v1/auth/refresh', { method: 'POST' });
        return true;
      } catch {
        return false;
      } finally {
        inflightExamRefresh = null;
      }
    })();
  }
  return inflightExamRefresh;
}

async function fetchExamAuth<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  try {
    return (await fetchWithAuth(endpoint, options)) as T;
  } catch (err) {
    const status = (err as { status?: number } | undefined)?.status;
    if (status === 401 && typeof window !== 'undefined') {
      const refreshed = await refreshExamSessionOnce();
      if (refreshed) {
        return (await fetchWithAuth(endpoint, options)) as T;
      }
    }
    throw err;
  }
}

export const examsClient = {
  /**
   * Public/optionalAuth endpoint: uses native fetch with credentials so guests
   * receive safe locked teaser metadata without triggering 401 refresh cycles.
   */
  async getCourseExamsSummary(courseSlug: string): Promise<CourseExamsSummaryDto> {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/public/courses/${encodeURIComponent(courseSlug)}/exams-summary`,
      {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      const err = new Error(json?.error?.message || 'خطا در دریافت خلاصه آزمون‌های دوره') as Error & {
        status?: number;
        code?: string;
      };
      err.status = res.status;
      err.code = json?.error?.code;
      throw err;
    }
    return json.data as CourseExamsSummaryDto;
  },

  async getExamBriefing(examId: string): Promise<ExamBriefingDto> {
    return fetchExamAuth<ExamBriefingDto>(`/api/v1/exams/${encodeURIComponent(examId)}/briefing`, {
      method: 'GET',
    });
  },

  async startExamAttempt(examId: string): Promise<ActiveExamAttemptDto> {
    return fetchExamAuth<ActiveExamAttemptDto>(`/api/v1/exams/${encodeURIComponent(examId)}/start`, {
      method: 'POST',
    });
  },

  async getExamAttempt(attemptId: string): Promise<ExamAttemptViewDto> {
    return fetchExamAuth<ExamAttemptViewDto>(
      `/api/v1/exams/attempts/${encodeURIComponent(attemptId)}`,
      {
        method: 'GET',
      }
    );
  },

  async saveAttemptAnswer(
    attemptId: string,
    payload: SaveExamAnswerRequest
  ): Promise<{
    attemptId: string;
    questionId: string;
    selectedOptionIds: string[];
    flagged: boolean;
    savedAt: string;
  }> {
    return fetchExamAuth<{
      attemptId: string;
      questionId: string;
      selectedOptionIds: string[];
      flagged: boolean;
      savedAt: string;
    }>(`/api/v1/exams/attempts/${encodeURIComponent(attemptId)}/answer`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async submitExamAttempt(attemptId: string): Promise<FinalizedExamAttemptDto> {
    return fetchExamAuth<FinalizedExamAttemptDto>(
      `/api/v1/exams/attempts/${encodeURIComponent(attemptId)}/submit`,
      {
        method: 'POST',
      }
    );
  },

  async getAccountExams(query: Partial<AccountExamsQuery> = {}): Promise<AccountExamsResponseDto> {
    const params = new URLSearchParams();
    if (query.courseId) params.set('courseId', query.courseId);
    if (query.status && query.status !== 'all') params.set('status', query.status);
    const qs = params.toString();
    return fetchExamAuth<AccountExamsResponseDto>(`/api/v1/account/exams${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
  },
};

// ---------------------------------------------------------------------------
// 3. Admin Exam API Client (Shared & Ready for Step 3)
// ---------------------------------------------------------------------------

export const adminExamsClient = {
  async listExams(query: Partial<AdminExamListQuery> = {}): Promise<{
    items: AdminExamDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const params = new URLSearchParams();
    if (query.page) params.set('page', String(query.page));
    if (query.limit) params.set('limit', String(query.limit));
    if (query.courseId) params.set('courseId', query.courseId);
    if (query.chapterId) params.set('chapterId', query.chapterId);
    if (query.examType) params.set('examType', query.examType);
    if (query.isPublished !== undefined) params.set('isPublished', String(query.isPublished));
    if (query.search) params.set('search', query.search);
    const qs = params.toString();
    return fetchExamAuth<{
      items: AdminExamDto[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/api/v1/admin/exams${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
  },

  async getExam(examId: string): Promise<AdminExamDto> {
    return fetchExamAuth<AdminExamDto>(`/api/v1/admin/exams/${encodeURIComponent(examId)}`, {
      method: 'GET',
    });
  },

  async createExam(payload: AdminCreateExamDto): Promise<AdminExamDto> {
    return fetchExamAuth<AdminExamDto>('/api/v1/admin/exams', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateExam(examId: string, payload: AdminUpdateExamDto): Promise<AdminExamDto> {
    return fetchExamAuth<AdminExamDto>(`/api/v1/admin/exams/${encodeURIComponent(examId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteExam(examId: string): Promise<{ deletedExamId: string }> {
    return fetchExamAuth<{ deletedExamId: string }>(
      `/api/v1/admin/exams/${encodeURIComponent(examId)}`,
      {
        method: 'DELETE',
      }
    );
  },

  async listQuestions(examId: string): Promise<{
    exam: AdminExamDto;
    questions: AdminExamQuestionDto[];
    courseLessons: Array<{ id: string; title: string; slug: string; chapterId: string }>;
  }> {
    return fetchExamAuth<{
      exam: AdminExamDto;
      questions: AdminExamQuestionDto[];
      courseLessons: Array<{ id: string; title: string; slug: string; chapterId: string }>;
    }>(`/api/v1/admin/exams/${encodeURIComponent(examId)}/questions`, {
      method: 'GET',
    });
  },

  async createQuestion(examId: string, payload: AdminCreateExamQuestionDto): Promise<AdminExamQuestionDto> {
    return fetchExamAuth<AdminExamQuestionDto>(
      `/api/v1/admin/exams/${encodeURIComponent(examId)}/questions`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  async updateQuestion(
    questionId: string,
    payload: AdminUpdateExamQuestionDto
  ): Promise<AdminExamQuestionDto> {
    return fetchExamAuth<AdminExamQuestionDto>(
      `/api/v1/admin/exam-questions/${encodeURIComponent(questionId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  async deleteQuestion(questionId: string): Promise<{ deletedQuestionId: string }> {
    return fetchExamAuth<{ deletedQuestionId: string }>(
      `/api/v1/admin/exam-questions/${encodeURIComponent(questionId)}`,
      {
        method: 'DELETE',
      }
    );
  },

  async bulkImportQuestions(
    examId: string,
    questions: AdminBulkImportQuestionItemDto[]
  ): Promise<{ importedCount: number }> {
    return fetchExamAuth<{ importedCount: number }>(
      `/api/v1/admin/exams/${encodeURIComponent(examId)}/questions/bulk-import`,
      {
        method: 'POST',
        body: JSON.stringify({ questions }),
      }
    );
  },

  async getAnalytics(
    examId: string,
    query: Partial<AdminExamAnalyticsQuery> = {}
  ): Promise<AdminExamAnalyticsDto> {
    const params = new URLSearchParams();
    if (query.page) params.set('page', String(query.page));
    if (query.limit) params.set('limit', String(query.limit));
    if (query.search) params.set('search', query.search);
    if (query.passed !== undefined) params.set('passed', String(query.passed));
    const qs = params.toString();
    return fetchExamAuth<AdminExamAnalyticsDto>(
      `/api/v1/admin/exams/${encodeURIComponent(examId)}/analytics${qs ? `?${qs}` : ''}`,
      { method: 'GET' }
    );
  },

  async grantExtraAttempt(
    examId: string,
    payload: AdminGrantExtraAttemptDto
  ): Promise<AdminExamOverrideDto> {
    return fetchExamAuth<AdminExamOverrideDto>(
      `/api/v1/admin/exams/${encodeURIComponent(examId)}/grant-attempt`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },
};

// ---------------------------------------------------------------------------
// 4. Admin Bulk JSON Import Template & Live Client-Side Validator
// ---------------------------------------------------------------------------

export const EXAM_BULK_IMPORT_JSON_TEMPLATE = JSON.stringify(
  {
    questions: [
      {
        type: 'single_choice',
        prompt: 'خروجی قطعه کد زیر در جاوااسکریپت چیست؟',
        codeSnippet: {
          language: 'javascript',
          code: 'const items = [1, 2, 3];\nconsole.log(items.map((n) => n * 2));',
        },
        options: [
          { id: 'a', text: '[2, 4, 6]' },
          { id: 'b', text: '[1, 2, 3]' },
          { id: 'c', text: '6' },
          { id: 'd', text: 'undefined' },
        ],
        correctOptionIds: ['a'],
        points: 1,
        difficulty: 'easy',
        lessonSlug: null,
        explanation: 'متد Array.prototype.map آرایه جدیدی با عناصر دو برابر شده برمی‌گرداند.',
      },
      {
        type: 'multiple_choice',
        prompt: 'کدام گزینه‌ها برای تعریف متغیر با اسکوپ بلاکی (Block Scope) کاربرد دارند؟',
        options: [
          { id: 'a', text: 'let' },
          { id: 'b', text: 'const' },
          { id: 'c', text: 'var' },
        ],
        correctOptionIds: ['a', 'b'],
        points: 2,
        difficulty: 'medium',
        explanation: 'کلیدواژه‌های let و const دارای Block Scope هستند اما var دارای Function Scope است.',
      },
      {
        type: 'true_false',
        prompt: 'عملگر === علاوه بر مقدار، نوع داده (Type) را نیز مقایسه می‌کند.',
        options: [
          { id: 't', text: 'صحیح' },
          { id: 'f', text: 'غلط' },
        ],
        correctOptionIds: ['t'],
        points: 1,
        difficulty: 'easy',
        explanation: 'عملگر Strict Equality (===) بدون تبدیل ضمنی نوع، هم مقدار و هم نوع را بررسی می‌کند.',
      },
    ],
  },
  null,
  2
);

export interface BulkImportValidationPreview {
  parseError: string | null;
  validQuestions: AdminBulkImportQuestionItemDto[];
  errors: AdminBulkImportValidationErrorItem[];
  totalRows: number;
}

/**
 * Parses either a JSON array `[...]` or an object `{ "questions": [...] }` and validates
 * every row client-side against `@techa/shared` plus optional course lesson matching.
 */
export function validateBulkImportJson(
  rawJson: string,
  courseLessons: Array<{ id: string; slug: string; title: string }> = []
): BulkImportValidationPreview {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { parseError: null, validQuestions: [], errors: [], totalRows: 0 };
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(trimmed);
  } catch (err) {
    return {
      parseError: `ساختار JSON معتبر نیست: ${err instanceof Error ? err.message : 'خطای نحوی'}`,
      validQuestions: [],
      errors: [],
      totalRows: 0,
    };
  }

  let list: unknown[];
  if (Array.isArray(parsedRaw)) {
    list = parsedRaw;
  } else if (
    parsedRaw &&
    typeof parsedRaw === 'object' &&
    Array.isArray((parsedRaw as { questions?: unknown }).questions)
  ) {
    list = (parsedRaw as { questions: unknown[] }).questions;
  } else {
    return {
      parseError: 'ساختار ورودی باید یک آرایه JSON از سوالات یا آبجکتی شامل کلید "questions" باشد.',
      validQuestions: [],
      errors: [],
      totalRows: 0,
    };
  }

  if (list.length === 0) {
    return {
      parseError: 'آرایه سوالات خالی است. حداقل یک سوال وارد کنید.',
      validQuestions: [],
      errors: [],
      totalRows: 0,
    };
  }

  if (list.length > 200) {
    return {
      parseError: 'در هر بار ورود گروهی حداکثر ۲۰۰ سوال مجاز است.',
      validQuestions: [],
      errors: [],
      totalRows: list.length,
    };
  }

  const lessonIdSet = new Set(courseLessons.map((l) => l.id));
  const lessonSlugSet = new Set(courseLessons.map((l) => l.slug.toLowerCase()));
  const checkLessons = courseLessons.length > 0;

  const validQuestions: AdminBulkImportQuestionItemDto[] = [];
  const errors: AdminBulkImportValidationErrorItem[] = [];

  for (let i = 0; i < list.length; i++) {
    const rowNum = i + 1;
    const result = AdminBulkImportQuestionItemSchema.safeParse(list[i]);
    if (!result.success) {
      for (const issue of result.error.issues) {
        errors.push({
          row: rowNum,
          field: issue.path.join('.') || 'question',
          message: issue.message,
        });
      }
      continue;
    }

    const item = result.data;
    if (checkLessons && item.lessonId && !lessonIdSet.has(item.lessonId)) {
      errors.push({
        row: rowNum,
        field: 'lessonId',
        message: `شناسه درس «${item.lessonId}» در دوره این آزمون یافت نشد`,
      });
      continue;
    }
    if (checkLessons && item.lessonSlug && !lessonSlugSet.has(item.lessonSlug.toLowerCase())) {
      errors.push({
        row: rowNum,
        field: 'lessonSlug',
        message: `درسی با اسلاگ «${item.lessonSlug}» در دوره این آزمون یافت نشد`,
      });
      continue;
    }

    validQuestions.push(item);
  }

  return {
    parseError: null,
    validQuestions,
    errors,
    totalRows: list.length,
  };
}

