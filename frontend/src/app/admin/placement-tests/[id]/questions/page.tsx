'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type {
  AdminPlacementQuestionDto,
  AdminPlacementTestDto,
  RoadmapNodeLevel,
} from '@techa/shared';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Compass,
  Edit3,
  EyeOff,
  FileJson,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import AdminGuard from '../../../../../components/admin/auth/AdminGuard';
import BulkImportPlacementQuestionsModal from '../../../../../components/admin/placement/BulkImportPlacementQuestionsModal';
import PlacementQuestionFormModal from '../../../../../components/admin/placement/PlacementQuestionFormModal';
import { AdminInput, AdminSelect } from '../../../../../components/admin/ui/AdminFormFields';
import {
  AdminButton,
  AdminConfirmModal,
  AdminEmptyState,
  AdminErrorState,
  AdminPageHeader,
} from '../../../../../components/admin/ui/AdminPrimitives';
import { useAdminToast } from '../../../../../components/admin/ui/ToastProvider';
import CodeSyntaxHighlighter from '../../../../../components/docs/content/CodeSyntaxHighlighter';
import { useAdminAuth } from '../../../../../context/AdminAuthContext';
import { formatPersianNumber } from '../../../../../lib/admin/admin-formatters';
import {
  PLACEMENT_LEVEL_META,
  adminPlacementClient,
} from '../../../../../lib/roadmaps-placement-client';

function AdminPlacementQuestionsContent() {
  const params = useParams<{ id: string }>();
  const testId = params?.id || '';

  const { hasPermission } = useAdminAuth();
  const toast = useAdminToast();
  const canManage = hasPermission('placement:manage');

  const [test, setTest] = useState<AdminPlacementTestDto | null>(null);
  const [availableSkills, setAvailableSkills] = useState<
    Array<{ skillKey: string; title: string; phaseTitle: string }>
  >([]);
  const [questions, setQuestions] = useState<AdminPlacementQuestionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [skillFilter, setSkillFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | RoadmapNodeLevel>('all');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<AdminPlacementQuestionDto | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminPlacementQuestionDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingMap, setTogglingMap] = useState<Record<string, boolean>>({});

  const loadQuestions = useCallback(async () => {
    if (!testId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await adminPlacementClient.listQuestions(testId);
      setTest(data.test);
      setAvailableSkills(data.availableSkills || []);
      setQuestions(data.questions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت بانک سوالات تعیین سطح');
    } finally {
      setLoading(false);
    }
  }, [testId]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  const skillTitleMap = useMemo(
    () => new Map(availableSkills.map((s) => [s.skillKey.toLowerCase(), s.title])),
    [availableSkills]
  );

  const filteredQuestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return questions.filter((item) => {
      if (skillFilter && item.skillKey.toLowerCase() !== skillFilter.toLowerCase()) return false;
      if (levelFilter !== 'all' && item.level !== levelFilter) return false;
      if (activeFilter === 'active' && !item.isActive) return false;
      if (activeFilter === 'inactive' && item.isActive) return false;
      if (!q) return true;
      return (
        item.prompt.toLowerCase().includes(q) ||
        item.skillKey.toLowerCase().includes(q) ||
        (skillTitleMap.get(item.skillKey.toLowerCase()) || '').toLowerCase().includes(q) ||
        item.options.some((o) => o.text.toLowerCase().includes(q))
      );
    });
  }, [questions, searchQuery, skillFilter, levelFilter, activeFilter, skillTitleMap]);

  const stats = useMemo(() => {
    const activeQuestions = questions.filter((q) => q.isActive);
    const activeSkillKeys = new Set(activeQuestions.map((q) => q.skillKey.toLowerCase()));
    const uncoveredSkills = availableSkills.filter(
      (s) => !activeSkillKeys.has(s.skillKey.toLowerCase())
    );
    const byLevel = {
      beginner: activeQuestions.filter((q) => q.level === 'beginner').length,
      intermediate: activeQuestions.filter((q) => q.level === 'intermediate').length,
      advanced: activeQuestions.filter((q) => q.level === 'advanced').length,
    };
    const maxOrder = questions.reduce((acc, q) => Math.max(acc, q.order || 0), 0);
    return {
      activeCount: activeQuestions.length,
      coveredSkillsCount: activeSkillKeys.size,
      uncoveredSkills,
      byLevel,
      nextOrder: maxOrder + 1,
    };
  }, [questions, availableSkills]);

  const handleToggleActive = async (question: AdminPlacementQuestionDto) => {
    if (!canManage || togglingMap[question.id]) return;
    setTogglingMap((prev) => ({ ...prev, [question.id]: true }));
    try {
      const updated = await adminPlacementClient.updateQuestion(question.id, {
        isActive: !question.isActive,
      });
      setQuestions((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
      toast.success(updated.isActive ? 'سوال فعال شد.' : 'سوال غیرفعال شد.');
    } catch (err) {
      toast.error('تغییر وضعیت سوال ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setTogglingMap((prev) => ({ ...prev, [question.id]: false }));
    }
  };

  const handleDeleteQuestion = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminPlacementClient.deleteQuestion(deleteTarget.id);
      toast.success('سوال با موفقیت حذف شد.');
      setDeleteTarget(null);
      await loadQuestions();
    } catch (err) {
      toast.error('حذف سوال ناموفق بود', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
        <span>در حال دریافت بانک سوالات تعیین سطح...</span>
      </div>
    );
  }

  if (error || !test) {
    return (
      <AdminErrorState
        message={error || 'آزمون تعیین سطح یافت نشد.'}
        onRetry={() => void loadQuestions()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={`بانک سوالات: ${test.title}`}
        description={`نقشه راه متصل: ${test.roadmapTitle || '—'} · سقف سوال در هر آزمون: ${formatPersianNumber(test.maxQuestionsPerAttempt)} سوال`}
        breadcrumbs={[
          { label: 'داشبورد', href: '/admin' },
          { label: 'آزمون‌های تعیین سطح', href: '/admin/placement-tests' },
          { label: test.title },
          { label: 'بانک سوالات' },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/admin/placement-tests/${test.id}/analytics`}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800"
            >
              <BarChart3 className="w-4 h-4 text-emerald-700" />
              <span>آنالیتیکس و تبدیل</span>
            </Link>
            <AdminButton
              variant="outline"
              size="sm"
              onClick={() => void loadQuestions()}
              icon={<RefreshCw className="w-4 h-4" />}
            >
              بروزرسانی
            </AdminButton>
            {canManage && (
              <>
                <AdminButton
                  variant="outline"
                  size="sm"
                  onClick={() => setBulkModalOpen(true)}
                  icon={<FileJson className="w-4 h-4 text-sky-700" />}
                >
                  ورود گروهی JSON
                </AdminButton>
                <AdminButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setEditingQuestion(null);
                    setQuestionModalOpen(true);
                  }}
                  icon={<Plus className="w-4 h-4" />}
                >
                  افزودن سوال
                </AdminButton>
              </>
            )}
          </div>
        }
      />

      {/* Coverage & Tier Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">کل سوالات فعال</div>
          <div className="mt-1 text-xl font-black text-slate-950">
            {formatPersianNumber(stats.activeCount)}
            <span className="text-xs font-medium text-slate-500 mr-1.5">
              از {formatPersianNumber(questions.length)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">پوشش مهارت‌های نقشه راه</div>
          <div className="mt-1 text-xl font-black text-emerald-700">
            {formatPersianNumber(stats.coveredSkillsCount)} از{' '}
            {formatPersianNumber(availableSkills.length)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 col-span-2">
          <div className="text-xs text-slate-500">توزیع سطوح سوالات فعال</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-bold">
            <span className="text-emerald-700">
              مقدماتی: {formatPersianNumber(stats.byLevel.beginner)}
            </span>
            <span className="text-sky-700">
              متوسط: {formatPersianNumber(stats.byLevel.intermediate)}
            </span>
            <span className="text-amber-700">
              پیشرفته: {formatPersianNumber(stats.byLevel.advanced)}
            </span>
          </div>
        </div>
      </div>

      {/* Warning if roadmap skills lack questions */}
      {stats.uncoveredSkills.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">مهارت‌های بدون سوال فعال در نقشه راه: </span>
            <span>{stats.uncoveredSkills.map((s) => `${s.title} (${s.skillKey})`).join('، ')}</span>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <AdminInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجو در سوالات و مهارت..."
            className="pr-9"
          />
        </div>

        <AdminSelect value={skillFilter} onChange={(e) => setSkillFilter(e.target.value)}>
          <option value="">همه مهارت‌ها</option>
          {availableSkills.map((sk) => (
            <option key={sk.skillKey} value={sk.skillKey}>
              {sk.title} ({sk.skillKey})
            </option>
          ))}
        </AdminSelect>

        <AdminSelect
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value as 'all' | RoadmapNodeLevel)}
        >
          <option value="all">همه سطوح</option>
          <option value="beginner">مقدماتی</option>
          <option value="intermediate">متوسط</option>
          <option value="advanced">پیشرفته</option>
        </AdminSelect>

        <AdminSelect
          value={activeFilter}
          onChange={(e) => setActiveFilter(e.target.value as 'all' | 'active' | 'inactive')}
        >
          <option value="all">همه وضعیت‌ها</option>
          <option value="active">فقط فعال</option>
          <option value="inactive">فقط غیرفعال</option>
        </AdminSelect>
      </div>

      {/* Question Cards */}
      {filteredQuestions.length === 0 ? (
        <AdminEmptyState
          title="سوالی با فیلترهای انتخابی یافت نشد"
          description="می‌توانید به صورت تکی سوال اضافه کنید یا با دکمه «ورود گروهی JSON» ده‌ها سوال را همزمان وارد کنید."
          icon={<ClipboardList className="w-6 h-6" />}
        />
      ) : (
        <div className="space-y-4">
          {filteredQuestions.map((q, idx) => {
            const lvl = PLACEMENT_LEVEL_META[q.level];
            const skillTitle = skillTitleMap.get(q.skillKey.toLowerCase()) || q.skillKey;

            return (
              <article
                key={q.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="h-6 px-2 rounded-md bg-slate-100 text-slate-800 font-black flex items-center tabular-nums">
                      #{formatPersianNumber(idx + 1)}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
                      <Compass className="w-3 h-3" />
                      <span>{skillTitle}</span>
                      <code className="font-mono text-[10px] opacity-75" dir="ltr">
                        ({q.skillKey})
                      </code>
                    </span>
                    <span className={`font-bold ${lvl.accentText}`}>سطح {lvl.shortLabel}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-600 tabular-nums">
                      وزن: {formatPersianNumber(q.weight)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={!canManage || togglingMap[q.id]}
                      onClick={() => void handleToggleActive(q)}
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors ${
                        q.isActive
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                          : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {q.isActive ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <EyeOff className="w-3 h-3" />
                      )}
                      <span>{q.isActive ? 'فعال' : 'غیرفعال'}</span>
                    </button>

                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingQuestion(q);
                            setQuestionModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                          title="ویرایش سوال"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(q)}
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                          title="حذف سوال"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <p className="text-sm font-semibold text-slate-900 leading-relaxed whitespace-pre-wrap">
                  {q.prompt}
                </p>

                {q.codeSnippet?.code && (
                  <div dir="ltr" className="text-left">
                    <CodeSyntaxHighlighter
                      code={q.codeSnippet.code}
                      language={q.codeSnippet.language}
                    />
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-2">
                  {q.options.map((opt) => {
                    const isCorrect = opt.id === q.correctOptionId;
                    return (
                      <div
                        key={opt.id}
                        className={`rounded-lg border px-3 py-2 text-xs flex items-center gap-2 ${
                          isCorrect
                            ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950 font-bold'
                            : 'border-slate-200 bg-slate-50/60 text-slate-700'
                        }`}
                      >
                        <span
                          className={`h-5 w-5 rounded flex items-center justify-center text-[10px] font-mono uppercase shrink-0 ${
                            isCorrect
                              ? 'bg-[#042A1B] text-[#7AE36A]'
                              : 'bg-white border border-slate-200 text-slate-500'
                          }`}
                        >
                          {opt.id}
                        </span>
                        <span className="flex-1">{opt.text}</span>
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <PlacementQuestionFormModal
        open={questionModalOpen}
        onClose={() => setQuestionModalOpen(false)}
        testId={testId}
        editingQuestion={editingQuestion}
        availableSkills={availableSkills}
        nextOrder={stats.nextOrder}
        onSaved={() => void loadQuestions()}
      />

      <BulkImportPlacementQuestionsModal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        testId={testId}
        availableSkills={availableSkills}
        onImported={() => void loadQuestions()}
      />

      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteQuestion()}
        title="حذف سوال تعیین سطح"
        message="آیا از حذف این سوال از بانک سوالات تعیین سطح مطمئن هستید؟"
        confirmLabel="حذف سوال"
        isLoading={deleting}
        variant="danger"
      />
    </div>
  );
}

export default function AdminPlacementQuestionsPage() {
  return (
    <AdminGuard requiredPermission="placement:read">
      <AdminPlacementQuestionsContent />
    </AdminGuard>
  );
}
