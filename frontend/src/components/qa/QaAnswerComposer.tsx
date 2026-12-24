'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Code2, ImagePlus, Loader2, LogIn, Send, Trash2 } from 'lucide-react';
import type { QaAnswerDto, QaAttachmentDto, QaCodeSnippetDto } from '@techa/shared';
import { QA_MAX_ATTACHMENTS } from '@techa/shared';
import {
  getSafeAttachmentUrl,
  QA_LANGUAGE_OPTIONS,
  qaClient,
} from '../../lib/qa-client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../ui/ToastProvider';
import QaSafeMarkdown from './QaSafeMarkdown';

interface QaAnswerComposerProps {
  questionId: string;
  questionSlug: string;
  isClosed: boolean;
  onAnswerCreated: (answer: QaAnswerDto) => void;
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export default function QaAnswerComposer({
  questionId,
  questionSlug,
  isClosed,
  onAnswerCreated,
}: QaAnswerComposerProps) {
  const { isAuthenticated, user } = useAuth();
  const toast = useToast();

  const [body, setBody] = useState('');
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [showCode, setShowCode] = useState(false);
  const [codeLanguage, setCodeLanguage] = useState('tsx');
  const [codeFilename, setCodeFilename] = useState('');
  const [codeValue, setCodeValue] = useState('');
  const [attachments, setAttachments] = useState<QaAttachmentDto[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isStaff = Boolean(
    user?.roles?.some((r) => ['super_admin', 'admin', 'content_manager', 'content_editor'].includes(r))
  );

  if (isClosed && !isStaff) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center text-xs font-semibold text-slate-600">
        این سوال بسته شده است و امکان ثبت پاسخ جدید وجود ندارد.
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="space-y-1 text-center sm:text-right">
          <h3 className="text-sm font-extrabold text-slate-900">پاسخ یا راه‌حلی برای این سوال دارید؟</h3>
          <p className="text-xs text-slate-500">
            برای ثبت پاسخ، رأی دادن و دریافت اعلان، ابتدا وارد حساب کاربری تکا شوید.
          </p>
        </div>
        <Link
          href={`/login?redirect=${encodeURIComponent(`/qa/${questionSlug}`)}`}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 shadow-sm"
        >
          <LogIn className="h-4 w-4" />
          <span>ورود و ثبت پاسخ</span>
        </Link>
      </div>
    );
  }

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (attachments.length >= QA_MAX_ATTACHMENTS) {
      toast.error(`حداکثر ${QA_MAX_ATTACHMENTS.toLocaleString('fa-IR')} تصویر پیوست مجاز است.`);
      return;
    }
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      toast.error('فقط فرمت‌های JPG، PNG و WebP مجاز هستند.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error('حجم تصویر نباید بیشتر از ۲ مگابایت باشد.');
      return;
    }

    setUploading(true);
    setErrorMsg(null);
    try {
      const uploaded = await qaClient.uploadImage(file);
      setAttachments((prev) => [
        ...prev,
        { url: uploaded.url, alt: file.name.slice(0, 120), width: null, height: null },
      ]);
      toast.success('تصویر پیوست بارگذاری شد.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در بارگذاری تصویر';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (body.trim().length < 5) {
      setErrorMsg('متن پاسخ باید حداقل ۵ کاراکتر باشد.');
      return;
    }

    const codeSnippet: QaCodeSnippetDto | null =
      showCode && codeValue.trim().length > 0
        ? {
            language: codeLanguage || 'plaintext',
            code: codeValue,
            filename: codeFilename.trim() || null,
          }
        : null;

    setSubmitting(true);
    try {
      const created = await qaClient.createAnswer(questionId, {
        body: body.trim(),
        codeSnippet,
        attachments,
      });
      setBody('');
      setCodeValue('');
      setCodeFilename('');
      setShowCode(false);
      setAttachments([]);
      setTab('write');
      toast.success('پاسخ شما با موفقیت ثبت شد.');
      onAnswerCreated(created);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در ثبت پاسخ';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm sm:text-base font-extrabold text-slate-950">
          {isStaff ? 'ثبت پاسخ رسمی مدرس / پشتیبانی' : 'پاسخ خود را بنویسید'}
        </h3>
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 text-[11.5px] font-bold">
          <button
            type="button"
            onClick={() => setTab('write')}
            className={`px-3 py-1 rounded-md transition-colors ${
              tab === 'write' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            نوشتن
          </button>
          <button
            type="button"
            onClick={() => setTab('preview')}
            className={`px-3 py-1 rounded-md transition-colors ${
              tab === 'preview' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            پیش‌نمایش
          </button>
        </div>
      </div>

      {tab === 'write' ? (
        <textarea
          rows={5}
          maxLength={8000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="راه‌حل، نکته یا توضیح خود را بنویسید. از Markdown و بلوک کد ```...``` پشتیبانی می‌شود."
          className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm leading-7 text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 resize-y"
          required
        />
      ) : (
        <div className="min-h-[140px] rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          {body.trim() ? (
            <QaSafeMarkdown content={body} />
          ) : (
            <p className="text-xs text-slate-400">متنی برای پیش‌نمایش وارد نشده است.</p>
          )}
        </div>
      )}

      {showCode && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={codeLanguage}
              onChange={(e) => setCodeLanguage(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
            >
              {QA_LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              dir="ltr"
              maxLength={100}
              value={codeFilename}
              onChange={(e) => setCodeFilename(e.target.value)}
              placeholder="نام فایل (اختیاری)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-800 focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <textarea
            dir="ltr"
            rows={5}
            maxLength={12000}
            value={codeValue}
            onChange={(e) => setCodeValue(e.target.value)}
            placeholder="// Paste your solution snippet here..."
            className="w-full rounded-lg border border-slate-800 bg-[#0d131a] p-3 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none resize-y"
          />
        </div>
      )}

      {attachments.length > 0 && (
        <div className="grid grid-cols-2 gap-3 max-w-md">
          {attachments.map((att, idx) => {
            const safeUrl = getSafeAttachmentUrl(att.url);
            if (!safeUrl) return null;
            return (
              <div
                key={`${safeUrl}-${idx}`}
                className="relative rounded-xl overflow-hidden border border-slate-200 aspect-video bg-slate-100"
              >
                <img
                  src={safeUrl}
                  alt={att.alt || 'تصویر پیوست پاسخ'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="حذف تصویر"
                  className="absolute top-1.5 left-1.5 h-6 w-6 rounded-md bg-slate-950/75 hover:bg-rose-600 text-white flex items-center justify-center"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
          {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCode((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors"
          >
            <Code2 className="h-3.5 w-3.5 text-emerald-600" />
            <span>{showCode ? 'حذف قطعه کد' : 'افزودن کد'}</span>
          </button>

          {attachments.length < QA_MAX_ATTACHMENTS && (
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer transition-colors">
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
              ) : (
                <ImagePlus className="h-3.5 w-3.5 text-emerald-600" />
              )}
              <span>{uploading ? 'بارگذاری...' : 'افزودن تصویر'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleUpload}
                disabled={uploading}
                className="sr-only"
              />
            </label>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting || uploading}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors disabled:opacity-60 shadow-sm"
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          <span>ارسال پاسخ</span>
        </button>
      </div>
    </form>
  );
}
