'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { AdminExamDto, AdminExamQuestionDto, ExamQuestionType } from '@techa/shared';
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardList,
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
import BulkImportQuestionsModal from '../../../../../components/admin/exams/BulkImportQuestionsModal';
import QuestionFormModal from '../../../../../components/admin/exams/QuestionFormModal';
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
  adminExamsClient,
  EXAM_QUESTION_DIFFICULTY_META,
  EXAM_QUESTION_TYPE_LABELS,
  EXAM_TYPE_META,
} from '../../../../../lib/exams-client';

function AdminExamQuestionsContent() {
  const params = useParams<{ examId: string }>();
  const examId = params?.examId || '';

  const { hasPermission } = useAdminAuth();
  const toast = useAdminToast();
  const canManage = hasPermission('exams:manage');

  const [exam, setExam] = useState<AdminExamDto | null>(null);
  const [questions, setQuestions] = useState<AdminExamQuestionDto[]>([]);
  const [courseLessons, setCourseLessons] = useState<
    Array<{ id: string; title: string; slug: string; chapterId: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ExamQuestionType>('all');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<AdminExamQuestionDto | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminExamQuestionDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingMap, setTogglingMap] = useState<Record<string, boolean>>({});

  const loadQuestions = useCallback(async () => {
    if (!examId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await adminExamsClient.listQuestions(examId);
      setExam(data.exam);
      setQuestions(data.questions || []);
      setCourseLessons(data.courseLessons || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت بانک سوالات آزمون');
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  const filteredQuestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return questions.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (activeFilter === 'active' && !item.isActive) return false;
      if (activeFilter === 'inactive' && item.isActive) return false;
      if (!q) return true;
      return (
        item.prompt.toLowerCase().includes(q) ||
        (item.lessonTitle || '').toLowerCase().includes(q) ||
        item.options.some((o) => o.text.toLowerCase().includes(q))
      );
    });
  }, [questions, searchQuery, typeFilter, activeFilter]);

  const stats = useMemo(() => {
    const activeCount = questions.filter((q) => q.isActive).length;
    const totalPoints = questions.reduce((acc, q) => acc + (q.isActive ? q.points : 0), 0);
    const linkedCount = questions.filter((q) => Boolean(q.lessonId)).length;
    const maxOrder = questions.reduce((acc, q) => Math.max(acc, q.order || 0), 0);
    return { activeCount, totalPoints, linkedCount, nextOrder: maxOrder + 1 };
  }, [questions]);

  const handleToggleActive = async (question: AdminExamQuestionDto) => {
    if (!canManage || togglingMap[question.id]) return;
    setTogglingMap((prev) => ({ ...prev, [question.id]: true }));
    try {
      const updated = await adminExamsClient.updateQuestion(question.id, {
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
      await adminExamsClient.deleteQuestion(deleteTarget.id);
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
        <span>در حال دریافت بانک سوالات...</span>
      </div>
    );
  }

  if (error || !exam) {
    return (
      <AdminErrorState
        message={error || 'آزمون موردنظر پیدا نشد.'}
        onRetry={() => void loadQuestions()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={`بانک سوالات: ${exam.title}`}
        description={`${EXAM_TYPE_META[exam.examType].label} — دوره ${exam.courseTitle || ''}${
          exam.chapterTitle ? ` · فصل ${exam.chapterTitle}` : ''
        }`}
        breadcrumbs={[
          { label: 'داشبورد', href: '/admin' },
          { label: 'آزمون‌ها', href: '/admin/exams' },
          { label: exam.title },
          { label: 'بانک سوالات' },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/admin/exams/${exam.id}/analytics`}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800"
            >
              <BarChart3 className="w-4 h-4 text-sky-700" />
              <span>تحلیل و شرکت‌کنندگان</span>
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
                  icon={<FileJson className="w-4 h-4 text-emerald-700" />}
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

      {/* Bank KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-xs font-medium text-slate-500">کل سوالات بانک</span>
          <p className="mt-1 text-xl font-black text-slate-900">
            {formatPersianNumber(questions.length)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-xs font-medium text-slate-500">سوالات فعال</span>
          <p className="mt-1 text-xl font-black text-emerald-700">
            {formatPersianNumber(stats.activeCount)}
            {exam.drawCount ? (
              <span className="text-xs font-semibold text-slate-400 mr-1.5">
                (قرعه‌کشی {formatPersianNumber(exam.drawCount)} سوال)
              </span>
            ) : null}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-xs font-medium text-slate-500">مجموع امتیاز سوالات فعال</span>
          <p className="mt-1 text-xl font-black text-sky-700">
            {formatPersianNumber(stats.totalPoints)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <span className="text-xs font-medium text-slate-500">متصل به درس (تحلیل مبحث)</span>
          <p className="mt-1 text-xl font-black text-slate-900">
            {formatPersianNumber(stats.linkedCount)} از {formatPersianNumber(questions.length)}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <AdminInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجو در متن سوال، گزینه‌ها یا نام درس..."
            className="pr-9"
          />
        </div>
        <AdminSelect
          aria-label="فیلتر نوع سوال"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | ExamQuestionType)}
        >
          <option value="all">همه انواع سوال</option>
          <option value="single_choice">تک‌گزینه‌ای</option>
          <option value="multiple_choice">چندگزینه‌ای</option>
          <option value="true_false">صحیح / غلط</option>
        </AdminSelect>
        <AdminSelect
          aria-label="فیلتر وضعیت فعال"
          value={activeFilter}
          onChange={(e) => setActiveFilter(e.target.value as 'all' | 'active' | 'inactive')}
        >
          <option value="all">همه وضعیت‌ها</option>
          <option value="active">فقط فعال</option>
          <option value="inactive">فقط غیرفعال</option>
        </AdminSelect>
      </div>

      {/* Questions List */}
      {filteredQuestions.length === 0 ? (
        <AdminEmptyState
          icon={<ClipboardList className="w-6 h-6" />}
          title={questions.length === 0 ? 'بانک سوالات این آزمون خالی است' : 'سوالی با این فیلتر یافت نشد'}
          description={
            questions.length === 0
              ? 'به‌صورت دستی سوال اضافه کنید یا با ابزار ورود گروهی JSON ده‌ها سوال را یکجا وارد کنید.'
              : 'عبارت جستجو یا فیلترها را تغییر دهید.'
          }
          action={
            canManage && questions.length === 0 ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <AdminButton
                  variant="primary"
                  onClick={() => {
                    setEditingQuestion(null);
                    setQuestionModalOpen(true);
                  }}
                  icon={<Plus className="w-4 h-4" />}
                >
                  افزودن اولین سوال
                </AdminButton>
                <AdminButton
                  variant="outline"
                  onClick={() => setBulkModalOpen(true)}
                  icon={<FileJson className="w-4 h-4" />}
                >
                  ورود گروهی JSON
                </AdminButton>
              </div>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredQuestions.map((question, idx) => {
            const correctSet = new Set(question.correctOptionIds || []);
            const diffMeta = question.difficulty
              ? EXAM_QUESTION_DIFFICULTY_META[question.difficulty]
              : null;
            const isToggling = Boolean(togglingMap[question.id]);

            return (
              <article
                key={question.id}
                className={`rounded-xl border bg-white overflow-hidden transition-colors ${
                  question.isActive ? 'border-slate-200' : 'border-amber-200 bg-amber-50/20 opacity-85'
                }`}
              >
                {/* Header */}
                <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center rounded-md bg-[#042A1B] px-2 py-0.5 font-extrabold text-[#7AE36A] tabular-nums">
                      #{formatPersianNumber(question.order || idx + 1)}
                    </span>
                    <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-semibold text-slate-700">
                      {EXAM_QUESTION_TYPE_LABELS[question.type]}
                    </span>
                    <span className="font-bold text-slate-600 tabular-nums">
                      {formatPersianNumber(question.points)} امتیاز
                    </span>
                    {diffMeta && (
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${diffMeta.badgeClass}`}
                      >
                        {diffMeta.label}
                      </span>
                    )}
                    {question.lessonTitle && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                        <BookOpen className="w-3 h-3" />
                        <span className="truncate max-w-[200px]">{question.lessonTitle}</span>
                      </span>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(question)}
                        disabled={isToggling}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          question.isActive
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        }`}
                      >
                        {isToggling ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : question.isActive ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                        <span>{question.isActive ? 'فعال' : 'غیرفعال'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingQuestion(question);
                          setQuestionModalOpen(true);
                        }}
                        aria-label="ویرایش سوال"
                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(question)}
                        aria-label="حذف سوال"
                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-rose-600 hover:bg-rose-50 hover:border-rose-200"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Body */}
                <div className="p-4 space-y-3">
                  <p className="text-sm font-bold text-slate-900 leading-7 whitespace-pre-line">
                    {question.prompt}
                  </p>

                  {question.codeSnippet && question.codeSnippet.code && (
                    <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#0d131a]">
                      <CodeSyntaxHighlighter
                        code={question.codeSnippet.code}
                        language={question.codeSnippet.language}
                        maxHeightClass="max-h-[240px] overflow-auto techa-dark-scrollbar"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {question.options.map((opt) => {
                      const isCorrect = correctSet.has(opt.id);
                      return (
                        <div
                          key={opt.id}
                          className={`rounded-lg border px-3 py-2 text-xs flex items-start gap-2 ${
                            isCorrect
                              ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950 font-bold'
                              : 'border-slate-200 bg-slate-50/50 text-slate-700'
                          }`}
                        >
                          <span className="font-mono uppercase text-[11px] text-slate-400 shrink-0 mt-0.5">
                            {opt.id}.
                          </span>
                          <span className="flex-1 leading-relaxed">{opt.text}</span>
                          {isCorrect && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {question.explanation && (
                    <div className="rounded-lg border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 leading-relaxed">
                      <strong className="text-slate-800">پاسخ تشریحی: </strong>
                      {question.explanation}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Question Form Modal */}
      <QuestionFormModal
        open={questionModalOpen}
        onClose={() => setQuestionModalOpen(false)}
        examId={examId}
        editingQuestion={editingQuestion}
        nextOrder={stats.nextOrder}
        courseLessons={courseLessons}
        onSaved={() => void loadQuestions()}
      />

      {/* Bulk JSON Import Modal */}
      <BulkImportQuestionsModal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        examId={examId}
        courseLessons={courseLessons}
        onImported={() => void loadQuestions()}
      />

      {/* Delete Question Confirm Modal */}
      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={() => void handleDeleteQuestion()}
        title="حذف سوال"
        message="آیا از حذف این سوال از بانک سوالات مطمئن هستید؟ کارنامه‌های قبلی ثبت‌شده تحت تاثیر قرار نمی‌گیرند."
        confirmLabel="حذف سوال"
        variant="danger"
        isLoading={deleting}
      />
    </div>
  );
}

export default function AdminExamQuestionsPage() {
  return (
    <AdminGuard requiredPermission="exams:read">
      <AdminExamQuestionsContent />
    </AdminGuard>
  );
}
