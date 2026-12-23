'use client';

import React, { useEffect, useState } from 'react';
import type {
  AdminCreatePlacementTestDto,
  AdminPlacementTestDto,
  AdminRoadmapDto,
} from '@techa/shared';
import { Gift, Save, Sparkles } from 'lucide-react';
import { AdminField, AdminInput, AdminSelect, AdminTextarea } from '../ui/AdminFormFields';
import { AdminButton, AdminModal } from '../ui/AdminPrimitives';
import { useAdminToast } from '../ui/ToastProvider';
import { adminPlacementClient } from '../../../lib/roadmaps-placement-client';

interface PlacementTestFormModalProps {
  open: boolean;
  onClose: () => void;
  editingTest: AdminPlacementTestDto | null;
  roadmaps: AdminRoadmapDto[];
  defaultRoadmapId?: string;
  onSaved: (saved: AdminPlacementTestDto) => void;
}

function slugifyTestTitle(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-_]+/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (cleaned.length >= 2) return cleaned.slice(0, 64);
  return `placement-${Math.random().toString(36).slice(2, 6)}`;
}

export default function PlacementTestFormModal({
  open,
  onClose,
  editingTest,
  roadmaps,
  defaultRoadmapId = '',
  onSaved,
}: PlacementTestFormModalProps) {
  const toast = useAdminToast();
  const isEditing = Boolean(editingTest);

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [roadmapId, setRoadmapId] = useState('');
  const [description, setDescription] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState('10');
  const [maxQuestionsPerAttempt, setMaxQuestionsPerAttempt] = useState('18');
  const [retakeCooldownHours, setRetakeCooldownHours] = useState('24');
  const [intermediateMinPercent, setIntermediateMinPercent] = useState('45');
  const [advancedMinPercent, setAdvancedMinPercent] = useState('78');
  const [allowZeroExperienceFastTrack, setAllowZeroExperienceFastTrack] = useState(true);
  const [isPublished, setIsPublished] = useState(false);

  // Welcome reward coupon config
  const [couponEnabled, setCouponEnabled] = useState(false);
  const [couponDiscountPercent, setCouponDiscountPercent] = useState('15');
  const [couponMaxAmount, setCouponMaxAmount] = useState('');
  const [couponValidHours, setCouponValidHours] = useState('48');
  const [couponPrefix, setCouponPrefix] = useState('TECHA-PL');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);

    if (editingTest) {
      setTitle(editingTest.title);
      setSlug(editingTest.slug);
      setRoadmapId(editingTest.roadmapId);
      setDescription(editingTest.description || '');
      setEstimatedMinutes(String(editingTest.estimatedMinutes ?? 10));
      setMaxQuestionsPerAttempt(String(editingTest.maxQuestionsPerAttempt ?? 18));
      setRetakeCooldownHours(String(editingTest.retakeCooldownHours ?? 24));
      setIntermediateMinPercent(String(editingTest.levelThresholds?.intermediateMinPercent ?? 45));
      setAdvancedMinPercent(String(editingTest.levelThresholds?.advancedMinPercent ?? 78));
      setAllowZeroExperienceFastTrack(Boolean(editingTest.allowZeroExperienceFastTrack));
      setIsPublished(Boolean(editingTest.isPublished));

      const rc = editingTest.rewardCouponConfig;
      setCouponEnabled(Boolean(rc?.enabled));
      setCouponDiscountPercent(String(rc?.discountPercent ?? 15));
      setCouponMaxAmount(rc?.maxDiscountAmount ? String(rc.maxDiscountAmount) : '');
      setCouponValidHours(String(rc?.validHours ?? 48));
      setCouponPrefix(rc?.codePrefix || 'TECHA-PL');
    } else {
      setTitle('');
      setSlug('');
      setRoadmapId(defaultRoadmapId || roadmaps[0]?.id || '');
      setDescription('');
      setEstimatedMinutes('10');
      setMaxQuestionsPerAttempt('18');
      setRetakeCooldownHours('24');
      setIntermediateMinPercent('45');
      setAdvancedMinPercent('78');
      setAllowZeroExperienceFastTrack(true);
      setIsPublished(false);

      setCouponEnabled(false);
      setCouponDiscountPercent('15');
      setCouponMaxAmount('');
      setCouponValidHours('48');
      setCouponPrefix('TECHA-PL');
    }
  }, [open, editingTest, defaultRoadmapId, roadmaps]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedTitle = title.trim();
    const trimmedSlug = slug.trim().toLowerCase();

    if (trimmedTitle.length < 3) {
      setFormError('عنوان آزمون تعیین سطح باید حداقل ۳ کاراکتر باشد.');
      return;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(trimmedSlug)) {
      setFormError('اسلاگ باید فقط شامل حروف کوچک انگلیسی، عدد و خط تیره باشد.');
      return;
    }
    if (!roadmapId) {
      setFormError('اتصال به یک نقشه راه الزامی است.');
      return;
    }

    const intMin = parseInt(intermediateMinPercent, 10) || 45;
    const advMin = parseInt(advancedMinPercent, 10) || 78;
    if (advMin <= intMin) {
      setFormError('حد نصاب سطح پیشرفته باید بیشتر از سطح متوسط باشد.');
      return;
    }

    const trimmedPrefix = couponPrefix.trim().toUpperCase() || 'TECHA-PL';
    if (couponEnabled && !/^[A-Z0-9_-]{2,12}$/.test(trimmedPrefix)) {
      setFormError('پیشوند کد تخفیف باید ۲ تا ۱۲ کاراکتر انگلیسی، عدد یا خط تیره باشد.');
      return;
    }

    const parsedMaxDiscount = couponMaxAmount.trim() ? parseInt(couponMaxAmount.trim(), 10) : null;
    if (
      couponEnabled &&
      parsedMaxDiscount !== null &&
      (!Number.isFinite(parsedMaxDiscount) || parsedMaxDiscount <= 0)
    ) {
      setFormError('سقف تخفیف تومانی باید عدد مثبت باشد یا خالی بماند.');
      return;
    }

    const payload: AdminCreatePlacementTestDto = {
      title: trimmedTitle,
      slug: trimmedSlug,
      roadmapId,
      description: description.trim(),
      estimatedMinutes: Math.min(120, Math.max(1, parseInt(estimatedMinutes, 10) || 10)),
      maxQuestionsPerAttempt: Math.min(60, Math.max(1, parseInt(maxQuestionsPerAttempt, 10) || 18)),
      retakeCooldownHours: Math.min(720, Math.max(0, parseInt(retakeCooldownHours, 10) || 0)),
      allowZeroExperienceFastTrack,
      levelThresholds: {
        intermediateMinPercent: Math.min(95, Math.max(10, intMin)),
        advancedMinPercent: Math.min(100, Math.max(20, advMin)),
      },
      rewardCouponConfig: {
        enabled: couponEnabled,
        discountPercent: Math.min(100, Math.max(1, parseInt(couponDiscountPercent, 10) || 15)),
        maxDiscountAmount: parsedMaxDiscount,
        validHours: Math.min(720, Math.max(1, parseInt(couponValidHours, 10) || 48)),
        codePrefix: trimmedPrefix,
      },
      isPublished,
    };

    setSaving(true);
    try {
      const saved =
        isEditing && editingTest
          ? await adminPlacementClient.updateTest(editingTest.id, payload)
          : await adminPlacementClient.createTest(payload);
      toast.success(
        isEditing ? 'تنظیمات آزمون تعیین سطح بروزرسانی شد.' : 'آزمون تعیین سطح جدید ایجاد شد.'
      );
      onSaved(saved);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در ذخیره آزمون تعیین سطح.';
      setFormError(msg);
      toast.error('ذخیره‌سازی ناموفق بود', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={isEditing ? 'ویرایش آزمون تعیین سطح' : 'ایجاد آزمون تعیین سطح جدید'}
      description="تنظیمات مسیر متصل، حد نصاب سطوح مهارتی و پیکربندی کد تخفیف خوش‌آمدگویی."
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <AdminButton variant="outline" onClick={onClose} disabled={saving}>
            انصراف
          </AdminButton>
          <AdminButton
            type="submit"
            form="placement-test-form"
            variant="primary"
            isLoading={saving}
            icon={<Save className="w-4 h-4" />}
          >
            {isEditing ? 'ذخیره تغییرات' : 'ایجاد آزمون'}
          </AdminButton>
        </>
      }
    >
      <form id="placement-test-form" onSubmit={handleSubmit} className="space-y-5">
        {formError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <AdminField label="عنوان آزمون تعیین سطح" htmlFor="pt-title" required>
            <AdminInput
              id="pt-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثلاً: آزمون تعیین سطح توسعه‌دهنده فرانت‌اند"
              required
            />
          </AdminField>

          <AdminField label="اسلاگ یکتا (URL)" htmlFor="pt-slug" required>
            <div className="flex gap-1.5">
              <AdminInput
                id="pt-slug"
                dir="ltr"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="frontend-placement"
                className="font-mono text-left"
                required
              />
              {!isEditing && (
                <AdminButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSlug(slugifyTestTitle(title))}
                  title="تولید خودکار اسلاگ"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                </AdminButton>
              )}
            </div>
          </AdminField>
        </div>

        <AdminField
          label="نقشه راه متصل"
          htmlFor="pt-roadmap"
          required
          hint="سوالات این آزمون بر اساس skillKey گره‌های این نقشه راه دسته‌بندی و ارزیابی می‌شوند."
        >
          <AdminSelect
            id="pt-roadmap"
            value={roadmapId}
            onChange={(e) => setRoadmapId(e.target.value)}
            required
          >
            <option value="">انتخاب نقشه راه...</option>
            {roadmaps.map((rm) => (
              <option key={rm.id} value={rm.id}>
                {rm.title} ({rm.isPublished ? 'منتشرشده' : 'پیش‌نویس'})
              </option>
            ))}
          </AdminSelect>
        </AdminField>

        <AdminField label="توضیحات معرفی آزمون" htmlFor="pt-desc">
          <AdminTextarea
            id="pt-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="توضیح کوتاه درباره مهارت‌هایی که در این آزمون سنجیده می‌شوند..."
          />
        </AdminField>

        {/* Numeric Sizing & Thresholds */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <AdminField label="زمان تخمینی (دقیقه)" htmlFor="pt-minutes">
            <AdminInput
              id="pt-minutes"
              type="number"
              min={1}
              max={120}
              dir="ltr"
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(e.target.value)}
            />
          </AdminField>

          <AdminField label="حداکثر سوال هر آزمون" htmlFor="pt-max-q">
            <AdminInput
              id="pt-max-q"
              type="number"
              min={1}
              max={60}
              dir="ltr"
              value={maxQuestionsPerAttempt}
              onChange={(e) => setMaxQuestionsPerAttempt(e.target.value)}
            />
          </AdminField>

          <AdminField label="فاصله تکرار (ساعت)" htmlFor="pt-cooldown">
            <AdminInput
              id="pt-cooldown"
              type="number"
              min={0}
              max={720}
              dir="ltr"
              value={retakeCooldownHours}
              onChange={(e) => setRetakeCooldownHours(e.target.value)}
            />
          </AdminField>

          <AdminField label="حد نصاب متوسط (٪)" htmlFor="pt-int-min">
            <AdminInput
              id="pt-int-min"
              type="number"
              min={10}
              max={95}
              dir="ltr"
              value={intermediateMinPercent}
              onChange={(e) => setIntermediateMinPercent(e.target.value)}
            />
          </AdminField>

          <AdminField label="حد نصاب پیشرفته (٪)" htmlFor="pt-adv-min">
            <AdminInput
              id="pt-adv-min"
              type="number"
              min={20}
              max={100}
              dir="ltr"
              value={advancedMinPercent}
              onChange={(e) => setAdvancedMinPercent(e.target.value)}
            />
          </AdminField>
        </div>

        {/* Welcome Reward Coupon Config */}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-950">
              <Gift className="w-4 h-4 text-emerald-700" />
              <span>کد تخفیف شخصی خوش‌آمدگویی (اختیاری)</span>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-emerald-900">
              <input
                type="checkbox"
                checked={couponEnabled}
                onChange={(e) => setCouponEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-emerald-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>صدور خودکار کد تخفیف پس از تعیین سطح</span>
            </label>
          </div>

          <p className="text-[11px] leading-5 text-emerald-900/80">
            با فعال‌بودن این گزینه، هم در آزمون عادی و هم در حالت «شروع از صفر» یک کد تخفیف شخصی
            صادر و به‌صورت اعلان درون‌برنامه‌ای به کاربر ارسال می‌شود. اگر دوره پیشنهادی رایگان یا
            قبلاً خریداری شده باشد، کد به‌صورت خودکار روی دوره‌های پولی بعدی یا کل دوره‌های این نقشه
            راه معتبر خواهد بود.
          </p>

          {couponEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-1">
              <AdminField label="درصد تخفیف (٪)" htmlFor="pt-cp-pct">
                <AdminInput
                  id="pt-cp-pct"
                  type="number"
                  min={1}
                  max={100}
                  dir="ltr"
                  value={couponDiscountPercent}
                  onChange={(e) => setCouponDiscountPercent(e.target.value)}
                />
              </AdminField>

              <AdminField label="سقف مبلغ (تومان - اختیاری)" htmlFor="pt-cp-max">
                <AdminInput
                  id="pt-cp-max"
                  type="number"
                  min={1000}
                  dir="ltr"
                  value={couponMaxAmount}
                  onChange={(e) => setCouponMaxAmount(e.target.value)}
                  placeholder="بدون سقف"
                />
              </AdminField>

              <AdminField label="مهلت اعتبار (ساعت)" htmlFor="pt-cp-hours">
                <AdminInput
                  id="pt-cp-hours"
                  type="number"
                  min={1}
                  max={720}
                  dir="ltr"
                  value={couponValidHours}
                  onChange={(e) => setCouponValidHours(e.target.value)}
                />
              </AdminField>

              <AdminField label="پیشوند کد تخفیف" htmlFor="pt-cp-prefix">
                <AdminInput
                  id="pt-cp-prefix"
                  dir="ltr"
                  maxLength={12}
                  value={couponPrefix}
                  onChange={(e) => setCouponPrefix(e.target.value.toUpperCase())}
                  className="font-mono text-left"
                />
              </AdminField>
            </div>
          )}
        </div>

        {/* Behavioral Checkboxes */}
        <div className="flex flex-wrap items-center gap-6 pt-1">
          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={allowZeroExperienceFastTrack}
              onChange={(e) => setAllowZeroExperienceFastTrack(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>فعال‌بودن مسیر سریع «کاملاً از صفر شروع می‌کنم»</span>
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>انتشار عمومی آزمون</span>
          </label>
        </div>
      </form>
    </AdminModal>
  );
}
