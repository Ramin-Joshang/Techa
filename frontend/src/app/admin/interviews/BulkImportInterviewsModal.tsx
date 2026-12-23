'use client';

import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, FileJson, Upload } from 'lucide-react';
import type { AdminBulkImportResultDto } from '@techa/shared';
import { adminInterviewClient, formatFaNumber } from '../../../lib/interview-client';
import { AdminButton, AdminModal } from '../../../components/admin/ui/AdminPrimitives';
import { useAdminToast } from '../../../components/admin/ui/ToastProvider';

interface RowErrorItem {
  row: number;
  errors: string[];
}

interface BulkImportInterviewsModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => Promise<void> | void;
}

const SAMPLE_JSON_TEMPLATE = JSON.stringify(
  [
    {
      slug: 'js-event-loop-microtask-order',
      title: 'ترتیب اجرای setTimeout و Promise در Event Loop چیست؟',
      summary: 'بررسی تفاوت Macrotask Queue و Microtask Queue در جاوااسکریپت و پیش‌بینی خروجی کد.',
      category: 'javascript',
      phase: 'phase_3_live_coding',
      seniority: 'mid',
      questionType: 'output_prediction',
      accessPolicy: 'free',
      isHot: true,
      isPublished: true,
      order: 10,
      tags: ['event-loop', 'promise', 'microtask'],
      relatedCourseSlugs: [],
      prompt: 'خروجی قطعه کد زیر در کنسول چیست و چرا به این ترتیب چاپ می‌شود؟',
      codeSnippet: {
        language: 'javascript',
        code: 'console.log("1");\nsetTimeout(() => console.log("2"), 0);\nPromise.resolve().then(() => console.log("3"));\nconsole.log("4");',
      },
      starterCode: {
        html: '',
        css: '',
        js: 'console.log("1");\nsetTimeout(() => console.log("2"), 0);\nPromise.resolve().then(() => console.log("3"));\nconsole.log("4");',
      },
      quickAnswer30s:
        'خروجی به ترتیب 1، 4، 3 و 2 است. ابتدا کدهای همزمان اجرا می‌شوند، سپس صف Microtask (مثل Promise.then) کاملاً خالی می‌شود و بعد نوبت به صف Macrotask (مثل setTimeout) می‌رسد.',
      deepExplanation:
        'موتور جاوااسکریپت پس از اتمام اجرای Call Stack، همیشه قبل از اجرای تسک بعدی از Macrotask Queue، تمام تسک‌های موجود در Microtask Queue را تخلیه می‌کند.',
      followUpTraps: [
        {
          question: 'اگر درون یک Promise.then یک Promise.then جدید ایجاد شود چه اتفاقی می‌افتد؟',
          idealAnswer: 'همچنان در همان چرخه Microtask قبل از setTimeout اجرا می‌شود.',
        },
      ],
      commonMistakes: ['تصور اینکه setTimeout با تاخیر صفر بلافاصله پس از کد همزمان اجرا می‌شود.'],
      expectedOutput: '1\n4\n3\n2',
    },
  ],
  null,
  2
);

export default function BulkImportInterviewsModal({
  open,
  onClose,
  onImported,
}: BulkImportInterviewsModalProps) {
  const toast = useAdminToast();
  const [jsonText, setJsonText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<RowErrorItem[]>([]);
  const [result, setResult] = useState<AdminBulkImportResultDto | null>(null);

  const resetState = () => {
    setErrorMsg(null);
    setRowErrors([]);
    setResult(null);
  };

  const handleLoadSample = () => {
    resetState();
    setJsonText(SAMPLE_JSON_TEMPLATE);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    resetState();
    try {
      const text = await file.text();
      setJsonText(text);
    } catch {
      setErrorMsg('خواندن فایل JSON ناموفق بود.');
    }
    e.target.value = '';
  };

  const handleImport = async () => {
    resetState();
    if (!jsonText.trim()) {
      setErrorMsg('لطفاً یک آرایه JSON معتبر از سوالات وارد کنید.');
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? `ساختار JSON نامعتبر است: ${err.message}` : 'ساختار JSON نامعتبر است.'
      );
      return;
    }

    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { questions?: unknown[] }).questions)
        ? (parsed as { questions: unknown[] }).questions
        : null;

    if (!list || list.length === 0) {
      setErrorMsg('JSON باید یک آرایه غیرخالی از سوالات (یا آبجکت دارای کلید questions) باشد.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminInterviewClient.bulkImport(list);
      setResult(res);
      toast.success(`${formatFaNumber(res.importedCount)} سوال مصاحبه با موفقیت وارد شد.`);
      await onImported();
    } catch (err: unknown) {
      const apiErr = err as {
        message?: string;
        details?: { rowErrors?: RowErrorItem[] };
        data?: { details?: { rowErrors?: RowErrorItem[] }; rowErrors?: RowErrorItem[] };
      };
      const extractedRows =
        apiErr?.details?.rowErrors ||
        apiErr?.data?.details?.rowErrors ||
        apiErr?.data?.rowErrors ||
        [];
      if (Array.isArray(extractedRows) && extractedRows.length > 0) {
        setRowErrors(extractedRows);
      }
      setErrorMsg(apiErr?.message || 'ورود گروهی سوالات ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title="ورود گروهی سوالات مصاحبه (Bulk JSON Import)"
      description="حداکثر ۲۰۰ سوال در هر نوبت وارد کنید. می‌توانید از relatedCourseSlugs و relatedLessonSlug برای اتصال خودکار به دوره‌ها و درس‌ها استفاده کنید."
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <AdminButton variant="outline" onClick={onClose} disabled={submitting}>
            بستن
          </AdminButton>
          <AdminButton
            variant="primary"
            isLoading={submitting}
            onClick={() => void handleImport()}
            icon={<Upload className="w-4 h-4" />}
          >
            اعتبارسنجی و ورود سوالات
          </AdminButton>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 transition-colors"
            >
              <FileJson className="w-3.5 h-3.5 text-emerald-700" />
              <span>بارگذاری نمونه JSON</span>
            </button>

            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" />
              <span>انتخاب فایل .json</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleFileUpload(e)}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <textarea
          dir="ltr"
          rows={12}
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
          placeholder='[ { "title": "...", "category": "javascript", "phase": "phase_1_screening", ... } ]'
          className="w-full rounded-xl border border-slate-300 bg-slate-950 text-emerald-100 font-mono text-xs p-3.5 leading-6 focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            {rowErrors.length > 0 && (
              <ul className="space-y-1.5 max-h-40 overflow-y-auto text-xs text-rose-900 pr-2">
                {rowErrors.map((re) => (
                  <li key={re.row} className="bg-white/70 rounded-lg px-3 py-1.5 border border-rose-200/70">
                    <span className="font-black">ردیف {formatFaNumber(re.row)}:</span>{' '}
                    <span dir="ltr" className="font-mono text-[11px]">
                      {re.errors.join(' | ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {result && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>{formatFaNumber(result.importedCount)} سوال با موفقیت وارد سیستم شد.</span>
            </div>
            <ul className="max-h-32 overflow-y-auto space-y-1 text-xs text-emerald-900 pr-2">
              {result.items.slice(0, 20).map((it) => (
                <li key={it.id} className="truncate">
                  • {it.title}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </AdminModal>
  );
}
