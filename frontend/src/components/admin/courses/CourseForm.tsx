'use client';

import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Sparkles } from 'lucide-react';
import {
  AdminCreateCourseDto,
  AdminCreateCourseDtoSchema,
  COURSE_LEVELS,
  CourseIcon,
  CourseLevel,
  SeoMetadata,
  computeCoursePricing,
} from '@techa/shared';
import {
  COURSE_LEVEL_LABELS,
  formatPersianNumber,
  resolvePreviewMediaUrl,
  toSafeSlug,
} from '../../../lib/admin/admin-formatters';
import { formatToman } from '../../../lib/commerce-client';
import { AdminCourseDto } from '../../../lib/admin/admin-types';
import { MediaPickerModal } from '../media/MediaPickerModal';
import { SeoFieldsSection } from '../shared/SeoFieldsSection';
import { AdminButton } from '../ui/AdminPrimitives';
import {
  AdminField,
  AdminInput,
  AdminSelect,
  AdminStringListInput,
  AdminTextarea,
} from '../ui/AdminFormFields';

const SYSTEM_ICON_PRESETS = [
  { value: 'lucide:code-2', label: 'کدنویسی (lucide:code-2)' },
  { value: 'lucide:terminal', label: 'ترمینال (lucide:terminal)' },
  { value: 'lucide:layers', label: 'معماری و لایه‌ها (lucide:layers)' },
  { value: 'lucide:globe', label: 'وب (lucide:globe)' },
  { value: 'lucide:database', label: 'دیتابیس (lucide:database)' },
  { value: 'lucide:cpu', label: 'مهندسی سیستم (lucide:cpu)' },
  { value: 'lucide:book-open', label: 'مستندات (lucide:book-open)' },
];

export interface CourseFormValues {
  title: string;
  slug: string;
  summary: string;
  description: string;
  level: CourseLevel;
  order: number;
  price: number;
  discountPrice: number | null;
  isFree: boolean;
  icon: CourseIcon;
  coverStorageKey?: string;
  tags: string[];
  prerequisites: string[];
  targetAudience: string[];
  seo: SeoMetadata;
  changeSummary?: string;
}

export function courseDtoToFormValues(course?: AdminCourseDto | null): CourseFormValues {
  if (!course) {
    return {
      title: '',
      slug: '',
      summary: '',
      description: '',
      level: 'beginner',
      order: 0,
      price: 0,
      discountPrice: null,
      isFree: true,
      icon: { kind: 'system', name: 'lucide:code-2' },
      coverStorageKey: undefined,
      tags: [],
      prerequisites: [],
      targetAudience: [],
      seo: {
        metaTitle: '',
        metaDescription: '',
      },
      changeSummary: '',
    };
  }

  const pricing = computeCoursePricing({
    price: course.price,
    discountPrice: course.discountPrice,
    isFree: course.isFree,
  });

  return {
    title: course.title,
    slug: course.slug,
    summary: course.summary,
    description: course.description,
    level: course.level,
    order: course.order ?? 0,
    price: pricing.price,
    discountPrice: pricing.discountPrice,
    isFree: pricing.isFree,
    icon: course.icon,
    coverStorageKey: course.coverStorageKey,
    tags: [...(course.tags || [])],
    prerequisites: [...(course.prerequisites || [])],
    targetAudience: [...(course.targetAudience || [])],
    seo: {
      metaTitle: course.seo?.metaTitle || '',
      metaDescription: course.seo?.metaDescription || '',
      canonicalUrlOverride: course.seo?.canonicalUrlOverride,
      ogImageStorageKey: course.seo?.ogImageStorageKey,
    },
    changeSummary: '',
  };
}

export function CourseForm({
  values,
  onChange,
  onSubmit,
  submitting,
  submitLabel,
  readOnly = false,
  isEdit = false,
}: {
  values: CourseFormValues;
  onChange: (next: CourseFormValues) => void;
  onSubmit: (cleanedDto: AdminCreateCourseDto) => Promise<void>;
  submitting: boolean;
  submitLabel: string;
  readOnly?: boolean;
  isEdit?: boolean;
}) {
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pickerTarget, setPickerTarget] = useState<'cover' | 'icon' | null>(null);
  const formTopRef = useRef<HTMLDivElement>(null);

  const FIELD_LABELS: Record<string, string> = {
    title: 'عنوان دوره',
    slug: 'اسلاگ URL',
    summary: 'خلاصه کوتاه دوره',
    description: 'توضیحات کامل دوره',
    level: 'سطح دوره',
    order: 'ترتیب نمایش',
    price: 'قیمت اصلی دوره (تومان)',
    discountPrice: 'قیمت با تخفیف (تومان)',
    isFree: 'رایگان بودن دوره',
    tags: 'برچسب‌ها (Tags)',
    prerequisites: 'پیش‌نیازها',
    targetAudience: 'مخاطبان هدف',
    coverStorageKey: 'تصویر کاور دوره',
    'icon.name': 'شناسه آیکون سیستمی',
    'icon.storageKey': 'آیکون رسانه‌ای',
    'seo.metaTitle': 'عنوان سئو (Meta Title)',
    'seo.metaDescription': 'توضیحات سئو (Meta Description)',
    'seo.canonicalUrlOverride': 'آدرس Canonical',
    'seo.ogImageStorageKey': 'تصویر Open Graph',
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});

    const normalizedTags = Array.from(
      new Set(
        values.tags
          .map((t) => toSafeSlug(t) || t.trim().toLowerCase())
          .filter(Boolean)
      )
    );

    const normalizedPrice = values.isFree
      ? 0
      : Number.isFinite(values.price)
        ? Math.max(0, Math.trunc(values.price))
        : 0;
    const effectiveIsFree = values.isFree || normalizedPrice === 0;
    const normalizedDiscount =
      effectiveIsFree || values.discountPrice === null || !Number.isFinite(values.discountPrice)
        ? null
        : Math.max(0, Math.trunc(values.discountPrice));

    const payload: AdminCreateCourseDto = {
      title: values.title.trim(),
      slug: values.slug.trim().toLowerCase(),
      summary: values.summary.trim(),
      description: values.description.trim(),
      level: values.level,
      order: Number.isFinite(values.order) ? Math.max(0, Math.trunc(values.order)) : 0,
      price: normalizedPrice,
      discountPrice: normalizedDiscount,
      isFree: effectiveIsFree,
      icon: values.icon,
      coverStorageKey: values.coverStorageKey?.trim() || undefined,
      tags: normalizedTags,
      prerequisites: values.prerequisites.map((p) => p.trim()).filter(Boolean),
      targetAudience: values.targetAudience.map((a) => a.trim()).filter(Boolean),
      seo: {
        metaTitle: values.seo.metaTitle.trim() || values.title.trim().slice(0, 100),
        metaDescription: values.seo.metaDescription.trim() || values.summary.trim().slice(0, 300),
        canonicalUrlOverride: values.seo.canonicalUrlOverride?.trim() || undefined,
        ogImageStorageKey: values.seo.ogImageStorageKey?.trim() || undefined,
      },
      changeSummary: values.changeSummary?.trim() || undefined,
    };

    const parsed = AdminCreateCourseDtoSchema.safeParse(payload);
    if (!parsed.success) {
      const nextErrs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const rawKey = issue.path.join('.');
        const normalizedKey = rawKey.startsWith('tags.')
          ? 'tags'
          : rawKey.startsWith('prerequisites.')
            ? 'prerequisites'
            : rawKey.startsWith('targetAudience.')
              ? 'targetAudience'
              : rawKey || 'form';
        if (!nextErrs[normalizedKey]) {
          nextErrs[normalizedKey] = issue.message;
        }
      }
      setFieldErrors(nextErrs);
      formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    await onSubmit(parsed.data);
  };

  const coverPreview = resolvePreviewMediaUrl(values.coverStorageKey);

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      <div ref={formTopRef} />
      {Object.keys(fieldErrors).length > 0 && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-800 space-y-2"
        >
          <p className="font-bold">لطفاً خطاهای مشخص‌شده در فرم را برطرف کنید:</p>
          <ul className="list-disc pr-5 space-y-1">
            {Object.entries(fieldErrors).map(([key, msg]) => (
              <li key={key}>
                <strong className="font-semibold">{FIELD_LABELS[key] || key}:</strong>{' '}
                <span>{msg}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Basic Info Card */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
          اطلاعات پایه دوره
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <AdminField
            label="عنوان دوره"
            required
            counter={`${values.title.length}/150`}
            error={fieldErrors.title}
          >
            <AdminInput
              value={values.title}
              maxLength={150}
              disabled={readOnly}
              hasError={Boolean(fieldErrors.title)}
              onChange={(e) => onChange({ ...values, title: e.target.value })}
              placeholder="مثال: آموزش جامع Next.js 16"
            />
          </AdminField>

          <AdminField
            label="اسلاگ URL (انگلیسی، حروف کوچک و خط تیره)"
            required
            error={fieldErrors.slug}
          >
            <div className="flex gap-2">
              <AdminInput
                dir="ltr"
                className="font-mono text-xs"
                value={values.slug}
                maxLength={100}
                disabled={readOnly}
                hasError={Boolean(fieldErrors.slug)}
                onChange={(e) => onChange({ ...values, slug: e.target.value })}
                placeholder="nextjs-16-mastery"
              />
              {!isEdit && !readOnly && (
                <AdminButton
                  variant="outline"
                  onClick={() =>
                    onChange({ ...values, slug: toSafeSlug(values.title) || values.slug })
                  }
                  title="ساخت اسلاگ از عنوان"
                  icon={<Sparkles className="w-3.5 h-3.5" />}
                >
                  تولید
                </AdminButton>
              )}
            </div>
          </AdminField>
        </div>

        <AdminField
          label="خلاصه کوتاه دوره"
          required
          counter={`${values.summary.length}/300`}
          error={fieldErrors.summary}
        >
          <AdminInput
            value={values.summary}
            maxLength={300}
            disabled={readOnly}
            hasError={Boolean(fieldErrors.summary)}
            onChange={(e) => onChange({ ...values, summary: e.target.value })}
            placeholder="توضیح یک‌خطی برای نمایش در کارت‌های دوره..."
          />
        </AdminField>

        <AdminField
          label="توضیحات کامل دوره"
          required
          counter={`${values.description.length}/5000`}
          error={fieldErrors.description}
        >
          <AdminTextarea
            rows={5}
            value={values.description}
            maxLength={5000}
            disabled={readOnly}
            hasError={Boolean(fieldErrors.description)}
            onChange={(e) => onChange({ ...values, description: e.target.value })}
            placeholder="معرفی کامل سرفصل‌ها، اهداف دوره و دستاوردهای یادگیری..."
          />
        </AdminField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <AdminField label="سطح دوره" required error={fieldErrors.level}>
            <AdminSelect
              value={values.level}
              disabled={readOnly}
              onChange={(e) => onChange({ ...values, level: e.target.value as CourseLevel })}
            >
              {COURSE_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {COURSE_LEVEL_LABELS[lvl]}
                </option>
              ))}
            </AdminSelect>
          </AdminField>

          <AdminField label="ترتیب نمایش" error={fieldErrors.order}>
            <AdminInput
              type="number"
              min={0}
              dir="ltr"
              disabled={readOnly}
              value={values.order}
              onChange={(e) =>
                onChange({ ...values, order: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </AdminField>
        </div>
      </section>

      {/* Course Pricing Card (Toman) */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">قیمت‌گذاری و فروش دوره (تومان)</h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              تنظیم شهریه دوره برای نمایش در فروشگاه و محاسبه خودکار در سبد خرید و درگاه سامان
            </p>
          </div>
          {(() => {
            const livePricing = computeCoursePricing({
              price: values.price,
              discountPrice: values.discountPrice,
              isFree: values.isFree,
            });
            return (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs tabular-nums flex items-center gap-2">
                <span className="text-slate-500">نمایش برای کاربر:</span>
                {livePricing.isFree ? (
                  <span className="font-extrabold text-emerald-700">رایگان</span>
                ) : (
                  <>
                    <span className="font-extrabold text-slate-950">
                      {formatToman(livePricing.effectivePrice)}
                    </span>
                    {livePricing.discountPrice !== null && livePricing.discountPercent > 0 && (
                      <span className="text-rose-600 font-bold">
                        ({formatPersianNumber(livePricing.discountPercent)}٪ تخفیف)
                      </span>
                    )}
                  </>
                )}
              </div>
            );
          })()}
        </div>

        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={values.isFree}
            disabled={readOnly}
            onChange={(e) => {
              const checked = e.target.checked;
              onChange({
                ...values,
                isFree: checked,
                price: checked ? 0 : values.price,
                discountPrice: checked ? null : values.discountPrice,
              });
            }}
            className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
          />
          <span className="text-xs font-semibold text-slate-800">
            این دوره رایگان است (ثبت‌نام بدون پرداخت بانکی)
          </span>
        </label>

        {!values.isFree && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <AdminField
              label="قیمت اصلی دوره (تومان)"
              required
              hint={
                values.price > 0
                  ? `معادل: ${formatToman(values.price)} (${(values.price * 10).toLocaleString('fa-IR')} ریال)`
                  : 'مبلغ صحیح به تومان وارد کنید (مثال: 490000)'
              }
              error={fieldErrors.price}
            >
              <AdminInput
                type="number"
                min={0}
                step={1000}
                dir="ltr"
                disabled={readOnly}
                hasError={Boolean(fieldErrors.price)}
                value={values.price === 0 ? '' : values.price}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  const parsed = raw === '' ? 0 : Math.max(0, Math.trunc(Number(raw) || 0));
                  onChange({
                    ...values,
                    price: parsed,
                    discountPrice:
                      values.discountPrice !== null && values.discountPrice >= parsed
                        ? null
                        : values.discountPrice,
                  });
                }}
                placeholder="490000"
                className="font-mono"
              />
            </AdminField>

            <AdminField
              label="قیمت با تخفیف (تومان — اختیاری)"
              hint={
                values.discountPrice !== null
                  ? `مبلغ فروش ویژه: ${formatToman(values.discountPrice)}`
                  : 'در صورت نداشتن تخفیف، این فیلد را خالی بگذارید'
              }
              error={fieldErrors.discountPrice}
            >
              <AdminInput
                type="number"
                min={0}
                step={1000}
                dir="ltr"
                disabled={readOnly || values.price <= 0}
                hasError={Boolean(fieldErrors.discountPrice)}
                value={values.discountPrice === null ? '' : values.discountPrice}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (raw === '') {
                    onChange({ ...values, discountPrice: null });
                    return;
                  }
                  const parsed = Math.max(0, Math.trunc(Number(raw) || 0));
                  onChange({ ...values, discountPrice: parsed });
                }}
                placeholder="خالی = بدون تخفیف"
                className="font-mono"
              />
            </AdminField>
          </div>
        )}
      </section>

      {/* Media & Icon Card */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
          تصویر کاور و آیکون دوره
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-3">
            <AdminField label="نوع آیکون دوره">
              <AdminSelect
                value={values.icon.kind}
                disabled={readOnly}
                onChange={(e) => {
                  const kind = e.target.value as 'system' | 'media';
                  if (kind === 'system') {
                    onChange({ ...values, icon: { kind: 'system', name: 'lucide:code-2' } });
                  } else {
                    onChange({ ...values, icon: { kind: 'media', storageKey: '' } });
                  }
                }}
              >
                <option value="system">آیکون سیستمی (Lucide)</option>
                <option value="media">فایل تصویر از کتابخانه رسانه</option>
              </AdminSelect>
            </AdminField>

            {values.icon.kind === 'system' ? (
              <AdminField
                label="شناسه آیکون سیستمی"
                error={fieldErrors['icon.name']}
                hint="مثال: lucide:code-2"
              >
                <AdminSelect
                  value={values.icon.name}
                  disabled={readOnly}
                  onChange={(e) =>
                    onChange({ ...values, icon: { kind: 'system', name: e.target.value } })
                  }
                >
                  {SYSTEM_ICON_PRESETS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                  {!SYSTEM_ICON_PRESETS.some((p) => p.value === (values.icon as any).name) && (
                    <option value={values.icon.name}>{values.icon.name}</option>
                  )}
                </AdminSelect>
              </AdminField>
            ) : (
              <AdminField label="StorageKey آیکون" error={fieldErrors['icon.storageKey']}>
                <div className="flex gap-2">
                  <AdminInput
                    dir="ltr"
                    className="font-mono text-xs"
                    value={values.icon.storageKey}
                    disabled={readOnly}
                    onChange={(e) =>
                      onChange({
                        ...values,
                        icon: { kind: 'media', storageKey: e.target.value },
                      })
                    }
                    placeholder="media/course_icon/..."
                  />
                  <AdminButton
                    variant="outline"
                    disabled={readOnly}
                    onClick={() => setPickerTarget('icon')}
                  >
                    انتخاب
                  </AdminButton>
                </div>
              </AdminField>
            )}
          </div>

          <div className="space-y-3">
            <AdminField
              label="تصویر کاور دوره (StorageKey اختیاری)"
              error={fieldErrors.coverStorageKey}
            >
              <div className="flex gap-2">
                <AdminInput
                  dir="ltr"
                  className="font-mono text-xs"
                  value={values.coverStorageKey || ''}
                  disabled={readOnly}
                  onChange={(e) =>
                    onChange({
                      ...values,
                      coverStorageKey: e.target.value.trim() ? e.target.value : undefined,
                    })
                  }
                  placeholder="media/course_cover/..."
                />
                <AdminButton
                  variant="outline"
                  disabled={readOnly}
                  onClick={() => setPickerTarget('cover')}
                  icon={<ImageIcon className="w-4 h-4" />}
                >
                  انتخاب
                </AdminButton>
              </div>
            </AdminField>

            {coverPreview && coverPreview.startsWith('/') && (
              <div className="border border-slate-200 rounded-lg p-2 bg-slate-50 inline-block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={coverPreview}
                  alt={values.title || 'کاور دوره'}
                  className="max-h-28 rounded object-contain"
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Curriculum Metadata Arrays */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
          برچسب‌ها، پیش‌نیازها و مخاطبان هدف
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <AdminStringListInput
            label="برچسب‌ها (Tags)"
            values={values.tags}
            onChange={(tags) => onChange({ ...values, tags })}
            normalizeItem={(val) => toSafeSlug(val)}
            hint="فقط حروف کوچک انگلیسی، اعداد و خط‌تیره (مثال: react یا next-js)"
            placeholder="مثلاً react یا typescript"
            error={fieldErrors.tags}
          />
          <AdminStringListInput
            label="پیش‌نیازها"
            values={values.prerequisites}
            onChange={(prerequisites) => onChange({ ...values, prerequisites })}
            placeholder="مثال: آشنایی با HTML و CSS"
            error={fieldErrors.prerequisites}
          />
          <AdminStringListInput
            label="مخاطبان هدف"
            values={values.targetAudience}
            onChange={(targetAudience) => onChange({ ...values, targetAudience })}
            placeholder="مثال: توسعه‌دهندگان فرانت‌اند"
            error={fieldErrors.targetAudience}
          />
        </div>
      </section>

      {/* SEO Section */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h2 className="text-sm font-bold text-slate-900">
            تنظیمات سئو (SEO)
          </h2>
          {!readOnly && (
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...values,
                  seo: {
                    ...values.seo,
                    metaTitle: values.seo.metaTitle.trim() || values.title.trim().slice(0, 100),
                    metaDescription:
                      values.seo.metaDescription.trim() || values.summary.trim().slice(0, 300),
                  },
                })
              }
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>تکمیل خودکار از عنوان و خلاصه</span>
            </button>
          )}
        </div>
        <SeoFieldsSection
          seo={values.seo}
          onChange={(seo) => onChange({ ...values, seo })}
          disabled={readOnly}
          errors={{
            metaTitle: fieldErrors['seo.metaTitle'],
            metaDescription: fieldErrors['seo.metaDescription'],
            canonicalUrlOverride: fieldErrors['seo.canonicalUrlOverride'],
            ogImageStorageKey: fieldErrors['seo.ogImageStorageKey'],
          }}
        />
      </section>

      {/* Save Footer */}
      {!readOnly && (
        <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex-1 max-w-lg">
            <AdminField
              label="خلاصه تغییرات (برای تاریخچه نسخه‌ها - اختیاری)"
              hint="مثال: به‌روزرسانی سرفصل و توضیحات سئو"
            >
              <AdminInput
                value={values.changeSummary || ''}
                maxLength={500}
                onChange={(e) => onChange({ ...values, changeSummary: e.target.value })}
                placeholder="توضیح کوتاه تغییر..."
              />
            </AdminField>
          </div>
          <AdminButton type="submit" variant="primary" isLoading={submitting}>
            {submitLabel}
          </AdminButton>
        </section>
      )}

      <MediaPickerModal
        open={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
        allowedMediaType="image"
        defaultCategory={pickerTarget === 'icon' ? 'course_icon' : 'course_cover'}
        title={pickerTarget === 'icon' ? 'انتخاب آیکون دوره' : 'انتخاب تصویر کاور دوره'}
        onSelect={(media) => {
          if (pickerTarget === 'icon') {
            onChange({ ...values, icon: { kind: 'media', storageKey: media.storageKey } });
          } else {
            onChange({ ...values, coverStorageKey: media.storageKey });
          }
        }}
      />
    </form>
  );
}
