import mongoose, { Types } from 'mongoose';
import type {
  CoursePublicDto,
  LandingInterviewSampleDto,
  LandingOverviewResponseDto,
  LandingQaPulseItemDto,
  LandingStatsDto,
} from '@techa/shared';
import {
  CourseModel,
  ExamModel,
  ExerciseModel,
  InterviewQuestionModel,
  LessonModel,
  QaQuestionModel,
  UserModel,
} from '../../models';
import { roadmapsService } from '../roadmaps-placement/roadmaps.service';

interface CountGroupRow {
  _id: Types.ObjectId;
  count: number;
}

function emptyOverview(): LandingOverviewResponseDto {
  return {
    stats: {
      coursesCount: 0,
      lessonsCount: 0,
      exercisesCount: 0,
      examsCount: 0,
      interviewQuestionsCount: 0,
      solvedQaCount: 0,
    },
    flagshipRoadmap: null,
    featuredCourses: [],
    sampleInterviewQuestions: [],
    recentSolvedQa: [],
  };
}

function computePricing(
  price: number,
  discountPrice: number | null | undefined,
  isFree: boolean
): {
  price: number;
  discountPrice: number | null;
  isFree: boolean;
  effectivePrice: number;
  discountPercent: number;
} {
  const safePrice = Math.max(0, Number(price) || 0);
  const safeDiscount =
    typeof discountPrice === 'number' && discountPrice >= 0 && discountPrice < safePrice
      ? discountPrice
      : null;

  if (isFree || safePrice === 0) {
    return {
      price: safePrice,
      discountPrice: null,
      isFree: true,
      effectivePrice: 0,
      discountPercent: 0,
    };
  }

  const effectivePrice = safeDiscount !== null ? safeDiscount : safePrice;
  const discountPercent =
    safeDiscount !== null && safePrice > 0
      ? Math.round(((safePrice - safeDiscount) / safePrice) * 100)
      : 0;

  return {
    price: safePrice,
    discountPrice: safeDiscount,
    isFree: effectivePrice === 0,
    effectivePrice,
    discountPercent,
  };
}

function safeAuthorAvatar(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/v1/public/media/') || trimmed.startsWith('/images/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return trimmed;
  } catch {
    return null;
  }
  return null;
}

class LandingService {
  public async getOverview(): Promise<LandingOverviewResponseDto> {
    if (mongoose.connection.readyState !== 1) {
      return emptyOverview();
    }

    const [
      coursesCount,
      lessonsCount,
      exercisesCount,
      examsCount,
      interviewQuestionsCount,
      solvedQaCount,
      publishedRoadmaps,
      featuredCourseDocs,
      interviewDocs,
      qaDocs,
    ] = await Promise.all([
      CourseModel.countDocuments({ status: 'published' }),
      LessonModel.countDocuments({ status: 'published' }),
      ExerciseModel.countDocuments({ isPublished: true }),
      ExamModel.countDocuments({ isPublished: true }),
      InterviewQuestionModel.countDocuments({ isPublished: true }),
      QaQuestionModel.countDocuments({
        visibility: 'public',
        isHidden: false,
        status: 'solved',
      }),
      roadmapsService.listPublishedRoadmaps().catch(() => []),
      CourseModel.find({ status: 'published' })
        .sort({ order: 1, publishedAt: -1, createdAt: -1 })
        .limit(6)
        .lean(),
      // Strictly safe public metadata projection — never selects locked answer fields
      InterviewQuestionModel.find({ isPublished: true })
        .select('_id slug title category phase seniority questionType isHot accessPolicy order createdAt')
        .sort({ isHot: -1, accessPolicy: 1, order: 1, createdAt: -1 })
        .limit(12)
        .lean(),
      QaQuestionModel.find({ visibility: 'public', isHidden: false })
        .select('_id slug title scope tags answersCount upvotesCount status hasInstructorReply authorId courseId createdAt lastActivityAt')
        .sort({ status: -1, hasInstructorReply: -1, upvotesCount: -1, lastActivityAt: -1 })
        .limit(4)
        .lean(),
    ]);

    const stats: LandingStatsDto = {
      coursesCount,
      lessonsCount,
      exercisesCount,
      examsCount,
      interviewQuestionsCount,
      solvedQaCount,
    };

    const flagshipRoadmap = publishedRoadmaps.length > 0 ? publishedRoadmaps[0] : null;

    // Batch aggregate lessons, exercises, and exams counts for the featured courses (zero N+1)
    const courseIds = featuredCourseDocs.map((c) => c._id);
    const [lessonGroups, exerciseGroups, examGroups] =
      courseIds.length > 0
        ? await Promise.all([
            LessonModel.aggregate<CountGroupRow>([
              { $match: { courseId: { $in: courseIds }, status: 'published' } },
              { $group: { _id: '$courseId', count: { $sum: 1 } } },
            ]),
            ExerciseModel.aggregate<CountGroupRow>([
              { $match: { courseId: { $in: courseIds }, isPublished: true } },
              { $group: { _id: '$courseId', count: { $sum: 1 } } },
            ]),
            ExamModel.aggregate<CountGroupRow>([
              { $match: { courseId: { $in: courseIds }, isPublished: true } },
              { $group: { _id: '$courseId', count: { $sum: 1 } } },
            ]),
          ])
        : [[], [], []];

    const lessonCountMap = new Map<string, number>(
      lessonGroups.map((g) => [g._id.toString(), g.count])
    );
    const exerciseCountMap = new Map<string, number>(
      exerciseGroups.map((g) => [g._id.toString(), g.count])
    );
    const examCountMap = new Map<string, number>(
      examGroups.map((g) => [g._id.toString(), g.count])
    );

    const featuredCourses: CoursePublicDto[] = featuredCourseDocs.map((course) => {
      const idStr = course._id.toString();
      const pricing = computePricing(course.price, course.discountPrice, course.isFree);
      const batchedLessons = lessonCountMap.get(idStr);

      return {
        id: idStr,
        slug: course.slug,
        title: course.title,
        summary: course.summary,
        description: course.description,
        level: course.level,
        icon: course.icon,
        coverStorageKey: course.coverStorageKey,
        tags: Array.isArray(course.tags) ? course.tags : [],
        prerequisites: Array.isArray(course.prerequisites) ? course.prerequisites : [],
        targetAudience: Array.isArray(course.targetAudience) ? course.targetAudience : [],
        order: course.order ?? 0,
        price: pricing.price,
        discountPrice: pricing.discountPrice,
        isFree: pricing.isFree,
        effectivePrice: pricing.effectivePrice,
        discountPercent: pricing.discountPercent,
        stats: {
          totalChapters: course.stats?.totalChapters ?? 0,
          totalLessons:
            typeof batchedLessons === 'number'
              ? batchedLessons
              : course.stats?.totalLessons ?? 0,
          estimatedReadingTimeMinutes: course.stats?.estimatedReadingTimeMinutes ?? 0,
        },
        exercisesCount: exerciseCountMap.get(idStr) ?? 0,
        examsCount: examCountMap.get(idStr) ?? 0,
        seo: course.seo,
        publishedAt: course.publishedAt ? new Date(course.publishedAt).toISOString() : null,
      };
    });

    // Prioritize isHot: true AND accessPolicy: 'free' first
    const rankedInterviews = [...interviewDocs].sort((a, b) => {
      const scoreA = (a.isHot ? 2 : 0) + (a.accessPolicy === 'free' ? 1 : 0);
      const scoreB = (b.isHot ? 2 : 0) + (b.accessPolicy === 'free' ? 1 : 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return (a.order ?? 0) - (b.order ?? 0);
    });

    const sampleInterviewQuestions: LandingInterviewSampleDto[] = rankedInterviews
      .slice(0, 3)
      .map((q) => ({
        id: q._id.toString(),
        slug: q.slug,
        title: q.title,
        category: q.category,
        phase: q.phase,
        seniority: q.seniority,
        questionType: q.questionType,
        isHot: Boolean(q.isHot),
        accessPolicy: q.accessPolicy,
      }));

    // Batched lookup for Q&A authors and linked course titles
    const authorIds: string[] = Array.from(
      new Set(qaDocs.map((q) => q.authorId?.toString()).filter((v): v is string => Boolean(v)))
    );
    const qaCourseIds: string[] = Array.from(
      new Set(qaDocs.map((q) => q.courseId?.toString()).filter((v): v is string => Boolean(v)))
    );

    const [authors, qaCourses] = await Promise.all([
      authorIds.length > 0
        ? UserModel.find({ _id: { $in: authorIds.map((id) => new Types.ObjectId(id)) } })
            .select('_id fullName displayName avatarUrl avatarStorageKey')
            .lean()
        : Promise.resolve([]),
      qaCourseIds.length > 0
        ? CourseModel.find({
            _id: { $in: qaCourseIds.map((id) => new Types.ObjectId(id)) },
            status: 'published',
          })
            .select('_id title')
            .lean()
        : Promise.resolve([]),
    ]);

    const authorMap = new Map<string, { name: string; avatar: string | null }>();
    for (const a of authors) {
      const record = a as {
        _id: Types.ObjectId;
        fullName?: string;
        displayName?: string;
        avatarUrl?: string;
        avatarStorageKey?: string;
      };
      const name = (record.displayName || record.fullName || 'کاربر تکا').trim();
      const avatar = record.avatarStorageKey
        ? `/api/v1/public/media/${record.avatarStorageKey}`
        : safeAuthorAvatar(record.avatarUrl);
      authorMap.set(record._id.toString(), { name, avatar });
    }

    const qaCourseMap = new Map<string, string>(
      qaCourses.map((c) => [c._id.toString(), c.title])
    );

    const recentSolvedQa: LandingQaPulseItemDto[] = qaDocs.map((q) => {
      const authorInfo = q.authorId ? authorMap.get(q.authorId.toString()) : undefined;
      return {
        id: q._id.toString(),
        slug: q.slug,
        title: q.title,
        scope: q.scope,
        tags: Array.isArray(q.tags) ? q.tags.slice(0, 4) : [],
        answersCount: q.answersCount ?? 0,
        upvotesCount: q.upvotesCount ?? 0,
        status: q.status,
        hasInstructorReply: Boolean(q.hasInstructorReply),
        author: authorInfo || { name: 'کاربر تکا', avatar: null },
        courseTitle: q.courseId ? qaCourseMap.get(q.courseId.toString()) || null : null,
        createdAt: q.createdAt ? new Date(q.createdAt).toISOString() : new Date().toISOString(),
      };
    });

    return {
      stats,
      flagshipRoadmap,
      featuredCourses,
      sampleInterviewQuestions,
      recentSolvedQa,
    };
  }
}

export const landingService = new LandingService();
