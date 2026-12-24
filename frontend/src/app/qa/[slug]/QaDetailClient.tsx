'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ChevronLeft,
  Edit3,
  Eye,
  GraduationCap,
  Loader2,
  Lock,
  MessageSquare,
  Pin,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { QaAnswerDto, QaQuestionDetailDto } from '@techa/shared';
import {
  formatQaRelativeTime,
  getSafeAttachmentUrl,
  QA_SCOPE_LABELS,
  QA_STATUS_META,
  qaClient,
} from '../../../lib/qa-client';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../components/ui/ToastProvider';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import QaSafeMarkdown, { QaCodeBlockView } from '../../../components/qa/QaSafeMarkdown';
import QaComposerModal from '../../../components/qa/QaComposerModal';
import QaAnswerComposer from '../../../components/qa/QaAnswerComposer';

export default function QaDetailClient({ slug }: { slug: string }) {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const toast = useToast();

  const [question, setQuestion] = useState<QaQuestionDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setErrorCode(null);
    setErrorMsg(null);
    try {
      const data = await qaClient.getQuestion(slug);
      setQuestion(data);
    } catch (err) {
      const code = (err as { code?: string })?.code || null;
      setErrorCode(code);
      setErrorMsg(err instanceof Error ? err.message : 'خطا در دریافت اطلاعات سوال');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleToggleQuestionVote = async () => {
    if (!question) return;
    if (!isAuthenticated) {
      toast.info('برای رأی دادن ابتدا وارد حساب کاربری خود شوید.');
      router.push(`/login?redirect=${encodeURIComponent(`/qa/${question.slug}`)}`);
      return;
    }
    setBusyId(`vq:${question.id}`);
    try {
      const res = await qaClient.toggleVote({ targetType: 'question', targetId: question.id });
      setQuestion((prev) =>
        prev ? { ...prev, hasUserUpvoted: res.voted, upvotesCount: res.upvotesCount } : prev
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در ثبت رأی');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleAnswerVote = async (answerId: string) => {
    if (!question) return;
    if (!isAuthenticated) {
      toast.info('برای رأی دادن ابتدا وارد حساب کاربری خود شوید.');
      router.push(`/login?redirect=${encodeURIComponent(`/qa/${question.slug}`)}`);
      return;
    }
    setBusyId(`va:${answerId}`);
    try {
      const res = await qaClient.toggleVote({ targetType: 'answer', targetId: answerId });
      setQuestion((prev) =>
        prev
          ? {
              ...prev,
              answers: prev.answers.map((a) =>
                a.id === answerId
                  ? { ...a, hasUserUpvoted: res.voted, upvotesCount: res.upvotesCount }
                  : a
              ),
            }
          : prev
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در ثبت رأی');
    } finally {
      setBusyId(null);
    }
  };

  const handleAcceptAnswer = async (answerId: string) => {
    if (!question) return;
    setBusyId(`acc:${answerId}`);
    try {
      const res = await qaClient.toggleAcceptAnswer(question.id, answerId);
      setQuestion((prev) => {
        if (!prev) return prev;
        const updatedAnswers = prev.answers
          .map((a) => ({ ...a, isAccepted: a.id === res.acceptedAnswerId }))
          .sort((a, b) => {
            if (a.isAccepted !== b.isAccepted) return a.isAccepted ? -1 : 1;
            if (a.isInstructorReply !== b.isInstructorReply) return a.isInstructorReply ? -1 : 1;
            if (a.upvotesCount !== b.upvotesCount) return b.upvotesCount - a.upvotesCount;
            return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
          });
        return {
          ...prev,
          acceptedAnswerId: res.acceptedAnswerId,
          status: res.status,
          answers: updatedAnswers,
        };
      });
      toast.success(
        res.acceptedAnswerId
          ? 'این پاسخ به عنوان راه‌حل نهایی تأیید شد.'
          : 'تأیید راه‌حل نهایی برداشته شد.'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در تغییر وضعیت پاسخ');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteQuestion = async () => {
    if (!question) return;
    setBusyId('del-q');
    try {
      await qaClient.deleteQuestion(question.id);
      setDeleteConfirmOpen(false);
      toast.success('سوال با موفقیت حذف شد.');
      router.push('/qa');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در حذف سوال');
    } finally {
      setBusyId(null);
    }
  };

  const handleAnswerCreated = (created: QaAnswerDto) => {
    setQuestion((prev) =>
      prev
        ? {
            ...prev,
            answersCount: prev.answersCount + 1,
            hasInstructorReply: prev.hasInstructorReply || created.isInstructorReply,
            answers: [...prev.answers, created].sort((a, b) => {
              if (a.isAccepted !== b.isAccepted) return a.isAccepted ? -1 : 1;
              if (a.isInstructorReply !== b.isInstructorReply) return a.isInstructorReply ? -1 : 1;
              if (a.upvotesCount !== b.upvotesCount) return b.upvotesCount - a.upvotesCount;
              return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
            }),
          }
        : prev
    );
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 bg-slate-50 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
        <span className="text-xs font-semibold">در حال دریافت پرسش و پاسخ...</span>
      </div>
    );
  }

  if (errorCode === 'COURSE_NOT_PURCHASED') {
    return (
      <div className="min-h-[65vh] bg-slate-50 flex items-center justify-center px-4 py-14">
        <div className="max-w-md w-full rounded-2xl border border-amber-200 bg-white p-7 text-center space-y-4 shadow-sm">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center">
            <Lock className="h-6 w-6 text-amber-700" />
          </div>
          <h1 className="text-lg font-extrabold text-slate-950">محتوای اختصاصی دانشجویان دوره</h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-7">
            {errorMsg ||
              'مشاهده و مشارکت در پرسش و پاسخ‌های این درس فقط برای دانشجویان دارای اشتراک فعال دوره امکان‌پذیر است.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {!isAuthenticated && (
              <Link
                href={`/login?redirect=${encodeURIComponent(`/qa/${slug}`)}`}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold hover:bg-emerald-700"
              >
                ورود به حساب
              </Link>
            )}
            <Link
              href="/docs"
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-xs font-bold hover:bg-slate-100"
            >
              مشاهده دوره‌ها
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!question || errorMsg) {
    return (
      <div className="min-h-[65vh] bg-slate-50 flex items-center justify-center px-4 py-14">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-7 text-center space-y-4">
          <MessageSquare className="h-9 w-9 text-slate-300 mx-auto" />
          <h1 className="text-lg font-extrabold text-slate-950">سوال مورد نظر یافت نشد</h1>
          <p className="text-xs text-slate-500">{errorMsg || 'ممکن است این سوال حذف یا منتقل شده باشد.'}</p>
          <Link
            href="/qa"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
          >
            <ArrowRight className="h-4 w-4" />
            <span>بازگشت به مرکز پرسش و پاسخ</span>
          </Link>
        </div>
      </div>
    );
  }

  const statusMeta = QA_STATUS_META[question.status];

  return (
    <div className="min-h-dvh bg-slate-50 py-7 sm:py-10">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Breadcrumb */}
        <nav aria-label="مسیر راهنما" className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          <Link href="/" className="hover:text-emerald-700 transition-colors">
            صفحه اصلی
          </Link>
          <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
          <Link href="/qa" className="hover:text-emerald-700 transition-colors">
            پرسش و پاسخ
          </Link>
          {question.course && (
            <>
              <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
              <Link
                href={`/docs/${question.course.slug}`}
                className="hover:text-emerald-700 transition-colors truncate max-w-[180px]"
              >
                {question.course.title}
              </Link>
            </>
          )}
          <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
          <span className="text-slate-900 font-semibold truncate max-w-[200px] sm:max-w-xs">
            {question.title}
          </span>
        </nav>

        {/* Question Card */}
        <article className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden">
          <div className="p-5 sm:p-8 flex flex-col sm:flex-row gap-5">
            {/* Upvote Rail */}
            <div className="flex sm:flex-col items-center gap-2 shrink-0 sm:w-14">
              <button
                type="button"
                onClick={handleToggleQuestionVote}
                disabled={busyId === `vq:${question.id}`}
                aria-pressed={question.hasUserUpvoted}
                aria-label="رأی مثبت به سوال"
                className={`w-14 py-2.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-colors tabular-nums ${
                  question.hasUserUpvoted
                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-emerald-400 hover:text-emerald-800'
                }`}
              >
                <ArrowUp className="h-4 w-4" />
                <span className="text-sm font-black">
                  {question.upvotesCount.toLocaleString('fa-IR')}
                </span>
              </button>
              <span className="text-[11px] text-slate-400 tabular-nums inline-flex items-center gap-1">
                <Eye className="h-3.5 w-3.5" />
                {question.viewsCount.toLocaleString('fa-IR')}
              </span>
            </div>

            {/* Body */}
            <div className="flex-1 min-w-0 space-y-4">
              {/* Quiet status strip */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold">
                  <span className={`inline-flex items-center gap-1 ${statusMeta.textClass}`}>
                    {question.status === 'solved' ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <MessageSquare className="h-3.5 w-3.5" />
                    )}
                    <span>{statusMeta.label}</span>
                  </span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="text-slate-500">{QA_SCOPE_LABELS[question.scope]}</span>
                  {question.isPinned && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <Pin className="h-3.5 w-3.5" />
                        <span>سنجاق‌شده</span>
                      </span>
                    </>
                  )}
                  {question.visibility === 'enrolled_only' && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <Lock className="h-3.5 w-3.5" />
                        <span>اختصاصی دانشجویان</span>
                      </span>
                    </>
                  )}
                </div>

                {(question.canEdit || question.canDelete) && (
                  <div className="flex items-center gap-1.5">
                    {question.canEdit && (
                      <button
                        type="button"
                        onClick={() => setEditOpen(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11.5px] font-bold text-slate-700"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>ویرایش</span>
                      </button>
                    )}
                    {question.canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmOpen(true)}
                        disabled={busyId === 'del-q'}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[11.5px] font-bold text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>حذف</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <h1 className="text-xl sm:text-2xl font-black text-slate-950 leading-snug break-words">
                {question.title}
              </h1>

              {/* Context Link */}
              {question.course && (
                <div className="text-xs text-slate-600">
                  مرتبط با:{' '}
                  <Link
                    href={
                      question.lesson
                        ? `/docs/${question.course.slug}/${question.lesson.slug}`
                        : `/docs/${question.course.slug}`
                    }
                    className="font-bold text-emerald-700 hover:underline"
                  >
                    {question.course.title}
                    {question.lesson ? ` › ${question.lesson.title}` : ''}
                  </Link>
                </div>
              )}

              {/* Body Markdown */}
              <div className="pt-2 border-t border-slate-100">
                <QaSafeMarkdown content={question.body} />
              </div>

              {/* Standalone Code Snippet */}
              {question.codeSnippet?.code && (
                <QaCodeBlockView
                  code={question.codeSnippet.code}
                  language={question.codeSnippet.language}
                  filename={question.codeSnippet.filename}
                />
              )}

              {/* Screenshot Attachments */}
              {question.attachments.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  {question.attachments.map((att, idx) => {
                    const safeUrl = getSafeAttachmentUrl(att.url);
                    if (!safeUrl) return null;
                    return (
                      <button
                        key={`${safeUrl}-${idx}`}
                        type="button"
                        onClick={() => setLightboxUrl(safeUrl)}
                        className="group rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-video text-right"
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

              {/* Tags + Author Footer */}
              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs" dir="ltr">
                  {question.tags.map((tag) => (
                    <Link
                      key={tag}
                      href={`/qa?tag=${encodeURIComponent(tag)}`}
                      className="text-slate-600 hover:text-emerald-700 bg-slate-50 px-2 py-0.5 rounded-md transition-colors"
                    >
                      #{tag}
                    </Link>
                  ))}
                </div>

                <div className="flex items-center gap-2.5 text-xs">
                  <div className="text-left">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <span>{question.author.displayName}</span>
                      {question.author.isStaff && (
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      )}
                      {question.isEnrolledAuthor && (
                        <GraduationCap className="h-3.5 w-3.5 text-amber-600" />
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      ثبت‌شده {formatQaRelativeTime(question.createdAt)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </article>

        {/* Answers List */}
        <section className="space-y-4">
          <h2 className="text-base sm:text-lg font-extrabold text-slate-950 flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-emerald-600" />
            <span>{question.answers.length.toLocaleString('fa-IR')} پاسخ</span>
          </h2>

          {question.answers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 px-4 text-center text-xs text-slate-500">
              هنوز پاسخی ثبت نشده است. اولین پاسخ را بنویسید!
            </div>
          ) : (
            <div className="space-y-3.5">
              {question.answers.map((ans) => (
                <article
                  key={ans.id}
                  id={`answer-${ans.id}`}
                  className={`rounded-2xl border bg-white p-5 sm:p-6 flex flex-col sm:flex-row gap-4 ${
                    ans.isAccepted
                      ? 'border-emerald-400 ring-1 ring-emerald-200/70'
                      : ans.isInstructorReply
                        ? 'border-indigo-200'
                        : 'border-slate-200/90'
                  }`}
                >
                  {/* Answer Vote Rail */}
                  <div className="flex sm:flex-col items-center gap-2 shrink-0 sm:w-12">
                    <button
                      type="button"
                      onClick={() => handleToggleAnswerVote(ans.id)}
                      disabled={busyId === `va:${ans.id}`}
                      aria-pressed={ans.hasUserUpvoted}
                      aria-label="رأی مثبت به پاسخ"
                      className={`w-12 py-2 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-colors tabular-nums ${
                        ans.hasUserUpvoted
                          ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-emerald-400 hover:text-emerald-800'
                      }`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                      <span className="text-xs font-extrabold">
                        {ans.upvotesCount.toLocaleString('fa-IR')}
                      </span>
                    </button>

                    {question.canAcceptAnswer && (
                      <button
                        type="button"
                        onClick={() => handleAcceptAnswer(ans.id)}
                        disabled={busyId === `acc:${ans.id}`}
                        title={
                          ans.isAccepted
                            ? 'برداشتن تأیید راه‌حل'
                            : 'تأیید به عنوان راه‌حل نهایی'
                        }
                        className={`h-9 w-9 rounded-xl border flex items-center justify-center transition-colors ${
                          ans.isAccepted
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-slate-200 text-slate-400 hover:text-emerald-700 hover:border-emerald-400'
                        }`}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {/* Answer Body */}
                  <div className="flex-1 min-w-0 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2 font-semibold">
                        <span className="text-slate-900 font-bold">{ans.author.displayName}</span>
                        {ans.isInstructorReply && (
                          <span className="inline-flex items-center gap-1 text-indigo-700 font-bold">
                            <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                            <span>پاسخ مدرس / پشتیبانی</span>
                          </span>
                        )}
                        {ans.isAccepted && (
                          <span className="inline-flex items-center gap-1 text-emerald-800 font-extrabold">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            <span>راه‌حل نهایی</span>
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatQaRelativeTime(ans.createdAt)}
                      </span>
                    </div>

                    <QaSafeMarkdown content={ans.body} />

                    {ans.codeSnippet?.code && (
                      <QaCodeBlockView
                        code={ans.codeSnippet.code}
                        language={ans.codeSnippet.language}
                        filename={ans.codeSnippet.filename}
                      />
                    )}

                    {ans.attachments.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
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
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Answer Composer */}
        <QaAnswerComposer
          questionId={question.id}
          questionSlug={question.slug}
          isClosed={question.status === 'closed'}
          onAnswerCreated={handleAnswerCreated}
        />
      </div>

      {/* Edit Question Modal */}
      <QaComposerModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        mode="edit"
        editingQuestion={question}
        onSubmitted={(updated) => setQuestion(updated)}
      />

      {/* Delete Question Confirm Modal */}
      <ConfirmModal
        open={deleteConfirmOpen}
        title="حذف سوال"
        description="آیا از حذف کامل این سوال و پاسخ‌های مرتبط با آن مطمئن هستید؟ این عمل قابل بازگشت نیست."
        confirmLabel="حذف سوال"
        cancelLabel="انصراف"
        variant="danger"
        isLoading={busyId === 'del-q'}
        onConfirm={() => void handleConfirmDeleteQuestion()}
        onCancel={() => setDeleteConfirmOpen(false)}
      />

      {/* Image Lightbox Modal */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[110] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="بستن تصویر"
            className="absolute top-4 left-4 h-10 w-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
          >
            <X className="h-5 w-5" />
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
    </div>
  );
}
