'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Code2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  GraduationCap,
  ImagePlus,
  Loader2,
  Lock,
  MessageSquare,
  Pin,
  PinOff,
  Send,
  ShieldCheck,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import type {
  QaAttachmentDto,
  QaCodeSnippetDto,
  QaQuestionDetailDto,
  QaStatus,
} from '@techa/shared';
import { QA_MAX_ATTACHMENTS } from '@techa/shared';
import {
  adminQaClient,
  formatQaRelativeTime,
  getSafeAttachmentUrl,
  QA_LANGUAGE_OPTIONS,
  QA_SCOPE_LABELS,
  QA_STATUS_META,
  qaClient,
} from '../../../lib/qa-client';
import { formatPersianDateTime, formatPersianNumber } from '../../../lib/admin/admin-formatters';
import { getAdminErrorMessage } from '../../../lib/admin/admin-client';
import { AdminButton, AdminConfirmModal } from '../../../components/admin/ui/AdminPrimitives';
import { useAdminToast } from '../../../components/admin/ui/ToastProvider';
import QaSafeMarkdown, { QaCodeBlockView } from '../../../components/qa/QaSafeMarkdown';

interface AdminQaDrawerProps {
  questionId: string | null;
  canManage: boolean;
  onClose: () => void;
  onMutated: () => void;
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export default function AdminQaDrawer({
  questionId,
  canManage,
  onClose,
  onMutated,
}: AdminQaDrawerProps) {
  const toast = useAdminToast();

  const [detail, setDetail] = useState<QaQuestionDetailDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moderating, setModerating] = useState(false);

  // Lightbox for attached images
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Official instructor reply composer
  const [replyBody, setReplyBody] = useState('');
  const [replyTab, setReplyTab] = useState<'write' | 'preview'>('write');
  const [showCode, setShowCode] = useState(false);
  const [codeLanguage, setCodeLanguage] = useState('tsx');
  const [codeFilename, setCodeFilename] = useState('');
  const [codeValue, setCodeValue] = useState('');
  const [attachments, setAttachments] = useState<QaAttachmentDto[]>([]);
  const [markSolvedAfterReply, setMarkSolvedAfterReply] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submittingReply, setSubmittingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);

  // Confirm delete modals
  const [deleteQuestionOpen, setDeleteQuestionOpen] = useState(false);
  const [deletingQuestion, setDeletingQuestion] = useState(false);
  const [deleteAnswerTargetId, setDeleteAnswerTargetId] = useState<string | null>(null);
  const [deletingAnswer, setDeletingAnswer] = useState(false);
  const [acceptingAnswerId, setAcceptingAnswerId] = useState<string | null>(null);

  const loadDetail = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await qaClient.getQuestion(id);
      setDetail(data);
    } catch (err) {
      setError(getAdminErrorMessage(err, 'خطا در دریافت جزئیات سوال'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!questionId) {
      setDetail(null);
      setError(null);
      setLightboxUrl(null);
      return;
    }
    setReplyBody('');
    setReplyTab('write');
    setShowCode(false);
    setCodeValue('');
    setCodeFilename('');
    setAttachments([]);
    setReplyError(null);
    setMarkSolvedAfterReply(false);
    loadDetail(questionId);
  }, [questionId, loadDetail]);

  useEffect(() => {
    if (!questionId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxUrl) {
          setLightboxUrl(null);
        } else if (!deleteQuestionOpen && !deleteAnswerTargetId) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [questionId, lightboxUrl, deleteQuestionOpen, deleteAnswerTargetId, onClose]);

  if (!questionId) return null;

  const notifyAll = () => {
    window.dispatchEvent(new Event('techa:admin-qa-stats-updated'));
    onMutated();
  };

  const handleModerate = async (payload: {
    isPinned?: boolean;
    isHidden?: boolean;
    status?: QaStatus;
    needsInstructorReply?: boolean;
  }) => {
    if (!canManage || !detail) return;
    setModerating(true);
    try {
      const updated = await adminQaClient.moderateQuestion(detail.id, payload);
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              isPinned: updated.isPinned,
              isHidden: updated.isHidden,
              status: updated.status,
              needsInstructorReply: updated.needsInstructorReply,
            }
          : prev
      );
      toast.success('تغییر مدیریتی با موفقیت ذخیره شد.');
      notifyAll();
    } catch (err) {
      toast.error('خطا در اعمال تغییر مدیریتی', getAdminErrorMessage(err));
    } finally {
      setModerating(false);
    }
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (attachments.length >= QA_MAX_ATTACHMENTS) {
      toast.error(`حداکثر ${formatPersianNumber(QA_MAX_ATTACHMENTS)} تصویر پیوست مجاز است.`);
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
    setReplyError(null);
    try {
      const uploaded = await qaClient.uploadImage(file);
      setAttachments((prev) => [
        ...prev,
        { url: uploaded.url, alt: file.name.slice(0, 120), width: null, height: null },
      ]);
      toast.success('تصویر پیوست بارگذاری شد.');
    } catch (err) {
      const msg = getAdminErrorMessage(err, 'خطا در بارگذاری تصویر');
      setReplyError(msg);
      toast.error('خطا در بارگذاری تصویر', msg);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setReplyError(null);

    if (replyBody.trim().length < 5) {
      setReplyError('متن پاسخ باید حداقل ۵ کاراکتر باشد.');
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

    setSubmittingReply(true);
    try {
      await qaClient.createAnswer(detail.id, {
        body: replyBody.trim(),
        codeSnippet,
        attachments,
      });

      if (markSolvedAfterReply && canManage && detail.status !== 'solved') {
        await adminQaClient.moderateQuestion(detail.id, {
          status: 'solved',
          needsInstructorReply: false,
        });
      }

      setReplyBody('');
      setCodeValue('');
      setCodeFilename('');
      setShowCode(false);
      setAttachments([]);
      setReplyTab('write');
      setMarkSolvedAfterReply(false);
      toast.success('پاسخ رسمی مدرس با موفقیت ثبت شد و اعلان برای کاربر ارسال گردید.');
      await loadDetail(detail.id);
      notifyAll();
    } catch (err) {
      const msg = getAdminErrorMessage(err, 'خطا در ثبت پاسخ رسمی');
      setReplyError(msg);
      toast.error('خطا در ثبت پاسخ', msg);
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleToggleAcceptAnswer = async (answerId: string) => {
    if (!detail) return;
    setAcceptingAnswerId(answerId);
    try {
      await qaClient.toggleAcceptAnswer(detail.id, answerId);
      toast.success('وضعیت راه‌حل تاییدشده به‌روزرسانی شد.');
      await loadDetail(detail.id);
      notifyAll();
    } catch (err) {
      toast.error('خطا در تغییر وضعیت راه‌حل', getAdminErrorMessage(err));
    } finally {
      setAcceptingAnswerId(null);
    }
  };

  const handleConfirmDeleteQuestion = async () => {
    if (!canManage || !detail) return;
    setDeletingQuestion(true);
    try {
      await adminQaClient.deleteQuestion(detail.id);
      toast.success('سوال و تمام پاسخ‌های آن حذف شدند.');
      setDeleteQuestionOpen(false);
      notifyAll();
      onClose();
    } catch (err) {
      toast.error('خطا در حذف سوال', getAdminErrorMessage(err));
    } finally {
      setDeletingQuestion(false);
    }
  };

  const handleConfirmDeleteAnswer = async () => {
    if (!canManage || !detail || !deleteAnswerTargetId) return;
    setDeletingAnswer(true);
    try {
      await adminQaClient.deleteAnswer(deleteAnswerTargetId);
      toast.success('پاسخ مورد نظر حذف شد.');
      setDeleteAnswerTargetId(null);
      await loadDetail(detail.id);
      notifyAll();
    } catch (err) {
      toast.error('خطا در حذف پاسخ', getAdminErrorMessage(err));
    } finally {
      setDeletingAnswer(false);
    }
  };

  const statusMeta = detail ? QA_STATUS_META[detail.status] : null;

  return (
    <>
      {/* Backdrop & Slide-over Panel */}
      <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]">
        <div className="flex-1" onClick={onClose} aria-hidden="true" />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="جزئیات و پاسخ به پرسش"
          className="relative w-full max-w-3xl bg-[#F8FAFC] h-full shadow-2xl border-r border-slate-200 flex flex-col overflow-hidden"
          dir="rtl"
        >
          {/* Sticky Drawer Header */}
          <div className="shrink-0 bg-white border-b border-slate-200 px-5 py-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-black text-slate-900 truncate">
                مدیریت و پاسخ‌گویی به پرسش
              </div>
              {detail && (
                <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-500">
                  <span>{QA_SCOPE_LABELS[detail.scope]}</span>
                  <span>•</span>
                  <span className="tabular-nums">{formatPersianDateTime(detail.createdAt)}</span>
                  {detail.visibility === 'enrolled_only' && (
                    <span className="inline-flex items-center gap-1 text-amber-700 font-bold">
                      <Lock className="w-3 h-3" />
                      ویژه دانشجویان دوره
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {detail && (
                <Link
                  href={`/qa/${detail.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">صفحه عمومی</span>
                </Link>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن پنل"
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {loading && !detail ? (
              <div className="space-y-4">
                <div className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse" />
                <div className="h-44 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
                <p className="text-sm font-bold text-rose-800">{error}</p>
                <AdminButton variant="outline" size="sm" onClick={() => loadDetail(questionId)}>
                  تلاش مجدد
                </AdminButton>
              </div>
            ) : detail ? (
              <>
                {/* Moderation Action Toolbar */}
                {canManage && (
                  <div className="bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={detail.status}
                        disabled={moderating}
                        onChange={(e) => handleModerate({ status: e.target.value as QaStatus })}
                        aria-label="تغییر وضعیت سوال"
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:border-emerald-600 focus:outline-none disabled:opacity-60"
                      >
                        <option value="open">وضعیت: باز</option>
                        <option value="solved">وضعیت: حل‌شده</option>
                        <option value="closed">وضعیت: بسته‌شده</option>
                      </select>

                      <button
                        type="button"
                        disabled={moderating}
                        onClick={() => handleModerate({ isPinned: !detail.isPinned })}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors disabled:opacity-60 ${
                          detail.isPinned
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {detail.isPinned ? (
                          <PinOff className="w-3.5 h-3.5" />
                        ) : (
                          <Pin className="w-3.5 h-3.5" />
                        )}
                        <span>{detail.isPinned ? 'برداشتن پین' : 'پین کردن'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={moderating}
                        onClick={() => handleModerate({ isHidden: !detail.isHidden })}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors disabled:opacity-60 ${
                          detail.isHidden
                            ? 'bg-rose-50 border-rose-300 text-rose-800'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {detail.isHidden ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                        <span>{detail.isHidden ? 'نمایش مجدد' : 'مخفی‌سازی'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={moderating}
                        onClick={() =>
                          handleModerate({ needsInstructorReply: !detail.needsInstructorReply })
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors disabled:opacity-60 ${
                          detail.needsInstructorReply
                            ? 'bg-amber-50 border-amber-300 text-amber-800'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          {detail.needsInstructorReply ? 'خروج از صف پاسخ' : 'افزودن به صف پاسخ'}
                        </span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={moderating}
                      onClick={() => setDeleteQuestionOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition-colors disabled:opacity-60"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف سوال</span>
                    </button>
                  </div>
                )}

                {/* Question Card */}
                <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                  {/* Context badges */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    {statusMeta && (
                      <span className={`inline-flex items-center gap-1.5 ${statusMeta.textClass}`}>
                        <span className={`w-2 h-2 rounded-full ${statusMeta.dotClass}`} />
                        {statusMeta.label}
                      </span>
                    )}
                    {detail.isEnrolledAuthor && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800">
                        <GraduationCap className="w-3.5 h-3.5" />
                        دانشجوی دوره (اولویت بالا)
                      </span>
                    )}
                    {detail.isPinned && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 text-[#7AE36A]">
                        <Pin className="w-3 h-3" />
                        پین‌شده
                      </span>
                    )}
                    {detail.isHidden && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-800">
                        <EyeOff className="w-3 h-3" />
                        مخفی از دید عموم
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg font-black text-slate-950 leading-snug">{detail.title}</h2>

                  {/* Author + Course/Lesson Context */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-full bg-[#042A1B] text-[#7AE36A] flex items-center justify-center font-black text-[11px]">
                        {detail.author.displayName.slice(0, 1)}
                      </span>
                      <div>
                        <span className="font-bold text-slate-900">{detail.author.displayName}</span>
                        <span className="text-slate-400 mr-2 tabular-nums">
                          {formatQaRelativeTime(detail.createdAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 tabular-nums text-[11.5px]">
                      <span className="inline-flex items-center gap-1">
                        <ThumbsUp className="w-3.5 h-3.5 text-slate-400" />
                        {formatPersianNumber(detail.upvotesCount)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                        {formatPersianNumber(detail.answersCount)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Eye className="w-3.5 h-3.5 text-slate-400" />
                        {formatPersianNumber(detail.viewsCount)}
                      </span>
                    </div>
                  </div>

                  {/* Course / Lesson direct links */}
                  {(detail.course || detail.lesson) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5 text-slate-700 font-semibold">
                        {detail.course && (
                          <Link
                            href={`/docs/${detail.course.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-emerald-700 transition-colors"
                          >
                            {detail.course.title}
                          </Link>
                        )}
                        {detail.lesson && (
                          <>
                            <span className="text-slate-400">/</span>
                            <Link
                              href={
                                detail.course
                                  ? `/docs/${detail.course.slug}/${detail.lesson.slug}`
                                  : `/qa/${detail.slug}`
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-emerald-800 hover:text-emerald-950 transition-colors"
                            >
                              {detail.lesson.title}
                            </Link>
                          </>
                        )}
                      </div>
                      {detail.lesson && (
                        <Link
                          href={`/admin/lessons/${detail.lesson.id}`}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#042A1B] hover:text-emerald-700"
                        >
                          <Edit3 className="w-3 h-3" />
                          ویرایش این درس
                        </Link>
                      )}
                    </div>
                  )}

                  {/* Body rendered via safe React Markdown component */}
                  <QaSafeMarkdown content={detail.body} />

                  {/* Optional Code Snippet */}
                  {detail.codeSnippet && (
                    <QaCodeBlockView
                      code={detail.codeSnippet.code}
                      language={detail.codeSnippet.language}
                      filename={detail.codeSnippet.filename}
                    />
                  )}

                  {/* Attachments */}
                  {detail.attachments.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      {detail.attachments.map((att, idx) => {
                        const safeUrl = getSafeAttachmentUrl(att.url);
                        if (!safeUrl) return null;
                        return (
                          <button
                            key={`${safeUrl}-${idx}`}
                            type="button"
                            onClick={() => setLightboxUrl(safeUrl)}
                            className="group relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-video text-right"
                          >
                            <img
                              src={safeUrl}
                              alt={att.alt || 'تصویر پیوست سوال'}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Tags */}
                  {detail.tags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                      {detail.tags.map((tag) => (
                        <span
                          key={tag}
                          className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </section>

                {/* Official Instructor Reply Composer */}
                <section className="bg-white border border-emerald-200 rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-[#042A1B] text-[#7AE36A] flex items-center justify-center">
                        <ShieldCheck className="w-4 h-4" />
                      </span>
                      <div>
                        <h3 className="text-sm font-black text-slate-900">
                          ثبت پاسخ رسمی مدرس / پشتیبانی
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          این پاسخ با نشان رسمی مدرس نمایش داده می‌شود و سوال از صف انتظار خارج می‌گردد.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setReplyTab('write')}
                        className={`px-3 py-1 rounded-md transition-colors ${
                          replyTab === 'write'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-500'
                        }`}
                      >
                        نوشتن
                      </button>
                      <button
                        type="button"
                        onClick={() => setReplyTab('preview')}
                        className={`px-3 py-1 rounded-md transition-colors ${
                          replyTab === 'preview'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-500'
                        }`}
                      >
                        پیش‌نمایش
                      </button>
                    </div>
                  </div>

                  <form onSubmit={handleSubmitReply} className="space-y-3.5">
                    {replyTab === 'write' ? (
                      <textarea
                        rows={5}
                        maxLength={8000}
                        value={replyBody}
                        onChange={(e) => setReplyBody(e.target.value)}
                        placeholder="پاسخ دقیق و شفاف خود را بنویسید... (از Markdown و بلوک کد ```...``` پشتیبانی می‌شود)"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm leading-7 text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 resize-y"
                      />
                    ) : (
                      <div className="min-h-[120px] rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                        {replyBody.trim() ? (
                          <QaSafeMarkdown content={replyBody} />
                        ) : (
                          <p className="text-xs text-slate-400">متنی برای پیش‌نمایش وارد نشده است.</p>
                        )}
                      </div>
                    )}

                    {showCode && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            value={codeLanguage}
                            onChange={(e) => setCodeLanguage(e.target.value)}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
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
                            placeholder="filename (optional)"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-800 focus:border-emerald-600 focus:outline-none"
                          />
                        </div>
                        <textarea
                          dir="ltr"
                          rows={5}
                          maxLength={12000}
                          value={codeValue}
                          onChange={(e) => setCodeValue(e.target.value)}
                          placeholder="// Solution code snippet..."
                          className="w-full rounded-lg border border-slate-800 bg-[#0d131a] p-3 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:border-[#7AE36A] focus:outline-none resize-y"
                        />
                      </div>
                    )}

                    {attachments.length > 0 && (
                      <div className="grid grid-cols-2 gap-2.5 max-w-sm">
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
                                onClick={() =>
                                  setAttachments((prev) => prev.filter((_, i) => i !== idx))
                                }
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

                    {replyError && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                        {replyError}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowCode((p) => !p)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors"
                        >
                          <Code2 className="h-3.5 w-3.5 text-emerald-600" />
                          <span>{showCode ? 'حذف کد' : 'افزودن کد'}</span>
                        </button>

                        {attachments.length < QA_MAX_ATTACHMENTS && (
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer transition-colors">
                            {uploading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                            ) : (
                              <ImagePlus className="h-3.5 w-3.5 text-emerald-600" />
                            )}
                            <span>{uploading ? 'بارگذاری...' : 'افزودن تصویر'}</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={handleUploadImage}
                              disabled={uploading}
                              className="sr-only"
                            />
                          </label>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {canManage && detail.status !== 'solved' && (
                          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={markSolvedAfterReply}
                              onChange={(e) => setMarkSolvedAfterReply(e.target.checked)}
                              className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                            />
                            <span>تغییر وضعیت به «حل‌شده»</span>
                          </label>
                        )}

                        <button
                          type="submit"
                          disabled={submittingReply || uploading}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#042A1B] hover:bg-[#053723] text-[#7AE36A] text-xs font-extrabold transition-colors disabled:opacity-60"
                        >
                          {submittingReply ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Send className="w-4 h-4" />
                          )}
                          <span>ارسال پاسخ رسمی</span>
                        </button>
                      </div>
                    </div>
                  </form>
                </section>

                {/* Existing Answers */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-slate-900">
                      پاسخ‌های ثبت‌شده ({formatPersianNumber(detail.answers.length)})
                    </h3>
                  </div>

                  {detail.answers.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs font-semibold text-slate-500">
                      هنوز پاسخی برای این سوال ثبت نشده است. اولین پاسخ رسمی را بنویسید!
                    </div>
                  ) : (
                    detail.answers.map((ans) => (
                      <article
                        key={ans.id}
                        className={`rounded-2xl border p-4 space-y-3 bg-white ${
                          ans.isAccepted
                            ? 'border-emerald-400 ring-1 ring-emerald-200'
                            : ans.isInstructorReply
                              ? 'border-emerald-200'
                              : 'border-slate-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold text-slate-900">
                              {ans.author.displayName}
                            </span>
                            {ans.isInstructorReply && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#042A1B] text-[#7AE36A] text-[10.5px] font-bold">
                                <ShieldCheck className="w-3 h-3" />
                                پاسخ رسمی مدرس
                              </span>
                            )}
                            {ans.isAccepted && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10.5px] font-bold">
                                <CheckCircle2 className="w-3 h-3" />
                                راه‌حل تاییدشده
                              </span>
                            )}
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              {formatQaRelativeTime(ans.createdAt)}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 tabular-nums">
                              <ThumbsUp className="w-3.5 h-3.5" />
                              {formatPersianNumber(ans.upvotesCount)}
                            </span>

                            <button
                              type="button"
                              disabled={acceptingAnswerId === ans.id}
                              onClick={() => handleToggleAcceptAnswer(ans.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors disabled:opacity-60 ${
                                ans.isAccepted
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                  : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-700'
                              }`}
                            >
                              {acceptingAnswerId === ans.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3 h-3" />
                              )}
                              <span>{ans.isAccepted ? 'لغو تایید' : 'تایید راه‌حل'}</span>
                            </button>

                            {canManage && (
                              <button
                                type="button"
                                onClick={() => setDeleteAnswerTargetId(ans.id)}
                                title="حذف پاسخ"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <QaSafeMarkdown content={ans.body} />

                        {ans.codeSnippet && (
                          <QaCodeBlockView
                            code={ans.codeSnippet.code}
                            language={ans.codeSnippet.language}
                            filename={ans.codeSnippet.filename}
                          />
                        )}

                        {ans.attachments.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {ans.attachments.map((att, idx) => {
                              const safeUrl = getSafeAttachmentUrl(att.url);
                              if (!safeUrl) return null;
                              return (
                                <button
                                  key={`${safeUrl}-${idx}`}
                                  type="button"
                                  onClick={() => setLightboxUrl(safeUrl)}
                                  className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-video"
                                >
                                  <img
                                    src={safeUrl}
                                    alt={att.alt || 'تصویر پیوست پاسخ'}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </article>
                    ))
                  )}
                </section>
              </>
            ) : null}
          </div>
        </aside>
      </div>

      {/* Image Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/85 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="بستن پیش‌نمایش تصویر"
            className="absolute top-4 left-4 h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="پیش‌نمایش تصویر پیوست"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}

      {/* Delete Question Confirm */}
      <AdminConfirmModal
        open={deleteQuestionOpen}
        onClose={() => setDeleteQuestionOpen(false)}
        onConfirm={handleConfirmDeleteQuestion}
        variant="danger"
        isLoading={deletingQuestion}
        title="حذف کامل سوال"
        confirmLabel="حذف سوال"
        message="آیا از حذف این سوال و تمام پاسخ‌ها و رأی‌های مرتبط با آن اطمینان دارید؟ این عملیات قابل بازگشت نیست."
      />

      {/* Delete Answer Confirm */}
      <AdminConfirmModal
        open={Boolean(deleteAnswerTargetId)}
        onClose={() => setDeleteAnswerTargetId(null)}
        onConfirm={handleConfirmDeleteAnswer}
        variant="danger"
        isLoading={deletingAnswer}
        title="حذف پاسخ"
        confirmLabel="حذف پاسخ"
        message="آیا از حذف این پاسخ اطمینان دارید؟ آمار پاسخ‌ها و وضعیت سوال به‌صورت خودکار بازمحاسبه می‌شود."
      />
    </>
  );
}
