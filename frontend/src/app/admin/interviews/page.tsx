'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  GraduationCap,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  INTERVIEW_ACCESS_POLICIES,
  INTERVIEW_CATEGORIES,
  INTERVIEW_PHASES,
  INTERVIEW_SENIORITIES,
  type AdminInterviewAnalyticsDto,
  type AdminInterviewQuestionDto,
  type InterviewAccessPolicy,
  type InterviewCategory,
  type InterviewPhase,
  type InterviewSeniority,
} from '@techa/shared';
import AdminGuard from '../../../components/admin/auth/AdminGuard';
import { useAdminAuth } from '../../../context/AdminAuthContext';
import { adminClient, getAdminErrorMessage } from '../../../lib/admin/admin-client';
import type { PaginationMeta } from '../../../lib/admin/admin-types';
import {
  INTERVIEW_ACCESS_META,
  INTERVIEW_CATEGORY_LABELS,
  INTERVIEW_PHASE_META,
  INTERVIEW_SENIORITY_LIGHT_META,
  INTERVIEW_TYPE_LABELS,
  adminInterviewClient,
  formatFaNumber,
} from '../../../lib/interview-client';
import {
  AdminButton,
  AdminConfirmModal,
  AdminEmptyState,
  AdminErrorState,
  AdminPageHeader,
  AdminPagination,
} from '../../../components/admin/ui/AdminPrimitives';
import { useAdminToast } from '../../../components/admin/ui/ToastProvider';
import InterviewQuestionFormModal from './InterviewQuestionFormModal';
import BulkImportInterviewsModal from './BulkImportInterviewsModal';
import AdminInterviewsGraduatesTab from './AdminInterviewsGraduatesTab';

type AdminTab = 'questions' | 'analytics' | 'graduates';

interface CourseOption {
  id: string;
  title: string;
  slug: string;
}

function AdminInterviewsContent() {
  const { hasPermission } = useAdminAuth();
  const toast = useAdminToast();

  const canRead = hasPermission('interviews:read');
  const canManage = hasPermission('interviews:manage');
  const canManageAccess = hasPermission('interviews:manage_access');

  const [activeTab, setActiveTab] = useState<AdminTab>('questions');

  const [analytics, setAnalytics] = useState<AdminInterviewAnalyticsDto | null>(null);
  const [items, setItems] = useState<AdminInterviewQuestionDto[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    totalItems: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [phaseFilter, setPhaseFilter] = useState<InterviewPhase | ''>('');
  const [categoryFilter, setCategoryFilter] = useState<InterviewCategory | ''>('');
  const [seniorityFilter, setSeniorityFilter] = useState<InterviewSeniority | ''>('');
  const [accessFilter, setAccessFilter] = useState<InterviewAccessPolicy | ''>('');
  const [publishedFilter, setPublishedFilter] = useState<'' | 'true' | 'false'>('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AdminInterviewQuestionDto | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminInterviewQuestionDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!canRead) return;
    let active = true;
    adminClient
      .listCourses({ limit: 100 })
      .then((res) => {
        if (!active) return;
        setCourses((res.items || []).map((c) => ({ id: c.id, title: c.title, slug: c.slug })));
      })
      .catch(() => {
        // Non-blocking courses dropdown fetch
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
      const [analyticsRes, listRes] = await Promise.all([
        adminInterviewClient.getAnalytics(),
        adminInterviewClient.listQuestions({
          search: debouncedSearch || undefined,
          phase: phaseFilter || undefined,
          category: categoryFilter || undefined,
          seniority: seniorityFilter || undefined,
          accessPolicy: accessFilter || undefined,
          isPublished: publishedFilter === '' ? undefined : publishedFilter === 'true',
          page,
          limit: 20,
        }),
      ]);
      setAnalytics(analyticsRes);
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
  }, [canRead, debouncedSearch, phaseFilter, categoryFilter, seniorityFilter, accessFilter, publishedFilter, page]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleTogglePublished = async (item: AdminInterviewQuestionDto) => {
    if (!canManage) return;
    setBusyId(item.id);
    try {
      await adminInterviewClient.updateQuestion(item.id, { isPublished: !item.isPublished });
      toast.success(item.isPublished ? 'سوال به حالت پیش‌نویس رفت.' : 'سوال منتشر شد.');
      await loadData();
    } catch (err) {
      toast.error('خطا در تغییر وضعیت انتشار', getAdminErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleHot = async (item: AdminInterviewQuestionDto) => {
    if (!canManage) return;
    setBusyId(item.id);
    try {
      await adminInterviewClient.updateQuestion(item.id, { isHot: !item.isHot });
      toast.success(item.isHot ? 'نشان پرتکرار برداشته شد.' : 'سوال به‌عنوان پرتکرار علامت‌گذاری شد.');
      await loadData();
    } catch (err) {
      toast.error('خطا در تغییر نشان پرتکرار', getAdminErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!canManage || !deleteTarget) return;
    setDeleting(true);
    try {
      await adminInterviewClient.deleteQuestion(deleteTarget.id);
      toast.success('سوال مصاحبه حذف شد.');
      setDeleteTarget(null);
      await loadData();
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
        message="شما مجوز مشاهده مدیریت بانک سوالات مصاحبه را ندارید."
      />
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="بانک سوالات مصاحبه و آمادگی بازار کار"
        description="مدیریت ۴ فاز مصاحبه فنی، ورود گروهی JSON، تحلیل گلوگاه‌های یادگیری و اعطای دسترسی فارغ‌التحصیلان کارآموزی."
        breadcrumbs={[{ label: 'داشبورد', href: '/admin' }, { label: 'بانک سوالات مصاحبه' }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/interview-bank"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              <span>مشاهده بخش عمومی</span>
            </Link>
            {canManage && (
              <>
                <AdminButton
                  variant="outline"
                  onClick={() => setBulkOpen(true)}
                  icon={<Upload className="w-4 h-4" />}
                >
                  ورود گروهی JSON
                </AdminButton>
                <AdminButton
                  variant="primary"
                  onClick={() => {
                    setEditingItem(null);
                    setFormOpen(true);
                  }}
                  icon={<Plus className="w-4 h-4" />}
                >
                  سوال جدید
                </AdminButton>
              </>
            )}
          </div>
        }
      />

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-bold text-slate-500">کل سوالات</div>
          <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
            {formatFaNumber(analytics?.totalQuestions ?? 0)}
          </div>
          <div className="text-[11px] text-emerald-700 mt-1 tabular-nums">
            منتشر: {formatFaNumber(analytics?.publishedQuestions ?? 0)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-bold text-slate-500">پرتکرار (Hot)</div>
          <div className="text-2xl font-black text-orange-600 mt-1.5 tabular-nums">
            {formatFaNumber(analytics?.hotQuestionsCount ?? 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            پیش‌نویس: {formatFaNumber(analytics?.draftQuestions ?? 0)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-bold text-slate-500">مجموع بازدید</div>
          <div className="text-2xl font-black text-slate-900 mt-1.5 tabular-nums">
            {formatFaNumber(analytics?.totalViews ?? 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            تسلط: {formatFaNumber(analytics?.totalMasteredSignals ?? 0)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-bold text-amber-800">سیگنال نیاز به مرور</div>
          <div className="text-2xl font-black text-amber-600 mt-1.5 tabular-nums">
            {formatFaNumber(analytics?.totalNeedsReviewSignals ?? 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">گلوگاه‌های کاربران</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-bold text-slate-500">جلسات شبیه‌ساز</div>
          <div className="text-2xl font-black text-[#042A1B] mt-1.5 tabular-nums">
            {formatFaNumber(analytics?.completedMockSessions ?? 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            میانگین: {formatFaNumber(analytics?.avgMockScorePercent ?? 0)}٪
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-bold text-fuchsia-800">فارغ‌التحصیلان تاییدشده</div>
          <div className="text-2xl font-black text-fuchsia-700 mt-1.5 tabular-nums">
            {formatFaNumber(analytics?.approvedGraduatesCount ?? 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">دسترسی ویژه</div>
        </div>
      </div>

      {/* Main Section Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('questions')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-colors ${
            activeTab === 'questions'
              ? 'bg-[#042A1B] text-[#7AE36A]'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          <Briefcase className="w-4 h-4" />
          <span>سوالات مصاحبه</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('analytics')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-colors ${
            activeTab === 'analytics'
              ? 'bg-[#042A1B] text-[#7AE36A]'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>آمار و گلوگاه‌ها</span>
        </button>
        {canManageAccess && (
          <button
            type="button"
            onClick={() => setActiveTab('graduates')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-colors ${
              activeTab === 'graduates'
                ? 'bg-[#042A1B] text-[#7AE36A]'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            <span>فارغ‌التحصیلان و دسترسی‌ها</span>
          </button>
        )}
      </div>

      {/* TAB 1: QUESTIONS MANAGER */}
      {activeTab === 'questions' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-2.5">
            <div className="relative lg:col-span-3">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="جستجو در عنوان یا اسلاگ..."
                className="w-full pr-9 pl-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <select
              value={phaseFilter}
              onChange={(e) => {
                setPhaseFilter(e.target.value as InterviewPhase | '');
                setPage(1);
              }}
              className="lg:col-span-2 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            >
              <option value="">همه فازها</option>
              {INTERVIEW_PHASES.map((p) => (
                <option key={p} value={p}>
                  {INTERVIEW_PHASE_META[p].shortTitle}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value as InterviewCategory | '');
                setPage(1);
              }}
              className="lg:col-span-2 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            >
              <option value="">همه فناوری‌ها</option>
              {INTERVIEW_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {INTERVIEW_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>

            <select
              value={seniorityFilter}
              onChange={(e) => {
                setSeniorityFilter(e.target.value as InterviewSeniority | '');
                setPage(1);
              }}
              className="lg:col-span-1 px-2 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            >
              <option value="">سطح</option>
              {INTERVIEW_SENIORITIES.map((s) => (
                <option key={s} value={s}>
                  {INTERVIEW_SENIORITY_LIGHT_META[s].label}
                </option>
              ))}
            </select>

            <select
              value={accessFilter}
              onChange={(e) => {
                setAccessFilter(e.target.value as InterviewAccessPolicy | '');
                setPage(1);
              }}
              className="lg:col-span-2 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            >
              <option value="">همه دسترسی‌ها</option>
              {INTERVIEW_ACCESS_POLICIES.map((ap) => (
                <option key={ap} value={ap}>
                  {INTERVIEW_ACCESS_META[ap].shortLabel}
                </option>
              ))}
            </select>

            <select
              value={publishedFilter}
              onChange={(e) => {
                setPublishedFilter(e.target.value as '' | 'true' | 'false');
                setPage(1);
              }}
              className="lg:col-span-1 px-2 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            >
              <option value="">وضعیت</option>
              <option value="true">منتشر</option>
              <option value="false">پیش‌نویس</option>
            </select>

            <AdminButton
              variant="outline"
              className="lg:col-span-1 justify-center"
              onClick={() => void loadData()}
              isLoading={loading}
            >
              <RefreshCw className="w-4 h-4" />
            </AdminButton>
          </div>

          {error ? (
            <AdminErrorState message={error} onRetry={loadData} />
          ) : loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-20 bg-white border border-slate-200 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <AdminEmptyState
              title="سوالی در بانک مصاحبه یافت نشد"
              description="می‌توانید سوال جدید بسازید یا یک مجموعه JSON را به صورت گروهی وارد کنید."
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                    <tr>
                      <th className="px-4 py-3">سوال</th>
                      <th className="px-3 py-3">فاز / فناوری</th>
                      <th className="px-3 py-3">سطح / قالب</th>
                      <th className="px-3 py-3">دسترسی</th>
                      <th className="px-3 py-3">آمار</th>
                      <th className="px-3 py-3">وضعیت</th>
                      <th className="px-4 py-3 text-left">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item) => {
                      const busy = busyId === item.id;
                      const sen = INTERVIEW_SENIORITY_LIGHT_META[item.seniority];
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-4 py-3 max-w-sm">
                            <div className="font-bold text-slate-900 line-clamp-2 leading-5">
                              {item.title}
                            </div>
                            <div className="text-[10.5px] font-mono text-slate-400 mt-0.5 truncate" dir="ltr">
                              {item.slug}
                            </div>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <div className="font-bold text-slate-800">
                              فاز {INTERVIEW_PHASE_META[item.phase].step}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500" dir="ltr">
                              {INTERVIEW_CATEGORY_LABELS[item.category]}
                            </div>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded border text-[10.5px] font-bold ${sen.className}`}>
                              {sen.label}
                            </span>
                            <div className="text-[11px] text-slate-500 mt-1">
                              {INTERVIEW_TYPE_LABELS[item.questionType]}
                            </div>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-slate-700 font-semibold">
                            {INTERVIEW_ACCESS_META[item.accessPolicy].shortLabel}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap tabular-nums text-[11px] text-slate-600">
                            <div>بازدید: {formatFaNumber(item.viewsCount)}</div>
                            <div className="text-emerald-700">تسلط: {formatFaNumber(item.masteredCount)}</div>
                            <div className="text-amber-700">مرور: {formatFaNumber(item.needsReviewCount)}</div>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={!canManage || busy}
                                onClick={() => void handleTogglePublished(item)}
                                title={item.isPublished ? 'تبدیل به پیش‌نویس' : 'انتشار'}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-bold border transition-colors ${
                                  item.isPublished
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : 'bg-slate-100 border-slate-200 text-slate-500'
                                }`}
                              >
                                {item.isPublished ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                                <span>{item.isPublished ? 'منتشر' : 'پیش‌نویس'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={!canManage || busy}
                                onClick={() => void handleToggleHot(item)}
                                title="تغییر وضعیت پرتکرار"
                                className={`p-1.5 rounded-md border transition-colors ${
                                  item.isHot
                                    ? 'bg-orange-50 border-orange-300 text-orange-600'
                                    : 'bg-white border-slate-200 text-slate-400 hover:text-orange-500'
                                }`}
                              >
                                <Flame className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-left whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <Link
                                href={`/interview-bank/${item.slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50"
                                title="پیش‌نمایش عمومی"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </Link>
                              {canManage && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingItem(item);
                                      setFormOpen(true);
                                    }}
                                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-[#042A1B] hover:bg-slate-100"
                                    title="ویرایش"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(item)}
                                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-700 hover:bg-rose-50 hover:border-rose-200"
                                    title="حذف"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="px-4 py-3 border-t border-slate-100">
                <AdminPagination pagination={pagination} onPageChange={(p) => setPage(p)} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ANALYTICS & BOTTLENECKS */}
      {activeTab === 'analytics' && analytics && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-extrabold text-slate-900">توزیع سوالات در ۴ فاز مصاحبه</h2>
              <div className="space-y-3">
                {analytics.byPhase.map((row) => {
                  const pct = row.total > 0 ? Math.round((row.published / row.total) * 100) : 0;
                  return (
                    <div key={row.phase} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800">
                          {INTERVIEW_PHASE_META[row.phase].title}
                        </span>
                        <span className="text-slate-500 tabular-nums">
                          {formatFaNumber(row.published)} منتشر از {formatFaNumber(row.total)}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full bg-[#042A1B]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-extrabold text-slate-900">توزیع سوالات بر اساس فناوری</h2>
              <div className="space-y-2.5">
                {analytics.byCategory.length === 0 ? (
                  <p className="text-xs text-slate-500">داده‌ای ثبت نشده است.</p>
                ) : (
                  analytics.byCategory.map((row) => {
                    const pct = row.total > 0 ? Math.round((row.published / row.total) * 100) : 0;
                    return (
                      <div key={row.category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-bold text-slate-800" dir="ltr">
                            {INTERVIEW_CATEGORY_LABELS[row.category]}
                          </span>
                          <span className="text-slate-500 tabular-nums">
                            {formatFaNumber(row.published)} / {formatFaNumber(row.total)}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>پربازدیدترین سوالات (سئو و جذب)</span>
              </h2>
              {analytics.topViewedQuestions.length === 0 ? (
                <p className="text-xs text-slate-500">هنوز بازدیدی ثبت نشده است.</p>
              ) : (
                <div className="space-y-2">
                  {analytics.topViewedQuestions.map((q) => (
                    <div
                      key={q.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                    >
                      <Link
                        href={`/interview-bank/${q.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-slate-800 hover:text-emerald-800 truncate"
                      >
                        {q.title}
                      </Link>
                      <span className="font-black text-slate-700 tabular-nums shrink-0">
                        {formatFaNumber(q.viewsCount)} بازدید
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-amber-200 rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-amber-950 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>گلوگاه‌های یادگیری (بیشترین «نیاز به مرور»)</span>
              </h2>
              {analytics.topBottleneckQuestions.length === 0 ? (
                <p className="text-xs text-slate-500">هنوز سیگنال «نیاز به مرور» ثبت نشده است.</p>
              ) : (
                <div className="space-y-2">
                  {analytics.topBottleneckQuestions.map((q) => (
                    <div
                      key={q.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-amber-100 bg-amber-50/60 px-3.5 py-2.5 text-xs"
                    >
                      <Link
                        href={`/interview-bank/${q.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-slate-800 hover:text-amber-900 truncate"
                      >
                        {q.title}
                      </Link>
                      <span className="font-black text-amber-800 tabular-nums shrink-0">
                        {formatFaNumber(q.needsReviewCount)} مرور
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: INTERNSHIP GRADUATES & ACCESS MANAGER (admin/super_admin ONLY) */}
      {activeTab === 'graduates' && canManageAccess && <AdminInterviewsGraduatesTab />}

      {/* Modals */}
      <InterviewQuestionFormModal
        open={formOpen}
        editing={editingItem}
        courses={courses}
        onClose={() => {
          setFormOpen(false);
          setEditingItem(null);
        }}
        onSaved={loadData}
      />

      <BulkImportInterviewsModal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onImported={loadData}
      />

      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        variant="danger"
        isLoading={deleting}
        title="حذف سوال مصاحبه"
        confirmLabel="حذف کامل"
        message={
          deleteTarget
            ? `آیا از حذف سوال «${deleteTarget.title}» اطمینان دارید؟ این عملیات قابل بازگشت نیست.`
            : 'آیا از حذف این سوال اطمینان دارید؟'
        }
      />
    </div>
  );
}

export default function AdminInterviewsPage() {
  return (
    <AdminGuard requiredPermission="interviews:read">
      <AdminInterviewsContent />
    </AdminGuard>
  );
}
