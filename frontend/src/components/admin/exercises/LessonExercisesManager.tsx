'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  ClipboardCheck,
  Code2,
  Edit3,
  ExternalLink,
  Lightbulb,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AdminExerciseDto } from '@techa/shared';
import { adminClient } from '../../../lib/admin/admin-client';
import { formatPersianNumber } from '../../../lib/admin/admin-formatters';
import {
  EXERCISE_DIFFICULTY_META,
  EXERCISE_REVIEW_MODE_META,
} from '../../../lib/exercises-client';
import {
  AdminButton,
  AdminConfirmModal,
  AdminErrorState,
} from '../ui/AdminPrimitives';
import { useAdminToast } from '../ui/ToastProvider';
import {
  ExerciseEditorModal,
  EXERCISE_SUBMISSION_TYPE_LABELS,
} from './ExerciseEditorModal';

export default function LessonExercisesManager({
  lessonId,
  canManage,
  onCountChange,
}: {
  lessonId: string;
  canManage: boolean;
  onCountChange?: (count: number) => void;
}) {
  const toast = useAdminToast();

  const [exercises, setExercises] = useState<AdminExerciseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [togglingMap, setTogglingMap] = useState<Record<string, boolean>>({});

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExercise, setEditingExercise] = useState<AdminExerciseDto | null>(null);

  // Delete confirm modal
  const [deleteTarget, setDeleteTarget] = useState<AdminExerciseDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadExercises = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await adminClient.listLessonExercises(lessonId);
      setExercises(list);
      onCountChange?.(list.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت لیست تمرین‌های این درس');
    } finally {
      setLoading(false);
    }
  }, [lessonId, onCountChange]);

  useEffect(() => {
    void loadExercises();
  }, [loadExercises]);

  const openCreateModal = () => {
    setEditingExercise(null);
    setModalOpen(true);
  };

  const openEditModal = (ex: AdminExerciseDto) => {
    setEditingExercise(ex);
    setModalOpen(true);
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= exercises.length || reordering) return;
    const nextOrder = [...exercises];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIdx, 0, moved);

    setExercises(nextOrder);
    setReordering(true);
    try {
      const serverOrder = await adminClient.reorderLessonExercises(lessonId, {
        orderedExerciseIds: nextOrder.map((e) => e.id),
      });
      setExercises(serverOrder);
      toast.success('ترتیب تمرین‌ها ذخیره شد');
    } catch (err) {
      toast.error('خطا در تغییر ترتیب تمرین‌ها', err instanceof Error ? err.message : undefined);
      void loadExercises();
    } finally {
      setReordering(false);
    }
  };

  const handleQuickToggle = async (
    ex: AdminExerciseDto,
    field: 'isFreePreview' | 'isPublished'
  ) => {
    if (!canManage) return;
    const toggleKey = `${ex.id}:${field}`;
    if (togglingMap[toggleKey]) return;

    const nextValue = !ex[field];
    setTogglingMap((prev) => ({ ...prev, [toggleKey]: true }));
    setExercises((prev) =>
      prev.map((item) => (item.id === ex.id ? { ...item, [field]: nextValue } : item))
    );

    try {
      const updated = await adminClient.updateExercise(ex.id, { [field]: nextValue });
      setExercises((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(
        field === 'isFreePreview'
          ? nextValue
            ? 'تمرین به حالت رایگان (دمو) تغییر یافت'
            : 'تمرین به حالت ویژه خریداران دوره تغییر یافت'
          : nextValue
            ? 'تمرین منتشر شد'
            : 'تمرین به حالت پیش‌نویس تغییر یافت'
      );
    } catch (err) {
      setExercises((prev) =>
        prev.map((item) => (item.id === ex.id ? { ...item, [field]: ex[field] } : item))
      );
      toast.error('خطا در بروزرسانی وضعیت تمرین', err instanceof Error ? err.message : undefined);
    } finally {
      setTogglingMap((prev) => {
        const next = { ...prev };
        delete next[toggleKey];
        return next;
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminClient.deleteExercise(deleteTarget.id);
      setExercises((prev) => {
        const next = prev.filter((e) => e.id !== deleteTarget.id);
        onCountChange?.(next.length);
        return next;
      });
      setDeleteTarget(null);
      toast.success('تمرین با موفقیت حذف شد');
    } catch (err) {
      toast.error('خطا در حذف تمرین', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
        <span>در حال بارگذاری تمرین‌های درس...</span>
      </div>
    );
  }

  if (error) {
    return <AdminErrorState message={error} onRetry={loadExercises} />;
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="font-bold text-slate-900">
            تمرین‌های این درس ({formatPersianNumber(exercises.length)})
          </span>
          <span className="text-slate-300">|</span>
          <span>پشتیبانی از ۴ سطح سختی، تمرین رایگان (دمو) و بازبینی زنده کد توسط استاد</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/exercises"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <span>مدیریت همه تمرین‌ها</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          {canManage && (
            <AdminButton
              variant="primary"
              size="sm"
              onClick={openCreateModal}
              icon={<Plus className="w-4 h-4" />}
            >
              افزودن تمرین برای این درس
            </AdminButton>
          )}
        </div>
      </div>

      {/* Empty State or List */}
      {exercises.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-lg p-10 text-center space-y-3">
          <Code2 className="w-9 h-9 mx-auto text-slate-300" />
          <p className="text-sm font-bold text-slate-800">هنوز تمرینی برای این درس ثبت نشده است</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-6">
            می‌توانید تمرین‌های کدنویسی در ۴ سطح سختی (آسان، متوسط، سخت، چالشی) با قابلیت رایگان
            (دمو)، راهنمای مرحله‌ای، راه‌حل استاندارد و بازبینی استاد تعریف کنید.
          </p>
          {canManage && (
            <AdminButton
              variant="primary"
              size="sm"
              onClick={openCreateModal}
              icon={<Plus className="w-4 h-4" />}
            >
              افزودن تمرین برای این درس
            </AdminButton>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {exercises.map((ex, idx) => {
            const diffMeta = EXERCISE_DIFFICULTY_META[ex.difficulty];
            const modeMeta = EXERCISE_REVIEW_MODE_META[ex.reviewMode];
            const togglingFree = Boolean(togglingMap[`${ex.id}:isFreePreview`]);
            const togglingPub = Boolean(togglingMap[`${ex.id}:isPublished`]);

            return (
              <div
                key={ex.id}
                className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-mono text-slate-400 tabular-nums ml-1">
                      #{idx + 1}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${diffMeta.badgeClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${diffMeta.dotClass}`} />
                      {diffMeta.label}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${modeMeta.className}`}
                    >
                      {modeMeta.shortLabel}
                    </span>
                    <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      {EXERCISE_SUBMISSION_TYPE_LABELS[ex.submissionType]}
                    </span>
                    {!ex.isPublished && (
                      <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                        پیش‌نویس (مخفی)
                      </span>
                    )}
                    {ex.isFreePreview && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                        <Sparkles className="w-3 h-3" />
                        رایگان (دمو)
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm font-extrabold text-slate-950">{ex.title}</h3>
                  <p className="text-xs text-slate-600 line-clamp-2 leading-6">{ex.summary}</p>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                      {formatPersianNumber(ex.hints?.length || 0)} راهنما
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
                      {formatPersianNumber(ex.checklist?.length || 0)} مورد چک‌لیست
                    </span>
                    {typeof ex.submissionsCount === 'number' && (
                      <span>{formatPersianNumber(ex.submissionsCount)} ارسال دانشجو</span>
                    )}
                  </div>
                </div>

                {canManage && (
                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    {/* Quick Toggles */}
                    <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                        <button
                          type="button"
                          role="switch"
                          disabled={togglingFree}
                          aria-checked={ex.isFreePreview}
                          aria-label="تغییر وضعیت رایگان تمرین"
                          onClick={() => void handleQuickToggle(ex, 'isFreePreview')}
                          className={`relative inline-flex h-4.5 w-8 items-center rounded-full transition-colors ${
                            ex.isFreePreview ? 'bg-emerald-600' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                              ex.isFreePreview ? '-translate-x-4' : '-translate-x-0.5'
                            }`}
                          />
                        </button>
                        <span>رایگان</span>
                      </label>

                      <span className="h-3.5 w-px bg-slate-200" />

                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                        <button
                          type="button"
                          role="switch"
                          disabled={togglingPub}
                          aria-checked={ex.isPublished}
                          aria-label="تغییر وضعیت انتشار تمرین"
                          onClick={() => void handleQuickToggle(ex, 'isPublished')}
                          className={`relative inline-flex h-4.5 w-8 items-center rounded-full transition-colors ${
                            ex.isPublished ? 'bg-[#042A1B]' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                              ex.isPublished ? '-translate-x-4' : '-translate-x-0.5'
                            }`}
                          />
                        </button>
                        <span>انتشار</span>
                      </label>
                    </div>

                    {/* Ordering & Edit/Delete */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0 || reordering}
                        onClick={() => void handleMove(idx, -1)}
                        title="انتقال به بالا"
                        className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === exercises.length - 1 || reordering}
                        onClick={() => void handleMove(idx, 1)}
                        title="انتقال به پایین"
                        className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <AdminButton
                        variant="outline"
                        size="sm"
                        onClick={() => openEditModal(ex)}
                        icon={<Edit3 className="w-3.5 h-3.5" />}
                      >
                        ویرایش
                      </AdminButton>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(ex)}
                        title="حذف تمرین"
                        className="p-2 rounded-lg border border-slate-200 bg-white text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Shared Create / Edit Exercise Modal */}
      <ExerciseEditorModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editingExercise={editingExercise}
        fixedLessonId={lessonId}
        onSaved={(saved, isNew) => {
          setExercises((prev) => {
            const next = isNew
              ? [...prev, saved]
              : prev.map((e) => (e.id === saved.id ? saved : e));
            onCountChange?.(next.length);
            return next;
          });
        }}
      />

      {/* Delete Confirmation Modal */}
      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        isLoading={deleting}
        variant="danger"
        title="حذف تمرین درس"
        message={
          deleteTarget
            ? `آیا از حذف تمرین «${deleteTarget.title}» و تمام ارسال‌های مرتبط با آن اطمینان دارید؟ این عملیات قابل بازگشت نیست.`
            : ''
        }
      />
    </div>
  );
}
