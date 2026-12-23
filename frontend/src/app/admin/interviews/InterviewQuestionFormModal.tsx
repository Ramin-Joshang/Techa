'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  INTERVIEW_ACCESS_POLICIES,
  INTERVIEW_CATEGORIES,
  INTERVIEW_PHASES,
  INTERVIEW_QUESTION_TYPES,
  INTERVIEW_SENIORITIES,
  type AdminCreateInterviewQuestionInput,
  type AdminInterviewQuestionDto,
  type InterviewAccessPolicy,
  type InterviewCategory,
  type InterviewFollowUpTrapDto,
  type InterviewPhase,
  type InterviewQuestionType,
  type InterviewSeniority,
} from '@techa/shared';
import { adminClient, getAdminErrorMessage } from '../../../lib/admin/admin-client';
import type { AdminCourseOutlineItem } from '../../../lib/admin/admin-types';
import {
  INTERVIEW_ACCESS_META,
  INTERVIEW_CATEGORY_LABELS,
  INTERVIEW_PHASE_META,
  INTERVIEW_SENIORITY_LIGHT_META,
  INTERVIEW_TYPE_LABELS,
  adminInterviewClient,
} from '../../../lib/interview-client';
import { AdminButton, AdminModal } from '../../../components/admin/ui/AdminPrimitives';
import { useAdminToast } from '../../../components/admin/ui/ToastProvider';

interface CourseOption {
  id: string;
  title: string;
  slug: string;
}

interface LessonOption {
  id: string;
  title: string;
  slug: string;
  chapterTitle: string;
}

interface InterviewQuestionFormModalProps {
  open: boolean;
  editing: AdminInterviewQuestionDto | null;
  courses: CourseOption[];
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

type FormTab = 'basic' | 'prompt' | 'answer' | 'traps' | 'sandbox';

const FORM_TABS: Array<{ key: FormTab; label: string }> = [
  { key: 'basic', label: 'اطلاعات پایه و دسترسی' },
  { key: 'prompt', label: 'صورت سوال و کد' },
  { key: 'answer', label: 'پاسخ ۳۰ ثانیه‌ای و عمیق' },
  { key: 'traps', label: 'تله‌ها و اشتباهات' },
  { key: 'sandbox', label: 'سندباکس و راه‌حل' },
];

export default function InterviewQuestionFormModal({
  open,
  editing,
  courses,
  onClose,
  onSaved,
}: InterviewQuestionFormModalProps) {
  const toast = useAdminToast();
  const [tab, setTab] = useState<FormTab>('basic');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Basic & Access
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState<InterviewCategory>('javascript');
  const [phase, setPhase] = useState<InterviewPhase>('phase_1_screening');
  const [seniority, setSeniority] = useState<InterviewSeniority>('junior');
  const [questionType, setQuestionType] = useState<InterviewQuestionType>('conceptual');
  const [accessPolicy, setAccessPolicy] = useState<InterviewAccessPolicy>('free');
  const [minCourseProgressPercent, setMinCourseProgressPercent] = useState<number>(0);
  const [requireFinalExamPass, setRequireFinalExamPass] = useState<boolean>(false);
  const [relatedCourseIds, setRelatedCourseIds] = useState<string[]>([]);
  const [relatedLessonId, setRelatedLessonId] = useState<string>('');
  const [tagsInput, setTagsInput] = useState('');
  const [order, setOrder] = useState<number>(0);
  const [isHot, setIsHot] = useState(false);
  const [isPublished, setIsPublished] = useState(false);

  // Prompt & Code Snippet
  const [prompt, setPrompt] = useState('');
  const [snippetLanguage, setSnippetLanguage] = useState('javascript');
  const [snippetCode, setSnippetCode] = useState('');

  // Answer
  const [quickAnswer30s, setQuickAnswer30s] = useState('');
  const [deepExplanation, setDeepExplanation] = useState('');
  const [expectedOutput, setExpectedOutput] = useState('');

  // Traps & Mistakes
  const [followUpTraps, setFollowUpTraps] = useState<InterviewFollowUpTrapDto[]>([]);
  const [commonMistakes, setCommonMistakes] = useState<string[]>([]);

  // Sandbox
  const [starterHtml, setStarterHtml] = useState('');
  const [starterCss, setStarterCss] = useState('');
  const [starterJs, setStarterJs] = useState('');
  const [solutionHtml, setSolutionHtml] = useState('');
  const [solutionCss, setSolutionCss] = useState('');
  const [solutionJs, setSolutionJs] = useState('');

  // Lessons dropdown for the first selected related course
  const [lessons, setLessons] = useState<LessonOption[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTab('basic');
    setErrorMsg(null);

    if (editing) {
      setTitle(editing.title || '');
      setSlug(editing.slug || '');
      setSummary(editing.summary || '');
      setCategory(editing.category);
      setPhase(editing.phase);
      setSeniority(editing.seniority);
      setQuestionType(editing.questionType);
      setAccessPolicy(editing.accessPolicy);
      setMinCourseProgressPercent(editing.minCourseProgressPercent ?? 0);
      setRequireFinalExamPass(Boolean(editing.requireFinalExamPass));
      setRelatedCourseIds(editing.relatedCourseIds || []);
      setRelatedLessonId(editing.relatedLessonId || '');
      setTagsInput((editing.tags || []).join(', '));
      setOrder(editing.order ?? 0);
      setIsHot(Boolean(editing.isHot));
      setIsPublished(Boolean(editing.isPublished));

      setPrompt(editing.prompt || '');
      setSnippetLanguage(editing.codeSnippet?.language || 'javascript');
      setSnippetCode(editing.codeSnippet?.code || '');

      setQuickAnswer30s(editing.quickAnswer30s || '');
      setDeepExplanation(editing.deepExplanation || '');
      setExpectedOutput(editing.expectedOutput || '');

      setFollowUpTraps(editing.followUpTraps ? editing.followUpTraps.map((t) => ({ ...t })) : []);
      setCommonMistakes(editing.commonMistakes ? [...editing.commonMistakes] : []);

      setStarterHtml(editing.starterCode?.html || '');
      setStarterCss(editing.starterCode?.css || '');
      setStarterJs(editing.starterCode?.js || '');
      setSolutionHtml(editing.solutionCode?.html || '');
      setSolutionCss(editing.solutionCode?.css || '');
      setSolutionJs(editing.solutionCode?.js || '');
    } else {
      setTitle('');
      setSlug('');
      setSummary('');
      setCategory('javascript');
      setPhase('phase_1_screening');
      setSeniority('junior');
      setQuestionType('conceptual');
      setAccessPolicy('free');
      setMinCourseProgressPercent(0);
      setRequireFinalExamPass(false);
      setRelatedCourseIds([]);
      setRelatedLessonId('');
      setTagsInput('');
      setOrder(0);
      setIsHot(false);
      setIsPublished(false);

      setPrompt('');
      setSnippetLanguage('javascript');
      setSnippetCode('');

      setQuickAnswer30s('');
      setDeepExplanation('');
      setExpectedOutput('');

      setFollowUpTraps([]);
      setCommonMistakes([]);

      setStarterHtml('');
      setStarterCss('');
      setStarterJs('');
      setSolutionHtml('');
      setSolutionCss('');
      setSolutionJs('');
    }
  }, [open, editing]);

  const primaryCourseId = relatedCourseIds[0] || '';

  useEffect(() => {
    if (!open || !primaryCourseId) {
      setLessons([]);
      return;
    }
    let active = true;
    setLoadingLessons(true);
    adminClient
      .getCourseOutline(primaryCourseId)
      .then((outline: AdminCourseOutlineItem[]) => {
        if (!active) return;
        const flat: LessonOption[] = [];
        for (const ch of outline || []) {
          for (const lesson of ch.lessons || []) {
            flat.push({
              id: lesson.id,
              title: lesson.title,
              slug: lesson.slug,
              chapterTitle: ch.title,
            });
          }
        }
        setLessons(flat);
      })
      .catch(() => {
        if (active) setLessons([]);
      })
      .finally(() => {
        if (active) setLoadingLessons(false);
      });
    return () => {
      active = false;
    };
  }, [open, primaryCourseId]);

  const toggleCourseSelection = (courseId: string) => {
    setRelatedCourseIds((prev) => {
      if (prev.includes(courseId)) {
        const next = prev.filter((id) => id !== courseId);
        if (prev[0] === courseId) {
          setRelatedLessonId('');
        }
        return next;
      }
      if (prev.length >= 10) return prev;
      return [...prev, courseId];
    });
  };

  const handleAddTrap = () => {
    setFollowUpTraps((prev) => [...prev, { question: '', idealAnswer: '' }]);
  };

  const handleUpdateTrap = (idx: number, field: 'question' | 'idealAnswer', value: string) => {
    setFollowUpTraps((prev) => prev.map((t, i) => (i === idx ? { ...t, [field]: value } : t)));
  };

  const handleRemoveTrap = (idx: number) => {
    setFollowUpTraps((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddMistake = () => {
    setCommonMistakes((prev) => [...prev, '']);
  };

  const handleUpdateMistake = (idx: number, value: string) => {
    setCommonMistakes((prev) => prev.map((m, i) => (i === idx ? value : m)));
  };

  const handleRemoveMistake = (idx: number) => {
    setCommonMistakes((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (title.trim().length < 5) {
      setTab('basic');
      setErrorMsg('عنوان سوال باید حداقل ۵ کاراکتر باشد.');
      return;
    }
    if (prompt.trim().length < 8) {
      setTab('prompt');
      setErrorMsg('صورت سوال باید حداقل ۸ کاراکتر باشد.');
      return;
    }

    const parsedTags = tagsInput
      .split(/[,،]/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2)
      .slice(0, 6);

    const cleanedTraps = followUpTraps
      .map((t) => ({ question: t.question.trim(), idealAnswer: t.idealAnswer.trim() }))
      .filter((t) => t.question.length >= 3 && t.idealAnswer.length >= 3);

    const cleanedMistakes = commonMistakes.map((m) => m.trim()).filter((m) => m.length >= 2);

    const hasStarter = Boolean(starterHtml.trim() || starterCss.trim() || starterJs.trim());
    const hasSolution = Boolean(solutionHtml.trim() || solutionCss.trim() || solutionJs.trim());

    const payload: AdminCreateInterviewQuestionInput = {
      ...(slug.trim() ? { slug: slug.trim().toLowerCase() } : {}),
      title: title.trim(),
      summary: summary.trim(),
      category,
      phase,
      seniority,
      questionType,
      accessPolicy,
      minCourseProgressPercent: Math.min(100, Math.max(0, Number(minCourseProgressPercent) || 0)),
      requireFinalExamPass,
      relatedCourseIds,
      relatedLessonId: relatedLessonId || null,
      tags: parsedTags,
      isHot,
      isPublished,
      order: Math.max(0, Math.floor(Number(order) || 0)),
      prompt: prompt.trim(),
      codeSnippet: snippetCode.trim()
        ? { language: snippetLanguage.trim().toLowerCase() || 'javascript', code: snippetCode }
        : null,
      starterCode: hasStarter ? { html: starterHtml, css: starterCss, js: starterJs } : null,
      quickAnswer30s: quickAnswer30s.trim(),
      deepExplanation: deepExplanation.trim(),
      followUpTraps: cleanedTraps,
      commonMistakes: cleanedMistakes,
      expectedOutput: expectedOutput.trim() ? expectedOutput : null,
      solutionCode: hasSolution ? { html: solutionHtml, css: solutionCss, js: solutionJs } : null,
    };

    setSaving(true);
    try {
      if (editing) {
        await adminInterviewClient.updateQuestion(editing.id, payload);
        toast.success('سوال مصاحبه با موفقیت ویرایش شد.');
      } else {
        await adminInterviewClient.createQuestion(payload);
        toast.success('سوال مصاحبه جدید با موفقیت ایجاد شد.');
      }
      await onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(getAdminErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={editing ? 'ویرایش سوال مصاحبه' : 'ایجاد سوال مصاحبه جدید'}
      description="تمام بخش‌های صورت سوال، پاسخ ۳۰ ثانیه‌ای، تحلیل عمیق، تله‌های مصاحبه‌کننده و سندباکس در این فرم قابل مدیریت هستند."
      maxWidthClass="max-w-4xl"
      footer={
        <>
          <AdminButton variant="outline" onClick={onClose} disabled={saving}>
            انصراف
          </AdminButton>
          <AdminButton
            variant="primary"
            isLoading={saving}
            onClick={() => {
              const form = document.getElementById('admin-interview-question-form') as HTMLFormElement | null;
              form?.requestSubmit();
            }}
          >
            {editing ? 'ذخیره تغییرات' : 'ایجاد سوال'}
          </AdminButton>
        </>
      }
    >
      <form id="admin-interview-question-form" onSubmit={handleSubmit} className="space-y-5">
        {/* Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 pb-3">
          {FORM_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                tab === t.key
                  ? 'bg-[#042A1B] text-[#7AE36A]'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
            {errorMsg}
          </div>
        )}

        {/* Tab 1: Basic & Access */}
        {tab === 'basic' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-bold text-slate-700">عنوان سوال *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثلاً: تفاوت Closure و Lexical Scope در جاوااسکریپت چیست؟"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">اسلاگ انگلیسی (اختیاری)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="closure-vs-lexical-scope"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">ترتیب نمایش (Order)</label>
                <input
                  type="number"
                  min={0}
                  value={order}
                  onChange={(e) => setOrder(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 tabular-nums"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-bold text-slate-700">خلاصه سئو و کارت (حداکثر ۴۰۰ کاراکتر)</label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="خلاصه کوتاه برای نمایش در کارت سوال و متای گوگل..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">فناوری</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as InterviewCategory)}
                  className="w-full px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg"
                >
                  {INTERVIEW_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {INTERVIEW_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">فاز مصاحبه</label>
                <select
                  value={phase}
                  onChange={(e) => setPhase(e.target.value as InterviewPhase)}
                  className="w-full px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg"
                >
                  {INTERVIEW_PHASES.map((p) => (
                    <option key={p} value={p}>
                      {INTERVIEW_PHASE_META[p].shortTitle}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">سطح ارشدیت</label>
                <select
                  value={seniority}
                  onChange={(e) => setSeniority(e.target.value as InterviewSeniority)}
                  className="w-full px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg"
                >
                  {INTERVIEW_SENIORITIES.map((s) => (
                    <option key={s} value={s}>
                      {INTERVIEW_SENIORITY_LIGHT_META[s].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">قالب سوال</label>
                <select
                  value={questionType}
                  onChange={(e) => setQuestionType(e.target.value as InterviewQuestionType)}
                  className="w-full px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg"
                >
                  {INTERVIEW_QUESTION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {INTERVIEW_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">سیاست دسترسی</label>
                <select
                  value={accessPolicy}
                  onChange={(e) => setAccessPolicy(e.target.value as InterviewAccessPolicy)}
                  className="w-full px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg"
                >
                  {INTERVIEW_ACCESS_POLICIES.map((ap) => (
                    <option key={ap} value={ap}>
                      {INTERVIEW_ACCESS_META[ap].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">حداقل پیشرفت دوره (٪)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={minCourseProgressPercent}
                  onChange={(e) => setMinCourseProgressPercent(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg tabular-nums"
                />
              </div>

              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireFinalExamPass}
                    onChange={(e) => setRequireFinalExamPass(e.target.checked)}
                    className="rounded accent-emerald-700"
                  />
                  <span>نیاز به قبولی در آزمون پایانی</span>
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700">دوره‌های مرتبط (حداکثر ۱۰ دوره)</label>
              <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-slate-50/60">
                {courses.map((c) => {
                  const checked = relatedCourseIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                        checked ? 'bg-emerald-50 text-emerald-900 font-bold border border-emerald-200' : 'hover:bg-white text-slate-700 border border-transparent'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCourseSelection(c.id)}
                        className="accent-emerald-700"
                      />
                      <span className="truncate">{c.title}</span>
                    </label>
                  );
                })}
                {courses.length === 0 && (
                  <p className="text-xs text-slate-500 p-2">دوره‌ای یافت نشد.</p>
                )}
              </div>
            </div>

            {primaryCourseId && (
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  درس مرتبط برای نمایش زیر درس (اختیاری)
                </label>
                <select
                  value={relatedLessonId}
                  onChange={(e) => setRelatedLessonId(e.target.value)}
                  disabled={loadingLessons}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="">
                    {loadingLessons ? 'در حال بارگذاری درس‌ها...' : 'بدون اتصال به درس مشخص'}
                  </option>
                  {lessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.chapterTitle} — {l.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  برچسب‌ها (با ویرگول جدا کنید، حداکثر ۶)
                </label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="closure, scope, event-loop"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-4">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-orange-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isHot}
                    onChange={(e) => setIsHot(e.target.checked)}
                    className="accent-orange-600"
                  />
                  <span>سوال پرتکرار (Hot)</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-bold text-emerald-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPublished}
                    onChange={(e) => setIsPublished(e.target.checked)}
                    className="accent-emerald-700"
                  />
                  <span>منتشر شده</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Prompt & Code Snippet */}
        {tab === 'prompt' && (
          <div className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">صورت سوال (عمومی برای سئو) *</label>
              <textarea
                rows={6}
                required
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="صورت دقیق سوالی که مصاحبه‌کننده می‌پرسد..."
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg leading-7 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-start">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">زبان قطعه کد</label>
                <select
                  value={snippetLanguage}
                  onChange={(e) => setSnippetLanguage(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                >
                  <option value="javascript">javascript</option>
                  <option value="typescript">typescript</option>
                  <option value="tsx">tsx</option>
                  <option value="jsx">jsx</option>
                  <option value="html">html</option>
                  <option value="css">css</option>
                  <option value="sql">sql</option>
                  <option value="bash">bash</option>
                </select>
              </div>

              <div className="sm:col-span-3 space-y-1">
                <label className="text-xs font-bold text-slate-700">قطعه کد همراه صورت سوال (اختیاری)</label>
                <textarea
                  dir="ltr"
                  rows={7}
                  value={snippetCode}
                  onChange={(e) => setSnippetCode(e.target.value)}
                  placeholder="console.log(typeof null);"
                  className="w-full px-3 py-2.5 text-xs font-mono bg-slate-950 text-slate-100 rounded-lg border border-slate-700 leading-6"
                />
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Answer */}
        {tab === 'answer' && (
          <div className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">
                پاسخ طلایی ۳۰ ثانیه‌ای (خلاصه‌ای که داوطلب باید اول بگوید)
              </label>
              <textarea
                rows={4}
                value={quickAnswer30s}
                onChange={(e) => setQuickAnswer30s(e.target.value)}
                placeholder="پاسخ دقیق، کوتاه و مصاحبه‌پسند در ۲ تا ۴ جمله..."
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg leading-7 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">
                تحلیل عمیق (پشتیبانی از Markdown و بلوک کد ```js ... ```)
              </label>
              <textarea
                rows={9}
                value={deepExplanation}
                onChange={(e) => setDeepExplanation(e.target.value)}
                placeholder="تحلیل کامل، مثال‌ها، دیاگرام متنی و جزئیات داخلی موتور جاوااسکریپت یا React..."
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg leading-7 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">
                خروجی مورد انتظار (مخصوص سوالات پیش‌بینی خروجی)
              </label>
              <textarea
                dir="ltr"
                rows={3}
                value={expectedOutput}
                onChange={(e) => setExpectedOutput(e.target.value)}
                placeholder="1\n3\n2"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-slate-50"
              />
            </div>
          </div>
        )}

        {/* Tab 4: Follow-up Traps & Common Mistakes */}
        {tab === 'traps' && (
          <div className="space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-slate-900">
                  سوالات پیگیری و تله‌های مصاحبه‌کننده
                </label>
                <button
                  type="button"
                  onClick={handleAddTrap}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-bold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>افزودن تله</span>
                </button>
              </div>

              {followUpTraps.length === 0 ? (
                <p className="text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl p-4 text-center">
                  هنوز تله یا سوال پیگیری اضافه نشده است.
                </p>
              ) : (
                <div className="space-y-3">
                  {followUpTraps.map((trap, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-500">
                          تله #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveTrap(idx)}
                          className="text-rose-600 hover:bg-rose-50 p-1 rounded"
                          aria-label="حذف تله"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={trap.question}
                        onChange={(e) => handleUpdateTrap(idx, 'question', e.target.value)}
                        placeholder="سوال پیگیری مصاحبه‌کننده..."
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                      />
                      <textarea
                        rows={2}
                        value={trap.idealAnswer}
                        onChange={(e) => handleUpdateTrap(idx, 'idealAnswer', e.target.value)}
                        placeholder="پاسخ ایده‌آل و حرفه‌ای..."
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg leading-6"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-slate-900">
                  اشتباهات رایج که باعث رد شدن می‌شوند
                </label>
                <button
                  type="button"
                  onClick={handleAddMistake}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-800 hover:bg-rose-100 text-xs font-bold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>افزودن اشتباه رایج</span>
                </button>
              </div>

              {commonMistakes.length === 0 ? (
                <p className="text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl p-4 text-center">
                  موردی ثبت نشده است.
                </p>
              ) : (
                <div className="space-y-2">
                  {commonMistakes.map((mistake, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={mistake}
                        onChange={(e) => handleUpdateMistake(idx, e.target.value)}
                        placeholder="مثلاً: اشتباه گرفتن == با === در بررسی null و undefined"
                        className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveMistake(idx)}
                        className="text-rose-600 hover:bg-rose-50 p-2 rounded-lg"
                        aria-label="حذف اشتباه"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 5: Sandbox Starter & Solution */}
        {tab === 'sandbox' && (
          <div className="space-y-5">
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold text-slate-900">کد اولیه سندباکس (Starter Code)</h3>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-mono font-bold text-slate-600">HTML</label>
                  <textarea
                    dir="ltr"
                    rows={5}
                    value={starterHtml}
                    onChange={(e) => setStarterHtml(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-950 text-slate-100 rounded-lg border border-slate-700"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-mono font-bold text-slate-600">CSS</label>
                  <textarea
                    dir="ltr"
                    rows={5}
                    value={starterCss}
                    onChange={(e) => setStarterCss(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-950 text-slate-100 rounded-lg border border-slate-700"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-mono font-bold text-slate-600">JavaScript</label>
                  <textarea
                    dir="ltr"
                    rows={5}
                    value={starterJs}
                    onChange={(e) => setStarterJs(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-950 text-slate-100 rounded-lg border border-slate-700"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-3 border-t border-slate-200">
              <h3 className="text-xs font-extrabold text-emerald-900">کد راه‌حل مرجع (Solution Code — محافظت‌شده سمت سرور)</h3>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-mono font-bold text-slate-600">HTML</label>
                  <textarea
                    dir="ltr"
                    rows={5}
                    value={solutionHtml}
                    onChange={(e) => setSolutionHtml(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-950 text-emerald-200 rounded-lg border border-emerald-800"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-mono font-bold text-slate-600">CSS</label>
                  <textarea
                    dir="ltr"
                    rows={5}
                    value={solutionCss}
                    onChange={(e) => setSolutionCss(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-950 text-emerald-200 rounded-lg border border-emerald-800"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-mono font-bold text-slate-600">JavaScript</label>
                  <textarea
                    dir="ltr"
                    rows={5}
                    value={solutionJs}
                    onChange={(e) => setSolutionJs(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-950 text-emerald-200 rounded-lg border border-emerald-800"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </form>
    </AdminModal>
  );
}
