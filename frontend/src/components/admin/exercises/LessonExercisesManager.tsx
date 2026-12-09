'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpenCheck,
  ClipboardCheck,
  Code2,
  Edit3,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AdminCreateExerciseDtoSchema,
  AdminExerciseDto,
  AdminUpdateExerciseDtoSchema,
  EXERCISE_DIFFICULTIES,
  EXERCISE_REVIEW_MODES,
  EXERCISE_SUBMISSION_TYPES,
  ExerciseCodeBundle,
  ExerciseDifficulty,
  ExerciseHintInput,
  ExerciseReviewMode,
  ExerciseSubmissionType,
  getUtf8ByteLength,
} from '@techa/shared';
import { adminClient } from '../../../lib/admin/admin-client';
import {
  formatBytes,
  formatPersianNumber,
  resolvePreviewMediaUrl,
} from '../../../lib/admin/admin-formatters';
import { AdminMediaDto } from '../../../lib/admin/admin-types';
import {
  EXERCISE_DIFFICULTY_META,
  EXERCISE_REVIEW_MODE_META,
} from '../../../lib/exercises-client';
import { MediaPickerModal } from '../media/MediaPickerModal';
import { AdminField, AdminInput, AdminSelect, AdminTextarea } from '../ui/AdminFormFields';
import {
  AdminButton,
  AdminConfirmModal,
  AdminErrorState,
  AdminModal,
} from '../ui/AdminPrimitives';
import { useAdminToast } from '../ui/ToastProvider';

type CodeLangKey = 'html' | 'css' | 'js';
type ModalTabKey = 'basic' | 'starter' | 'guidance' | 'solution';

const SUBMISSION_TYPE_LABELS: Record<ExerciseSubmissionType, string> = {
  sandbox: 'محیط کدنویسی زنده (Sandbox)',
  link: 'ارسال لینک گیت‌هاب / دمو',
  both: 'ترکیبی (Sandbox + لینک)',
};

const CODE_TABS: { key: CodeLangKey; label: string }[] = [
  { key: 'html', label: 'index.html' },
  { key: 'css', label: 'styles.css' },
  { key: 'js', label: 'script.js' },
];

interface ExerciseFormState {
  title: string;
  summary: string;
  description: string;
  difficulty: ExerciseDifficulty;
  reviewMode: ExerciseReviewMode;
  submissionType: ExerciseSubmissionType;
  isPublished: boolean;
  isFreePreview: boolean;
  expectedOutputImage: string;
  expectedOutputNote: string;
  starterCode: ExerciseCodeBundle;
  hints: Array<{ title: string; content: string }>;
  checklist: string[];
  solutionCode: ExerciseCodeBundle;
  solutionExplanation: string;
}

function createEmptyFormState(): ExerciseFormState {
  return {
    title: '',
    summary: '',
    description: '',
    difficulty: 'easy',
    reviewMode: 'self_guided',
    submissionType: 'sandbox',
    isPublished: true,
    isFreePreview: false,
    expectedOutputImage: '',
    expectedOutputNote: '',
    starterCode: { html: '', css: '', js: '' },
    hints: [],
    checklist: [],
    solutionCode: { html: '', css: '', js: '' },
    solutionExplanation: '',
  };
}

function formStateFromExercise(ex: AdminExerciseDto): ExerciseFormState {
  return {
    title: ex.title,
    summary: ex.summary,
    description: ex.description,
    difficulty: ex.difficulty,
    reviewMode: ex.reviewMode,
    submissionType: ex.submissionType,
    isPublished: ex.isPublished,
    isFreePreview: ex.isFreePreview,
    expectedOutputImage: ex.expectedOutputImage || '',
    expectedOutputNote: ex.expectedOutputNote || '',
    starterCode: {
      html: ex.starterCode?.html || '',
      css: ex.starterCode?.css || '',
      js: ex.starterCode?.js || '',
    },
    hints: (ex.hints || []).map((h) => ({ title: h.title, content: h.content })),
    checklist: [...(ex.checklist || [])],
    solutionCode: {
      html: ex.solutionCode?.html || '',
      css: ex.solutionCode?.css || '',
      js: ex.solutionCode?.js || '',
    },
    solutionExplanation: ex.solutionExplanation || '',
  };
}

export default function LessonExercisesManager({
  lessonId,
  canManage,
  onCountChange,
}: {
  lessonId: string;
  canManage: boolean;
  onCountChange?: (count: number) => void;
}) {
  const toast = useAdminToast();

  const [exercises, setExercises] = useState<AdminExerciseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(null);
  const [modalTab, setModalTab] = useState<ModalTabKey>('basic');
  const [starterLang, setStarterLang] = useState<CodeLangKey>('html');
  const [solutionLang, setSolutionLang] = useState<CodeLangKey>('html');
  const [form, setForm] = useState<ExerciseFormState>(createEmptyFormState);
  const [saving, setSaving] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);

  // Delete confirm modal
  const [deleteTarget, setDeleteTarget] = useState<AdminExerciseDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadExercises = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await adminClient.listLessonExercises(lessonId);
      setExercises(list);
      onCountChange?.(list.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت لیست تمرین‌های این درس');
    } finally {
      setLoading(false);
    }
  }, [lessonId, onCountChange]);

  useEffect(() => {
    void loadExercises();
  }, [loadExercises]);

  const openCreateModal = () => {
    setEditingExerciseId(null);
    setForm(createEmptyFormState());
    setModalTab('basic');
    setStarterLang('html');
    setSolutionLang('html');
    setModalOpen(true);
  };

  const openEditModal = (ex: AdminExerciseDto) => {
    setEditingExerciseId(ex.id);
    setForm(formStateFromExercise(ex));
    setModalTab('basic');
    setStarterLang('html');
    setSolutionLang('html');
    setModalOpen(true);
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= exercises.length || reordering) return;
    const nextOrder = [...exercises];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIdx, 0, moved);

    setExercises(nextOrder);
    setReordering(true);
    try {
      const serverOrder = await adminClient.reorderLessonExercises(lessonId, {
        orderedExerciseIds: nextOrder.map((e) => e.id),
      });
      setExercises(serverOrder);
      toast.success('ترتیب تمرین‌ها ذخیره شد');
    } catch (err) {
      toast.error('خطا در تغییر ترتیب تمرین‌ها', err instanceof Error ? err.message : undefined);
      void loadExercises();
    } finally {
      setReordering(false);
    }
  };

  const handleSaveModal = async () => {
    const cleanedHints: ExerciseHintInput[] = form.hints
      .map((h) => ({ title: h.title.trim(), content: h.content.trim() }))
      .filter((h) => h.title.length > 0 && h.content.length > 0)
      .map((h, idx) => ({ order: idx + 1, title: h.title, content: h.content }));

    const cleanedChecklist = form.checklist
      .map((item) => item.trim())
      .filter((item) => item.length > 0);

    const payload = {
      title: form.title.trim(),
      summary: form.summary.trim(),
      description: form.description.trim(),
      difficulty: form.difficulty,
      reviewMode: form.reviewMode,
      submissionType: form.submissionType,
      isPublished: form.isPublished,
      isFreePreview: form.isFreePreview,
      expectedOutputImage: form.expectedOutputImage.trim() || null,
      expectedOutputNote: form.expectedOutputNote.trim() || null,
      starterCode: form.starterCode,
      hints: cleanedHints,
      checklist: cleanedChecklist,
      solutionCode: form.solutionCode,
      solutionExplanation: form.solutionExplanation.trim() || null,
    };

    const schema = editingExerciseId ? AdminUpdateExerciseDtoSchema : AdminCreateExerciseDtoSchema;
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      toast.error('خطای اعتبارسنجی فرم تمرین', issue?.message || 'لطفاً فیلدهای الزامی را تکمیل کنید.');
      return;
    }

    setSaving(true);
    try {
      if (editingExerciseId) {
        const updated = await adminClient.updateExercise(editingExerciseId, parsed.data);
        setExercises((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
        toast.success('تمرین با موفقیت بروزرسانی شد');
      } else {
        const created = await adminClient.createExercise(lessonId, parsed.data as any);
        setExercises((prev) => {
          const next = [...prev, created];
          onCountChange?.(next.length);
          return next;
        });
        toast.success('تمرین جدید با موفقیت ایجاد شد');
      }
      setModalOpen(false);
    } catch (err) {
      toast.error('خطا در ذخیره تمرین', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminClient.deleteExercise(deleteTarget.id);
      setExercises((prev) => {
        const next = prev.filter((e) => e.id !== deleteTarget.id);
        onCountChange?.(next.length);
        return next;
      });
      setDeleteTarget(null);
      toast.success('تمرین با موفقیت حذف شد');
    } catch (err) {
      toast.error('خطا در حذف تمرین', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  const previewImgUrl = resolvePreviewMediaUrl(form.expectedOutputImage || undefined);

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
        <span>در حال بارگذاری تمرین‌های درس...</span>
      </div>
    );
  }

  if (error) {
    return <AdminErrorState message={error} onRetry={loadExercises} />;
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="font-bold text-slate-900">
            تمرین‌های عملی این درس ({formatPersianNumber(exercises.length)} مورد)
          </span>
          <span className="text-slate-300">|</span>
          <span>پشتیبانی از ۴ سطح سختی، تمرین خودآموز و بازبینی زنده کد توسط استاد</span>
        </div>

        {canManage && (
          <AdminButton
            variant="primary"
            size="sm"
            onClick={openCreateModal}
            icon={<Plus className="w-4 h-4" />}
          >
            افزودن تمرین جدید
          </AdminButton>
        )}
      </div>

      {/* Empty State or List */}
      {exercises.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-lg p-10 text-center space-y-3">
          <Code2 className="w-9 h-9 mx-auto text-slate-300" />
          <p className="text-sm font-bold text-slate-800">هنوز تمرینی برای این درس ثبت نشده است</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-6">
            می‌توانید تمرین‌های کدنویسی در ۴ سطح سختی (آسان، متوسط، سخت، چالشی) با راهنمای مرحله‌ای،
            راه‌حل استاندارد و قابلیت ارسال برای بازبینی استاد تعریف کنید.
          </p>
          {canManage && (
            <AdminButton
              variant="primary"
              size="sm"
              onClick={openCreateModal}
              icon={<Plus className="w-4 h-4" />}
            >
              ایجاد اولین تمرین درس
            </AdminButton>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {exercises.map((ex, idx) => {
            const diffMeta = EXERCISE_DIFFICULTY_META[ex.difficulty];
            const modeMeta = EXERCISE_REVIEW_MODE_META[ex.reviewMode];
            return (
              <div
                key={ex.id}
                className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-mono text-slate-400 tabular-nums ml-1">
                      #{idx + 1}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${diffMeta.badgeClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${diffMeta.dotClass}`} />
                      {diffMeta.label}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${modeMeta.className}`}
                    >
                      {modeMeta.shortLabel}
                    </span>
                    <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      {SUBMISSION_TYPE_LABELS[ex.submissionType]}
                    </span>
                    {!ex.isPublished && (
                      <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                        پیش‌نویس (مخفی)
                      </span>
                    )}
                    {ex.isFreePreview && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                        <Sparkles className="w-3 h-3" />
                        دمو رایگان
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm font-extrabold text-slate-950">{ex.title}</h3>
                  <p className="text-xs text-slate-600 line-clamp-2 leading-6">{ex.summary}</p>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                      {formatPersianNumber(ex.hints?.length || 0)} راهنما
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
                      {formatPersianNumber(ex.checklist?.length || 0)} مورد چک‌لیست
                    </span>
                    {typeof ex.submissionsCount === 'number' && (
                      <span>{formatPersianNumber(ex.submissionsCount)} ارسال دانشجو</span>
                    )}
                  </div>
                </div>

                {canManage && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0 || reordering}
                      onClick={() => void handleMove(idx, -1)}
                      title="انتقال به بالا"
                      className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === exercises.length - 1 || reordering}
                      onClick={() => void handleMove(idx, 1)}
                      title="انتقال به پایین"
                      className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <AdminButton
                      variant="outline"
                      size="sm"
                      onClick={() => openEditModal(ex)}
                      icon={<Edit3 className="w-3.5 h-3.5" />}
                    >
                      ویرایش
                    </AdminButton>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(ex)}
                      title="حذف تمرین"
                      className="p-2 rounded-lg border border-slate-200 bg-white text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Exercise Modal */}
      <AdminModal
        open={modalOpen}
        onClose={() => {
          if (!saving) setModalOpen(false);
        }}
        title={editingExerciseId ? 'ویرایش تمرین درس' : 'افزودن تمرین جدید به درس'}
        description="تنظیم مشخصات، سطح سختی چهارمرحله‌ای، کد اولیه، راهنماهای مرحله‌ای، چک‌لیست و راه‌حل استاندارد."
        maxWidthClass="max-w-4xl"
        footer={
          <div className="flex items-center justify-end gap-2">
            <AdminButton
              variant="outline"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              انصراف
            </AdminButton>
            <AdminButton
              variant="primary"
              isLoading={saving}
              onClick={() => void handleSaveModal()}
            >
              {editingExerciseId ? 'ذخیره تغییرات تمرین' : 'ایجاد تمرین'}
            </AdminButton>
          </div>
        }
      >
        <div className="space-y-5">
          {/* Sub-Tabs inside Modal */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
            {(
              [
                { key: 'basic', label: 'اطلاعات پایه و شرح' },
                { key: 'starter', label: 'کد اولیه و خروجی' },
                {
                  key: 'guidance',
                  label: `راهنماها (${formatPersianNumber(form.hints.length)}) و چک‌لیست (${formatPersianNumber(form.checklist.length)})`,
                },
                { key: 'solution', label: 'راه‌حل استاندارد' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setModalTab(tab.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                  modalTab === tab.key
                    ? 'bg-[#042A1B] text-white'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab 1: Basic Info */}
          {modalTab === 'basic' && (
            <div className="space-y-4">
              <AdminField label="عنوان تمرین" required counter={`${form.title.length}/180`}>
                <AdminInput
                  value={form.title}
                  maxLength={180}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="مثال: ساخت کارت محصول ریسپانسیو با Flexbox و Hover Animation"
                />
              </AdminField>

              <AdminField
                label="خلاصه کوتاه (نمایش روی کارت تمرین در درس)"
                required
                counter={`${form.summary.length}/400`}
              >
                <AdminTextarea
                  rows={2}
                  maxLength={400}
                  value={form.summary}
                  onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
                  placeholder="هدف تمرین در یک تا دو جمله کوتاه..."
                />
              </AdminField>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <AdminField label="سطح سختی (۴ سطحی)" required>
                  <AdminSelect
                    value={form.difficulty}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, difficulty: e.target.value as ExerciseDifficulty }))
                    }
                  >
                    {EXERCISE_DIFFICULTIES.map((diff) => (
                      <option key={diff} value={diff}>
                        {EXERCISE_DIFFICULTY_META[diff].label} ({diff})
                      </option>
                    ))}
                  </AdminSelect>
                </AdminField>

                <AdminField label="حالت ارزیابی" required>
                  <AdminSelect
                    value={form.reviewMode}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, reviewMode: e.target.value as ExerciseReviewMode }))
                    }
                  >
                    {EXERCISE_REVIEW_MODES.map((mode) => (
                      <option key={mode} value={mode}>
                        {EXERCISE_REVIEW_MODE_META[mode].label}
                      </option>
                    ))}
                  </AdminSelect>
                </AdminField>

                <AdminField label="روش ارسال پاسخ" required>
                  <AdminSelect
                    value={form.submissionType}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        submissionType: e.target.value as ExerciseSubmissionType,
                      }))
                    }
                  >
                    {EXERCISE_SUBMISSION_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {SUBMISSION_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </AdminSelect>
                </AdminField>
              </div>

              <AdminField
                label="شرح کامل صورت تمرین و نیازمندی‌ها"
                required
                counter={`${form.description.length}/15000`}
              >
                <AdminTextarea
                  rows={6}
                  maxLength={15000}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="تمام جزئیات، شرایط، ورودی/خروجی و نکات مورد انتظار را بنویسید..."
                />
              </AdminField>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isPublished}
                    onChange={(e) => setForm((f) => ({ ...f, isPublished: e.target.checked }))}
                    className="accent-emerald-700"
                  />
                  <span>منتشر شده (قابل مشاهده در صفحه درس)</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isFreePreview}
                    onChange={(e) => setForm((f) => ({ ...f, isFreePreview: e.target.checked }))}
                    className="accent-emerald-700"
                  />
                  <span>تمرین نمونه رایگان (قابل حل بدون خرید دوره)</span>
                </label>
              </div>
            </div>
          )}

          {/* Tab 2: Starter Code & Expected Output */}
          {modalTab === 'starter' && (
            <div className="space-y-5">
              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="flex-1 min-w-[200px]">
                    <AdminField label="تصویر خروجی مورد انتظار (اختیاری — لینک یا storageKey)">
                      <AdminInput
                        dir="ltr"
                        className="font-mono text-xs"
                        value={form.expectedOutputImage}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, expectedOutputImage: e.target.value }))
                        }
                        placeholder="media/lesson_image/... یا https://..."
                      />
                    </AdminField>
                  </div>
                  <AdminButton
                    variant="outline"
                    size="sm"
                    onClick={() => setMediaPickerOpen(true)}
                    icon={<ImageIcon className="w-4 h-4" />}
                  >
                    انتخاب از رسانه
                  </AdminButton>
                </div>

                {previewImgUrl && (
                  <div className="inline-block rounded-lg border border-slate-200 bg-white p-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewImgUrl}
                      alt="پیش‌نمایش خروجی مورد انتظار"
                      className="max-h-32 rounded object-contain"
                    />
                  </div>
                )}

                <AdminField label="توضیح متنی خروجی مورد انتظار (اختیاری)">
                  <AdminTextarea
                    rows={2}
                    maxLength={2000}
                    value={form.expectedOutputNote}
                    onChange={(e) => setForm((f) => ({ ...f, expectedOutputNote: e.target.value }))}
                    placeholder="مثال: در حالت موبایل کارت‌ها باید به‌صورت تک‌ستونه نمایش داده شوند..."
                  />
                </AdminField>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">کد اولیه تمرین (Starter Code)</span>
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5" dir="ltr">
                    {CODE_TABS.map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setStarterLang(tab.key)}
                        className={`rounded-md px-2.5 py-1 text-xs font-mono font-semibold transition-colors ${
                          starterLang === tab.key
                            ? 'bg-[#042A1B] text-[#7AE36A]'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <AdminField
                  label={`محتوای ${CODE_TABS.find((t) => t.key === starterLang)?.label}`}
                  counter={`${formatBytes(getUtf8ByteLength(form.starterCode[starterLang]))} / 50 KB`}
                >
                  <AdminTextarea
                    dir="ltr"
                    rows={10}
                    spellCheck={false}
                    value={form.starterCode[starterLang]}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        starterCode: { ...f.starterCode, [starterLang]: e.target.value },
                      }))
                    }
                    className="font-mono text-xs bg-slate-950 text-slate-100 border-slate-800"
                    placeholder={`// کد اولیه ${starterLang.toUpperCase()}...`}
                  />
                </AdminField>
              </div>
            </div>
          )}

          {/* Tab 3: Progressive Hints & Submission Checklist */}
          {modalTab === 'guidance' && (
            <div className="space-y-6">
              {/* Progressive Hints */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-900">
                      راهنماهای مرحله‌ای (Progressive Hints)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      دانشجو این راهنماها را به ترتیب از شماره ۱ باز می‌کند.
                    </p>
                  </div>
                  <AdminButton
                    variant="outline"
                    size="sm"
                    disabled={form.hints.length >= 15}
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        hints: [
                          ...f.hints,
                          { title: `راهنمای ${f.hints.length + 1}`, content: '' },
                        ],
                      }))
                    }
                    icon={<Plus className="w-3.5 h-3.5" />}
                  >
                    افزودن راهنما ({form.hints.length}/15)
                  </AdminButton>
                </div>

                {form.hints.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                    هنوز راهنمایی اضافه نشده است.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {form.hints.map((hint, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-amber-700 shrink-0 tabular-nums">
                            #{idx + 1}
                          </span>
                          <AdminInput
                            value={hint.title}
                            maxLength={150}
                            onChange={(e) => {
                              const next = [...form.hints];
                              next[idx] = { ...next[idx], title: e.target.value };
                              setForm((f) => ({ ...f, hints: next }));
                            }}
                            placeholder="عنوان کوتاه راهنما..."
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                hints: f.hints.filter((_, i) => i !== idx),
                              }))
                            }
                            className="p-2 rounded border border-slate-200 bg-white text-red-600 hover:bg-red-50 shrink-0"
                            title="حذف راهنما"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <AdminTextarea
                          rows={2}
                          maxLength={4000}
                          value={hint.content}
                          onChange={(e) => {
                            const next = [...form.hints];
                            next[idx] = { ...next[idx], content: e.target.value };
                            setForm((f) => ({ ...f, hints: next }));
                          }}
                          placeholder="متن راهنمایی برای این مرحله..."
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Required Checklist */}
              <div className="space-y-3 border-t border-slate-200 pt-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-900">
                      چک‌لیست کنترل کیفیت پیش از ارسال به استاد
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      در تمرین‌های با بازبینی استاد، دانشجو پیش از ارسال باید تمام این موارد را تیک بزند.
                    </p>
                  </div>
                  <AdminButton
                    variant="outline"
                    size="sm"
                    disabled={form.checklist.length >= 20}
                    onClick={() =>
                      setForm((f) => ({ ...f, checklist: [...f.checklist, ''] }))
                    }
                    icon={<Plus className="w-3.5 h-3.5" />}
                  >
                    افزودن معیار ({form.checklist.length}/20)
                  </AdminButton>
                </div>

                {form.checklist.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                    چک‌لیستی تعریف نشده است.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {form.checklist.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="text-xs font-mono text-slate-400 w-6 text-center tabular-nums">
                          {idx + 1}.
                        </span>
                        <AdminInput
                          value={item}
                          maxLength={300}
                          onChange={(e) => {
                            const next = [...form.checklist];
                            next[idx] = e.target.value;
                            setForm((f) => ({ ...f, checklist: next }));
                          }}
                          placeholder="مثال: کد در حالت موبایل بدون اسکرول افقی نمایش داده می‌شود"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              checklist: f.checklist.filter((_, i) => i !== idx),
                            }))
                          }
                          className="p-2 rounded border border-slate-200 bg-white text-red-600 hover:bg-red-50 shrink-0"
                          title="حذف مورد"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 4: Standard Solution */}
          {modalTab === 'solution' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 text-xs text-emerald-900 flex items-center gap-2">
                <BookOpenCheck className="w-4 h-4 shrink-0 text-emerald-700" />
                <span>
                  راه‌حل استاندارد در تمرین‌های بازبینی استاد تا پیش از اولین ارسال دانشجو مخفی می‌ماند.
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">کد راه‌حل استاندارد (Solution Code)</span>
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5" dir="ltr">
                    {CODE_TABS.map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setSolutionLang(tab.key)}
                        className={`rounded-md px-2.5 py-1 text-xs font-mono font-semibold transition-colors ${
                          solutionLang === tab.key
                            ? 'bg-[#042A1B] text-[#7AE36A]'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <AdminField
                  label={`راه‌حل ${CODE_TABS.find((t) => t.key === solutionLang)?.label}`}
                  counter={`${formatBytes(getUtf8ByteLength(form.solutionCode[solutionLang]))} / 50 KB`}
                >
                  <AdminTextarea
                    dir="ltr"
                    rows={10}
                    spellCheck={false}
                    value={form.solutionCode[solutionLang]}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        solutionCode: { ...f.solutionCode, [solutionLang]: e.target.value },
                      }))
                    }
                    className="font-mono text-xs bg-slate-950 text-emerald-50 border-slate-800"
                    placeholder={`// کد راه‌حل استاندارد ${solutionLang.toUpperCase()}...`}
                  />
                </AdminField>
              </div>

              <AdminField
                label="توضیح تشریحی راه‌حل استاندارد (اختیاری)"
                counter={`${form.solutionExplanation.length}/15000`}
              >
                <AdminTextarea
                  rows={4}
                  maxLength={15000}
                  value={form.solutionExplanation}
                  onChange={(e) => setForm((f) => ({ ...f, solutionExplanation: e.target.value }))}
                  placeholder="توضیح دهید چرا این پیاده‌سازی بهینه و استاندارد است..."
                />
              </AdminField>
            </div>
          )}
        </div>
      </AdminModal>

      {/* Media Picker for Expected Output Image */}
      <MediaPickerModal
        open={mediaPickerOpen}
        onClose={() => setMediaPickerOpen(false)}
        allowedMediaType="image"
        defaultCategory="lesson_image"
        title="انتخاب تصویر خروجی مورد انتظار تمرین"
        onSelect={(media: AdminMediaDto) => {
          setForm((f) => ({ ...f, expectedOutputImage: media.storageKey }));
        }}
      />

      {/* Delete Confirmation Modal */}
      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        isLoading={deleting}
        variant="danger"
        title="حذف تمرین درس"
        message={
          deleteTarget
            ? `آیا از حذف تمرین «${deleteTarget.title}» و تمام ارسال‌های مرتبط با آن اطمینان دارید؟ این عملیات قابل بازگشت نیست.`
            : ''
        }
      />
    </div>
  );
}
