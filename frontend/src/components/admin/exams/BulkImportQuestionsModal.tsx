'use client';

import React, { useMemo, useRef, useState } from 'react';
import type { AdminBulkImportValidationErrorItem } from '@techa/shared';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileJson,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AdminButton, AdminModal } from '../ui/AdminPrimitives';
import { useAdminToast } from '../ui/ToastProvider';
import {
  adminExamsClient,
  EXAM_BULK_IMPORT_JSON_TEMPLATE,
  EXAM_QUESTION_TYPE_LABELS,
  validateBulkImportJson,
} from '../../../lib/exams-client';
import { formatPersianNumber } from '../../../lib/admin/admin-formatters';

interface BulkImportQuestionsModalProps {
  open: boolean;
  onClose: () => void;
  examId: string;
  courseLessons: Array<{ id: string; title: string; slug: string; chapterId: string }>;
  onImported: () => void;
}

export default function BulkImportQuestionsModal({
  open,
  onClose,
  examId,
  courseLessons,
  onImported,
}: BulkImportQuestionsModalProps) {
  const toast = useAdminToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [rawJson, setRawJson] = useState('');
  const [copiedTemplate, setCopiedTemplate] = useState(false);
  const [showLessonsRef, setShowLessonsRef] = useState(false);
  const [importing, setImporting] = useState(false);
  const [serverErrors, setServerErrors] = useState<AdminBulkImportValidationErrorItem[]>([]);
  const [serverMessage, setServerMessage] = useState<string | null>(null);

  const validation = useMemo(
    () => validateBulkImportJson(rawJson, courseLessons),
    [rawJson, courseLessons]
  );

  const lessonTitleBySlug = useMemo(
    () => new Map(courseLessons.map((l) => [l.slug.toLowerCase(), l.title])),
    [courseLessons]
  );
  const lessonTitleById = useMemo(
    () => new Map(courseLessons.map((l) => [l.id, l.title])),
    [courseLessons]
  );

  const handleCopyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(EXAM_BULK_IMPORT_JSON_TEMPLATE);
      setCopiedTemplate(true);
      toast.success('الگوی استاندارد JSON در کلیپ‌بورد کپی شد.');
      setTimeout(() => setCopiedTemplate(false), 2000);
    } catch {
      toast.error('امکان کپی خودکار وجود ندارد؛ از دکمه «درج نمونه» استفاده کنید.');
    }
  };

  const handleLoadSample = () => {
    setRawJson(EXAM_BULK_IMPORT_JSON_TEMPLATE);
    setServerErrors([]);
    setServerMessage(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawJson(reader.result);
        setServerErrors([]);
        setServerMessage(null);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleImport = async () => {
    if (
      validation.parseError ||
      validation.errors.length > 0 ||
      validation.validQuestions.length === 0
    ) {
      return;
    }

    setImporting(true);
    setServerErrors([]);
    setServerMessage(null);

    try {
      const res = await adminExamsClient.bulkImportQuestions(examId, validation.validQuestions);
      toast.success(`${formatPersianNumber(res.importedCount)} سوال با موفقیت وارد بانک سوالات شد.`);
      setRawJson('');
      onImported();
      onClose();
    } catch (err) {
      const apiErr = err as Error & {
        details?: { errors?: AdminBulkImportValidationErrorItem[] };
      };
      const rowErrors = Array.isArray(apiErr?.details?.errors) ? apiErr.details.errors : [];
      setServerErrors(rowErrors);
      setServerMessage(apiErr?.message || 'ورود گروهی سوالات ناموفق بود.');
      toast.error('ورود گروهی متوقف شد', apiErr?.message);
    } finally {
      setImporting(false);
    }
  };

  const canSubmit =
    !importing &&
    !validation.parseError &&
    validation.errors.length === 0 &&
    validation.validQuestions.length > 0;

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title="ورود گروهی سوالات با فرمت JSON"
      description="سوالات خود را به‌صورت آرایه JSON یا آبجکت { questions: [...] } وارد کنید. اعتبارسنجی پیش از ثبت به‌صورت زنده انجام می‌شود."
      maxWidthClass="max-w-4xl"
      footer={
        <>
          <AdminButton variant="outline" onClick={onClose} disabled={importing}>
            انصراف
          </AdminButton>
          <AdminButton
            variant="primary"
            onClick={() => void handleImport()}
            disabled={!canSubmit}
            isLoading={importing}
            icon={<Upload className="w-4 h-4" />}
          >
            {validation.validQuestions.length > 0
              ? `ثبت ${formatPersianNumber(validation.validQuestions.length)} سوال معتبر`
              : 'ثبت سوالات'}
          </AdminButton>
        </>
      }
    >
      <div className="space-y-4">
        {/* Quick Actions Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <AdminButton
              variant="outline"
              size="sm"
              onClick={() => void handleCopyTemplate()}
              icon={copiedTemplate ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            >
              {copiedTemplate ? 'الگو کپی شد' : 'کپی الگوی JSON'}
            </AdminButton>

            <AdminButton
              variant="outline"
              size="sm"
              onClick={handleLoadSample}
              icon={<Sparkles className="w-3.5 h-3.5 text-emerald-700" />}
            >
              درج نمونه آماده
            </AdminButton>

            <AdminButton
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              icon={<FileJson className="w-3.5 h-3.5 text-sky-700" />}
            >
              بارگذاری فایل JSON
            </AdminButton>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>

          {courseLessons.length > 0 && (
            <button
              type="button"
              onClick={() => setShowLessonsRef((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>راهنمای lessonSlug درس‌های دوره ({formatPersianNumber(courseLessons.length)})</span>
              {showLessonsRef ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        {/* Optional Collapsible Lesson Slug Reference */}
        {showLessonsRef && courseLessons.length > 0 && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 max-h-40 overflow-y-auto space-y-1.5">
            <p className="text-[11px] font-bold text-emerald-900">
              برای اتصال سوال به درس، مقدار lessonSlug زیر را در JSON قرار دهید (کلیک برای کپی):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {courseLessons.map((lesson) => (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(lesson.slug);
                    toast.info(`اسلاگ «${lesson.slug}» کپی شد.`);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-[11px] text-slate-700 hover:border-emerald-500"
                >
                  <span className="font-medium truncate max-w-[160px]">{lesson.title}</span>
                  <span className="font-mono text-emerald-700" dir="ltr">
                    {lesson.slug}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* JSON Input Textarea */}
        <div className="space-y-1.5">
          <label htmlFor="bulk-import-json" className="block text-xs font-bold text-slate-800">
            محتوای JSON سوالات (حداکثر ۲۰۰ سوال در هر بار)
          </label>
          <textarea
            id="bulk-import-json"
            rows={10}
            value={rawJson}
            onChange={(e) => {
              setRawJson(e.target.value);
              setServerErrors([]);
              setServerMessage(null);
            }}
            dir="ltr"
            placeholder='{ "questions": [ { "type": "single_choice", "prompt": "...", "options": [...], "correctOptionIds": ["a"] } ] }'
            className="w-full rounded-xl border border-slate-300 bg-slate-950 text-slate-100 p-3.5 text-xs font-mono leading-relaxed focus:border-emerald-500 focus:outline-none"
          />
        </div>

        {/* Parse Error */}
        {validation.parseError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span className="font-semibold leading-relaxed">{validation.parseError}</span>
          </div>
        )}

        {/* Validation Errors (Client or Server) */}
        {(validation.errors.length > 0 || serverErrors.length > 0 || serverMessage) && (
          <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-rose-900">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                {serverMessage ||
                  `${formatPersianNumber(validation.errors.length)} خطای اعتبارسنجی شناسایی شد (ثبت گروهی فقط پس از رفع همه خطاها فعال می‌شود):`}
              </span>
            </div>
            <ul className="max-h-40 overflow-y-auto space-y-1 text-xs text-rose-800 pr-5 list-disc">
              {(serverErrors.length > 0 ? serverErrors : validation.errors).map((err, idx) => (
                <li key={`${err.row}-${err.field}-${idx}`}>
                  <strong>ردیف {formatPersianNumber(err.row)}</strong> (
                  <code className="font-mono text-[11px]" dir="ltr">
                    {err.field}
                  </code>
                  ): {err.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Live Validated Preview Table */}
        {validation.validQuestions.length > 0 && (
          <div className="rounded-xl border border-emerald-200 bg-white overflow-hidden">
            <div className="px-4 py-2.5 bg-emerald-50/70 border-b border-emerald-100 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>
                  پیش‌نمایش زنده: {formatPersianNumber(validation.validQuestions.length)} از{' '}
                  {formatPersianNumber(validation.totalRows)} سوال معتبر است
                </span>
              </span>
            </div>
            <div className="max-h-56 overflow-y-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 border-b border-slate-100 sticky top-0">
                  <tr>
                    <th className="py-2 px-3">#</th>
                    <th className="py-2 px-3">نوع</th>
                    <th className="py-2 px-3">متن سوال</th>
                    <th className="py-2 px-3">گزینه‌ها</th>
                    <th className="py-2 px-3">امتیاز</th>
                    <th className="py-2 px-3">درس مرتبط</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {validation.validQuestions.map((q, idx) => {
                    const matchedLesson = q.lessonId
                      ? lessonTitleById.get(q.lessonId)
                      : q.lessonSlug
                        ? lessonTitleBySlug.get(q.lessonSlug.toLowerCase())
                        : null;
                    return (
                      <tr key={idx} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 font-bold text-slate-600">
                          {formatPersianNumber(idx + 1)}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap text-slate-700">
                          {EXAM_QUESTION_TYPE_LABELS[q.type]}
                        </td>
                        <td className="py-2 px-3 max-w-xs truncate text-slate-900 font-medium">
                          {q.prompt}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap text-slate-600">
                          {formatPersianNumber(q.options.length)} گزینه ({formatPersianNumber(q.correctOptionIds.length)} صحیح)
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap font-semibold text-slate-800">
                          {formatPersianNumber(q.points ?? 1)}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap text-slate-500 max-w-[160px] truncate">
                          {matchedLesson || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AdminModal>
  );
}
