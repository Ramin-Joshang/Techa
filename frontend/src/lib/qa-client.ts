import type {
  AccountQaResponseDto,
  AdminQaListQuestionsResponseDto,
  AdminQaStatsDto,
  QaAdminListQuestionsQuery,
  QaAdminModerateQuestionInput,
  QaAnswerDto,
  QaCreateAnswerInput,
  QaCreateQuestionInput,
  QaListQuestionsQuery,
  QaListQuestionsResponseDto,
  QaQuestionDetailDto,
  QaQuestionListItemDto,
  QaScope,
  QaSimilarQuestionDto,
  QaSort,
  QaStatus,
  QaToggleVoteInput,
  QaToggleVoteResponseDto,
  QaUpdateQuestionInput,
  QaUploadImageResponseDto,
} from '@techa/shared';
import { isSafeQaImageUrl } from '@techa/shared';
import { fetchWithAuth } from './auth-client';

export const QA_SCOPE_LABELS: Record<QaScope, string> = {
  lesson: 'درس',
  course: 'دوره',
  general: 'عمومی',
};

export const QA_STATUS_META: Record<
  QaStatus,
  {
    label: string;
    textClass: string;
    dotClass: string;
  }
> = {
  open: {
    label: 'باز',
    textClass: 'text-sky-700',
    dotClass: 'bg-sky-500',
  },
  solved: {
    label: 'حل‌شده',
    textClass: 'text-emerald-700',
    dotClass: 'bg-emerald-500',
  },
  closed: {
    label: 'بسته‌شده',
    textClass: 'text-slate-500',
    dotClass: 'bg-slate-400',
  },
};

export const QA_SORT_OPTIONS: Array<{ value: QaSort; label: string }> = [
  { value: 'active', label: 'پرفعالیت‌ترین' },
  { value: 'newest', label: 'جدیدترین' },
  { value: 'most_voted', label: 'بیشترین رأی' },
  { value: 'unanswered', label: 'بی‌پاسخ' },
];

export const QA_LANGUAGE_OPTIONS = [
  { value: 'tsx', label: 'TSX / React' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'jsx', label: 'JSX' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'json', label: 'JSON' },
  { value: 'bash', label: 'Bash / Terminal' },
  { value: 'sql', label: 'SQL' },
  { value: 'python', label: 'Python' },
  { value: 'plaintext', label: 'متن ساده' },
] as const;

export function getSafeAttachmentUrl(url: string | null | undefined): string | null {
  if (!url || !isSafeQaImageUrl(url)) return null;
  return url.trim();
}

export function formatQaRelativeTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 45) return 'همین الان';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin.toLocaleString('fa-IR')} دقیقه پیش`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour.toLocaleString('fa-IR')} ساعت پیش`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay.toLocaleString('fa-IR')} روز پیش`;
  return date.toLocaleDateString('fa-IR', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

let inflightQaRefresh: Promise<boolean> | null = null;

async function refreshSessionOnce(): Promise<boolean> {
  if (!inflightQaRefresh) {
    inflightQaRefresh = (async () => {
      try {
        await fetchWithAuth('/api/v1/auth/refresh', { method: 'POST' });
        return true;
      } catch {
        return false;
      } finally {
        inflightQaRefresh = null;
      }
    })();
  }
  return inflightQaRefresh;
}

async function fetchQaAuthSafe<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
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

export const qaClient = {
  async listQuestions(
    params: Partial<QaListQuestionsQuery> = {},
    signal?: AbortSignal
  ): Promise<QaListQuestionsResponseDto> {
    const qs = new URLSearchParams();
    if (params.scope) qs.set('scope', params.scope);
    if (params.courseId) qs.set('courseId', params.courseId);
    if (params.courseSlug) qs.set('courseSlug', params.courseSlug);
    if (params.lessonId) qs.set('lessonId', params.lessonId);
    if (params.lessonSlug) qs.set('lessonSlug', params.lessonSlug);
    if (params.tag) qs.set('tag', params.tag);
    if (params.status && params.status !== 'all') qs.set('status', params.status);
    if (params.search && params.search.trim()) qs.set('search', params.search.trim());
    if (params.sort) qs.set('sort', params.sort);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.includeTags) qs.set('includeTags', 'true');
    const suffix = qs.toString();
    return fetchWithAuth(`/api/v1/qa/questions${suffix ? `?${suffix}` : ''}`, {
      method: 'GET',
      signal,
    }) as Promise<QaListQuestionsResponseDto>;
  },

  async findSimilar(
    params: {
      title: string;
      courseId?: string;
      lessonId?: string;
      scope?: QaScope;
      limit?: number;
    },
    signal?: AbortSignal
  ): Promise<QaSimilarQuestionDto[]> {
    const qs = new URLSearchParams();
    qs.set('title', params.title.trim());
    if (params.courseId) qs.set('courseId', params.courseId);
    if (params.lessonId) qs.set('lessonId', params.lessonId);
    if (params.scope) qs.set('scope', params.scope);
    if (params.limit) qs.set('limit', String(params.limit));
    const res = (await fetchWithAuth(`/api/v1/qa/questions/similar?${qs.toString()}`, {
      method: 'GET',
      signal,
    })) as { items: QaSimilarQuestionDto[] };
    return res?.items || [];
  },

  async getQuestion(idOrSlug: string): Promise<QaQuestionDetailDto> {
    return fetchWithAuth(`/api/v1/qa/questions/${encodeURIComponent(idOrSlug)}`, {
      method: 'GET',
    }) as Promise<QaQuestionDetailDto>;
  },

  async createQuestion(payload: QaCreateQuestionInput): Promise<QaQuestionDetailDto> {
    return fetchQaAuthSafe<QaQuestionDetailDto>('/api/v1/qa/questions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateQuestion(id: string, payload: QaUpdateQuestionInput): Promise<QaQuestionDetailDto> {
    return fetchQaAuthSafe<QaQuestionDetailDto>(`/api/v1/qa/questions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteQuestion(id: string): Promise<{ deleted: true }> {
    return fetchQaAuthSafe<{ deleted: true }>(`/api/v1/qa/questions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async createAnswer(questionId: string, payload: QaCreateAnswerInput): Promise<QaAnswerDto> {
    return fetchQaAuthSafe<QaAnswerDto>(
      `/api/v1/qa/questions/${encodeURIComponent(questionId)}/answers`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  async toggleAcceptAnswer(
    questionId: string,
    answerId: string
  ): Promise<{ questionId: string; acceptedAnswerId: string | null; status: QaStatus }> {
    return fetchQaAuthSafe<{ questionId: string; acceptedAnswerId: string | null; status: QaStatus }>(
      `/api/v1/qa/questions/${encodeURIComponent(questionId)}/accept/${encodeURIComponent(answerId)}`,
      { method: 'POST' }
    );
  },

  async toggleVote(payload: QaToggleVoteInput): Promise<QaToggleVoteResponseDto> {
    return fetchQaAuthSafe<QaToggleVoteResponseDto>('/api/v1/qa/votes/toggle', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async uploadImage(file: File): Promise<QaUploadImageResponseDto> {
    const formData = new FormData();
    formData.append('image', file);
    return fetchQaAuthSafe<QaUploadImageResponseDto>('/api/v1/qa/upload-image', {
      method: 'POST',
      body: formData,
    });
  },

  async getAccountQa(): Promise<AccountQaResponseDto> {
    return fetchQaAuthSafe<AccountQaResponseDto>('/api/v1/account/qa', {
      method: 'GET',
    });
  },
};

export const adminQaClient = {
  async getStats(): Promise<AdminQaStatsDto> {
    return fetchQaAuthSafe<AdminQaStatsDto>('/api/v1/admin/qa/stats', {
      method: 'GET',
    });
  },

  async listQuestions(
    params: Partial<QaAdminListQuestionsQuery> = {}
  ): Promise<AdminQaListQuestionsResponseDto> {
    const qs = new URLSearchParams();
    if (params.queue) qs.set('queue', params.queue);
    if (params.scope) qs.set('scope', params.scope);
    if (params.visibility) qs.set('visibility', params.visibility);
    if (params.status) qs.set('status', params.status);
    if (params.courseId) qs.set('courseId', params.courseId);
    if (params.search && params.search.trim()) qs.set('search', params.search.trim());
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString();
    return fetchQaAuthSafe<AdminQaListQuestionsResponseDto>(
      `/api/v1/admin/qa/questions${suffix ? `?${suffix}` : ''}`,
      { method: 'GET' }
    );
  },

  async moderateQuestion(
    id: string,
    payload: QaAdminModerateQuestionInput
  ): Promise<QaQuestionListItemDto> {
    return fetchQaAuthSafe<QaQuestionListItemDto>(
      `/api/v1/admin/qa/questions/${encodeURIComponent(id)}/moderate`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  async deleteQuestion(id: string): Promise<{ deleted: true }> {
    return fetchQaAuthSafe<{ deleted: true }>(`/api/v1/admin/qa/questions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async deleteAnswer(id: string): Promise<{ deleted: true; questionId: string }> {
    return fetchQaAuthSafe<{ deleted: true; questionId: string }>(
      `/api/v1/admin/qa/answers/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
  },
};
