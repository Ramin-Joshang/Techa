import type {
  AccountInterviewsResponseDto,
  AdminBulkImportResultDto,
  AdminCreateInterviewQuestionInput,
  AdminGraduatesListQuery,
  AdminGraduatesListResponseDto,
  AdminInterviewAnalyticsDto,
  AdminInterviewListQuery,
  AdminInterviewListResponseDto,
  AdminInterviewQuestionDto,
  AdminUpdateInterviewQuestionInput,
  AdminUpdateUserInterviewAccessInput,
  CourseInterviewsSummaryDto,
  InterviewAccessPolicy,
  InterviewCategory,
  InterviewListQuestionsQuery,
  InterviewListQuestionsResponseDto,
  InterviewMockRating,
  InterviewPhase,
  InterviewProgressStatus,
  InterviewQuestionDetailDto,
  InterviewQuestionType,
  InterviewSeniority,
  InterviewSortOption,
  InterviewUpdateProgressInput,
  LessonInterviewItemDto,
  MockInterviewEligibilityDto,
  MockInterviewRateInput,
  MockInterviewSessionDto,
  MockInterviewStartInput,
  UserInterviewAccessDto,
  UserInterviewProgressDto,
} from '@techa/shared';
import { fetchWithAuth } from './auth-client';

export const INTERVIEW_PHASE_META: Record<
  InterviewPhase,
  {
    phase: InterviewPhase;
    step: string;
    shortTitle: string;
    title: string;
    subtitle: string;
    badgeLabel: string;
    accentClass: string;
    borderActiveClass: string;
    bgActiveClass: string;
  }
> = {
  phase_1_screening: {
    phase: 'phase_1_screening',
    step: '۰۱',
    shortTitle: 'غربالگری و مبانی',
    title: 'فاز ۱: غربالگری اولیه و مبانی',
    subtitle: 'سوالات پایه و پرتکرار مصاحبه‌های HR و فنی جونیور',
    badgeLabel: 'Junior',
    accentClass: 'text-[#7AE36A]',
    borderActiveClass: 'border-[#7AE36A]',
    bgActiveClass: 'bg-[#7AE36A]/15',
  },
  phase_2_core: {
    phase: 'phase_2_core',
    step: '۰۲',
    shortTitle: 'مفاهیم عمیق و تله‌ها',
    title: 'فاز ۲: مفاهیم عمیق و تله‌های مصاحبه‌کننده',
    subtitle: 'پاسخ‌های ۳۰ ثانیه‌ای، تحلیل دقیق و سوالات پیگیری چالشی',
    badgeLabel: 'Mid-Level',
    accentClass: 'text-sky-300',
    borderActiveClass: 'border-sky-400',
    bgActiveClass: 'bg-sky-500/15',
  },
  phase_3_live_coding: {
    phase: 'phase_3_live_coding',
    step: '۰۳',
    shortTitle: 'خروجی کد و کدنویسی زنده',
    title: 'فاز ۳: پیش‌بینی خروجی، دیباگ و کدنویسی زنده',
    subtitle: 'چالش‌های عملی درون سندباکس ایزوله با اجرا و مقایسه راه‌حل',
    badgeLabel: 'Live Coding',
    accentClass: 'text-amber-300',
    borderActiveClass: 'border-amber-400',
    bgActiveClass: 'bg-amber-500/15',
  },
  phase_4_mock_senior: {
    phase: 'phase_4_mock_senior',
    step: '۰۴',
    shortTitle: 'شبیه‌ساز و ارشد',
    title: 'فاز ۴: شبیه‌ساز مصاحبه و سناریوهای ارشد',
    subtitle: 'سناریوهای معماری، بهینه‌سازی و آمادگی نهایی ورود به بازار کار',
    badgeLabel: 'Job-Ready',
    accentClass: 'text-fuchsia-300',
    borderActiveClass: 'border-fuchsia-400',
    bgActiveClass: 'bg-fuchsia-500/15',
  },
};

export const INTERVIEW_PHASE_ORDER: InterviewPhase[] = [
  'phase_1_screening',
  'phase_2_core',
  'phase_3_live_coding',
  'phase_4_mock_senior',
];

export const INTERVIEW_CATEGORY_LABELS: Record<InterviewCategory, string> = {
  javascript: 'JavaScript',
  'html-css': 'HTML / CSS',
  typescript: 'TypeScript',
  react: 'React',
  nextjs: 'Next.js',
  nodejs: 'Node.js',
  git: 'Git',
  'web-network': 'Web & Network',
  algorithms: 'Algorithms',
};

export const INTERVIEW_SENIORITY_META: Record<
  InterviewSeniority,
  { label: string; className: string }
> = {
  junior: {
    label: 'جونیور',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25',
  },
  mid: {
    label: 'میدلول',
    className: 'bg-sky-500/15 text-sky-300 border-sky-400/25',
  },
  senior: {
    label: 'سنیور',
    className: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/25',
  },
};

export const INTERVIEW_SENIORITY_LIGHT_META: Record<
  InterviewSeniority,
  { label: string; className: string }
> = {
  junior: {
    label: 'جونیور',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  mid: {
    label: 'میدلول',
    className: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  senior: {
    label: 'سنیور',
    className: 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200',
  },
};

export const INTERVIEW_TYPE_LABELS: Record<InterviewQuestionType, string> = {
  conceptual: 'مفهومی',
  output_prediction: 'پیش‌بینی خروجی',
  coding_challenge: 'چالش کدنویسی',
};

export const INTERVIEW_ACCESS_META: Record<
  InterviewAccessPolicy,
  { label: string; shortLabel: string; className: string }
> = {
  free: {
    label: 'رایگان و عمومی',
    shortLabel: 'رایگان',
    className: 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10',
  },
  login_required: {
    label: 'نیازمند ورود به حساب',
    shortLabel: 'اعضا',
    className: 'text-sky-300 border-sky-400/30 bg-sky-500/10',
  },
  course_buyers: {
    label: 'مخصوص دانشجویان دوره',
    shortLabel: 'دانشجویان',
    className: 'text-amber-300 border-amber-400/30 bg-amber-500/10',
  },
  graduates_only: {
    label: 'ویژه فارغ‌التحصیلان و کارآموزی',
    shortLabel: 'فارغ‌التحصیلان',
    className: 'text-fuchsia-300 border-fuchsia-400/30 bg-fuchsia-500/10',
  },
};

export const INTERVIEW_PROGRESS_META: Record<
  InterviewProgressStatus,
  { label: string; dotClass: string; textClass: string }
> = {
  unseen: {
    label: 'دیده نشده',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-400',
  },
  mastered: {
    label: 'مسلط شدم',
    dotClass: 'bg-[#7AE36A]',
    textClass: 'text-[#7AE36A]',
  },
  needs_review: {
    label: 'نیاز به مرور',
    dotClass: 'bg-amber-400',
    textClass: 'text-amber-300',
  },
};

export const INTERVIEW_SORT_LABELS: Array<{ value: InterviewSortOption; label: string }> = [
  { value: 'recommended', label: 'پیشنهادی' },
  { value: 'hot', label: 'پرتکرارترین‌ها' },
  { value: 'latest', label: 'جدیدترین' },
  { value: 'popular', label: 'پربازدیدترین' },
];

export const INTERVIEW_MOCK_RATING_META: Record<
  InterviewMockRating,
  { label: string; className: string }
> = {
  unrated: { label: 'امتیاز داده نشده', className: 'text-slate-400' },
  mastered: { label: 'کامل مسلط بودم', className: 'text-emerald-300' },
  partial: { label: 'ناقص گفتم', className: 'text-amber-300' },
  missed: { label: 'بلد نبودم', className: 'text-rose-300' },
};

export function formatFaNumber(value: number | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '۰';
  return Math.round(num).toLocaleString('fa-IR');
}

export function formatInterviewPrice(amount: number | null | undefined): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 'رایگان';
  return `${Math.round(num).toLocaleString('fa-IR')} تومان`;
}

export function formatInterviewRelativeDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('fa-IR', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

let inflightInterviewRefresh: Promise<boolean> | null = null;

async function refreshSessionOnce(): Promise<boolean> {
  if (!inflightInterviewRefresh) {
    inflightInterviewRefresh = (async () => {
      try {
        await fetchWithAuth('/api/v1/auth/refresh', { method: 'POST' });
        return true;
      } catch {
        return false;
      } finally {
        inflightInterviewRefresh = null;
      }
    })();
  }
  return inflightInterviewRefresh;
}

async function fetchInterviewAuthSafe<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  try {
    return (await fetchWithAuth(endpoint, options)) as T;
  } catch (err) {
    const status = (err as { status?: number } | undefined)?.status;
    if (status === 401 && typeof window !== 'undefined') {
      const refreshed = await refreshSessionOnce();
      if (refreshed) {
        return (await fetchWithAuth(endpoint, options)) as T;
      }
    }
    throw err;
  }
}

export const interviewClient = {
  async listQuestions(
    params: Partial<InterviewListQuestionsQuery> = {},
    signal?: AbortSignal
  ): Promise<InterviewListQuestionsResponseDto> {
    const qs = new URLSearchParams();
    if (params.category && params.category !== 'all') qs.set('category', params.category);
    if (params.phase && params.phase !== 'all') qs.set('phase', params.phase);
    if (params.seniority && params.seniority !== 'all') qs.set('seniority', params.seniority);
    if (params.questionType && params.questionType !== 'all') qs.set('questionType', params.questionType);
    if (params.isHot !== undefined) qs.set('isHot', String(params.isHot));
    if (params.accessPolicy && params.accessPolicy !== 'all') qs.set('accessPolicy', params.accessPolicy);
    if (params.relatedCourseId) qs.set('relatedCourseId', params.relatedCourseId);
    if (params.userStatus && params.userStatus !== 'all') qs.set('userStatus', params.userStatus);
    if (params.search && params.search.trim()) qs.set('search', params.search.trim());
    if (params.sort) qs.set('sort', params.sort);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString();
    return fetchWithAuth(`/api/v1/interviews/questions${suffix ? `?${suffix}` : ''}`, {
      method: 'GET',
      signal,
    }) as Promise<InterviewListQuestionsResponseDto>;
  },

  async getQuestionBySlug(slug: string): Promise<InterviewQuestionDetailDto> {
    return fetchWithAuth(`/api/v1/interviews/questions/${encodeURIComponent(slug)}`, {
      method: 'GET',
    }) as Promise<InterviewQuestionDetailDto>;
  },

  async updateProgress(
    questionId: string,
    payload: InterviewUpdateProgressInput
  ): Promise<UserInterviewProgressDto> {
    return fetchInterviewAuthSafe<UserInterviewProgressDto>(
      `/api/v1/interviews/questions/${encodeURIComponent(questionId)}/progress`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  async getCourseSummary(courseSlug: string): Promise<CourseInterviewsSummaryDto> {
    return fetchWithAuth(
      `/api/v1/courses/${encodeURIComponent(courseSlug)}/interviews-summary`,
      { method: 'GET' }
    ) as Promise<CourseInterviewsSummaryDto>;
  },

  async getLessonInterviews(lessonId: string): Promise<{ items: LessonInterviewItemDto[] }> {
    return fetchWithAuth(
      `/api/v1/lessons/${encodeURIComponent(lessonId)}/interviews`,
      { method: 'GET' }
    ) as Promise<{ items: LessonInterviewItemDto[] }>;
  },

  async getMockEligibility(): Promise<MockInterviewEligibilityDto> {
    return fetchInterviewAuthSafe<MockInterviewEligibilityDto>('/api/v1/interviews/mock/eligibility', {
      method: 'GET',
    });
  },

  async startMockSession(payload: MockInterviewStartInput): Promise<MockInterviewSessionDto> {
    return fetchInterviewAuthSafe<MockInterviewSessionDto>('/api/v1/interviews/mock/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getMockSession(sessionId: string): Promise<MockInterviewSessionDto> {
    return fetchInterviewAuthSafe<MockInterviewSessionDto>(
      `/api/v1/interviews/mock/${encodeURIComponent(sessionId)}`,
      { method: 'GET' }
    );
  },

  async rateMockItem(
    sessionId: string,
    payload: MockInterviewRateInput
  ): Promise<MockInterviewSessionDto> {
    return fetchInterviewAuthSafe<MockInterviewSessionDto>(
      `/api/v1/interviews/mock/${encodeURIComponent(sessionId)}/rate`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  async completeMockSession(sessionId: string): Promise<MockInterviewSessionDto> {
    return fetchInterviewAuthSafe<MockInterviewSessionDto>(
      `/api/v1/interviews/mock/${encodeURIComponent(sessionId)}/complete`,
      { method: 'POST' }
    );
  },

  async getAccountInterviews(): Promise<AccountInterviewsResponseDto> {
    return fetchInterviewAuthSafe<AccountInterviewsResponseDto>('/api/v1/account/interviews', {
      method: 'GET',
    });
  },
};

export const adminInterviewClient = {
  async listQuestions(
    params: Partial<AdminInterviewListQuery> = {}
  ): Promise<AdminInterviewListResponseDto> {
    const qs = new URLSearchParams();
    if (params.category && params.category !== 'all') qs.set('category', params.category);
    if (params.phase && params.phase !== 'all') qs.set('phase', params.phase);
    if (params.seniority && params.seniority !== 'all') qs.set('seniority', params.seniority);
    if (params.questionType && params.questionType !== 'all') qs.set('questionType', params.questionType);
    if (params.accessPolicy && params.accessPolicy !== 'all') qs.set('accessPolicy', params.accessPolicy);
    if (params.isHot !== undefined) qs.set('isHot', String(params.isHot));
    if (params.isPublished !== undefined) qs.set('isPublished', String(params.isPublished));
    if (params.search && params.search.trim()) qs.set('search', params.search.trim());
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString();
    return fetchInterviewAuthSafe<AdminInterviewListResponseDto>(
      `/api/v1/admin/interviews${suffix ? `?${suffix}` : ''}`,
      { method: 'GET' }
    );
  },

  async getQuestion(id: string): Promise<AdminInterviewQuestionDto> {
    return fetchInterviewAuthSafe<AdminInterviewQuestionDto>(
      `/api/v1/admin/interviews/${encodeURIComponent(id)}`,
      { method: 'GET' }
    );
  },

  async createQuestion(
    payload: AdminCreateInterviewQuestionInput
  ): Promise<AdminInterviewQuestionDto> {
    return fetchInterviewAuthSafe<AdminInterviewQuestionDto>('/api/v1/admin/interviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateQuestion(
    id: string,
    payload: AdminUpdateInterviewQuestionInput
  ): Promise<AdminInterviewQuestionDto> {
    return fetchInterviewAuthSafe<AdminInterviewQuestionDto>(
      `/api/v1/admin/interviews/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  async deleteQuestion(id: string): Promise<{ deleted: true }> {
    return fetchInterviewAuthSafe<{ deleted: true }>(
      `/api/v1/admin/interviews/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
  },

  async bulkImport(questions: unknown[]): Promise<AdminBulkImportResultDto> {
    return fetchInterviewAuthSafe<AdminBulkImportResultDto>('/api/v1/admin/interviews/bulk-import', {
      method: 'POST',
      body: JSON.stringify({ questions }),
    });
  },

  async getAnalytics(): Promise<AdminInterviewAnalyticsDto> {
    return fetchInterviewAuthSafe<AdminInterviewAnalyticsDto>('/api/v1/admin/interviews/analytics', {
      method: 'GET',
    });
  },

  async listGraduates(
    params: Partial<AdminGraduatesListQuery> = {}
  ): Promise<AdminGraduatesListResponseDto> {
    const qs = new URLSearchParams();
    if (params.q && params.q.trim()) qs.set('q', params.q.trim());
    if (params.onlyApproved) qs.set('onlyApproved', 'true');
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString();
    return fetchInterviewAuthSafe<AdminGraduatesListResponseDto>(
      `/api/v1/admin/interviews/graduates${suffix ? `?${suffix}` : ''}`,
      { method: 'GET' }
    );
  },

  async updateUserInterviewAccess(
    userId: string,
    payload: AdminUpdateUserInterviewAccessInput
  ): Promise<{ userId: string; interviewAccess: UserInterviewAccessDto }> {
    return fetchInterviewAuthSafe<{ userId: string; interviewAccess: UserInterviewAccessDto }>(
      `/api/v1/admin/users/${encodeURIComponent(userId)}/interview-access`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },
};
