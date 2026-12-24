'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Code2,
  ImagePlus,
  Loader2,
  Lock,
  MessageSquare,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {
  QaAttachmentDto,
  QaCodeSnippetDto,
  QaQuestionDetailDto,
  QaScope,
  QaSimilarQuestionDto,
} from '@techa/shared';
import { QA_MAX_ATTACHMENTS, QA_MAX_TAGS, normalizeQaTag } from '@techa/shared';
import {
  getSafeAttachmentUrl,
  QA_LANGUAGE_OPTIONS,
  qaClient,
} from '../../lib/qa-client';
import { useToast } from '../ui/ToastProvider';
import QaSafeMarkdown from './QaSafeMarkdown';

interface QaComposerModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitted: (question: QaQuestionDetailDto) => void;
  mode?: 'create' | 'edit';
  editingQuestion?: QaQuestionDetailDto | null;
  defaultScope?: QaScope;
  lockScope?: boolean;
  courseId?: string | null;
  courseTitle?: string | null;
  courseIsFree?: boolean;
  lessonId?: string | null;
  lessonTitle?: string | null;
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export default function QaComposerModal({
  open,
  onClose,
  onSubmitted,
  mode = 'create',
  editingQuestion = null,
  defaultScope = 'general',
  lockScope = false,
  courseId = null,
  courseTitle = null,
  courseIsFree = true,
  lessonId = null,
  lessonTitle = null,
}: QaComposerModalProps) {
  const toast = useToast();

  const [scope, setScope] = useState<QaScope>(defaultScope);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [activeTab, setActiveTab] = useState<'write' | 'preview'>('write');
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [showCode, setShowCode] = useState(false);
  const [codeLanguage, setCodeLanguage] = useState('tsx');
  const [codeFilename, setCodeFilename] = useState('');
  const [codeValue, setCodeValue] = useState('');
  const [attachments, setAttachments] = useState<QaAttachmentDto[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [similarQuestions, setSimilarQuestions] = useState<QaSimilarQuestionDto[]>([]);
  const [loadingSimilar, setLoadingSimilar] = useState(false);

  // Sync state when modal opens
  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setActiveTab('write');
    setSimilarQuestions([]);

    if (mode === 'edit' && editingQuestion) {
      setScope(editingQuestion.scope);
      setTitle(editingQuestion.title);
      setBody(editingQuestion.body);
      setTags(editingQuestion.tags || []);
      setAttachments(editingQuestion.attachments || []);
      if (editingQuestion.codeSnippet?.code) {
        setShowCode(true);
        setCodeLanguage(editingQuestion.codeSnippet.language || 'tsx');
        setCodeFilename(editingQuestion.codeSnippet.filename || '');
        setCodeValue(editingQuestion.codeSnippet.code);
      } else {
        setShowCode(false);
        setCodeFilename('');
        setCodeValue('');
      }
    } else {
      setScope(defaultScope);
      setTitle('');
      setBody('');
      setTags([]);
      setTagInput('');
      setAttachments([]);
      setShowCode(false);
      setCodeLanguage('tsx');
      setCodeFilename('');
      setCodeValue('');
    }
  }, [open, mode, editingQuestion, defaultScope]);

  // Prevent background scroll when open + Escape close
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, submitting]);

  // Debounced smart duplicate / similar question lookup
  useEffect(() => {
    if (!open || mode !== 'create') return;
    const trimmed = title.trim();
    if (trimmed.length < 4) {
      setSimilarQuestions([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingSimilar(true);
      try {
        const items = await qaClient.findSimilar(
          {
            title: trimmed,
            courseId: scope !== 'general' && courseId ? courseId : undefined,
            lessonId: scope === 'lesson' && lessonId ? lessonId : undefined,
            limit: 4,
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setSimilarQuestions(items);
        }
      } catch {
        // Non-blocking suggestion lookup
      } finally {
        if (!controller.signal.aborted) {
          setLoadingSimilar(false);
        }
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, mode, title, scope, courseId, lessonId]);

  if (!open) return null;

  const isPaidLessonScope = scope === 'lesson' && Boolean(courseId) && !courseIsFree;

  const handleAddTag = (raw: string) => {
    const clean = normalizeQaTag(raw);
    if (!clean || clean.length < 2) return;
    if (tags.includes(clean)) {
      setTagInput('');
      return;
    }
    if (tags.length >= QA_MAX_TAGS) {
      toast.info(`حداکثر ${QA_MAX_TAGS.toLocaleString('fa-IR')} برچسب می‌توانید اضافه کنید.`);
      return;
    }
    setTags((prev) => [...prev, clean]);
    setTagInput('');
  };

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      handleAddTag(tagInput);
    } else if (e.key === 'Backspace' && !tagInput && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

    setUploadingImage(true);
    setErrorMsg(null);
    try {
      const uploaded = await qaClient.uploadImage(file);
      setAttachments((prev) => [
        ...prev,
        { url: uploaded.url, alt: file.name.slice(0, 120), width: null, height: null },
      ]);
      toast.success('تصویر با موفقیت بارگذاری شد.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در بارگذاری تصویر';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    if (cleanTitle.length < 8) {
      setErrorMsg('عنوان سوال باید حداقل ۸ کاراکتر باشد.');
      return;
    }
    if (cleanBody.length < 15) {
      setErrorMsg('توضیحات سوال باید حداقل ۱۵ کاراکتر باشد.');
      return;
    }

    const finalTags = tagInput.trim()
      ? Array.from(new Set([...tags, normalizeQaTag(tagInput)])).filter((t) => t.length >= 2).slice(0, QA_MAX_TAGS)
      : tags;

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
      let saved: QaQuestionDetailDto;
      if (mode === 'edit' && editingQuestion) {
        saved = await qaClient.updateQuestion(editingQuestion.id, {
          title: cleanTitle,
          body: cleanBody,
          tags: finalTags,
          codeSnippet,
          attachments,
        });
        toast.success('سوال با موفقیت ویرایش شد.');
      } else {
        saved = await qaClient.createQuestion({
          title: cleanTitle,
          body: cleanBody,
          scope,
          courseId: scope === 'course' || scope === 'lesson' ? courseId : null,
          lessonId: scope === 'lesson' ? lessonId : null,
          tags: finalTags,
          codeSnippet,
          attachments,
        });
        toast.success('سوال شما با موفقیت ثبت شد.');
      }
      onSubmitted(saved);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در ثبت سوال';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'edit' ? 'ویرایش سوال' : 'طرح سوال جدید'}
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        className="w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-3xl bg-white sm:rounded-2xl border-0 sm:border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        dir="rtl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-white border-b border-slate-200 text-slate-900 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-slate-900 truncate">
              {mode === 'edit' ? 'ویرایش سوال' : 'طرح سوال جدید'}
            </h2>
            {(courseTitle || lessonTitle) && (
              <p className="text-[11.5px] text-slate-500 truncate mt-0.5">
                {lessonTitle ? `${courseTitle || ''} › ${lessonTitle}` : courseTitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="بستن"
            className="h-9 w-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Privacy Notice for Paid Course Lessons */}
          {isPaidLessonScope && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 leading-6">
              <Lock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                این سوال به‌صورت خودکار با سطح دسترسی <strong>اختصاصی دانشجویان دوره</strong> ثبت
                می‌شود تا کدها و محتوای آموزشی این درس فقط برای خریداران دوره و مدرسان قابل مشاهده
                باشد.
              </span>
            </div>
          )}

          {/* Scope selector (only when creating and unlocked) */}
          {mode === 'create' && !lockScope && (courseId || lessonId) && (
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">موضوع سوال</label>
              <div className="flex flex-wrap items-center gap-2">
                {lessonId && courseId && (
                  <button
                    type="button"
                    onClick={() => setScope('lesson')}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors ${
                      scope === 'lesson'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                    }`}
                  >
                    مربوط به همین درس
                  </button>
                )}
                {courseId && (
                  <button
                    type="button"
                    onClick={() => setScope('course')}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors ${
                      scope === 'course'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                    }`}
                  >
                    سوال عمومی دوره
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setScope('general')}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors ${
                    scope === 'general'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                  }`}
                >
                  برنامه‌نویسی عمومی
                </button>
              </div>
            </div>
          )}

          {/* Title Input */}
          <div className="space-y-1.5">
            <label htmlFor="qa-title" className="block text-xs font-bold text-slate-700">
              عنوان سوال <span className="text-rose-500">*</span>
            </label>
            <input
              id="qa-title"
              type="text"
              maxLength={180}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثلاً: چرا در React هوک useEffect دو بار اجرا می‌شود؟"
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
              required
            />
          </div>

          {/* Smart Duplicate Detection Box */}
          {mode === 'create' && (loadingSimilar || similarQuestions.length > 0) && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/45 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-900">
                <span>سوالات مشابه قبلاً پاسخ داده شده‌اند:</span>
                {loadingSimilar && <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-700" />}
              </div>
              <ul className="space-y-1.5">
                {similarQuestions.map((sq) => (
                  <li key={sq.id}>
                    <Link
                      href={`/qa/${sq.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 bg-white hover:bg-emerald-50 border border-emerald-100 text-xs transition-colors"
                    >
                      <span className="font-semibold text-slate-800 truncate">{sq.title}</span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 shrink-0 tabular-nums">
                        {sq.status === 'solved' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <MessageSquare className="h-3.5 w-3.5" />
                        )}
                        <span>{sq.answersCount.toLocaleString('fa-IR')} پاسخ</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Markdown Body Editor + Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="qa-body" className="text-xs font-bold text-slate-700">
                توضیحات کامل سوال <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 text-[11.5px] font-bold">
                <button
                  type="button"
                  onClick={() => setActiveTab('write')}
                  className={`px-3 py-1 rounded-md transition-colors ${
                    activeTab === 'write'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  نوشتن
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className={`px-3 py-1 rounded-md transition-colors ${
                    activeTab === 'preview'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  پیش‌نمایش
                </button>
              </div>
            </div>

            {activeTab === 'write' ? (
              <textarea
                id="qa-body"
                rows={6}
                maxLength={8000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="مشکل خود را دقیق شرح دهید. برای کد کوتاه از `code` و برای بلوک کد از ```js ... ``` استفاده کنید."
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm leading-7 text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 resize-y"
                required
              />
            ) : (
              <div className="min-h-[160px] rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                {body.trim() ? (
                  <QaSafeMarkdown content={body} />
                ) : (
                  <p className="text-xs text-slate-400">متنی برای پیش‌نمایش وارد نشده است.</p>
                )}
              </div>
            )}
          </div>

          {/* Optional Code Snippet Attachment */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setShowCode((prev) => !prev)}
              className="inline-flex items-center gap-2 text-xs font-bold text-emerald-800 hover:text-emerald-950 transition-colors"
            >
              <Code2 className="h-4 w-4 text-emerald-600" />
              <span>{showCode ? 'بستن بخش قطعه کد' : 'افزودن قطعه کد مجزا (اختیاری)'}</span>
            </button>

            {showCode && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                    placeholder="نام فایل (مثلاً App.tsx)"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <textarea
                  dir="ltr"
                  rows={6}
                  maxLength={12000}
                  value={codeValue}
                  onChange={(e) => setCodeValue(e.target.value)}
                  placeholder="// Paste your code here..."
                  className="w-full rounded-lg border border-slate-800 bg-[#0d131a] p-3.5 text-xs font-mono leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none resize-y"
                />
              </div>
            )}
          </div>

          {/* Screenshot Uploads (Max 2, JPG/PNG/WebP, 2MB) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">
                تصویر پیوست یا اسکرین‌شات خطا (حداکثر ۲ تصویر · JPG/PNG/WebP تا ۲ مگابایت)
              </span>
              {attachments.length < QA_MAX_ATTACHMENTS && (
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer transition-colors">
                  {uploadingImage ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5 text-emerald-600" />
                  )}
                  <span>{uploadingImage ? 'در حال بارگذاری...' : 'انتخاب تصویر'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageUpload}
                    disabled={uploadingImage}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            {attachments.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                {attachments.map((att, idx) => {
                  const safeUrl = getSafeAttachmentUrl(att.url);
                  if (!safeUrl) return null;
                  return (
                    <div
                      key={`${safeUrl}-${idx}`}
                      className="relative group rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-video"
                    >
                      <img
                        src={safeUrl}
                        alt={att.alt || 'تصویر پیوست'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setAttachments((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="حذف تصویر"
                        className="absolute top-2 left-2 h-7 w-7 rounded-lg bg-slate-950/75 hover:bg-rose-600 text-white flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Tags Input */}
          <div className="space-y-2">
            <label htmlFor="qa-tags" className="block text-xs font-bold text-slate-700">
              برچسب‌ها (حداکثر ۵ مورد، با Enter جدا کنید)
            </label>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-600/15">
              {tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                  className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-emerald-900 bg-emerald-50 hover:bg-rose-50 hover:text-rose-700 px-2 py-0.5 rounded-md transition-colors"
                  dir="ltr"
                >
                  <span>#{tag}</span>
                  <X className="h-3 w-3" />
                </button>
              ))}
              <input
                id="qa-tags"
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={handleTagKeyDown}
                onBlur={() => {
                  if (tagInput.trim()) handleAddTag(tagInput);
                }}
                placeholder={tags.length < QA_MAX_TAGS ? 'مثلاً react، typescript، css' : 'حداکثر برچسب'}
                disabled={tags.length >= QA_MAX_TAGS}
                className="flex-1 min-w-[140px] bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
              {errorMsg}
            </div>
          )}

          {/* Footer Buttons */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingImage}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors disabled:opacity-60 shadow-sm"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>{mode === 'edit' ? 'ذخیره تغییرات' : 'ثبت سوال'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
