'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  GraduationCap,
  Inbox,
  Lock,
  MessageSquare,
  MessagesSquare,
  Pin,
  PinOff,
  RefreshCw,
  Search,
  ShieldCheck,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import type {
  AdminQaStatsDto,
  QaAdminQueue,
  QaQuestionListItemDto,
  QaScope,
  QaStatus,
  QaVisibility,
} from '@techa/shared';
import AdminGuard from '../../../components/admin/auth/AdminGuard';
import { useAdminAuth } from '../../../context/AdminAuthContext';
import { adminClient, getAdminErrorMessage } from '../../../lib/admin/admin-client';
import {
  adminQaClient,
  formatQaRelativeTime,
  QA_SCOPE_LABELS,
  QA_STATUS_META,
} from '../../../lib/qa-client';
import { formatPersianNumber } from '../../../lib/admin/admin-formatters';
import type { PaginationMeta } from '../../../lib/admin/admin-types';
import {
  AdminButton,
  AdminConfirmModal,
  AdminEmptyState,
  AdminErrorState,
  AdminPageHeader,
  AdminPagination,
} from '../../../components/admin/ui/AdminPrimitives';
import { useAdminToast } from '../../../components/admin/ui/ToastProvider';
import AdminQaDrawer from './AdminQaDrawer';

const QUEUE_TABS: Array<{ key: QaAdminQueue; label: string }> = [
  { key: 'needs_reply', label: 'نیازمند پاسخ' },
  { key: 'enrolled_priority', label: 'اولویت دانشجویان' },
  { key: 'all', label: 'همه سوالات' },
  { key: 'unsolved', label: 'باز / حل‌نشده' },
  { key: 'pinned', label: 'پین‌شده' },
  { key: 'hidden', label: 'مخفی‌شده' },
];

interface CourseFilterOption {
  id: string;
  title: string;
}

function AdminQaInboxContent() {
  const { hasPermission } = useAdminAuth();
  const toast = useAdminToast();

  const canRead = hasPermission('qa:read');
  const canManage = hasPermission('qa:manage');

  const [stats, setStats] = useState<AdminQaStatsDto | null>(null);
  const [items, setItems] = useState<QaQuestionListItemDto[]>([]);
  const [courses, setCourses] = useState<CourseFilterOption[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    totalItems: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  const [queue, setQueue] = useState<QaAdminQueue>('needs_reply');
  const [scopeFilter, setScopeFilter] = useState<string>('');
  const [visibilityFilter, setVisibilityFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [courseFilter, setCourseFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Slide-over drawer
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);

  // Delete confirm modal
  const [deleteTarget, setDeleteTarget] = useState<QaQuestionListItemDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!canRead) return;
    let active = true;
    adminClient
      .listCourses({ limit: 100 })
      .then((res) => {
        if (!active) return;
        const list = (res.items || []).map((c) => ({ id: c.id, title: c.title }));
        setCourses(list);
      })
      .catch(() => {
        // Non-critical course dropdown filter
      });
    return () => {
      active = false;
    };
  }, [canRead]);

  const loadData = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      const [statsRes, listRes] = await Promise.all([
        adminQaClient.getStats(),
        adminQaClient.listQuestions({
          queue,
          scope: (scopeFilter || undefined) as QaScope | undefined,
          visibility: (visibilityFilter || undefined) as QaVisibility | undefined,
          status: (statusFilter || undefined) as QaStatus | undefined,
          courseId: courseFilter || undefined,
          search: debouncedQuery || undefined,
          page,
          limit: 20,
        }),
      ]);

      setStats(statsRes);
      setItems(listRes.items || []);
      const pg = listRes.pagination;
      setPagination({
        page: pg.page,
        limit: pg.limit,
        totalItems: pg.total,
        totalPages: Math.max(1, pg.totalPages || 1),
        hasNextPage: pg.hasMore,
        hasPreviousPage: pg.page > 1,
      });
    } catch (err) {
      setError(getAdminErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [canRead, queue, scopeFilter, visibilityFilter, statusFilter, courseFilter, debouncedQuery, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const notifySidebarBadge = () => {
    window.dispatchEvent(new Event('techa:admin-qa-stats-updated'));
  };

  const handleSelectQueue = (nextQueue: QaAdminQueue) => {
    setQueue(nextQueue);
    setPage(1);
  };

  const handleQuickModerate = async (
    item: QaQuestionListItemDto,
    payload: { isPinned?: boolean; isHidden?: boolean; status?: QaStatus; needsInstructorReply?: boolean },
    successMsg: string
  ) => {
    if (!canManage) return;
    setActionBusyId(item.id);
    try {
      await adminQaClient.moderateQuestion(item.id, payload);
      toast.success(successMsg);
      await loadData();
      notifySidebarBadge();
    } catch (err) {
      toast.error('خطا در به‌روزرسانی سوال', getAdminErrorMessage(err));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!canManage || !deleteTarget) return;
    setDeleting(true);
    try {
      await adminQaClient.deleteQuestion(deleteTarget.id);
      toast.success('سوال با موفقیت حذف شد.');
      setDeleteTarget(null);
      await loadData();
      notifySidebarBadge();
    } catch (err) {
      toast.error('خطا در حذف سوال', getAdminErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  if (!canRead) {
    return (
      <AdminErrorState
        title="عدم دسترسی"
        message="شما مجوز مشاهده صندوق پشتیبانی و پرسش و پاسخ را ندارید."
      />
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="صندوق پشتیبانی و پرسش و پاسخ"
        description="سوالات دانشجویان دوره‌ها، سوالات پیش از خرید و پرسش‌های عمومی را با اولویت‌بندی هوشمند مدیریت، پاسخ‌گویی رسمی و پین کنید."
        breadcrumbs={[{ label: 'داشبورد', href: '/admin' }, { label: 'پرسش و پاسخ و پشتیبانی' }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/qa"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              <span>مرکز عمومی Q&amp;A</span>
            </Link>
            <AdminButton
              variant="outline"
              onClick={loadData}
              isLoading={loading}
              icon={<RefreshCw className="w-4 h-4" />}
            >
              بروزرسانی
            </AdminButton>
          </div>
        }
      />

      {/* Interactive KPI Queue Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <button
          type="button"
          onClick={() => handleSelectQueue('needs_reply')}
          className={`text-right bg-white border rounded-xl p-4 transition-all ${
            queue === 'needs_reply'
              ? 'border-amber-500 ring-1 ring-amber-500 shadow-2xs'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-bold text-amber-800">نیازمند پاسخ</span>
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <div className="text-2xl font-black text-amber-700 mt-2 tabular-nums">
            {formatPersianNumber(stats?.needsInstructorReplyCount ?? 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            بی‌پاسخ: {formatPersianNumber(stats?.unansweredCount ?? 0)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleSelectQueue('enrolled_priority')}
          className={`text-right bg-white border rounded-xl p-4 transition-all ${
            queue === 'enrolled_priority'
              ? 'border-[#042A1B] ring-1 ring-[#042A1B] shadow-2xs'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-bold text-emerald-900">اولویت دانشجویان</span>
            <GraduationCap className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <div className="text-2xl font-black text-[#042A1B] mt-2 tabular-nums">
            {formatPersianNumber(stats?.enrolledPriorityCount ?? 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">خریدار دوره</div>
        </button>

        <button
          type="button"
          onClick={() => handleSelectQueue('all')}
          className={`text-right bg-white border rounded-xl p-4 transition-all ${
            queue === 'all'
              ? 'border-[#042A1B] ring-1 ring-[#042A1B] shadow-2xs'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-bold text-slate-600">کل سوالات</span>
            <Inbox className="w-4 h-4 text-slate-400 shrink-0" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2 tabular-nums">
            {formatPersianNumber(stats?.totalQuestions ?? 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            امروز: {formatPersianNumber(stats?.todayQuestionsCount ?? 0)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleSelectQueue('unsolved')}
          className={`text-right bg-white border rounded-xl p-4 transition-all ${
            queue === 'unsolved'
              ? 'border-sky-600 ring-1 ring-sky-600 shadow-2xs'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-bold text-sky-800">باز / حل‌نشده</span>
            <MessagesSquare className="w-4 h-4 text-sky-600 shrink-0" />
          </div>
          <div className="text-2xl font-black text-sky-700 mt-2 tabular-nums">
            {formatPersianNumber(stats?.openQuestions ?? 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            حل‌شده: {formatPersianNumber(stats?.solvedQuestions ?? 0)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleSelectQueue('pinned')}
          className={`text-right bg-white border rounded-xl p-4 transition-all ${
            queue === 'pinned'
              ? 'border-emerald-600 ring-1 ring-emerald-600 shadow-2xs'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-bold text-emerald-800">پین‌شده</span>
            <Pin className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div className="text-2xl font-black text-emerald-700 mt-2 tabular-nums">
            {formatPersianNumber(stats?.pinnedCount ?? 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            پاسخ‌ها: {formatPersianNumber(stats?.totalAnswers ?? 0)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleSelectQueue('hidden')}
          className={`text-right bg-white border rounded-xl p-4 transition-all ${
            queue === 'hidden'
              ? 'border-rose-600 ring-1 ring-rose-600 shadow-2xs'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-bold text-rose-800">مخفی‌شده</span>
            <EyeOff className="w-4 h-4 text-rose-600 shrink-0" />
          </div>
          <div className="text-2xl font-black text-rose-700 mt-2 tabular-nums">
            {formatPersianNumber(stats?.hiddenCount ?? 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            بسته: {formatPersianNumber(stats?.closedQuestions ?? 0)}
          </div>
        </button>
      </div>

      {/* Queue Tabs + Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {QUEUE_TABS.map((tab) => {
            const active = queue === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSelectQueue(tab.key)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#042A1B] text-[#7AE36A]'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="relative lg:col-span-4">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو در عنوان، متن، برچسب یا اسلاگ..."
              className="w-full pr-9 pl-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <select
            value={scopeFilter}
            onChange={(e) => {
              setScopeFilter(e.target.value);
              setPage(1);
            }}
            className="lg:col-span-2 px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="">همه حوزه‌ها</option>
            <option value="lesson">مرتبط با درس</option>
            <option value="course">پیش از خرید دوره</option>
            <option value="general">عمومی</option>
          </select>

          <select
            value={visibilityFilter}
            onChange={(e) => {
              setVisibilityFilter(e.target.value);
              setPage(1);
            }}
            className="lg:col-span-2 px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="">همه سطوح دسترسی</option>
            <option value="public">عمومی</option>
            <option value="enrolled_only">ویژه دانشجویان دوره</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="lg:col-span-2 px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="">همه وضعیت‌ها</option>
            <option value="open">باز</option>
            <option value="solved">حل‌شده</option>
            <option value="closed">بسته‌شده</option>
          </select>

          <select
            value={courseFilter}
            onChange={(e) => {
              setCourseFilter(e.target.value);
              setPage(1);
            }}
            className="lg:col-span-2 px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="">همه دوره‌ها</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Priority Queue List */}
      {error ? (
        <AdminErrorState message={error} onRetry={loadData} />
      ) : loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <AdminEmptyState
          title="پرسشی در این صف یافت نشد"
          description={
            queue === 'needs_reply'
              ? 'عالی! هیچ پرسشی در انتظار پاسخ مدرس نیست.'
              : 'با فیلترهای انتخاب‌شده موردی برای نمایش وجود ندارد.'
          }
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const st = QA_STATUS_META[item.status] || QA_STATUS_META.open;
            const busy = actionBusyId === item.id;
            const priorityStripe = item.isHidden
              ? 'border-r-4 border-r-rose-500'
              : item.isEnrolledAuthor && item.needsInstructorReply
                ? 'border-r-4 border-r-[#042A1B]'
                : item.needsInstructorReply
                  ? 'border-r-4 border-r-amber-500'
                  : 'border-r-4 border-r-transparent';

            return (
              <article
                key={item.id}
                className={`bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 transition-all hover:border-slate-300 ${priorityStripe}`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  {/* Left: Info & Metadata */}
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                      <span className={`inline-flex items-center gap-1.5 ${st.textClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${st.dotClass}`} />
                        {st.label}
                      </span>

                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                        {QA_SCOPE_LABELS[item.scope]}
                      </span>

                      {item.visibility === 'enrolled_only' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800">
                          <Lock className="w-3 h-3" />
                          خصوصی (دانشجویان)
                        </span>
                      )}

                      {item.isEnrolledAuthor && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800">
                          <GraduationCap className="w-3 h-3" />
                          دانشجوی دوره
                        </span>
                      )}

                      {item.needsInstructorReply && !item.isHidden && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900">
                          <Clock className="w-3 h-3" />
                          نیازمند پاسخ
                        </span>
                      )}

                      {item.hasInstructorReply && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#042A1B] text-[#7AE36A]">
                          <ShieldCheck className="w-3 h-3" />
                          پاسخ مدرس دارد
                        </span>
                      )}

                      {item.isPinned && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 text-white">
                          <Pin className="w-3 h-3 text-[#7AE36A]" />
                          پین
                        </span>
                      )}

                      {item.isHidden && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-800">
                          <EyeOff className="w-3 h-3" />
                          مخفی
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedQuestionId(item.id)}
                      className="block text-right text-[15px] sm:text-base font-black text-slate-900 hover:text-emerald-800 transition-colors leading-snug"
                    >
                      {item.title}
                    </button>

                    <p className="text-xs sm:text-[13px] text-slate-600 line-clamp-2 leading-relaxed">
                      {item.bodyExcerpt}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[11.5px] text-slate-500">
                      <span>
                        نویسنده:{' '}
                        <strong className="text-slate-800">{item.author.displayName}</strong>
                      </span>

                      {item.course && (
                        <span className="truncate max-w-xs">
                          <strong className="text-emerald-800">{item.course.title}</strong>
                          {item.lesson ? ` / ${item.lesson.title}` : ''}
                        </span>
                      )}

                      <span className="tabular-nums">{formatQaRelativeTime(item.createdAt)}</span>

                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <ThumbsUp className="w-3.5 h-3.5 text-slate-400" />
                        {formatPersianNumber(item.upvotesCount)}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                        {formatPersianNumber(item.answersCount)}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Eye className="w-3.5 h-3.5 text-slate-400" />
                        {formatPersianNumber(item.viewsCount)}
                      </span>
                    </div>

                    {item.tags.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {item.tags.slice(0, 4).map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10.5px] font-semibold"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Right: Actions */}
                  <div className="flex flex-wrap lg:flex-col items-center lg:items-stretch gap-2 shrink-0 lg:w-40">
                    <button
                      type="button"
                      onClick={() => setSelectedQuestionId(item.id)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#042A1B] hover:bg-[#053723] text-[#7AE36A] text-xs font-extrabold transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>پاسخ و جزئیات</span>
                    </button>

                    {canManage && (
                      <div className="flex items-center justify-center lg:justify-between gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleQuickModerate(
                              item,
                              { isPinned: !item.isPinned },
                              item.isPinned ? 'پین سوال برداشته شد.' : 'سوال پین شد.'
                            )
                          }
                          title={item.isPinned ? 'برداشتن پین' : 'پین کردن'}
                          className={`flex-1 inline-flex items-center justify-center p-2 rounded-lg border transition-colors disabled:opacity-60 ${
                            item.isPinned
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                              : 'bg-white border-slate-200 text-slate-500 hover:text-emerald-700 hover:bg-slate-50'
                          }`}
                        >
                          {item.isPinned ? (
                            <PinOff className="w-3.5 h-3.5" />
                          ) : (
                            <Pin className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleQuickModerate(
                              item,
                              { isHidden: !item.isHidden },
                              item.isHidden ? 'سوال مجدداً نمایش داده شد.' : 'سوال مخفی شد.'
                            )
                          }
                          title={item.isHidden ? 'نمایش مجدد' : 'مخفی‌سازی'}
                          className={`flex-1 inline-flex items-center justify-center p-2 rounded-lg border transition-colors disabled:opacity-60 ${
                            item.isHidden
                              ? 'bg-rose-50 border-rose-300 text-rose-700'
                              : 'bg-white border-slate-200 text-slate-500 hover:text-rose-700 hover:bg-slate-50'
                          }`}
                        >
                          {item.isHidden ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleQuickModerate(
                              item,
                              {
                                status: item.status === 'solved' ? 'open' : 'solved',
                                needsInstructorReply: item.status === 'solved' ? true : false,
                              },
                              item.status === 'solved'
                                ? 'سوال مجدداً باز شد.'
                                : 'سوال به‌عنوان حل‌شده علامت‌گذاری شد.'
                            )
                          }
                          title={item.status === 'solved' ? 'باز کردن مجدد' : 'علامت حل‌شده'}
                          className={`flex-1 inline-flex items-center justify-center p-2 rounded-lg border transition-colors disabled:opacity-60 ${
                            item.status === 'solved'
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                              : 'bg-white border-slate-200 text-slate-500 hover:text-emerald-700 hover:bg-slate-50'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setDeleteTarget(item)}
                          title="حذف سوال"
                          className="flex-1 inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-rose-700 hover:bg-rose-50 hover:border-rose-200 transition-colors disabled:opacity-60"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}

          <AdminPagination pagination={pagination} onPageChange={(p) => setPage(p)} />
        </div>
      )}

      {/* Slide-over detail & official reply drawer */}
      <AdminQaDrawer
        questionId={selectedQuestionId}
        canManage={canManage}
        onClose={() => setSelectedQuestionId(null)}
        onMutated={loadData}
      />

      {/* Delete confirm modal */}
      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        variant="danger"
        isLoading={deleting}
        title="حذف سوال"
        confirmLabel="حذف کامل"
        message={
          deleteTarget
            ? `آیا از حذف سوال «${deleteTarget.title}» و تمام پاسخ‌های مرتبط با آن اطمینان دارید؟`
            : 'آیا از حذف این سوال اطمینان دارید؟'
        }
      />
    </div>
  );
}

export default function AdminQaPage() {
  return (
    <AdminGuard requiredPermission="qa:read">
      <AdminQaInboxContent />
    </AdminGuard>
  );
}
