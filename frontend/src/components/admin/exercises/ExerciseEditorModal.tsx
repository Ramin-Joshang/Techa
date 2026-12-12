'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpenCheck,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AdminCreateExerciseDto,
  AdminCreateExerciseDtoSchema,
  AdminCreateStandaloneExerciseDto,
  AdminCreateStandaloneExerciseDtoSchema,
  AdminExerciseDto,
  AdminUpdateExerciseDto,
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
import {
  AdminCourseDto,
  AdminCourseOutlineItem,
  AdminMediaDto,
} from '../../../lib/admin/admin-types';
import {
  EXERCISE_DIFFICULTY_META,
  EXERCISE_REVIEW_MODE_META,
} from '../../../lib/exercises-client';
import { MediaPickerModal } from '../media/MediaPickerModal';
import { AdminCodeEditor } from '../ui/AdminCodeEditor';
import { AdminRichTextEditor } from '../ui/AdminRichTextEditor';
import { AdminField, AdminInput, AdminSelect, AdminTextarea } from '../ui/AdminFormFields';
import { AdminButton, AdminModal } from '../ui/AdminPrimitives';
import { useAdminToast } from '../ui/ToastProvider';
import InteractiveSandbox from '../../docs/content/InteractiveSandbox';

type CodeLangKey = 'html' | 'css' | 'js';
type ModalTabKey = 'basic' | 'starter' | 'guidance' | 'solution';

export const EXERCISE_SUBMISSION_TYPE_LABELS: Record<ExerciseSubmissionType, string> = {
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
  courseId: string;
  chapterId: string;
  lessonId: string;
  order: number;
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

function createEmptyFormState(defaultCourseId = '', defaultLessonId = ''): ExerciseFormState {
  return {
    courseId: defaultCourseId,
    chapterId: '',
    lessonId: defaultLessonId,
    order: 0,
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
    courseId: ex.courseId,
    chapterId: '',
    lessonId: ex.lessonId,
    order: ex.order ?? 0,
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

export interface ExerciseEditorModalProps {
  open: boolean;
  onClose: () => void;
  editingExercise: AdminExerciseDto | null;
  /** When set, course & lesson selectors are hidden and exercise is scoped directly to this lesson. */
  fixedLessonId?: string;
  /** Optional pre-selected course/lesson when creating from standalone page with active filters. */
  defaultCourseId?: string;
  defaultLessonId?: string;
  /** Course list for standalone mode (loaded automatically if omitted). */
  courses?: AdminCourseDto[];
  onSaved: (saved: AdminExerciseDto, isNew: boolean) => void;
}

export function ExerciseEditorModal({
  open,
  onClose,
  editingExercise,
  fixedLessonId,
  defaultCourseId = '',
  defaultLessonId = '',
  courses: externalCourses,
  onSaved,
}: ExerciseEditorModalProps) {
  const toast = useAdminToast();
  const isStandalone = !fixedLessonId;

  const [modalTab, setModalTab] = useState<ModalTabKey>('basic');
  const [starterLang, setStarterLang] = useState<CodeLangKey>('html');
  const [solutionLang, setSolutionLang] = useState<CodeLangKey>('html');
  const [showStarterPreview, setShowStarterPreview] = useState(false);
  const [showSolutionPreview, setShowSolutionPreview] = useState(false);
  const [form, setForm] = useState<ExerciseFormState>(() =>
    createEmptyFormState(defaultCourseId, fixedLessonId || defaultLessonId)
  );
  const [saving, setSaving] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);

  // Course -> Chapter -> Lesson cascading options (standalone mode)
  const [internalCourses, setInternalCourses] = useState<AdminCourseDto[]>([]);
  const coursesList = externalCourses && externalCourses.length > 0 ? externalCourses : internalCourses;
  const [courseOutline, setCourseOutline] = useState<AdminCourseOutlineItem[]>([]);
  const [loadingOutline, setLoadingOutline] = useState(false);

  const selectedChapter = useMemo(
    () => courseOutline.find((ch) => ch.id === form.chapterId) || null,
    [courseOutline, form.chapterId]
  );
  const availableLessons = useMemo(
    () => selectedChapter?.lessons || [],
    [selectedChapter]
  );

  // Hydrate form when modal opens
  useEffect(() => {
    if (!open) return;
    setModalTab('basic');
    setStarterLang('html');
    setSolutionLang('html');
    setShowStarterPreview(false);
    setShowSolutionPreview(false);
    if (editingExercise) {
      setForm(formStateFromExercise(editingExercise));
    } else {
      setForm(createEmptyFormState(defaultCourseId, fixedLessonId || defaultLessonId));
    }
  }, [open, editingExercise, fixedLessonId, defaultCourseId, defaultLessonId]);

  // Fetch courses if standalone and not provided
  useEffect(() => {
    if (!open || !isStandalone || (externalCourses && externalCourses.length > 0)) return;
    let active = true;
    adminClient
      .listCourses({ limit: 100, sort: 'title', order: 'asc' })
      .then((res) => {
        if (active) setInternalCourses(res.items || []);
      })
      .catch(() => {
        // Non-fatal
      });
    return () => {
      active = false;
    };
  }, [open, isStandalone, externalCourses]);

  // Fetch chapters & lessons outline whenever courseId changes in standalone mode
  useEffect(() => {
    if (!open || !isStandalone) return;
    if (!form.courseId) {
      setCourseOutline([]);
      return;
    }
    let active = true;
    setLoadingOutline(true);
    adminClient
      .getCourseOutline(form.courseId)
      .then((outline) => {
        if (!active) return;
        const normalized = Array.isArray(outline) ? outline : [];
        setCourseOutline(normalized);

        // Auto-resolve chapterId when editing an exercise or when defaultLessonId is preset
        setForm((prev) => {
          if (prev.lessonId) {
            const ownerChapter = normalized.find((ch) =>
              ch.lessons.some((l) => l.id === prev.lessonId)
            );
            if (ownerChapter && ownerChapter.id !== prev.chapterId) {
              return { ...prev, chapterId: ownerChapter.id };
            }
          }
          // If current chapterId no longer belongs to this course, clear it
          if (prev.chapterId && !normalized.some((ch) => ch.id === prev.chapterId)) {
            return { ...prev, chapterId: '', lessonId: '' };
          }
          return prev;
        });
      })
      .catch(() => {
        if (active) setCourseOutline([]);
      })
      .finally(() => {
        if (active) setLoadingOutline(false);
      });
    return () => {
      active = false;
    };
  }, [open, isStandalone, form.courseId]);

  const handleMoveHint = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= form.hints.length) return;
    setForm((prev) => {
      const next = [...prev.hints];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, hints: next };
    });
  };

  const handleMoveChecklistItem = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= form.checklist.length) return;
    setForm((prev) => {
      const next = [...prev.checklist];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, checklist: next };
    });
  };

  const handleSave = async () => {
    const targetLessonId = fixedLessonId || form.lessonId;
    if (!targetLessonId) {
      setModalTab('basic');
      toast.error('جلسه انتخاب نشده است', 'لطفاً ابتدا دوره، فصل و جلسه مرتبط با این تمرین را انتخاب کنید.');
      return;
    }

    const cleanedHints: ExerciseHintInput[] = form.hints
      .map((h) => ({ title: h.title.trim(), content: h.content.trim() }))
      .filter((h) => h.title.length > 0 && h.content.length > 0)
      .map((h, idx) => ({ order: idx + 1, title: h.title, content: h.content }));

    const cleanedChecklist = form.checklist
      .map((item) => item.trim())
      .filter((item) => item.length > 0);

    const basePayload = {
      title: form.title.trim(),
      summary: form.summary.trim(),
      description: form.description.trim(),
      order: Math.max(0, Math.min(500, Math.trunc(Number(form.order) || 0))),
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

    setSaving(true);
    try {
      if (editingExercise) {
        const updatePayload: Record<string, unknown> = {
          ...basePayload,
          ...(isStandalone && targetLessonId !== editingExercise.lessonId
            ? { lessonId: targetLessonId }
            : {}),
        };
        const parsed = AdminUpdateExerciseDtoSchema.safeParse(updatePayload);
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          toast.error('خطای اعتبارسنجی فرم تمرین', issue?.message || 'لطفاً فیلدهای الزامی را تکمیل کنید.');
          setSaving(false);
          return;
        }
        const updated = await adminClient.updateExercise(
          editingExercise.id,
          parsed.data as AdminUpdateExerciseDto
        );
        toast.success('تمرین با موفقیت بروزرسانی شد');
        onSaved(updated, false);
        onClose();
      } else if (isStandalone) {
        const standalonePayload = {
          ...basePayload,
          lessonId: targetLessonId,
          ...(form.courseId ? { courseId: form.courseId } : {}),
        };
        const parsed = AdminCreateStandaloneExerciseDtoSchema.safeParse(standalonePayload);
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          toast.error('خطای اعتبارسنجی فرم تمرین', issue?.message || 'لطفاً فیلدهای الزامی را تکمیل کنید.');
          setSaving(false);
          return;
        }
        const created = await adminClient.createStandaloneExercise(
          parsed.data as AdminCreateStandaloneExerciseDto
        );
        toast.success('تمرین جدید با موفقیت ایجاد شد');
        onSaved(created, true);
        onClose();
      } else {
        const parsed = AdminCreateExerciseDtoSchema.safeParse(basePayload);
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          toast.error('خطای اعتبارسنجی فرم تمرین', issue?.message || 'لطفاً فیلدهای الزامی را تکمیل کنید.');
          setSaving(false);
          return;
        }
        const created = await adminClient.createExercise(
          targetLessonId,
          parsed.data as AdminCreateExerciseDto
        );
        toast.success('تمرین جدید با موفقیت ایجاد شد');
        onSaved(created, true);
        onClose();
      }
    } catch (err) {
      toast.error('خطا در ذخیره تمرین', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const previewImgUrl = resolvePreviewMediaUrl(form.expectedOutputImage || undefined);

  return (
    <>
      <AdminModal
        open={open}
        onClose={() => {
          if (!saving) onClose();
        }}
        title={editingExercise ? 'ویرایش تمرین' : 'طرح تمرین جدید'}
        description="تنظیم مشخصات، دسترسی رایگان یا پولی، سطح سختی چهارمرحله‌ای، کد اولیه، راهنماهای مرحله‌ای، چک‌لیست و راه‌حل استاندارد."
        maxWidthClass="max-w-4xl"
        footer={
          <div className="flex items-center justify-end gap-2">
            <AdminButton variant="outline" onClick={onClose} disabled={saving}>
              انصراف
            </AdminButton>
            <AdminButton variant="primary" isLoading={saving} onClick={() => void handleSave()}>
              {editingExercise ? 'ذخیره تغییرات تمرین' : 'ایجاد تمرین'}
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
              {isStandalone && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <AdminField label="۱. انتخاب دوره" required>
                    <AdminSelect
                      value={form.courseId}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          courseId: e.target.value,
                          chapterId: '',
                          lessonId: '',
                        }))
                      }
                    >
                      <option value="">-- انتخاب دوره --</option>
                      {coursesList.map((course) => (
                        <option key={course.id} value={course.id}>
                          {course.title}
                        </option>
                      ))}
                    </AdminSelect>
                  </AdminField>

                  <AdminField
                    label="۲. انتخاب فصل"
                    required
                    hint={
                      loadingOutline
                        ? 'در حال بارگذاری فصل‌ها...'
                        : form.courseId && courseOutline.length === 0
                          ? 'این دوره هنوز فصلی ندارد'
                          : undefined
                    }
                  >
                    <div className="relative">
                      <AdminSelect
                        value={form.chapterId}
                        disabled={!form.courseId || loadingOutline || courseOutline.length === 0}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            chapterId: e.target.value,
                            lessonId: '',
                          }))
                        }
                      >
                        <option value="">
                          {!form.courseId
                            ? 'ابتدا دوره را انتخاب کنید'
                            : loadingOutline
                              ? 'در حال بارگذاری فصل‌ها...'
                              : courseOutline.length === 0
                                ? 'فصلی ثبت نشده است'
                                : `-- انتخاب فصل (${formatPersianNumber(courseOutline.length)} فصل) --`}
                        </option>
                        {courseOutline.map((chapter, idx) => (
                          <option key={chapter.id} value={chapter.id}>
                            {formatPersianNumber(chapter.order || idx + 1)}. {chapter.title} (
                            {formatPersianNumber(chapter.lessons.length)} جلسه)
                          </option>
                        ))}
                      </AdminSelect>
                      {loadingOutline && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700 absolute left-8 top-3" />
                      )}
                    </div>
                  </AdminField>

                  <AdminField
                    label="۳. انتخاب جلسه (درس)"
                    required
                    hint={
                      form.chapterId && availableLessons.length === 0
                        ? 'در این فصل هنوز جلسه‌ای ثبت نشده است'
                        : undefined
                    }
                  >
                    <AdminSelect
                      value={form.lessonId}
                      disabled={!form.chapterId || availableLessons.length === 0}
                      onChange={(e) => setForm((f) => ({ ...f, lessonId: e.target.value }))}
                    >
                      <option value="">
                        {!form.courseId
                          ? 'ابتدا دوره و فصل را انتخاب کنید'
                          : !form.chapterId
                            ? 'ابتدا فصل را انتخاب کنید'
                            : availableLessons.length === 0
                              ? 'جلسه‌ای در این فصل وجود ندارد'
                              : `-- انتخاب جلسه (${formatPersianNumber(availableLessons.length)} جلسه) --`}
                      </option>
                      {availableLessons.map((lesson, idx) => (
                        <option key={lesson.id} value={lesson.id}>
                          {formatPersianNumber(lesson.order || idx + 1)}. {lesson.title}
                        </option>
                      ))}
                    </AdminSelect>
                  </AdminField>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-3">
                  <AdminField label="عنوان تمرین" required counter={`${form.title.length}/180`}>
                    <AdminInput
                      value={form.title}
                      maxLength={180}
                      onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                      placeholder="مثال: ساخت کارت محصول ریسپانسیو با Flexbox و Hover Animation"
                    />
                  </AdminField>
                </div>
                <AdminField label="ترتیب نمایش (Order)" hint="۰ = خودکار در انتها">
                  <AdminInput
                    type="number"
                    min={0}
                    max={500}
                    dir="ltr"
                    value={form.order}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, order: Number(e.target.value) || 0 }))
                    }
                  />
                </AdminField>
              </div>

              <AdminField
                label="خلاصه کوتاه (نمایش روی کارت تمرین در درس و دوره)"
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
                        {EXERCISE_SUBMISSION_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </AdminSelect>
                </AdminField>
              </div>

              <AdminField
                label="شرح کامل صورت تمرین و نیازمندی‌ها"
                required
                hint="از نوار ابزار برای تیترها، لیست نیازمندی‌ها، نکات مهم و نمونه‌کدها استفاده کنید."
                counter={`${form.description.length}/15000`}
              >
                <AdminRichTextEditor
                  maxLength={15000}
                  minHeightClass="min-h-[240px]"
                  value={form.description}
                  onChange={(nextHtml) => setForm((f) => ({ ...f, description: nextHtml }))}
                  placeholder="تمام جزئیات، شرایط، ورودی/خروجی و نکات مورد انتظار را بنویسید..."
                />
              </AdminField>

              {/* Access & Publication Switches */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div
                  className={`rounded-xl border p-3.5 transition-colors ${
                    form.isFreePreview
                      ? 'border-emerald-300 bg-emerald-50/70'
                      : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                        <span>تمرین رایگان (دمو)</span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-5">
                        کاربران لاگین‌شده می‌توانند بدون خرید دوره این تمرین را حل کنند.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={form.isFreePreview}
                      aria-label="تمرین رایگان (دمو)"
                      onClick={() => setForm((f) => ({ ...f, isFreePreview: !f.isFreePreview }))}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        form.isFreePreview ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          form.isFreePreview ? '-translate-x-6' : '-translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div
                  className={`rounded-xl border p-3.5 transition-colors ${
                    form.isPublished
                      ? 'border-sky-200 bg-sky-50/50'
                      : 'border-amber-200 bg-amber-50/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs font-extrabold text-slate-900">
                        {form.isPublished ? 'منتشر شده' : 'پیش‌نویس (مخفی)'}
                      </div>
                      <p className="text-[11px] text-slate-600 leading-5">
                        در صورت فعال بودن، این تمرین در صفحه درس و خلاصه دوره نمایش داده می‌شود.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={form.isPublished}
                      aria-label="وضعیت انتشار تمرین"
                      onClick={() => setForm((f) => ({ ...f, isPublished: !f.isPublished }))}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        form.isPublished ? 'bg-[#042A1B]' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          form.isPublished ? '-translate-x-6' : '-translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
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
                    onChange={(e) =>
                      setForm((f) => ({ ...f, expectedOutputNote: e.target.value }))
                    }
                    placeholder="مثال: در حالت موبایل کارت‌ها باید به‌صورت تک‌ستونه نمایش داده شوند..."
                  />
                </AdminField>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    کد اولیه تمرین (Starter Code)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowStarterPreview((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        showStarterPreview
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {showStarterPreview ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>بستن پیش‌نمایش زنده</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>پیش‌نمایش زنده خروجی</span>
                        </>
                      )}
                    </button>

                    <div
                      className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5"
                      dir="ltr"
                    >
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
                </div>

                <AdminCodeEditor
                  key={`starter-${starterLang}`}
                  value={form.starterCode[starterLang]}
                  language={starterLang === 'js' ? 'javascript' : starterLang}
                  fileName={CODE_TABS.find((t) => t.key === starterLang)?.label}
                  placeholder={`// کد اولیه ${starterLang.toUpperCase()}...`}
                  heightClass="h-[290px]"
                  statusMeta={`${formatBytes(getUtf8ByteLength(form.starterCode[starterLang]))} / 50 KB`}
                  onChange={(nextVal) =>
                    setForm((f) => ({
                      ...f,
                      starterCode: { ...f.starterCode, [starterLang]: nextVal },
                    }))
                  }
                />

                {showStarterPreview && (
                  <div className="rounded-xl overflow-hidden border border-slate-300">
                    <InteractiveSandbox
                      environment="html-css-js"
                      title={`پیش‌نمایش کد اولیه: ${form.title || 'تمرین'}`}
                      files={[
                        {
                          path: 'index.html',
                          language: 'html',
                          content: form.starterCode.html || '<div></div>',
                          entryPoint: true,
                        },
                        {
                          path: 'styles.css',
                          language: 'css',
                          content: form.starterCode.css || '',
                          entryPoint: false,
                        },
                        {
                          path: 'script.js',
                          language: 'javascript',
                          content: form.starterCode.js || '',
                          entryPoint: false,
                        },
                      ]}
                    />
                  </div>
                )}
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
                            disabled={idx === 0}
                            onClick={() => handleMoveHint(idx, -1)}
                            className="p-2 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 shrink-0"
                            title="انتقال به بالا"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === form.hints.length - 1}
                            onClick={() => handleMoveHint(idx, 1)}
                            className="p-2 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 shrink-0"
                            title="انتقال به پایین"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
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
                      در تمرین‌های با بازبینی استاد، دانشجو پیش از ارسال باید تمام این موارد را تیک
                      بزند.
                    </p>
                  </div>
                  <AdminButton
                    variant="outline"
                    size="sm"
                    disabled={form.checklist.length >= 20}
                    onClick={() => setForm((f) => ({ ...f, checklist: [...f.checklist, ''] }))}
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
                          disabled={idx === 0}
                          onClick={() => handleMoveChecklistItem(idx, -1)}
                          className="p-2 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 shrink-0"
                          title="انتقال به بالا"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === form.checklist.length - 1}
                          onClick={() => handleMoveChecklistItem(idx, 1)}
                          className="p-2 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 shrink-0"
                          title="انتقال به پایین"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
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
                  راه‌حل استاندارد در تمرین‌های بازبینی استاد تا پیش از اولین ارسال دانشجو مخفی
                  می‌ماند.
                </span>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    کد راه‌حل استاندارد (Solution Code)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSolutionPreview((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        showSolutionPreview
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {showSolutionPreview ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>بستن پیش‌نمایش زنده</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>پیش‌نمایش زنده راه‌حل</span>
                        </>
                      )}
                    </button>

                    <div
                      className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5"
                      dir="ltr"
                    >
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
                </div>

                <AdminCodeEditor
                  key={`solution-${solutionLang}`}
                  value={form.solutionCode[solutionLang]}
                  language={solutionLang === 'js' ? 'javascript' : solutionLang}
                  fileName={CODE_TABS.find((t) => t.key === solutionLang)?.label}
                  placeholder={`// کد راه‌حل استاندارد ${solutionLang.toUpperCase()}...`}
                  heightClass="h-[290px]"
                  statusMeta={`${formatBytes(getUtf8ByteLength(form.solutionCode[solutionLang]))} / 50 KB`}
                  onChange={(nextVal) =>
                    setForm((f) => ({
                      ...f,
                      solutionCode: { ...f.solutionCode, [solutionLang]: nextVal },
                    }))
                  }
                />

                {showSolutionPreview && (
                  <div className="rounded-xl overflow-hidden border border-slate-300">
                    <InteractiveSandbox
                      environment="html-css-js"
                      title={`پیش‌نمایش راه‌حل استاندارد: ${form.title || 'تمرین'}`}
                      files={[
                        {
                          path: 'index.html',
                          language: 'html',
                          content: form.solutionCode.html || '<div></div>',
                          entryPoint: true,
                        },
                        {
                          path: 'styles.css',
                          language: 'css',
                          content: form.solutionCode.css || '',
                          entryPoint: false,
                        },
                        {
                          path: 'script.js',
                          language: 'javascript',
                          content: form.solutionCode.js || '',
                          entryPoint: false,
                        },
                      ]}
                    />
                  </div>
                )}
              </div>

              <AdminField
                label="توضیح تشریحی راه‌حل استاندارد (اختیاری)"
                counter={`${form.solutionExplanation.length}/15000`}
              >
                <AdminRichTextEditor
                  maxLength={15000}
                  minHeightClass="min-h-[180px]"
                  value={form.solutionExplanation}
                  onChange={(nextHtml) =>
                    setForm((f) => ({ ...f, solutionExplanation: nextHtml }))
                  }
                  placeholder="توضیح دهید چرا این پیاده‌سازی بهینه و استاندارد است..."
                />
              </AdminField>
            </div>
          )}
        </div>
      </AdminModal>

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
    </>
  );
}
