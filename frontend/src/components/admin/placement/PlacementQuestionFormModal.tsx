'use client';

import React, { useEffect, useState } from 'react';
import {
  PLACEMENT_CODE_LANGUAGES,
  ROADMAP_NODE_LEVELS,
  type AdminCreatePlacementQuestionDto,
  type AdminPlacementQuestionDto,
  type PlacementCodeLanguage,
  type RoadmapNodeLevel,
} from '@techa/shared';
import { Check, Code2, Eye, Plus, Save, Trash2 } from 'lucide-react';
import { AdminField, AdminInput, AdminSelect, AdminTextarea } from '../ui/AdminFormFields';
import { AdminButton, AdminModal } from '../ui/AdminPrimitives';
import { useAdminToast } from '../ui/ToastProvider';
import CodeSyntaxHighlighter from '../../docs/content/CodeSyntaxHighlighter';
import {
  PLACEMENT_LEVEL_META,
  adminPlacementClient,
} from '../../../lib/roadmaps-placement-client';
import { formatPersianNumber } from '../../../lib/admin/admin-formatters';

interface AvailableSkillItem {
  skillKey: string;
  title: string;
  phaseTitle: string;
}

interface PlacementQuestionFormModalProps {
  open: boolean;
  onClose: () => void;
  testId: string;
  editingQuestion: AdminPlacementQuestionDto | null;
  availableSkills: AvailableSkillItem[];
  nextOrder: number;
  onSaved: () => void;
}

const DEFAULT_OPTIONS = [
  { id: 'a', text: '' },
  { id: 'b', text: '' },
  { id: 'c', text: '' },
  { id: 'd', text: '' },
];

export default function PlacementQuestionFormModal({
  open,
  onClose,
  testId,
  editingQuestion,
  availableSkills,
  nextOrder,
  onSaved,
}: PlacementQuestionFormModalProps) {
  const toast = useAdminToast();
  const isEditing = Boolean(editingQuestion);

  const [skillKey, setSkillKey] = useState('');
  const [level, setLevel] = useState<RoadmapNodeLevel>('beginner');
  const [weight, setWeight] = useState('1');
  const [order, setOrder] = useState('1');
  const [isActive, setIsActive] = useState(true);

  const [prompt, setPrompt] = useState('');
  const [hasCodeSnippet, setHasCodeSnippet] = useState(false);
  const [codeLanguage, setCodeLanguage] = useState<PlacementCodeLanguage>('javascript');
  const [codeContent, setCodeContent] = useState('');
  const [showCodePreview, setShowCodePreview] = useState(false);

  const [options, setOptions] = useState<Array<{ id: string; text: string }>>(DEFAULT_OPTIONS);
  const [correctOptionId, setCorrectOptionId] = useState('a');
  const [explanation, setExplanation] = useState('');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setShowCodePreview(false);

    if (editingQuestion) {
      setSkillKey(editingQuestion.skillKey);
      setLevel(editingQuestion.level);
      setWeight(String(editingQuestion.weight ?? 1));
      setOrder(String(editingQuestion.order ?? 1));
      setIsActive(Boolean(editingQuestion.isActive));
      setPrompt(editingQuestion.prompt);
      setHasCodeSnippet(Boolean(editingQuestion.codeSnippet?.code));
      setCodeLanguage(editingQuestion.codeSnippet?.language || 'javascript');
      setCodeContent(editingQuestion.codeSnippet?.code || '');
      setOptions(editingQuestion.options.map((o) => ({ ...o })));
      setCorrectOptionId(editingQuestion.correctOptionId);
      setExplanation(editingQuestion.explanation || '');
    } else {
      setSkillKey(availableSkills[0]?.skillKey || '');
      setLevel('beginner');
      setWeight('1');
      setOrder(String(nextOrder));
      setIsActive(true);
      setPrompt('');
      setHasCodeSnippet(false);
      setCodeLanguage('javascript');
      setCodeContent('');
      setOptions(DEFAULT_OPTIONS.map((o) => ({ ...o })));
      setCorrectOptionId('a');
      setExplanation('');
    }
  }, [open, editingQuestion, availableSkills, nextOrder]);

  const handleOptionChange = (idx: number, text: string) => {
    setOptions((prev) => prev.map((o, i) => (i === idx ? { ...o, text } : o)));
  };

  const handleAddOption = () => {
    if (options.length >= 6) return;
    const alphabet = 'abcdef';
    const used = new Set(options.map((o) => o.id));
    let nextId = `opt${options.length + 1}`;
    for (const ch of alphabet) {
      if (!used.has(ch)) {
        nextId = ch;
        break;
      }
    }
    setOptions((prev) => [...prev, { id: nextId, text: '' }]);
  };

  const handleRemoveOption = (idx: number) => {
    if (options.length <= 2) return;
    const removed = options[idx];
    const remaining = options.filter((_, i) => i !== idx);
    setOptions(remaining);
    if (correctOptionId === removed.id) {
      setCorrectOptionId(remaining[0]?.id || 'a');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedSkillKey = skillKey.trim().toLowerCase();
    if (!/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(trimmedSkillKey)) {
      setFormError('انتخاب کلید مهارت (skillKey) معتبر الزامی است.');
      return;
    }

    const trimmedPrompt = prompt.trim();
    if (trimmedPrompt.length < 5) {
      setFormError('صورت سوال باید حداقل ۵ کاراکتر باشد.');
      return;
    }

    const cleanedOptions = options.map((o) => ({
      id: o.id.trim(),
      text: o.text.trim(),
    }));
    if (cleanedOptions.some((o) => !o.text)) {
      setFormError('متن تمام گزینه‌ها باید تکمیل شود.');
      return;
    }
    if (!cleanedOptions.some((o) => o.id === correctOptionId)) {
      setFormError('باید دقیقاً یکی از گزینه‌ها به عنوان پاسخ صحیح انتخاب شود.');
      return;
    }

    if (hasCodeSnippet && !codeContent.trim()) {
      setFormError('در صورت فعال‌بودن قطعه کد، متن کد را وارد کنید یا تیک آن را بردارید.');
      return;
    }

    const payload: AdminCreatePlacementQuestionDto = {
      skillKey: trimmedSkillKey,
      level,
      weight: Math.min(10, Math.max(1, Number(weight) || 1)),
      order: Math.max(0, parseInt(order, 10) || 0),
      isActive,
      prompt: trimmedPrompt,
      codeSnippet: hasCodeSnippet
        ? { language: codeLanguage, code: codeContent }
        : null,
      options: cleanedOptions,
      correctOptionId,
      explanation: explanation.trim(),
    };

    setSaving(true);
    try {
      if (isEditing && editingQuestion) {
        await adminPlacementClient.updateQuestion(editingQuestion.id, payload);
        toast.success('سوال تعیین سطح با موفقیت ویرایش شد.');
      } else {
        await adminPlacementClient.createQuestion(testId, payload);
        toast.success('سوال جدید به بانک سوالات تعیین سطح اضافه شد.');
      }
      onSaved();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در ذخیره‌سازی سوال.';
      setFormError(msg);
      toast.error('ذخیره‌سازی سوال ناموفق بود', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={isEditing ? 'ویرایش سوال تعیین سطح' : 'افزودن سوال تعیین سطح'}
      description="سوال را به یکی از مهارت‌های نقشه راه متصل متصل کرده و سطح دشواری و وزن امتیازدهی را تعیین کنید."
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <AdminButton variant="outline" onClick={onClose} disabled={saving}>
            انصراف
          </AdminButton>
          <AdminButton
            type="submit"
            form="placement-question-form"
            variant="primary"
            isLoading={saving}
            icon={<Save className="w-4 h-4" />}
          >
            {isEditing ? 'ذخیره تغییرات سوال' : 'افزودن سوال'}
          </AdminButton>
        </>
      }
    >
      <form id="placement-question-form" onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="md:col-span-2">
            <AdminField
              label="مهارت مرتبط در نقشه راه (skillKey)"
              htmlFor="pq-skill"
              required
            >
              {availableSkills.length > 0 ? (
                <AdminSelect
                  id="pq-skill"
                  value={skillKey}
                  onChange={(e) => setSkillKey(e.target.value)}
                  required
                >
                  <option value="">انتخاب مهارت...</option>
                  {availableSkills.map((sk) => (
                    <option key={sk.skillKey} value={sk.skillKey}>
                      {sk.title} ({sk.skillKey}) — {sk.phaseTitle}
                    </option>
                  ))}
                </AdminSelect>
              ) : (
                <AdminInput
                  id="pq-skill"
                  dir="ltr"
                  value={skillKey}
                  onChange={(e) => setSkillKey(e.target.value.toLowerCase())}
                  placeholder="html-css"
                  className="font-mono text-left"
                  required
                />
              )}
            </AdminField>
          </div>

          <AdminField label="سطح سوال (Tier)" htmlFor="pq-level" required>
            <AdminSelect
              id="pq-level"
              value={level}
              onChange={(e) => setLevel(e.target.value as RoadmapNodeLevel)}
            >
              {ROADMAP_NODE_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {PLACEMENT_LEVEL_META[lvl].shortLabel}
                </option>
              ))}
            </AdminSelect>
          </AdminField>

          <AdminField label="وزن امتیاز (۱ تا ۱۰)" htmlFor="pq-weight">
            <AdminInput
              id="pq-weight"
              type="number"
              min={1}
              max={10}
              dir="ltr"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
            />
          </AdminField>
        </div>

        <AdminField label="صورت سوال" htmlFor="pq-prompt" required>
          <AdminTextarea
            id="pq-prompt"
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="متن دقیق سوال را بنویسید..."
            required
          />
        </AdminField>

        {/* Optional Code Snippet */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
              <input
                type="checkbox"
                checked={hasCodeSnippet}
                onChange={(e) => setHasCodeSnippet(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <Code2 className="w-4 h-4 text-emerald-700" />
              <span>این سوال شامل قطعه کد (Code Snippet) است</span>
            </label>

            {hasCodeSnippet && (
              <div className="flex items-center gap-2">
                <select
                  value={codeLanguage}
                  onChange={(e) => setCodeLanguage(e.target.value as PlacementCodeLanguage)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono text-slate-800"
                >
                  {PLACEMENT_CODE_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowCodePreview((p) => !p)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{showCodePreview ? 'ویرایش کد' : 'پیش‌نمایش'}</span>
                </button>
              </div>
            )}
          </div>

          {hasCodeSnippet &&
            (showCodePreview ? (
              <div dir="ltr" className="text-left">
                <CodeSyntaxHighlighter code={codeContent || '// empty'} language={codeLanguage} />
              </div>
            ) : (
              <textarea
                rows={5}
                dir="ltr"
                value={codeContent}
                onChange={(e) => setCodeContent(e.target.value)}
                placeholder="const result = [1, 2, 3].map(x => x * 2);"
                className="w-full rounded-xl border border-slate-300 bg-slate-950 text-slate-100 p-3 text-xs font-mono leading-relaxed focus:border-emerald-500 focus:outline-none"
              />
            ))}
        </div>

        {/* Multiple-Choice Options */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">
              گزینه‌ها ({formatPersianNumber(options.length)} از ۶) — گزینه صحیح را تیک بزنید
            </span>
            {options.length < 6 && (
              <AdminButton
                type="button"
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
              const isCorrect = correctOptionId === opt.id;
              return (
                <div
                  key={opt.id}
                  className={`flex items-center gap-2 rounded-xl border p-2 transition-colors ${
                    isCorrect
                      ? 'border-emerald-400 bg-emerald-50/50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setCorrectOptionId(opt.id)}
                    title="انتخاب به عنوان پاسخ صحیح"
                    className={`h-8 w-8 rounded-lg flex items-center justify-center text-xs font-black uppercase transition-colors shrink-0 ${
                      isCorrect
                        ? 'bg-[#042A1B] text-[#7AE36A]'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {isCorrect ? <Check className="w-4 h-4" /> : opt.id}
                  </button>

                  <AdminInput
                    value={opt.text}
                    onChange={(e) => handleOptionChange(idx, e.target.value)}
                    placeholder={`متن گزینه ${opt.id.toUpperCase()}...`}
                    required
                  />

                  {options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOption(idx)}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                      title="حذف گزینه"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500">
            نکته: گزینه «نمی‌دانم / مطمئن نیستم» به‌صورت خودکار در رابط آزمون به کاربر نمایش داده
            می‌شود و نیازی به افزودن دستی آن در گزینه‌ها نیست.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5 items-end">
          <div className="md:col-span-3">
            <AdminField label="توضیح آموزشی (اختیاری)" htmlFor="pq-exp">
              <AdminInput
                id="pq-exp"
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="یادداشت کوتاه تحلیلی برای ادمین یا راهنمای سوال..."
              />
            </AdminField>
          </div>
          <AdminField label="ترتیب (Order)" htmlFor="pq-order">
            <AdminInput
              id="pq-order"
              type="number"
              min={0}
              dir="ltr"
              value={order}
              onChange={(e) => setOrder(e.target.value)}
            />
          </AdminField>
        </div>

        <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-800">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
          />
          <span>سوال فعال است (در قرعه‌کشی آزمون شرکت داده شود)</span>
        </label>
      </form>
    </AdminModal>
  );
}
