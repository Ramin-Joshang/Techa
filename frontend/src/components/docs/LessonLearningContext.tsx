'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { LessonUserStateDto } from '@techa/shared';
import { useAuth } from '../../context/AuthContext';
import {
  isCourseNotPurchasedError,
  learningClient,
} from '../../lib/learning-client';
import { useToast } from '../ui/ToastProvider';

export type NoteSaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

export interface LessonLearningContextValue {
  lessonId: string;
  courseSlug: string;
  lessonTitle: string;
  isAuthenticated: boolean;
  authLoading: boolean;
  stateLoading: boolean;
  isPurchased: boolean;
  isCompleted: boolean;
  isBookmarked: boolean;
  courseProgress: LessonUserStateDto['courseProgress'];
  togglingComplete: boolean;
  togglingBookmark: boolean;
  noteDrawerOpen: boolean;
  setNoteDrawerOpen: (open: boolean) => void;
  guestModalReason: 'bookmark' | 'note' | null;
  setGuestModalReason: (reason: 'bookmark' | 'note' | null) => void;
  noteTitle: string;
  noteContent: string;
  noteUpdatedAt: string | null;
  hasSavedNote: boolean;
  noteSaveStatus: NoteSaveStatus;
  deletingNote: boolean;
  updateNoteDraft: (next: { title?: string; content?: string }) => void;
  handleToggleComplete: () => Promise<void>;
  handleToggleBookmark: () => Promise<void>;
  handleOpenNotes: () => void;
  handleSaveNoteNow: () => Promise<void>;
  handleDeleteNote: () => Promise<boolean>;
  goToLoginWithRedirect: () => void;
}

const LessonLearningContext = createContext<LessonLearningContextValue | null>(null);

export function LessonLearningProvider({
  lessonId,
  courseSlug,
  lessonTitle,
  children,
}: {
  lessonId: string;
  courseSlug: string;
  lessonTitle: string;
  children: React.ReactNode;
}) {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();

  const [stateLoading, setStateLoading] = useState(false);
  const [userState, setUserState] = useState<LessonUserStateDto | null>(null);
  const [togglingComplete, setTogglingComplete] = useState(false);
  const [togglingBookmark, setTogglingBookmark] = useState(false);
  const [noteDrawerOpen, setNoteDrawerOpen] = useState(false);
  const [guestModalReason, setGuestModalReason] = useState<'bookmark' | 'note' | null>(null);

  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteUpdatedAt, setNoteUpdatedAt] = useState<string | null>(null);
  const [hasSavedNote, setHasSavedNote] = useState(false);
  const [noteSaveStatus, setNoteSaveStatus] = useState<NoteSaveStatus>('idle');
  const [deletingNote, setDeletingNote] = useState(false);

  const visitedLessonRef = useRef<string | null>(null);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestDraftRef = useRef({ title: '', content: '' });

  // Reset and fetch combined lesson state whenever lessonId or auth status changes
  useEffect(() => {
    let cancelled = false;

    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }

    if (authLoading) return;

    if (!isAuthenticated || !lessonId) {
      setUserState(null);
      setNoteTitle('');
      setNoteContent('');
      setNoteUpdatedAt(null);
      setHasSavedNote(false);
      setNoteSaveStatus('idle');
      setStateLoading(false);
      return;
    }

    setStateLoading(true);

    learningClient
      .getLessonUserState(lessonId)
      .then((state) => {
        if (cancelled) return;
        setUserState(state);
        const initialTitle = state.note?.title || '';
        const initialContent = state.note?.content || '';
        setNoteTitle(initialTitle);
        setNoteContent(initialContent);
        latestDraftRef.current = { title: initialTitle, content: initialContent };
        setNoteUpdatedAt(state.note?.updatedAt || null);
        setHasSavedNote(Boolean(state.note && state.note.content.trim().length > 0));
        setNoteSaveStatus('idle');

        // CRITICAL BUSINESS RULE #1: Record visit ONLY for purchased/enrolled users
        if (state.isPurchased && visitedLessonRef.current !== lessonId) {
          visitedLessonRef.current = lessonId;
          learningClient.recordLessonVisit(lessonId).catch(() => {
            // Silent fail — never interrupt lesson reading
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUserState(null);
        }
      })
      .finally(() => {
        if (!cancelled) setStateLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [lessonId, isAuthenticated, authLoading]);

  // Cleanup autosave timer on unmount
  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    };
  }, []);

  const persistNote = useCallback(
    async (titleVal: string, contentVal: string, showSuccessToast = false) => {
      if (!isAuthenticated || !lessonId) return;
      const trimmedContent = contentVal.trim();

      if (!trimmedContent && !hasSavedNote) {
        setNoteSaveStatus('idle');
        return;
      }

      setNoteSaveStatus('saving');
      try {
        const result = await learningClient.upsertLessonNote(lessonId, {
          title: titleVal.trim() ? titleVal.trim() : null,
          content: contentVal,
        });

        if (result.deleted) {
          setHasSavedNote(false);
          setNoteUpdatedAt(null);
          setNoteSaveStatus('saved');
          setUserState((prev) => (prev ? { ...prev, note: null } : prev));
          if (showSuccessToast) toast.info('یادداشت خالی بود و حذف شد.');
        } else if (result.note) {
          setHasSavedNote(true);
          setNoteUpdatedAt(result.note.updatedAt);
          setNoteSaveStatus('saved');
          setUserState((prev) =>
            prev
              ? {
                  ...prev,
                  note: {
                    id: result.note!.id,
                    title: result.note!.title,
                    content: result.note!.content,
                    updatedAt: result.note!.updatedAt,
                  },
                }
              : prev
          );
          if (showSuccessToast) toast.success('یادداشت شخصی با موفقیت ذخیره شد.');
        }
      } catch (err) {
        setNoteSaveStatus('error');
        if (showSuccessToast) {
          toast.error(err instanceof Error ? err.message : 'خطا در ذخیره یادداشت.');
        }
      }
    },
    [isAuthenticated, lessonId, hasSavedNote, toast]
  );

  const updateNoteDraft = useCallback(
    (next: { title?: string; content?: string }) => {
      const nextTitle = next.title !== undefined ? next.title : latestDraftRef.current.title;
      const nextContent =
        next.content !== undefined ? next.content : latestDraftRef.current.content;

      latestDraftRef.current = { title: nextTitle, content: nextContent };
      if (next.title !== undefined) setNoteTitle(next.title);
      if (next.content !== undefined) setNoteContent(next.content);
      setNoteSaveStatus('dirty');

      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }

      autosaveTimerRef.current = setTimeout(() => {
        void persistNote(latestDraftRef.current.title, latestDraftRef.current.content, false);
      }, 1200);
    },
    [persistNote]
  );

  const handleSaveNoteNow = useCallback(async () => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    await persistNote(latestDraftRef.current.title, latestDraftRef.current.content, true);
  }, [persistNote]);

  const handleDeleteNote = useCallback(async (): Promise<boolean> => {
    if (!isAuthenticated || !lessonId) return false;
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }

    setDeletingNote(true);
    try {
      await learningClient.deleteLessonNote(lessonId);
      setNoteTitle('');
      setNoteContent('');
      latestDraftRef.current = { title: '', content: '' };
      setNoteUpdatedAt(null);
      setHasSavedNote(false);
      setNoteSaveStatus('idle');
      setUserState((prev) => (prev ? { ...prev, note: null } : prev));
      toast.info('یادداشت شخصی این درس حذف شد.');
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در حذف یادداشت.');
      return false;
    } finally {
      setDeletingNote(false);
    }
  }, [isAuthenticated, lessonId, toast]);

  const handleToggleComplete = useCallback(async () => {
    if (!isAuthenticated || !userState?.isPurchased || togglingComplete) return;
    setTogglingComplete(true);
    try {
      const result = await learningClient.toggleLessonProgress(lessonId);
      setUserState((prev) =>
        prev
          ? {
              ...prev,
              isCompleted: result.isCompleted,
              courseProgress: {
                completedCount: result.progress.completedCount,
                totalLessonsCount: result.progress.totalLessonsCount,
                progressPercent: result.progress.progressPercent,
                completedLessonIds: result.progress.completedLessonIds,
                completedAt: result.progress.completedAt,
              },
            }
          : prev
      );
      toast.success(
        result.isCompleted
          ? 'درس با موفقیت به عنوان تکمیل‌شده ثبت شد.'
          : 'وضعیت تکمیل این درس لغو شد.'
      );
    } catch (err) {
      if (isCourseNotPurchasedError(err)) {
        toast.info('ثبت پیشرفت یادگیری ویژه دانشجویان ثبت‌نام‌شده در این دوره است.');
      } else {
        toast.error(err instanceof Error ? err.message : 'خطا در ثبت وضعیت تکمیل درس.');
      }
    } finally {
      setTogglingComplete(false);
    }
  }, [isAuthenticated, userState?.isPurchased, togglingComplete, lessonId, toast]);

  const handleToggleBookmark = useCallback(async () => {
    if (!isAuthenticated) {
      setGuestModalReason('bookmark');
      return;
    }
    if (togglingBookmark) return;

    setTogglingBookmark(true);
    try {
      const result = await learningClient.toggleBookmark(lessonId);
      setUserState((prev) =>
        prev
          ? { ...prev, isBookmarked: result.bookmarked }
          : {
              lessonId,
              courseId: '',
              isPurchased: false,
              isCompleted: false,
              isBookmarked: result.bookmarked,
              note: null,
              courseProgress: null,
            }
      );
      toast.success(
        result.bookmarked
          ? 'درس به فهرست نشان‌شده‌ها اضافه شد.'
          : 'درس از فهرست نشان‌شده‌ها حذف شد.'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در تغییر وضعیت نشانک.');
    } finally {
      setTogglingBookmark(false);
    }
  }, [isAuthenticated, togglingBookmark, lessonId, toast]);

  const handleOpenNotes = useCallback(() => {
    if (!isAuthenticated) {
      setGuestModalReason('note');
      return;
    }
    setNoteDrawerOpen(true);
  }, [isAuthenticated]);

  const goToLoginWithRedirect = useCallback(() => {
    const redirectTarget = pathname || `/docs/${courseSlug}`;
    setGuestModalReason(null);
    router.push(`/login?redirect=${encodeURIComponent(redirectTarget)}`);
  }, [pathname, courseSlug, router]);

  const value = useMemo<LessonLearningContextValue>(
    () => ({
      lessonId,
      courseSlug,
      lessonTitle,
      isAuthenticated,
      authLoading,
      stateLoading,
      isPurchased: Boolean(userState?.isPurchased),
      isCompleted: Boolean(userState?.isCompleted),
      isBookmarked: Boolean(userState?.isBookmarked),
      courseProgress: userState?.courseProgress ?? null,
      togglingComplete,
      togglingBookmark,
      noteDrawerOpen,
      setNoteDrawerOpen,
      guestModalReason,
      setGuestModalReason,
      noteTitle,
      noteContent,
      noteUpdatedAt,
      hasSavedNote,
      noteSaveStatus,
      deletingNote,
      updateNoteDraft,
      handleToggleComplete,
      handleToggleBookmark,
      handleOpenNotes,
      handleSaveNoteNow,
      handleDeleteNote,
      goToLoginWithRedirect,
    }),
    [
      lessonId,
      courseSlug,
      lessonTitle,
      isAuthenticated,
      authLoading,
      stateLoading,
      userState,
      togglingComplete,
      togglingBookmark,
      noteDrawerOpen,
      guestModalReason,
      noteTitle,
      noteContent,
      noteUpdatedAt,
      hasSavedNote,
      noteSaveStatus,
      deletingNote,
      updateNoteDraft,
      handleToggleComplete,
      handleToggleBookmark,
      handleOpenNotes,
      handleSaveNoteNow,
      handleDeleteNote,
      goToLoginWithRedirect,
    ]
  );

  return (
    <LessonLearningContext.Provider value={value}>
      {children}
    </LessonLearningContext.Provider>
  );
}

export function useLessonLearning(): LessonLearningContextValue | null {
  return useContext(LessonLearningContext);
}
