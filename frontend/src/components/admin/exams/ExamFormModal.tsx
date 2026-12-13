'use client';

import React, { useEffect, useState } from 'react';
import {
  EXAM_NEGATIVE_MARKING_RATIOS,
  EXAM_REVIEW_POLICIES,
  EXAM_TYPES,
  type AdminCreateExamDto,
  type AdminExamDto,
  type AdminUpdateExamDto,
  type ExamNegativeMarkingRatio,
  type ExamReviewPolicy,
  type ExamType,
} from '@techa/shared';
import { Loader2, Save } from 'lucide-react';
import { AdminField, AdminInput, AdminSelect, AdminTextarea } from '../ui/AdminFormFields';
import { AdminButton, AdminModal } from '../ui/AdminPrimitives';
import { useAdminToast } from '../ui/ToastProvider';
import { adminClient } from '../../../lib/admin/admin-client';
import type { AdminCourseDto, AdminCourseOutlineItem } from '../../../lib/admin/admin-types';
import {
  adminExamsClient,
  EXAM_REVIEW_POLICY_META,
  EXAM_TYPE_META,
  formatNegativeMarkingLabel,
} from '../../../lib/exams-client';

interface ExamFormModalProps {
  open: boolean;
  onClose: () => void;
  editingExam: AdminExamDto | null;
  courses: AdminCourseDto[];
  defaultCourseId?: string;
  onSaved: (saved: AdminExamDto) => void;
}

export default function ExamFormModal({
  open,
  onClose,
  editingExam,
  courses,
  defaultCourseId = '',
  onSaved,
}: ExamFormModalProps) {
  const toast = useAdminToast();
  const isEditing = Boolean(editingExam);

  const [courseId, setCourseId] = useState('');
  const [examType, setExamType] = useState<ExamType>('chapter');
  const [chapterId, setChapterId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [order, setOrder] = useState('0');
  const [durationMinutes, setDurationMinutes] = useState('20');
  const [passingScorePercent, setPassingScorePercent] = useState('70');
  const [maxAttempts, setMaxAttempts] = useState('3');
  const [cooldownHours, setCooldownHours] = useState('12');
  const [drawCount, setDrawCount] = useState('');
  const [minCourseProgressPercent, setMinCourseProgressPercent] = useState('0');
  const [negativeMarkingRatio, setNegativeMarkingRatio] = useState<ExamNegativeMarkingRatio>(0);
  const [reviewPolicy, setReviewPolicy] = useState<ExamReviewPolicy>('always');
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [isPublished, setIsPublished] = useState(false);

  const [chapters, setChapters] = useState<AdminCourseOutlineItem[]>([]);
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Hydrate form when modal opens or editingExam changes
  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editingExam) {
      setCourseId(editingExam.courseId);
      setExamType(editingExam.examType);
      setChapterId(editingExam.chapterId || '');
      setTitle(editingExam.title);
      setDescription(editingExam.description || '');
      setInstructions(editingExam.instructions || '');
      setOrder(String(editingExam.order ?? 0));
      setDurationMinutes(String(editingExam.durationMinutes ?? 20));
      setPassingScorePercent(String(editingExam.passingScorePercent ?? 70));
      setMaxAttempts(String(editingExam.maxAttempts ?? 3));
      setCooldownHours(String(editingExam.cooldownHours ?? 12));
      setDrawCount(editingExam.drawCount ? String(editingExam.drawCount) : '');
      setMinCourseProgressPercent(String(editingExam.minCourseProgressPercent ?? 0));
      setNegativeMarkingRatio(editingExam.negativeMarkingRatio ?? 0);
      setReviewPolicy(editingExam.reviewPolicy ?? 'always');
      setShuffleQuestions(Boolean(editingExam.shuffleQuestions));
      setShuffleOptions(Boolean(editingExam.shuffleOptions));
      setIsPublished(Boolean(editingExam.isPublished));
    } else {
      const initialCourse = defaultCourseId || courses[0]?.id || '';
      setCourseId(initialCourse);
      setExamType('chapter');
      setChapterId('');
      setTitle('');
      setDescription('');
      setInstructions('');
      setOrder('0');
      setDurationMinutes('20');
      setPassingScorePercent('70');
      setMaxAttempts('3');
      setCooldownHours('12');
      setDrawCount('');
      setMinCourseProgressPercent('0');
      setNegativeMarkingRatio(0);
      setReviewPolicy('always');
      setShuffleQuestions(true);
      setShuffleOptions(true);
      setIsPublished(false);
    }
  }, [open, editingExam, defaultCourseId, courses]);

  // Fetch chapters whenever courseId changes
  useEffect(() => {
    if (!open || !courseId) {
      setChapters([]);
      return;
    }
    let active = true;
    setLoadingChapters(true);
    adminClient
      .getCourseOutline(courseId)
      .then((outline) => {
        if (!active) return;
        const safeOutline = Array.isArray(outline) ? outline : [];
        setChapters(safeOutline);
        setChapterId((prev) => {
          if (prev && safeOutline.some((ch) => ch.id === prev)) return prev;
          return safeOutline[0]?.id || '';
        });
      })
      .catch(() => {
        if (active) setChapters([]);
      })
      .finally(() => {
        if (active) setLoadingChapters(false);
      });

    return () => {
      active = false;
    };
  }, [open, courseId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!courseId) {
      setFormError('انتخاب دوره الزامی است.');
      return;
    }
    if (examType === 'chapter' && !chapterId) {
      setFormError('برای آزمون پایان فصل، انتخاب فصل الزامی است.');
      return;
    }
    if (title.trim().length < 2) {
      setFormError('عنوان آزمون باید حداقل ۲ کاراکتر باشد.');
      return;
    }

    const parsedDuration = Number(durationMinutes);
    const parsedPassing = Number(passingScorePercent);
    const parsedMaxAttempts = Number(maxAttempts);
    const parsedCooldown = Number(cooldownHours);
    const parsedOrder = Number(order || 0);
    const parsedMinProgress = Number(minCourseProgressPercent || 0);
    const parsedDrawCount = drawCount.trim() ? Number(drawCount.trim()) : null;

    if (!Number.isInteger(parsedDuration) || parsedDuration < 1 || parsedDuration > 300) {
      setFormError('مدت زمان آزمون باید عددی صحیح بین ۱ تا ۳۰۰ دقیقه باشد.');
      return;
    }
    if (!Number.isFinite(parsedPassing) || parsedPassing < 1 || parsedPassing > 100) {
      setFormError('حد نصاب قبولی باید بین ۱ تا ۱۰۰ درصد باشد.');
      return;
    }
    if (!Number.isInteger(parsedMaxAttempts) || parsedMaxAttempts < 0 || parsedMaxAttempts > 100) {
      setFormError('تعداد مجاز تلاش باید بین ۰ (نامحدود) تا ۱۰۰ باشد.');
      return;
    }
    if (!Number.isFinite(parsedCooldown) || parsedCooldown < 0 || parsedCooldown > 720) {
      setFormError('فاصله انتظار بین تلاش‌ها باید بین ۰ تا ۷۲۰ ساعت باشد.');
      return;
    }
    if (
      parsedDrawCount !== null &&
      (!Number.isInteger(parsedDrawCount) || parsedDrawCount < 1 || parsedDrawCount > 500)
    ) {
      setFormError('تعداد سوالات تصادفی (Draw Count) باید عددی صحیح بین ۱ تا ۵۰۰ یا خالی باشد.');
      return;
    }

    setSaving(true);
    try {
      const payload: AdminCreateExamDto = {
        courseId,
        chapterId: examType === 'chapter' ? chapterId : null,
        examType,
        title: title.trim(),
        description: description.trim(),
        instructions: instructions.trim(),
        order: Number.isInteger(parsedOrder) && parsedOrder >= 0 ? parsedOrder : 0,
        isPublished,
        durationMinutes: parsedDuration,
        passingScorePercent: parsedPassing,
        maxAttempts: parsedMaxAttempts,
        cooldownHours: parsedCooldown,
        drawCount: parsedDrawCount,
        shuffleQuestions,
        shuffleOptions,
        minCourseProgressPercent: Math.min(100, Math.max(0, parsedMinProgress)),
        negativeMarkingRatio,
        reviewPolicy,
      };

      const saved = editingExam
        ? await adminExamsClient.updateExam(editingExam.id, payload as AdminUpdateExamDto)
        : await adminExamsClient.createExam(payload);

      toast.success(
        isEditing ? 'تغییرات آزمون با موفقیت ذخیره شد.' : 'آزمون جدید با موفقیت ایجاد شد.'
      );
      onSaved(saved);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در ذخیره اطلاعات آزمون.';
      setFormError(msg);
      toast.error('ذخیره آزمون ناموفق بود', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={isEditing ? `ویرایش آزمون: ${editingExam?.title}` : 'ساخت آزمون جدید'}
      description="تنظیمات ساختاری، زمان‌بندی، نمره منفی و سیاست پاسخ‌نامه آزمون را مشخص کنید."
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <AdminButton variant="outline" onClick={onClose} disabled={saving}>
            انصراف
          </AdminButton>
          <AdminButton
            variant="primary"
            type="submit"
            form="admin-exam-form"
            isLoading={saving}
            icon={<Save className="w-4 h-4" />}
          >
            {isEditing ? 'ذخیره تغییرات' : 'ایجاد آزمون'}
          </AdminButton>
        </>
      }
    >
      <form id="admin-exam-form" onSubmit={handleSubmit} className="space-y-5">
        {formError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
            {formError}
          </div>
        )}

        {/* Course, Type & Chapter */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <AdminField label="دوره مرتبط" htmlFor="exam-course" required>
            <AdminSelect
              id="exam-course"
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              disabled={isEditing}
              required
            >
              <option value="">انتخاب دوره...</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </AdminSelect>
          </AdminField>

          <AdminField label="نوع آزمون" htmlFor="exam-type" required>
            <AdminSelect
              id="exam-type"
              value={examType}
              onChange={(e) => setExamType(e.target.value as ExamType)}
            >
              {EXAM_TYPES.map((type) => (
                <option key={type} value={type}>
                  {EXAM_TYPE_META[type].label}
                </option>
              ))}
            </AdminSelect>
          </AdminField>
        </div>

        {examType === 'chapter' && (
          <AdminField
            label="فصل مرتبط"
            htmlFor="exam-chapter"
            required
            hint="این آزمون در انتهای سرفصل انتخاب‌شده نمایش داده می‌شود."
          >
            <div className="relative">
              <AdminSelect
                id="exam-chapter"
                value={chapterId}
                onChange={(e) => setChapterId(e.target.value)}
                disabled={loadingChapters || chapters.length === 0}
                required
              >
                {loadingChapters ? (
                  <option value="">در حال دریافت فصل‌ها...</option>
                ) : chapters.length === 0 ? (
                  <option value="">این دوره هنوز فصلی ندارد</option>
                ) : (
                  chapters.map((item, idx) => (
                    <option key={item.id} value={item.id}>
                      {idx + 1}. {item.title}
                    </option>
                  ))
                )}
              </AdminSelect>
              {loadingChapters && (
                <Loader2 className="w-4 h-4 animate-spin text-slate-400 absolute left-9 top-1/2 -translate-y-1/2 pointer-events-none" />
              )}
            </div>
          </AdminField>
        )}

        {/* Title & Order */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="sm:col-span-3">
            <AdminField label="عنوان آزمون" htmlFor="exam-title" required>
              <AdminInput
                id="exam-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثلاً: آزمون جامع فصل اول — مبانی جاوااسکریپت"
                maxLength={180}
                required
              />
            </AdminField>
          </div>
          <AdminField label="ترتیب نمایش" htmlFor="exam-order">
            <AdminInput
              id="exam-order"
              type="number"
              min={0}
              max={9999}
              value={order}
              onChange={(e) => setOrder(e.target.value)}
              className="tabular-nums"
            />
          </AdminField>
        </div>

        {/* Description & Instructions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <AdminField label="توضیح کوتاه (نمایش در کارت آزمون)" htmlFor="exam-desc">
            <AdminTextarea
              id="exam-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="خلاصه مباحث پوشش‌داده‌شده در این آزمون..."
              maxLength={2000}
            />
          </AdminField>

          <AdminField label="راهنمای پیش از شروع آزمون" htmlFor="exam-instructions">
            <AdminTextarea
              id="exam-instructions"
              rows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="نکات مهم برای دانشجو قبل از کلیک روی شروع آزمون..."
              maxLength={6000}
            />
          </AdminField>
        </div>

        {/* Timing, Scoring & Limits */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
          <h3 className="text-xs font-extrabold text-slate-900">قوانین زمان‌بندی، نمره‌دهی و دسترسی</h3>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <AdminField label="مدت زمان (دقیقه)" htmlFor="exam-duration" required>
              <AdminInput
                id="exam-duration"
                type="number"
                min={1}
                max={300}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="tabular-nums"
                required
              />
            </AdminField>

            <AdminField label="حد نصاب قبولی (٪)" htmlFor="exam-passing" required>
              <AdminInput
                id="exam-passing"
                type="number"
                min={1}
                max={100}
                value={passingScorePercent}
                onChange={(e) => setPassingScorePercent(e.target.value)}
                className="tabular-nums"
                required
              />
            </AdminField>

            <AdminField
              label="تعداد مجاز تلاش"
              htmlFor="exam-max-attempts"
              hint="عدد ۰ به معنای نامحدود است"
            >
              <AdminInput
                id="exam-max-attempts"
                type="number"
                min={0}
                max={100}
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(e.target.value)}
                className="tabular-nums"
              />
            </AdminField>

            <AdminField
              label="فاصله انتظار (ساعت)"
              htmlFor="exam-cooldown"
              hint="فاصله اجباری پس از تلاش ناموفق"
            >
              <AdminInput
                id="exam-cooldown"
                type="number"
                min={0}
                max={720}
                step="0.5"
                value={cooldownHours}
                onChange={(e) => setCooldownHours(e.target.value)}
                className="tabular-nums"
              />
            </AdminField>

            <AdminField
              label="تعداد انتخاب تصادفی (Draw)"
              htmlFor="exam-draw"
              hint="خالی = همه سوالات فعال بانک"
            >
              <AdminInput
                id="exam-draw"
                type="number"
                min={1}
                max={500}
                value={drawCount}
                onChange={(e) => setDrawCount(e.target.value)}
                placeholder="همه سوالات"
                className="tabular-nums"
              />
            </AdminField>

            <AdminField
              label="حداقل پیشرفت دوره (٪)"
              htmlFor="exam-min-progress"
              hint="۰ = بدون قفل پیشرفت درس"
            >
              <AdminInput
                id="exam-min-progress"
                type="number"
                min={0}
                max={100}
                value={minCourseProgressPercent}
                onChange={(e) => setMinCourseProgressPercent(e.target.value)}
                className="tabular-nums"
              />
            </AdminField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <AdminField label="ضریب نمره منفی" htmlFor="exam-negative">
              <AdminSelect
                id="exam-negative"
                value={String(negativeMarkingRatio)}
                onChange={(e) =>
                  setNegativeMarkingRatio(Number(e.target.value) as ExamNegativeMarkingRatio)
                }
              >
                {EXAM_NEGATIVE_MARKING_RATIOS.map((ratio) => (
                  <option key={ratio} value={String(ratio)}>
                    {formatNegativeMarkingLabel(ratio)}
                  </option>
                ))}
              </AdminSelect>
            </AdminField>

            <AdminField label="سیاست نمایش پاسخ‌نامه" htmlFor="exam-review-policy">
              <AdminSelect
                id="exam-review-policy"
                value={reviewPolicy}
                onChange={(e) => setReviewPolicy(e.target.value as ExamReviewPolicy)}
              >
                {EXAM_REVIEW_POLICIES.map((policy) => (
                  <option key={policy} value={policy}>
                    {EXAM_REVIEW_POLICY_META[policy].label}
                  </option>
                ))}
              </AdminSelect>
            </AdminField>
          </div>

          {/* Toggles */}
          <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-slate-200/80 text-xs font-semibold text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="h-4 w-4 rounded accent-[#042A1B]"
              />
              <span>بهم‌ریختن ترتیب سوالات</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={shuffleOptions}
                onChange={(e) => setShuffleOptions(e.target.checked)}
                className="h-4 w-4 rounded accent-[#042A1B]"
              />
              <span>بهم‌ریختن ترتیب گزینه‌ها</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-700"
              />
              <span className="text-emerald-800">انتشار عمومی برای دانشجویان دوره</span>
            </label>
          </div>
        </div>
      </form>
    </AdminModal>
  );
}
