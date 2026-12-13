'use client';

import React, { useEffect, useState } from 'react';
import {
  EXAM_QUESTION_DIFFICULTIES,
  EXAM_QUESTION_TYPES,
  type AdminCreateExamQuestionDto,
  type AdminExamQuestionDto,
  type AdminUpdateExamQuestionDto,
  type ExamQuestionDifficulty,
  type ExamQuestionOption,
  type ExamQuestionType,
} from '@techa/shared';
import { Check, Code2, Eye, Plus, Save, Trash2 } from 'lucide-react';
import { AdminField, AdminInput, AdminSelect, AdminTextarea } from '../ui/AdminFormFields';
import { AdminButton, AdminModal } from '../ui/AdminPrimitives';
import { useAdminToast } from '../ui/ToastProvider';
import CodeSyntaxHighlighter from '../../docs/content/CodeSyntaxHighlighter';
import {
  adminExamsClient,
  EXAM_QUESTION_DIFFICULTY_META,
  EXAM_QUESTION_TYPE_LABELS,
} from '../../../lib/exams-client';

const CODE_LANGUAGES = [
  'javascript',
  'typescript',
  'tsx',
  'html',
  'css',
  'python',
  'sql',
  'bash',
  'json',
] as const;

interface QuestionFormModalProps {
  open: boolean;
  onClose: () => void;
  examId: string;
  editingQuestion: AdminExamQuestionDto | null;
  nextOrder: number;
  courseLessons: Array<{ id: string; title: string; slug: string; chapterId: string }>;
  onSaved: () => void;
}

const DEFAULT_FOUR_OPTIONS: ExamQuestionOption[] = [
  { id: 'a', text: '' },
  { id: 'b', text: '' },
  { id: 'c', text: '' },
  { id: 'd', text: '' },
];

const TRUE_FALSE_OPTIONS: ExamQuestionOption[] = [
  { id: 't', text: 'صحیح' },
  { id: 'f', text: 'غلط' },
];

export default function QuestionFormModal({
  open,
  onClose,
  examId,
  editingQuestion,
  nextOrder,
  courseLessons,
  onSaved,
}: QuestionFormModalProps) {
  const toast = useAdminToast();
  const isEditing = Boolean(editingQuestion);

  const [type, setType] = useState<ExamQuestionType>('single_choice');
  const [prompt, setPrompt] = useState('');
  const [hasCodeSnippet, setHasCodeSnippet] = useState(false);
  const [codeLanguage, setCodeLanguage] = useState('javascript');
  const [codeContent, setCodeContent] = useState('');
  const [showCodePreview, setShowCodePreview] = useState(false);

  const [options, setOptions] = useState<ExamQuestionOption[]>(DEFAULT_FOUR_OPTIONS);
  const [correctOptionIds, setCorrectOptionIds] = useState<string[]>(['a']);
  const [points, setPoints] = useState('1');
  const [difficulty, setDifficulty] = useState<'' | ExamQuestionDifficulty>('medium');
  const [lessonId, setLessonId] = useState('');
  const [explanation, setExplanation] = useState('');
  const [order, setOrder] = useState('1');
  const [isActive, setIsActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setShowCodePreview(false);

    if (editingQuestion) {
      setType(editingQuestion.type);
      setPrompt(editingQuestion.prompt);
      setHasCodeSnippet(Boolean(editingQuestion.codeSnippet?.code));
      setCodeLanguage(editingQuestion.codeSnippet?.language || 'javascript');
      setCodeContent(editingQuestion.codeSnippet?.code || '');
      setOptions(editingQuestion.options.map((o) => ({ ...o })));
      setCorrectOptionIds([...editingQuestion.correctOptionIds]);
      setPoints(String(editingQuestion.points ?? 1));
      setDifficulty(editingQuestion.difficulty || '');
      setLessonId(editingQuestion.lessonId || '');
      setExplanation(editingQuestion.explanation || '');
      setOrder(String(editingQuestion.order ?? 1));
      setIsActive(Boolean(editingQuestion.isActive));
    } else {
      setType('single_choice');
      setPrompt('');
      setHasCodeSnippet(false);
      setCodeLanguage('javascript');
      setCodeContent('');
      setOptions(DEFAULT_FOUR_OPTIONS.map((o) => ({ ...o })));
      setCorrectOptionIds(['a']);
      setPoints('1');
      setDifficulty('medium');
      setLessonId('');
      setExplanation('');
      setOrder(String(nextOrder));
      setIsActive(true);
    }
  }, [open, editingQuestion, nextOrder]);

  const handleTypeChange = (nextType: ExamQuestionType) => {
    setType(nextType);
    if (nextType === 'true_false') {
      setOptions(TRUE_FALSE_OPTIONS.map((o) => ({ ...o })));
      setCorrectOptionIds(['t']);
    } else {
      if (options.length === 2 && options[0].id === 't' && options[1].id === 'f') {
        setOptions(DEFAULT_FOUR_OPTIONS.map((o) => ({ ...o })));
        setCorrectOptionIds(['a']);
      } else if (nextType === 'single_choice' && correctOptionIds.length > 1) {
        setCorrectOptionIds([correctOptionIds[0]]);
      }
    }
  };

  const handleOptionTextChange = (idx: number, text: string) => {
    setOptions((prev) => prev.map((opt, i) => (i === idx ? { ...opt, text } : opt)));
  };

  const handleAddOption = () => {
    if (options.length >= 10 || type === 'true_false') return;
    const alphabet = 'abcdefghij';
    const usedIds = new Set(options.map((o) => o.id));
    let nextId = `opt_${options.length + 1}`;
    for (const ch of alphabet) {
      if (!usedIds.has(ch)) {
        nextId = ch;
        break;
      }
    }
    setOptions((prev) => [...prev, { id: nextId, text: '' }]);
  };

  const handleRemoveOption = (idx: number) => {
    if (options.length <= 2 || type === 'true_false') return;
    const target = options[idx];
    const nextOptions = options.filter((_, i) => i !== idx);
    setOptions(nextOptions);
    setCorrectOptionIds((prev) => {
      const filtered = prev.filter((id) => id !== target.id);
      if (filtered.length === 0 && nextOptions[0]) {
        return [nextOptions[0].id];
      }
      return filtered;
    });
  };

  const handleToggleCorrect = (optId: string) => {
    if (type === 'multiple_choice') {
      setCorrectOptionIds((prev) =>
        prev.includes(optId) ? prev.filter((id) => id !== optId) : [...prev, optId]
      );
    } else {
      setCorrectOptionIds([optId]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (prompt.trim().length < 3) {
      setFormError('متن سوال باید حداقل ۳ کاراکتر باشد.');
      return;
    }

    const cleanedOptions = options.map((o) => ({ id: o.id.trim(), text: o.text.trim() }));
    if (cleanedOptions.some((o) => !o.text)) {
      setFormError('متن تمامی گزینه‌ها باید تکمیل شود.');
      return;
    }
    if (type === 'true_false' && cleanedOptions.length !== 2) {
      setFormError('سوال صحیح و غلط باید دقیقاً ۲ گزینه داشته باشد.');
      return;
    }

    const optionIdSet = new Set(cleanedOptions.map((o) => o.id));
    const validCorrect = correctOptionIds.filter((id) => optionIdSet.has(id));
    if (type === 'multiple_choice' && validCorrect.length < 1) {
      setFormError('حداقل یک گزینه صحیح انتخاب کنید.');
      return;
    }
    if ((type === 'single_choice' || type === 'true_false') && validCorrect.length !== 1) {
      setFormError('باید دقیقاً یک گزینه صحیح انتخاب شود.');
      return;
    }

    if (hasCodeSnippet && !codeContent.trim()) {
      setFormError('در صورت فعال‌سازی بلوک کد، متن کد را وارد کنید یا تیک بلوک کد را بردارید.');
      return;
    }

    const parsedPoints = Number(points);
    if (!Number.isFinite(parsedPoints) || parsedPoints < 0.5 || parsedPoints > 100) {
      setFormError('امتیاز سوال باید بین ۰.۵ تا ۱۰۰ باشد.');
      return;
    }

    const parsedOrder = Number(order || 0);

    setSaving(true);
    try {
      const payload: AdminCreateExamQuestionDto = {
        type,
        prompt: prompt.trim(),
        codeSnippet:
          hasCodeSnippet && codeContent.trim()
            ? { language: codeLanguage, code: codeContent }
            : null,
        options: cleanedOptions,
        correctOptionIds: validCorrect,
        points: parsedPoints,
        difficulty: difficulty || null,
        lessonId: lessonId || null,
        explanation: explanation.trim() ? explanation.trim() : null,
        order: Number.isInteger(parsedOrder) && parsedOrder >= 0 ? parsedOrder : 0,
        isActive,
      };

      if (editingQuestion) {
        await adminExamsClient.updateQuestion(
          editingQuestion.id,
          payload as AdminUpdateExamQuestionDto
        );
        toast.success('سوال با موفقیت بروزرسانی شد.');
      } else {
        await adminExamsClient.createQuestion(examId, payload);
        toast.success('سوال جدید به بانک سوالات اضافه شد.');
      }

      onSaved();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در ذخیره سوال.';
      setFormError(msg);
      toast.error('ذخیره سوال ناموفق بود', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={isEditing ? 'ویرایش سوال آزمون' : 'افزودن سوال جدید به بانک سوالات'}
      description="سوال، گزینه‌ها، پاسخ صحیح، قطعه کد (اختیاری) و درس مرتبط برای کارنامه تحلیلی را مشخص کنید."
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <AdminButton variant="outline" onClick={onClose} disabled={saving}>
            انصراف
          </AdminButton>
          <AdminButton
            variant="primary"
            type="submit"
            form="admin-exam-question-form"
            isLoading={saving}
            icon={<Save className="w-4 h-4" />}
          >
            {isEditing ? 'ذخیره تغییرات سوال' : 'افزودن سوال'}
          </AdminButton>
        </>
      }
    >
      <form id="admin-exam-question-form" onSubmit={handleSubmit} className="space-y-5">
        {formError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
            {formError}
          </div>
        )}

        {/* Type, Points, Difficulty, Order */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <AdminField label="نوع سوال" htmlFor="q-type" required>
            <AdminSelect
              id="q-type"
              value={type}
              onChange={(e) => handleTypeChange(e.target.value as ExamQuestionType)}
            >
              {EXAM_QUESTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {EXAM_QUESTION_TYPE_LABELS[t]}
                </option>
              ))}
            </AdminSelect>
          </AdminField>

          <AdminField label="امتیاز" htmlFor="q-points" required>
            <AdminInput
              id="q-points"
              type="number"
              min={0.5}
              max={100}
              step="0.5"
              value={points}
              onChange={(e) => setPoints(e.target.value)}
              className="tabular-nums"
              required
            />
          </AdminField>

          <AdminField label="سطح سختی" htmlFor="q-difficulty">
            <AdminSelect
              id="q-difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as '' | ExamQuestionDifficulty)}
            >
              <option value="">مشخص‌نشده</option>
              {EXAM_QUESTION_DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {EXAM_QUESTION_DIFFICULTY_META[d].label}
                </option>
              ))}
            </AdminSelect>
          </AdminField>

          <AdminField label="ترتیب" htmlFor="q-order">
            <AdminInput
              id="q-order"
              type="number"
              min={0}
              max={9999}
              value={order}
              onChange={(e) => setOrder(e.target.value)}
              className="tabular-nums"
            />
          </AdminField>
        </div>

        {/* Prompt */}
        <AdminField label="صورت سوال" htmlFor="q-prompt" required>
          <AdminTextarea
            id="q-prompt"
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="متن کامل سوال را به زبان فارسی و شفاف بنویسید..."
            maxLength={5000}
            required
          />
        </AdminField>

        {/* Optional Code Snippet */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={hasCodeSnippet}
                onChange={(e) => setHasCodeSnippet(e.target.checked)}
                className="h-4 w-4 rounded accent-[#042A1B]"
              />
              <Code2 className="w-4 h-4 text-emerald-700" />
              <span>این سوال دارای قطعه کد است</span>
            </label>

            {hasCodeSnippet && (
              <div className="flex items-center gap-2">
                <select
                  aria-label="زبان قطعه کد"
                  value={codeLanguage}
                  onChange={(e) => setCodeLanguage(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono text-slate-800"
                  dir="ltr"
                >
                  {CODE_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowCodePreview((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{showCodePreview ? 'ویرایش کد' : 'پیش‌نمایش'}</span>
                </button>
              </div>
            )}
          </div>

          {hasCodeSnippet &&
            (showCodePreview ? (
              <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#0d131a]">
                <CodeSyntaxHighlighter
                  code={codeContent || '// کدی وارد نشده است'}
                  language={codeLanguage}
                  maxHeightClass="max-h-[260px] overflow-auto techa-dark-scrollbar"
                />
              </div>
            ) : (
              <textarea
                rows={5}
                value={codeContent}
                onChange={(e) => setCodeContent(e.target.value)}
                dir="ltr"
                placeholder="const x = [1, 2, 3];&#10;console.log(x.length);"
                className="w-full rounded-xl border border-slate-300 bg-slate-950 text-slate-100 p-3 text-xs font-mono leading-relaxed focus:border-emerald-500 focus:outline-none"
              />
            ))}
        </div>

        {/* Options Builder */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-slate-900">
                گزینه‌ها و انتخاب پاسخ صحیح
                <span className="text-red-600 mr-1">*</span>
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {type === 'multiple_choice'
                  ? 'یک یا چند گزینه صحیح را تیک بزنید.'
                  : 'دقیقاً یک گزینه صحیح را انتخاب کنید.'}
              </p>
            </div>
            {type !== 'true_false' && options.length < 10 && (
              <AdminButton
                variant="outline"
                size="sm"
                onClick={handleAddOption}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                افزودن گزینه
              </AdminButton>
            )}
          </div>

          <div className="space-y-2">
            {options.map((opt, idx) => {
              const isCorrect = correctOptionIds.includes(opt.id);
              return (
                <div
                  key={opt.id}
                  className={`flex items-center gap-2.5 rounded-xl border p-2.5 transition-colors ${
                    isCorrect
                      ? 'border-emerald-300 bg-emerald-50/50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleCorrect(opt.id)}
                    aria-pressed={isCorrect}
                    title="تعیین به عنوان گزینه صحیح"
                    className={`h-8 w-8 shrink-0 rounded-lg border flex items-center justify-center transition-colors ${
                      isCorrect
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-300 bg-white text-slate-400 hover:border-emerald-500'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                  </button>

                  <span className="w-7 text-center text-xs font-mono font-bold text-slate-500 shrink-0 uppercase">
                    {opt.id}
                  </span>

                  <AdminInput
                    value={opt.text}
                    onChange={(e) => handleOptionTextChange(idx, e.target.value)}
                    placeholder={`متن گزینه ${idx + 1}...`}
                    required
                  />

                  {type !== 'true_false' && options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOption(idx)}
                      aria-label="حذف گزینه"
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Linked Lesson & Explanation */}
        <AdminField
          label="درس مرتبط (برای تحلیل مباحث در کارنامه دانشجو)"
          htmlFor="q-lesson"
          hint="با اتصال سوال به یک درس، دانشجو در صورت ضعف در این مبحث لینک مستقیم مرور همان درس را دریافت می‌کند."
        >
          <AdminSelect
            id="q-lesson"
            value={lessonId}
            onChange={(e) => setLessonId(e.target.value)}
          >
            <option value="">بدون اتصال به درس مشخص (مباحث عمومی دوره)</option>
            {courseLessons.map((lesson) => (
              <option key={lesson.id} value={lesson.id}>
                {lesson.title} ({lesson.slug})
              </option>
            ))}
          </AdminSelect>
        </AdminField>

        <AdminField label="پاسخ تشریحی (نمایش در مرور کارنامه)" htmlFor="q-explanation">
          <AdminTextarea
            id="q-explanation"
            rows={3}
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            placeholder="دلیل صحیح بودن پاسخ را به‌صورت آموزشی توضیح دهید..."
            maxLength={5000}
          />
        </AdminField>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded accent-[#042A1B]"
          />
          <span>سوال فعال است (در قرعه‌کشی و نمایش به دانشجویان شرکت داده شود)</span>
        </label>
      </form>
    </AdminModal>
  );
}
