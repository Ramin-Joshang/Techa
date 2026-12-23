import { Types } from 'mongoose';
import {
  computeCoursePricing,
  QuickSearchChapterItemDto,
  QuickSearchCourseItemDto,
  QuickSearchInterviewItemDto,
  QuickSearchLessonItemDto,
  QuickSearchQaItemDto,
  QuickSearchResponseDto,
  QuickSearchTagItemDto,
} from '@techa/shared';
import { CourseModel, CourseRaw } from '../../models/course.model';
import { ChapterModel, ChapterRaw } from '../../models/chapter.model';
import { LessonModel, LessonRaw } from '../../models/lesson.model';
import { QaQuestionModel, QaQuestionRaw } from '../../models/qa-question.model';
import {
  InterviewQuestionModel,
  InterviewQuestionRaw,
} from '../../models/interview-question.model';
import { escapeRegex } from '../../core/utils/regex';
import { isDatabaseConnected } from '../../core/database/database-status';
import { DatabaseUnavailableError } from '../../core/errors/app-error';

const MAX_COURSES = 5;
const MAX_CHAPTERS = 5;
const MAX_LESSONS = 8;
const MAX_TAGS = 6;
const MAX_QA = 5;
const MAX_INTERVIEWS = 5;

export class QuickSearchService {
  /**
   * Instant Ctrl+K / Cmd+K search across published Courses, Chapters, Lessons, and Tags.
   * - Protected with escapeRegex and max 80 char query limit.
   * - Strictly filters published content chain (course -> chapter -> lesson).
   * - When query is empty or < 2 chars, returns popular published courses & top tags as quick suggestions.
   */
  public async quickSearch(rawQuery: string): Promise<QuickSearchResponseDto> {
    if (!isDatabaseConnected() && process.env.NODE_ENV === 'production') {
      throw new DatabaseUnavailableError('پایگاه داده در دسترس نیست.');
    }

    const q = (rawQuery || '').trim().slice(0, 80);

    if (!isDatabaseConnected()) {
      return {
        query: q,
        isSuggestions: q.length < 2,
        courses: [],
        chapters: [],
        lessons: [],
        tags: [],
        qa: [],
        interviews: [],
      };
    }

    // Fetch all published courses (lightweight projection) to enforce strict published chain and compute tags
    const publishedCourses = await CourseModel.find(
      { status: 'published' },
      {
        _id: 1,
        slug: 1,
        title: 1,
        summary: 1,
        level: 1,
        price: 1,
        discountPrice: 1,
        isFree: 1,
        tags: 1,
        order: 1,
      }
    )
      .sort({ order: 1, _id: 1 })
      .lean<CourseRaw[]>();

    if (!publishedCourses || publishedCourses.length === 0) {
      return {
        query: q,
        isSuggestions: q.length < 2,
        courses: [],
        chapters: [],
        lessons: [],
        tags: [],
        qa: [],
        interviews: [],
      };
    }

    // Build tag frequency map across published courses
    const tagCountMap = new Map<string, number>();
    const courseById = new Map<
      string,
      {
        course: CourseRaw;
        isFree: boolean;
        effectivePrice: number;
      }
    >();
    const publishedCourseIds: Types.ObjectId[] = [];

    for (const c of publishedCourses) {
      const pricing = computeCoursePricing({
        price: c.price,
        discountPrice: c.discountPrice,
        isFree: c.isFree,
      });
      courseById.set(c._id.toString(), {
        course: c,
        isFree: pricing.isFree,
        effectivePrice: pricing.effectivePrice,
      });
      publishedCourseIds.push(c._id);

      for (const rawTag of c.tags || []) {
        const cleanTag = String(rawTag || '').trim();
        if (!cleanTag) continue;
        tagCountMap.set(cleanTag, (tagCountMap.get(cleanTag) || 0) + 1);
      }
    }

    // Empty or single-char query -> quick suggestions (popular courses + top tags)
    if (q.length < 2) {
      const suggestedCourses: QuickSearchCourseItemDto[] = publishedCourses
        .slice(0, MAX_COURSES)
        .map((c) => {
          const entry = courseById.get(c._id.toString())!;
          return {
            id: c._id.toString(),
            slug: c.slug,
            title: c.title,
            summary: c.summary,
            level: c.level,
            isFree: entry.isFree,
            effectivePrice: entry.effectivePrice,
            tags: c.tags || [],
            url: `/docs/${c.slug}`,
          };
        });

      const suggestedTags: QuickSearchTagItemDto[] = Array.from(tagCountMap.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, MAX_TAGS)
        .map(([tag, coursesCount]) => ({
          tag,
          coursesCount,
          url: `/docs?tag=${encodeURIComponent(tag)}`,
        }));

      return {
        query: q,
        isSuggestions: true,
        courses: suggestedCourses,
        chapters: [],
        lessons: [],
        tags: suggestedTags,
        qa: [],
        interviews: [],
      };
    }

    const searchRegex = new RegExp(escapeRegex(q), 'i');

    // Run course matching, published chapter lookup, matched chapters, public Q&A, and published interviews in parallel
    const [
      matchedCoursesRaw,
      publishedChaptersRaw,
      matchedChaptersRaw,
      matchedQaRaw,
      matchedInterviewsRaw,
    ] = await Promise.all([
      CourseModel.find(
        {
          status: 'published',
          $or: [
            { title: { $regex: searchRegex } },
            { summary: { $regex: searchRegex } },
            { slug: { $regex: searchRegex } },
            { tags: { $in: [searchRegex] } },
          ],
        },
        {
          _id: 1,
          slug: 1,
          title: 1,
          summary: 1,
          level: 1,
          price: 1,
          discountPrice: 1,
          isFree: 1,
          tags: 1,
          order: 1,
        }
      )
        .sort({ order: 1, _id: 1 })
        .limit(MAX_COURSES)
        .lean<CourseRaw[]>(),
      ChapterModel.find(
        {
          courseId: { $in: publishedCourseIds },
          status: 'published',
        },
        { _id: 1, courseId: 1, title: 1, slug: 1, order: 1 }
      ).lean<ChapterRaw[]>(),
      ChapterModel.find(
        {
          courseId: { $in: publishedCourseIds },
          status: 'published',
          $or: [
            { title: { $regex: searchRegex } },
            { summary: { $regex: searchRegex } },
            { slug: { $regex: searchRegex } },
          ],
        },
        { _id: 1, courseId: 1, title: 1, slug: 1, order: 1 }
      )
        .sort({ order: 1, _id: 1 })
        .limit(MAX_CHAPTERS)
        .lean<ChapterRaw[]>(),
      QaQuestionModel.find(
        {
          visibility: 'public',
          isHidden: false,
          $or: [
            { title: { $regex: searchRegex } },
            { body: { $regex: searchRegex } },
            { tags: { $in: [searchRegex] } },
          ],
        },
        {
          _id: 1,
          slug: 1,
          title: 1,
          status: 1,
          scope: 1,
          answersCount: 1,
          upvotesCount: 1,
          hasInstructorReply: 1,
          courseId: 1,
        }
      )
        .sort({ status: -1, hasInstructorReply: -1, upvotesCount: -1, lastActivityAt: -1 })
        .limit(MAX_QA)
        .lean<QaQuestionRaw[]>(),
      InterviewQuestionModel.find(
        {
          isPublished: true,
          $or: [
            { title: { $regex: searchRegex } },
            { summary: { $regex: searchRegex } },
            { tags: { $in: [searchRegex] } },
          ],
        },
        {
          _id: 1,
          slug: 1,
          title: 1,
          category: 1,
          phase: 1,
          seniority: 1,
          questionType: 1,
          isHot: 1,
          accessPolicy: 1,
        }
      )
        .sort({ isHot: -1, viewsCount: -1, order: 1 })
        .limit(MAX_INTERVIEWS)
        .lean<InterviewQuestionRaw[]>(),
    ]);

    const publishedChapterMap = new Map<string, ChapterRaw>();
    const publishedChapterIds: Types.ObjectId[] = [];
    for (const ch of publishedChaptersRaw || []) {
      publishedChapterMap.set(ch._id.toString(), ch);
      publishedChapterIds.push(ch._id);
    }

    // Query lessons strictly within published courses AND published chapters
    let matchedLessonsRaw: LessonRaw[] = [];
    if (publishedChapterIds.length > 0) {
      matchedLessonsRaw = await LessonModel.find(
        {
          status: 'published',
          courseId: { $in: publishedCourseIds },
          chapterId: { $in: publishedChapterIds },
          $or: [
            { title: { $regex: searchRegex } },
            { slug: { $regex: searchRegex } },
            { 'seo.metaDescription': { $regex: searchRegex } },
          ],
        },
        {
          _id: 1,
          courseId: 1,
          chapterId: 1,
          title: 1,
          slug: 1,
          readingTimeMinutes: 1,
          'seo.metaDescription': 1,
          order: 1,
        }
      )
        .sort({ order: 1, _id: 1 })
        .limit(MAX_LESSONS)
        .lean<LessonRaw[]>();
    }

    const courses: QuickSearchCourseItemDto[] = (matchedCoursesRaw || []).map((c) => {
      const pricing = computeCoursePricing({
        price: c.price,
        discountPrice: c.discountPrice,
        isFree: c.isFree,
      });
      return {
        id: c._id.toString(),
        slug: c.slug,
        title: c.title,
        summary: c.summary,
        level: c.level,
        isFree: pricing.isFree,
        effectivePrice: pricing.effectivePrice,
        tags: c.tags || [],
        url: `/docs/${c.slug}`,
      };
    });

    const chapters: QuickSearchChapterItemDto[] = (matchedChaptersRaw || [])
      .map((ch) => {
        const parent = courseById.get(ch.courseId.toString());
        if (!parent) return null;
        return {
          id: ch._id.toString(),
          slug: ch.slug,
          title: ch.title,
          courseId: ch.courseId.toString(),
          courseSlug: parent.course.slug,
          courseTitle: parent.course.title,
          url: `/docs/${parent.course.slug}`,
        };
      })
      .filter((item): item is QuickSearchChapterItemDto => item !== null);

    const lessons: QuickSearchLessonItemDto[] = (matchedLessonsRaw || [])
      .map((lesson) => {
        const parent = courseById.get(lesson.courseId.toString());
        const chapter = publishedChapterMap.get(lesson.chapterId.toString());
        if (!parent || !chapter) return null;
        return {
          id: lesson._id.toString(),
          slug: lesson.slug,
          title: lesson.title,
          summary: lesson.seo?.metaDescription || lesson.title,
          courseId: lesson.courseId.toString(),
          courseSlug: parent.course.slug,
          courseTitle: parent.course.title,
          chapterTitle: chapter.title,
          isFree: parent.isFree,
          readingTimeMinutes: lesson.readingTimeMinutes || 1,
          url: `/docs/${parent.course.slug}/${lesson.slug}`,
        };
      })
      .filter((item): item is QuickSearchLessonItemDto => item !== null);

    const tags: QuickSearchTagItemDto[] = Array.from(tagCountMap.entries())
      .filter(([tag]) => searchRegex.test(tag))
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, MAX_TAGS)
      .map(([tag, coursesCount]) => ({
        tag,
        coursesCount,
        url: `/docs?tag=${encodeURIComponent(tag)}`,
      }));

    const qa: QuickSearchQaItemDto[] = (matchedQaRaw || []).map((q) => {
      const parentCourse = q.courseId ? courseById.get(q.courseId.toString()) : undefined;
      return {
        id: q._id.toString(),
        slug: q.slug,
        title: q.title,
        status: q.status,
        scope: q.scope,
        answersCount: q.answersCount || 0,
        upvotesCount: q.upvotesCount || 0,
        hasInstructorReply: Boolean(q.hasInstructorReply),
        courseTitle: parentCourse ? parentCourse.course.title : null,
        url: `/qa/${q.slug}`,
      };
    });

    const interviews: QuickSearchInterviewItemDto[] = (matchedInterviewsRaw || []).map((q) => ({
      id: q._id.toString(),
      slug: q.slug,
      title: q.title,
      category: q.category,
      phase: q.phase,
      seniority: q.seniority,
      questionType: q.questionType,
      isHot: Boolean(q.isHot),
      accessPolicy: q.accessPolicy,
      url: `/interview-bank/${q.slug}`,
    }));

    return {
      query: q,
      isSuggestions: false,
      courses,
      chapters,
      lessons,
      tags,
      qa,
      interviews,
    };
  }
}

export const quickSearchService = new QuickSearchService();
