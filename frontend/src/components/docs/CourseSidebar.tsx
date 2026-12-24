'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CourseOutlinePublicDto, type CourseExamSummaryItemDto, type CourseExamsSummaryDto } from '@techa/shared';
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  FileText,
  Layers,
  ArrowRight,
  Menu,
  X,
  Search,
  Clock,
  PanelRightClose,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Award,
} from 'lucide-react';
import { formatPersianCount } from '../../lib/format-duration';
import { useAuth } from '../../context/AuthContext';
import { examsClient, formatPersianNumber } from '../../lib/exams-client';

interface CourseSidebarProps {
  outline: CourseOutlinePublicDto;
  courseSlug: string;
  courseTitle?: string;
  desktopCollapsed?: boolean;
  onToggleDesktopCollapse?: () => void;
  completedLessonIds?: string[];
  courseProgress?: {
    completedCount: number;
    totalLessonsCount: number;
    progressPercent: number;
  } | null;
}

export default function CourseSidebar({
  outline,
  courseSlug,
  courseTitle,
  desktopCollapsed = false,
  onToggleDesktopCollapse,
  completedLessonIds,
  courseProgress,
}: CourseSidebarProps) {
  const pathname = usePathname();
  const { user, isLoading: authLoading } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');
  const [collapsedChapters, setCollapsedChapters] = useState<Record<string, boolean>>({});
  const [examsSummary, setExamsSummary] = useState<CourseExamsSummaryDto | null>(null);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    examsClient
      .getCourseExamsSummary(courseSlug)
      .then((res) => {
        if (!cancelled) setExamsSummary(res);
      })
      .catch(() => {
        if (!cancelled) setExamsSummary(null);
      });
    return () => {
      cancelled = true;
    };
  }, [courseSlug, user?.id, authLoading]);

  const chapterExamsMap = useMemo(() => {
    const map = new Map<string, CourseExamSummaryItemDto[]>();
    if (!examsSummary?.exams) return map;
    for (const exam of examsSummary.exams) {
      if (exam.examType === 'chapter' && exam.chapterId) {
        const list = map.get(exam.chapterId) || [];
        list.push(exam);
        map.set(exam.chapterId, list);
      }
    }
    return map;
  }, [examsSummary]);

  const finalExams = useMemo(() => {
    if (!examsSummary?.exams) return [];
    return examsSummary.exams.filter((exam) => exam.examType === 'final');
  }, [examsSummary]);

  const isLessonActive = (lessonSlug: string) =>
    pathname === `/docs/${courseSlug}/${lessonSlug}`;

  const totalLessonsCount = useMemo(
    () =>
      (outline.chapters || []).reduce(
        (acc, ch) => acc + (ch.lessons?.length || 0),
        0
      ),
    [outline.chapters]
  );

  const completedSet = useMemo(
    () => new Set(completedLessonIds || []),
    [completedLessonIds]
  );

  // Auto-expand the active chapter whenever pathname changes
  useEffect(() => {
    if (!outline.chapters) return;
    const activeChapter = outline.chapters.find((ch) =>
      ch.lessons?.some((l) => pathname === `/docs/${courseSlug}/${l.slug}`)
    );
    if (activeChapter) {
      setCollapsedChapters((prev) => ({
        ...prev,
        [activeChapter.id]: false,
      }));
    }
    setMobileOpen(false);
  }, [pathname, courseSlug, outline.chapters]);

  // Body scroll lock & Escape handler for mobile drawer
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  const toggleChapter = (chapterId: string) => {
    setCollapsedChapters((prev) => ({
      ...prev,
      [chapterId]: !prev[chapterId],
    }));
  };

  const normalizedQuery = filterQuery.trim().toLowerCase();

  const filteredChapters = useMemo(() => {
    const chapters = outline.chapters || [];
    if (!normalizedQuery) return chapters;
    return chapters
      .map((ch) => ({
        ...ch,
        lessons: (ch.lessons || []).filter((l) =>
          l.title.toLowerCase().includes(normalizedQuery)
        ),
      }))
      .filter((ch) => {
        const chExams = chapterExamsMap.get(ch.id) || [];
        const examMatch = chExams.some((ex) =>
          ex.title.toLowerCase().includes(normalizedQuery)
        );
        return (
          ch.lessons.length > 0 ||
          ch.title.toLowerCase().includes(normalizedQuery) ||
          examMatch
        );
      });
  }, [outline.chapters, normalizedQuery, chapterExamsMap]);

  const filteredFinalExams = useMemo(() => {
    if (!normalizedQuery) return finalExams;
    return finalExams.filter((ex) => ex.title.toLowerCase().includes(normalizedQuery));
  }, [finalExams, normalizedQuery]);

  const renderSidebarExamLink = (exam: CourseExamSummaryItemDto) => {
    const isLocked = !examsSummary?.isPurchased || exam.locked;
    const href = isLocked
      ? `/docs/${courseSlug}#course-purchase`
      : exam.inProgressAttemptId
        ? `/exams/attempts/${exam.inProgressAttemptId}`
        : `/exams/${exam.id}`;

    return (
      <Link
        key={exam.id}
        href={href}
        onClick={() => setMobileOpen(false)}
        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs transition-colors border ${
          isLocked
            ? 'border-dashed border-slate-200 bg-slate-50/70 text-slate-500 hover:border-emerald-300 hover:text-slate-800'
            : exam.passed
              ? 'border-emerald-200/80 bg-emerald-50/60 text-emerald-900 font-semibold hover:bg-emerald-50'
              : exam.inProgressAttemptId
                ? 'border-amber-200 bg-amber-50/80 text-amber-900 font-semibold hover:bg-amber-50'
                : 'border-indigo-200/70 bg-indigo-50/50 text-indigo-900 font-semibold hover:bg-indigo-50'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {isLocked ? (
            <Lock aria-label="قفل‌شده" className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          ) : exam.passed ? (
            <CheckCircle2 aria-label="قبول‌شده" className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          ) : exam.inProgressAttemptId ? (
            <Clock aria-label="در حال برگزاری" className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          ) : (
            <ClipboardCheck className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
          )}
          <span className="truncate">{exam.title}</span>
        </div>

        <span className="text-[10px] shrink-0 tabular-nums font-bold">
          {isLocked ? (
            'قفل'
          ) : exam.passed && typeof exam.bestScorePercent === 'number' ? (
            <span className="text-emerald-700">{formatPersianNumber(exam.bestScorePercent, 0)}٪</span>
          ) : exam.inProgressAttemptId ? (
            <span className="text-amber-700">ادامه</span>
          ) : (
            <span className="text-indigo-700">{formatPersianCount(exam.questionCount)}س</span>
          )}
        </span>
      </Link>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full space-y-3.5">
      {/* Course Link & Collapse Toggle */}
      <div className="pb-3 border-b border-slate-200/80 space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <Link
            href={`/docs/${courseSlug}`}
            onClick={() => setMobileOpen(false)}
            className={`flex-1 flex items-center gap-2 p-2 rounded-xl text-xs sm:text-sm font-extrabold transition-colors min-w-0 ${
              pathname === `/docs/${courseSlug}`
                ? 'bg-emerald-50 text-emerald-800'
                : 'text-slate-900 hover:bg-slate-100 hover:text-emerald-800'
            }`}
          >
            <Layers className="h-4 w-4 text-emerald-600 shrink-0" />
            <span className="line-clamp-2 leading-snug">
              {courseTitle || outline.course?.title || 'نمای کلی دوره'}
            </span>
          </Link>

          {onToggleDesktopCollapse && (
            <button
              type="button"
              onClick={onToggleDesktopCollapse}
              title="بستن فهرست سرفصل‌ها"
              aria-label="بستن فهرست سرفصل‌ها"
              className="hidden lg:inline-flex p-1.5 mt-1 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors shrink-0"
            >
              <PanelRightClose className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 px-2 text-[11px] text-slate-500 tabular-nums">
          <span>{formatPersianCount(outline.chapters?.length ?? 0)} فصل</span>
          <span className="text-slate-300">·</span>
          <span>{formatPersianCount(totalLessonsCount)} درس</span>
          {examsSummary && examsSummary.totalCount > 0 && (
            <>
              <span className="text-slate-300">·</span>
              <span className="text-indigo-700 font-semibold">
                {formatPersianCount(examsSummary.totalCount)} آزمون
              </span>
            </>
          )}
        </div>

        {courseProgress && (
          <div className="px-2 pt-2">
            <div className="flex items-center justify-between text-[11px] mb-1.5 tabular-nums">
              <span className="text-slate-600 font-medium">
                پیشرفت دوره ({formatPersianCount(courseProgress.completedCount)} از{' '}
                {formatPersianCount(courseProgress.totalLessonsCount)})
              </span>
              <span className="font-bold text-emerald-700">
                {formatPersianCount(courseProgress.progressPercent)}٪
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.max(0, courseProgress.progressPercent))}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Quick Filter inside Sidebar when there are multiple lessons */}
      {totalLessonsCount > 4 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="جستجو در سرفصل‌ها..."
            aria-label="فیلتر سرفصل‌های دوره"
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pr-8 pl-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-emerald-600"
          />
        </div>
      )}

      {/* Chapters & Lessons Tree */}
      <div className="space-y-3 overflow-y-auto max-h-[calc(100vh-17rem)] pl-1 custom-scrollbar">
        {filteredChapters.length > 0 ? (
          filteredChapters.map((chapter, chIdx) => {
            const isCollapsed = normalizedQuery ? false : !!collapsedChapters[chapter.id];

            return (
              <div key={chapter.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => toggleChapter(chapter.id)}
                  aria-expanded={!isCollapsed}
                  className="w-full flex items-center justify-between p-2 rounded-xl text-xs font-bold text-slate-800 hover:bg-slate-100/80 transition-colors text-right gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex h-5 w-5 items-center justify-center rounded-md bg-slate-200/80 text-[10px] font-mono text-slate-700 font-bold shrink-0 tabular-nums">
                      {chIdx + 1}
                    </span>
                    <span className="truncate font-bold">{chapter.title}</span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 text-slate-400">
                    <span className="text-[10px] font-mono tabular-nums">
                      {chapter.lessons?.length ?? 0}
                    </span>
                    {isCollapsed ? (
                      <ChevronLeft className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </div>
                </button>

                {!isCollapsed && chapter.lessons && (
                  <div className="pr-3 mr-2 border-r border-slate-200 space-y-0.5">
                    {chapter.lessons.map((lesson) => {
                      const active = isLessonActive(lesson.slug);
                      const completed = completedSet.has(lesson.id);
                      return (
                        <Link
                          key={lesson.id}
                          href={`/docs/${courseSlug}/${lesson.slug}`}
                          onClick={() => setMobileOpen(false)}
                          aria-current={active ? 'page' : undefined}
                          className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs transition-colors ${
                            active
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80 font-bold'
                              : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100/80 font-medium'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {completed ? (
                              <CheckCircle2
                                aria-label="تکمیل‌شده"
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  active ? 'text-emerald-600' : 'text-emerald-600'
                                }`}
                              />
                            ) : (
                              <FileText
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  active ? 'text-emerald-600' : 'text-slate-400'
                                }`}
                              />
                            )}
                            <span className="truncate">{lesson.title}</span>
                          </div>
                          {lesson.readingTimeMinutes > 0 && (
                            <span
                              className={`text-[10px] shrink-0 tabular-nums ${
                                active ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {formatPersianCount(lesson.readingTimeMinutes)}د
                            </span>
                          )}
                        </Link>
                      );
                    })}

                    {(chapterExamsMap.get(chapter.id) || [])
                      .filter(
                        (ex) =>
                          !normalizedQuery ||
                          ex.title.toLowerCase().includes(normalizedQuery)
                      )
                      .map((exam) => (
                        <div key={exam.id} className="pt-1">
                          {renderSidebarExamLink(exam)}
                        </div>
                      ))}
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <p className="text-xs text-slate-400 p-2 text-center">
            {normalizedQuery
              ? 'درسی با این عنوان پیدا نشد.'
              : 'هنوز سرفصلی برای این دوره ثبت نشده است.'}
          </p>
        )}

        {filteredFinalExams.length > 0 && (
          <div className="pt-2.5 mt-2.5 border-t border-slate-200/80 space-y-1.5">
            <div className="flex items-center gap-1.5 px-2 text-[11px] font-extrabold text-slate-700">
              <Award className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
              <span>آزمون جامع دوره</span>
            </div>
            <div className="space-y-1">
              {filteredFinalExams.map((exam) => renderSidebarExamLink(exam))}
            </div>
          </div>
        )}
      </div>

      {/* Back to Catalog */}
      <div className="pt-3 border-t border-slate-200/80 text-xs">
        <Link
          href="/docs"
          onClick={() => setMobileOpen(false)}
          className="inline-flex items-center gap-1.5 text-slate-500 hover:text-emerald-700 font-semibold transition-colors"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          <span>بازگشت به فهرست تمام دوره‌ها</span>
        </Link>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Bar to Open Sidebar */}
      <div className="lg:hidden w-full mb-2 flex items-center justify-between p-3 rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-900 min-w-0">
          <BookOpen className="h-4 w-4 text-emerald-600 shrink-0" />
          <span className="truncate">{courseTitle || 'فهرست درس‌های دوره'}</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-expanded={mobileOpen}
          className="inline-flex items-center gap-1.5 text-xs font-bold bg-emerald-600 text-white px-3 py-1.5 rounded-xl hover:bg-emerald-700 transition-colors shrink-0"
        >
          <Menu className="h-3.5 w-3.5" />
          <span>فهرست درس‌ها</span>
        </button>
      </div>

      {/* Desktop Persistent Sticky Sidebar */}
      {!desktopCollapsed && (
        <aside
          aria-label="ناوبری سرفصل‌های دوره"
          className="hidden lg:block w-72 shrink-0 sticky top-20 rounded-2xl border border-slate-200/80 bg-white p-4"
        >
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="سرفصل‌های دوره">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />

          <div className="relative mr-auto w-[85vw] max-w-sm h-full bg-white p-5 shadow-2xl flex flex-col z-10">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
              <span className="text-sm font-extrabold text-slate-950 flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-600" />
                <span>سرفصل‌های دوره</span>
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="بستن فهرست درس‌ها"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{sidebarContent}</div>
          </div>
        </div>
      )}
    </>
  );
}
