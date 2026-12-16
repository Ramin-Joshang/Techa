'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  AdminCreatePlacementQuestionDtoSchema,
  type AdminCreatePlacementQuestionDto,
} from '@techa/shared';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  FileJson,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AdminButton, AdminModal } from '../ui/AdminPrimitives';
import { useAdminToast } from '../ui/ToastProvider';
import { formatPersianNumber } from '../../../lib/admin/admin-formatters';
import {
  PLACEMENT_LEVEL_META,
  adminPlacementClient,
} from '../../../lib/roadmaps-placement-client';

interface AvailableSkillItem {
  skillKey: string;
  title: string;
  phaseTitle: string;
}

interface BulkImportPlacementQuestionsModalProps {
  open: boolean;
  onClose: () => void;
  testId: string;
  availableSkills: AvailableSkillItem[];
  onImported: () => void;
}

interface ValidationErrorRow {
  row: number;
  message: string;
}

function buildPlacementJsonTemplate(skills: AvailableSkillItem[]): string {
  const firstSkill = skills[0]?.skillKey || 'html-css';
  const secondSkill = skills[1]?.skillKey || firstSkill;
  return JSON.stringify(
    {
      questions: [
        {
          skillKey: firstSkill,
          level: 'beginner',
          weight: 1,
          prompt: 'کدام تگ HTML برای تعریف عنوان اصلی صفحه (Heading سطح یک) استفاده می‌شود؟',
          options: [
            { id: 'a', text: '<h1>' },
            { id: 'b', text: '<title>' },
            { id: 'c', text: '<header>' },
            { id: 'd', text: '<p>' },
          ],
          correctOptionId: 'a',
          explanation: 'تگ h1 بالاترین سطح عنوان معنایی در بدنه صفحه است.',
        },
        {
          skillKey: secondSkill,
          level: 'intermediate',
          weight: 2,
          prompt: 'خروجی قطعه کد جاوااسکریپت زیر چیست؟',
          codeSnippet: {
            language: 'javascript',
            code: 'const nums = [1, 2, 3];\nconsole.log(nums.filter(n => n > 1).length);',
          },
          options: [
            { id: 'a', text: '1' },
            { id: 'b', text: '2' },
            { id: 'c', text: '3' },
            { id: 'd', text: 'undefined' },
          ],
          correctOptionId: 'b',
          explanation: 'آرایه حاصل شامل [2, 3] بوده و طول آن ۲ است.',
        },
      ],
    },
    null,
    2
  );
}

export default function BulkImportPlacementQuestionsModal({
  open,
  onClose,
  testId,
  availableSkills,
  onImported,
}: BulkImportPlacementQuestionsModalProps) {
  const toast = useAdminToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [rawJson, setRawJson] = useState('');
  const [copiedTemplate, setCopiedTemplate] = useState(false);
  const [importing, setImporting] = useState(false);
  const [serverErrors, setServerErrors] = useState<Array<{ index?: number; message: string }>>([]);
  const [serverMessage, setServerMessage] = useState<string | null>(null);

  const templateString = useMemo(
    () => buildPlacementJsonTemplate(availableSkills),
    [availableSkills]
  );

  const validSkillSet = useMemo(
    () => new Set(availableSkills.map((s) => s.skillKey.toLowerCase())),
    [availableSkills]
  );

  const skillTitleMap = useMemo(
    () => new Map(availableSkills.map((s) => [s.skillKey.toLowerCase(), s.title])),
    [availableSkills]
  );

  const validation = useMemo(() => {
    const trimmed = rawJson.trim();
    if (!trimmed) {
      return {
        parseError: null as string | null,
        errors: [] as ValidationErrorRow[],
        validQuestions: [] as AdminCreatePlacementQuestionDto[],
        totalRows: 0,
      };
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(trimmed);
    } catch (err) {
      return {
        parseError: `ساختار JSON معتبر نیست: ${err instanceof Error ? err.message : 'Syntax Error'}`,
        errors: [] as ValidationErrorRow[],
        validQuestions: [] as AdminCreatePlacementQuestionDto[],
        totalRows: 0,
      };
    }

    const list = Array.isArray(parsedJson)
      ? parsedJson
      : typeof parsedJson === 'object' &&
          parsedJson !== null &&
          Array.isArray((parsedJson as { questions?: unknown[] }).questions)
        ? (parsedJson as { questions: unknown[] }).questions
        : null;

    if (!list) {
      return {
        parseError: 'ساختار ورودی باید آرایه‌ای از سوالات یا آبجکت { "questions": [...] } باشد.',
        errors: [] as ValidationErrorRow[],
        validQuestions: [] as AdminCreatePlacementQuestionDto[],
        totalRows: 0,
      };
    }

    if (list.length === 0) {
      return {
        parseError: 'آرایه سوالات نمی‌تواند خالی باشد.',
        errors: [] as ValidationErrorRow[],
        validQuestions: [] as AdminCreatePlacementQuestionDto[],
        totalRows: 0,
      };
    }

    if (list.length > 150) {
      return {
        parseError: 'حداکثر ۱۵۰ سوال در هر عملیات ورود گروهی مجاز است.',
        errors: [] as ValidationErrorRow[],
        validQuestions: [] as AdminCreatePlacementQuestionDto[],
        totalRows: list.length,
      };
    }

    const errors: ValidationErrorRow[] = [];
    const validQuestions: AdminCreatePlacementQuestionDto[] = [];

    list.forEach((raw, idx) => {
      const res = AdminCreatePlacementQuestionDtoSchema.safeParse(raw);
      if (!res.success) {
        const first = res.error.issues[0];
        errors.push({
          row: idx + 1,
          message: first?.message || 'ساختار سوال نامعتبر است',
        });
        return;
      }

      const sk = res.data.skillKey.toLowerCase();
      if (validSkillSet.size > 0 && !validSkillSet.has(sk)) {
        errors.push({
          row: idx + 1,
          message: `کلید مهارت «${sk}» در گره‌های نقشه راه متصل وجود ندارد.`,
        });
        return;
      }

      validQuestions.push({ ...res.data, skillKey: sk });
    });

    return {
      parseError: null,
      errors,
      validQuestions,
      totalRows: list.length,
    };
  }, [rawJson, validSkillSet]);

  const handleCopyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(templateString);
      setCopiedTemplate(true);
      toast.success('الگوی JSON کپی شد.');
      setTimeout(() => setCopiedTemplate(false), 2000);
    } catch {
      toast.error('امکان کپی خودکار وجود ندارد؛ از دکمه «درج نمونه آماده» استفاده کنید.');
    }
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
      const res = await adminPlacementClient.bulkImportQuestions(testId, validation.validQuestions);
      toast.success(`${formatPersianNumber(res.importedCount)} سوال تعیین سطح با موفقیت ثبت شد.`);
      setRawJson('');
      onImported();
      onClose();
    } catch (err) {
      const apiErr = err as Error & {
        details?: Array<{ index?: number; message: string }>;
      };
      setServerErrors(Array.isArray(apiErr?.details) ? apiErr.details : []);
      setServerMessage(apiErr?.message || 'ایمپورت گروهی سوالات ناموفق بود.');
      toast.error('ایمپورت گروهی ناموفق بود', apiErr?.message);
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
      title="ورود گروهی سوالات تعیین سطح (JSON Bulk Import)"
      description="سوالات تعیین سطح را با کلید مهارت (skillKey) منطبق بر گره‌های نقشه راه وارد کنید."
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
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <AdminButton
              variant="outline"
              size="sm"
              onClick={() => void handleCopyTemplate()}
              icon={
                copiedTemplate ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )
              }
            >
              {copiedTemplate ? 'الگو کپی شد' : 'کپی الگوی JSON'}
            </AdminButton>

            <AdminButton
              variant="outline"
              size="sm"
              onClick={() => {
                setRawJson(templateString);
                setServerErrors([]);
                setServerMessage(null);
              }}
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
        </div>

        {/* Click-to-copy Roadmap SkillKeys Reference */}
        {availableSkills.length > 0 && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-950">
              <Compass className="w-3.5 h-3.5 text-emerald-700" />
              <span>
                کلید مهارت‌های مجاز در نقشه راه متصل (روی هر کلید کلیک کنید تا کپی شود):
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
              {availableSkills.map((sk) => (
                <button
                  key={sk.skillKey}
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(sk.skillKey);
                    toast.info(`کلید مهارت «${sk.skillKey}» کپی شد.`);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-[11px] text-slate-700 hover:border-emerald-500 transition-colors"
                >
                  <span className="font-medium truncate max-w-[150px]">{sk.title}</span>
                  <code className="font-mono text-emerald-700 font-bold" dir="ltr">
                    {sk.skillKey}
                  </code>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* JSON Textarea */}
        <div className="space-y-1.5">
          <label htmlFor="placement-bulk-json" className="block text-xs font-bold text-slate-800">
            محتوای JSON سوالات (حداکثر ۱۵۰ سوال)
          </label>
          <textarea
            id="placement-bulk-json"
            rows={9}
            dir="ltr"
            value={rawJson}
            onChange={(e) => {
              setRawJson(e.target.value);
              setServerErrors([]);
              setServerMessage(null);
            }}
            placeholder='{ "questions": [ { "skillKey": "html-css", "level": "beginner", "prompt": "...", "options": [...], "correctOptionId": "a" } ] }'
            className="w-full rounded-xl border border-slate-300 bg-slate-950 text-slate-100 p-3.5 text-xs font-mono leading-relaxed focus:border-emerald-500 focus:outline-none"
          />
        </div>

        {/* Parse / Validation Errors */}
        {validation.parseError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span className="font-semibold">{validation.parseError}</span>
          </div>
        )}

        {(validation.errors.length > 0 || serverErrors.length > 0 || serverMessage) && (
          <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-rose-900">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                {serverMessage ||
                  `${formatPersianNumber(validation.errors.length)} خطا شناسایی شد:`}
              </span>
            </div>
            <ul className="max-h-36 overflow-y-auto space-y-1 text-xs text-rose-800 pr-5 list-disc">
              {serverErrors.length > 0
                ? serverErrors.map((err, idx) => <li key={idx}>{err.message}</li>)
                : validation.errors.map((err, idx) => (
                    <li key={idx}>
                      <strong>ردیف {formatPersianNumber(err.row)}:</strong> {err.message}
                    </li>
                  ))}
            </ul>
          </div>
        )}

        {/* Live Validated Preview */}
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
            <div className="max-h-52 overflow-y-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 border-b border-slate-100 sticky top-0">
                  <tr>
                    <th className="py-2 px-3">#</th>
                    <th className="py-2 px-3">مهارت (skillKey)</th>
                    <th className="py-2 px-3">سطح</th>
                    <th className="py-2 px-3">متن سوال</th>
                    <th className="py-2 px-3">گزینه‌ها</th>
                    <th className="py-2 px-3">وزن</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {validation.validQuestions.map((q, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-bold text-slate-600">
                        {formatPersianNumber(idx + 1)}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span className="font-semibold text-emerald-800">
                          {skillTitleMap.get(q.skillKey) || q.skillKey}
                        </span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-700">
                        {PLACEMENT_LEVEL_META[q.level].shortLabel}
                      </td>
                      <td className="py-2 px-3 max-w-xs truncate text-slate-900 font-medium">
                        {q.prompt}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-600">
                        {formatPersianNumber(q.options.length)} گزینه (صحیح: {q.correctOptionId})
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-bold text-slate-800">
                        {formatPersianNumber(q.weight ?? 1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AdminModal>
  );
}
