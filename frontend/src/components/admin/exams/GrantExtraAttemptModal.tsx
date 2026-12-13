'use client';

import React, { useEffect, useState } from 'react';
import { Gift } from 'lucide-react';
import { AdminField, AdminInput, AdminTextarea } from '../ui/AdminFormFields';
import { AdminButton, AdminModal } from '../ui/AdminPrimitives';
import { useAdminToast } from '../ui/ToastProvider';
import { adminExamsClient } from '../../../lib/exams-client';
import { formatPersianNumber } from '../../../lib/admin/admin-formatters';

interface GrantExtraAttemptModalProps {
  open: boolean;
  onClose: () => void;
  examId: string;
  student: {
    userId: string;
    studentName: string;
    studentPhoneMasked: string;
    currentExtraAttempts: number;
  } | null;
  onGranted: () => void;
}

export default function GrantExtraAttemptModal({
  open,
  onClose,
  examId,
  student,
  onGranted,
}: GrantExtraAttemptModalProps) {
  const toast = useAdminToast();

  const [extraAttempts, setExtraAttempts] = useState('1');
  const [resetCooldown, setResetCooldown] = useState(true);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setExtraAttempts('1');
    setResetCooldown(true);
    setNote('');
    setFormError(null);
  }, [open, student?.userId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student) return;
    setFormError(null);

    const parsedExtra = Number(extraAttempts || 0);
    if (!Number.isInteger(parsedExtra) || parsedExtra < 0 || parsedExtra > 50) {
      setFormError('تعداد فرصت اضافه باید عددی صحیح بین ۰ تا ۵۰ باشد.');
      return;
    }
    if (parsedExtra === 0 && !resetCooldown) {
      setFormError('حداقل باید تعداد فرصت اضافه (> ۰) یا لغو زمان انتظار را انتخاب کنید.');
      return;
    }

    setSaving(true);
    try {
      await adminExamsClient.grantExtraAttempt(examId, {
        userId: student.userId,
        extraAttempts: parsedExtra,
        resetCooldown,
        note: note.trim(),
      });
      toast.success(`تنظیمات فرصت اضافه برای «${student.studentName}» ثبت شد.`);
      onGranted();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ثبت فرصت اضافه ناموفق بود.';
      setFormError(msg);
      toast.error('خطا در اعطای فرصت اضافه', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModal
      open={open && Boolean(student)}
      onClose={onClose}
      title="اعطای فرصت اضافه / لغو زمان انتظار"
      description={
        student
          ? `دانشجو: ${student.studentName} (${student.studentPhoneMasked})`
          : undefined
      }
      maxWidthClass="max-w-lg"
      footer={
        <>
          <AdminButton variant="outline" onClick={onClose} disabled={saving}>
            انصراف
          </AdminButton>
          <AdminButton
            variant="primary"
            type="submit"
            form="grant-extra-attempt-form"
            isLoading={saving}
            icon={<Gift className="w-4 h-4" />}
          >
            ثبت و اعطا
          </AdminButton>
        </>
      }
    >
      <form id="grant-extra-attempt-form" onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
            {formError}
          </div>
        )}

        {student && student.currentExtraAttempts > 0 && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
            تا این لحظه{' '}
            <strong>{formatPersianNumber(student.currentExtraAttempts)} فرصت اضافه</strong> برای این
            دانشجو ثبت شده است. مقدار جدید به فرصت‌های قبلی اضافه خواهد شد.
          </div>
        )}

        <AdminField
          label="تعداد فرصت اضافه جدید"
          htmlFor="grant-extra-count"
          hint="عدد ۱ یک تلاش جدید به سقف مجاز دانشجو اضافه می‌کند (عدد ۰ فقط برای لغو زمان انتظار)."
        >
          <AdminInput
            id="grant-extra-count"
            type="number"
            min={0}
            max={50}
            value={extraAttempts}
            onChange={(e) => setExtraAttempts(e.target.value)}
            className="tabular-nums"
          />
        </AdminField>

        <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs font-semibold text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={resetCooldown}
            onChange={(e) => setResetCooldown(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded accent-[#042A1B]"
          />
          <span className="leading-relaxed">
            لغو فوری زمان انتظار (Cooldown) تا دانشجو بلافاصله بتواند تلاش جدید را شروع کند
          </span>
        </label>

        <AdminField label="یادداشت مدیریتی (اختیاری)" htmlFor="grant-extra-note">
          <AdminTextarea
            id="grant-extra-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="مثلاً: قطعی اینترنت در تلاش اول با تایید پشتیبانی..."
            maxLength={500}
          />
        </AdminField>
      </form>
    </AdminModal>
  );
}
