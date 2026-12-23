import crypto from 'node:crypto';
import { Types } from 'mongoose';
import {
  AccountQaAnswerItemDto,
  AccountQaResponseDto,
  AdminQaListQuestionsResponseDto,
  AdminQaStatsDto,
  QaAdminListQuestionsQuery,
  QaAdminModerateQuestionInput,
  QaAnswerDto,
  QaAttachmentDto,
  QaAuthorDto,
  QaCodeSnippetDto,
  QaCourseRefDto,
  QaCreateAnswerInput,
  QaCreateQuestionInput,
  QaLessonRefDto,
  QaListQuestionsQuery,
  QaListQuestionsResponseDto,
  QaPopularTagDto,
  QaQuestionDetailDto,
  QaQuestionListItemDto,
  QaSimilarQuestionDto,
  QaSimilarQuestionsQuery,
  QaToggleVoteInput,
  QaToggleVoteResponseDto,
  QaUpdateQuestionInput,
  QaVisibility,
  UserRole,
  computeCoursePricing,
  normalizeQaTag,
} from '@techa/shared';
import { QaQuestionModel, QaQuestionRaw, QaAttachmentRaw, QaCodeSnippetRaw } from '../../models/qa-question.model';
import { QaAnswerModel, QaAnswerRaw } from '../../models/qa-answer.model';
import { QaVoteModel } from '../../models/qa-vote.model';
import { CourseModel, CourseRaw } from '../../models/course.model';
import { LessonModel, LessonRaw } from '../../models/lesson.model';
import { CourseEnrollmentModel } from '../../models/course-enrollment.model';
import { UserModel } from '../../models/user.model';
import {
  BadRequestError,
  DatabaseUnavailableError,
  ForbiddenError,
  NotFoundError,
} from '../../core/errors/app-error';
import { escapeRegex } from '../../core/utils/regex';
import { isDatabaseConnected } from '../../core/database/database-status';
import { notificationService } from '../notifications/notification.service';
import { maskPhoneNumber } from '../auth/auth.security';
import { CourseNotPurchasedError } from '../learning/enrollment.service';

export interface QaActorContext {
  userId: string;
  roles: readonly UserRole[];
}

const STAFF_ROLES: readonly UserRole[] = [
  'super_admin',
  'admin',
  'content_manager',
  'content_editor',
];

const SIMILAR_STOPWORDS = new Set([
  'در',
  'از',
  'به',
  'با',
  'که',
  'این',
  'آن',
  'است',
  'هست',
  'برای',
  'چگونه',
  'چطور',
  'چرا',
  'چیست',
  'یک',
  'هم',
  'روی',
  'توی',
  'می',
  'شود',
  'دارم',
  'دارد',
  'the',
  'and',
  'for',
  'with',
  'how',
  'what',
  'why',
  'from',
  'that',
  'this',
  'not',
  'are',
  'can',
  'use',
]);

export function isStaffRoles(roles?: readonly UserRole[] | null): boolean {
  if (!roles || !Array.isArray(roles)) return false;
  return roles.some((r) => STAFF_ROLES.includes(r));
}

export function isValidObjectIdString(value?: string | null): boolean {
  return typeof value === 'string' && /^[0-9a-fA-F]{24}$/.test(value);
}

/**
 * Generates a readable, collision-resistant URL slug supporting Persian-only titles.
 */
export function generateQaSlug(title: string, randomHex?: string): string {
  const asciiPrefix = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');

  const suffix = randomHex || crypto.randomBytes(4).toString('hex');
  return asciiPrefix.length >= 3 ? `${asciiPrefix}-${suffix}` : `q-${suffix}`;
}

export function buildQaExcerpt(body: string, maxLen = 190): string {
  const flattened = String(body || '')
    .replace(/```[\s\S]*?```/g, ' [کد] ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (flattened.length <= maxLen) return flattened;
  return `${flattened.slice(0, maxLen).trim()}…`;
}

export function extractSimilarKeywords(title: string, maxKeywords = 5): string[] {
  const tokens = String(title || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_.-]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !SIMILAR_STOPWORDS.has(t));

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const tok of tokens) {
    if (!seen.has(tok)) {
      seen.add(tok);
      unique.push(tok);
    }
    if (unique.length >= maxKeywords) break;
  }
  return unique;
}

function serializeCodeSnippet(raw?: QaCodeSnippetRaw | null): QaCodeSnippetDto | null {
  if (!raw || !raw.code) return null;
  return {
    language: raw.language || 'plaintext',
    code: raw.code,
    filename: raw.filename ?? null,
  };
}

function serializeAttachments(raw?: QaAttachmentRaw[] | null): QaAttachmentDto[] {
  if (!raw || !Array.isArray(raw)) return [];
  return raw.map((att) => ({
    url: att.url,
    alt: att.alt ?? null,
    width: att.width ?? null,
    height: att.height ?? null,
  }));
}

function resolveAuthorDisplayName(user?: {
  firstName?: string | null;
  lastName?: string | null;
  phoneE164?: string | null;
}): string {
  if (!user) return 'کاربر تکا';
  const full = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  if (full) return full;
  if (user.phoneE164) return maskPhoneNumber(user.phoneE164);
  return 'کاربر تکا';
}

function isCourseDocFree(course: Pick<CourseRaw, 'price' | 'discountPrice' | 'isFree'>): boolean {
  return computeCoursePricing({
    price: course.price,
    discountPrice: course.discountPrice,
    isFree: course.isFree,
  }).isFree;
}

function ensureDbConnected(): void {
  if (!isDatabaseConnected()) {
    throw new DatabaseUnavailableError('پایگاه داده در حال حاضر در دسترس نیست.');
  }
}

export class QaService {
  private async getActiveEnrolledCourseIds(userId?: string | null): Promise<Set<string>> {
    const out = new Set<string>();
    if (!userId || !isValidObjectIdString(userId)) return out;

    const now = new Date();
    const enrollments = await CourseEnrollmentModel.find(
      {
        userId: new Types.ObjectId(userId),
        status: 'active',
        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      },
      { courseId: 1 }
    ).lean();

    for (const enr of enrollments) {
      if (enr.courseId) {
        out.add(enr.courseId.toString());
      }
    }
    return out;
  }

  private async hasActiveEnrollment(userId: string, courseId: Types.ObjectId): Promise<boolean> {
    if (!isValidObjectIdString(userId)) return false;
    const now = new Date();
    const existing = await CourseEnrollmentModel.exists({
      userId: new Types.ObjectId(userId),
      courseId,
      status: 'active',
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    });
    return Boolean(existing);
  }

  private async assertCanViewQuestion(
    question: Pick<QaQuestionRaw, 'visibility' | 'isHidden' | 'courseId' | 'authorId'>,
    actor?: QaActorContext | null
  ): Promise<void> {
    const staff = isStaffRoles(actor?.roles);
    if (staff) return;

    if (question.isHidden) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    if (question.visibility === 'enrolled_only') {
      if (!actor?.userId) {
        throw new CourseNotPurchasedError(
          'برای مشاهده پرسش و پاسخ‌های این درس، ابتدا وارد حساب کاربری خود شوید و در دوره ثبت‌نام کنید.'
        );
      }

      if (!question.courseId) {
        throw new CourseNotPurchasedError(
          'دسترسی به این سوال محدود به دانشجویان دوره است.'
        );
      }

      const enrolled = await this.hasActiveEnrollment(actor.userId, question.courseId);
      if (!enrolled) {
        throw new CourseNotPurchasedError(
          'مشاهده و مشارکت در پرسش و پاسخ‌های این درس فقط برای دانشجویان دارای اشتراک فعال دوره امکان‌پذیر است.'
        );
      }
    }
  }

  private async buildHydrationMaps(params: {
    authorIds: Types.ObjectId[];
    courseIds: Types.ObjectId[];
    lessonIds: Types.ObjectId[];
  }): Promise<{
    authors: Map<string, QaAuthorDto>;
    courses: Map<string, QaCourseRefDto>;
    lessons: Map<string, QaLessonRefDto>;
  }> {
    const uniqueAuthorIds = Array.from(new Set(params.authorIds.map((id) => id.toString()))).map(
      (id) => new Types.ObjectId(id)
    );
    const uniqueCourseIds = Array.from(new Set(params.courseIds.map((id) => id.toString()))).map(
      (id) => new Types.ObjectId(id)
    );
    const uniqueLessonIds = Array.from(new Set(params.lessonIds.map((id) => id.toString()))).map(
      (id) => new Types.ObjectId(id)
    );

    const [usersRaw, coursesRaw, lessonsRaw] = await Promise.all([
      uniqueAuthorIds.length > 0
        ? UserModel.find(
            { _id: { $in: uniqueAuthorIds } },
            { firstName: 1, lastName: 1, phoneE164: 1, avatarUrl: 1, roles: 1 }
          ).lean()
        : Promise.resolve([]),
      uniqueCourseIds.length > 0
        ? CourseModel.find(
            { _id: { $in: uniqueCourseIds } },
            { slug: 1, title: 1, price: 1, discountPrice: 1, isFree: 1 }
          ).lean<CourseRaw[]>()
        : Promise.resolve([]),
      uniqueLessonIds.length > 0
        ? LessonModel.find({ _id: { $in: uniqueLessonIds } }, { slug: 1, title: 1 }).lean<LessonRaw[]>()
        : Promise.resolve([]),
    ]);

    const authors = new Map<string, QaAuthorDto>();
    for (const u of usersRaw as Array<{
      _id: Types.ObjectId;
      firstName?: string | null;
      lastName?: string | null;
      phoneE164?: string | null;
      avatarUrl?: string | null;
      roles?: UserRole[];
    }>) {
      authors.set(u._id.toString(), {
        id: u._id.toString(),
        displayName: resolveAuthorDisplayName(u),
        avatarUrl: u.avatarUrl ?? null,
        isStaff: isStaffRoles(u.roles),
      });
    }

    const courses = new Map<string, QaCourseRefDto>();
    for (const c of coursesRaw) {
      courses.set(c._id.toString(), {
        id: c._id.toString(),
        slug: c.slug,
        title: c.title,
        isFree: isCourseDocFree(c),
      });
    }

    const lessons = new Map<string, QaLessonRefDto>();
    for (const l of lessonsRaw) {
      lessons.set(l._id.toString(), {
        id: l._id.toString(),
        slug: l.slug,
        title: l.title,
      });
    }

    return { authors, courses, lessons };
  }

  private mapQuestionToListItem(
    q: QaQuestionRaw,
    maps: {
      authors: Map<string, QaAuthorDto>;
      courses: Map<string, QaCourseRefDto>;
      lessons: Map<string, QaLessonRefDto>;
    },
    votedQuestionIds: Set<string>
  ): QaQuestionListItemDto {
    const authorIdStr = q.authorId.toString();
    const author = maps.authors.get(authorIdStr) ?? {
      id: authorIdStr,
      displayName: 'کاربر تکا',
      avatarUrl: null,
      isStaff: false,
    };
    const course = q.courseId ? maps.courses.get(q.courseId.toString()) ?? null : null;
    const lesson = q.lessonId ? maps.lessons.get(q.lessonId.toString()) ?? null : null;

    return {
      id: q._id.toString(),
      slug: q.slug,
      title: q.title,
      bodyExcerpt: buildQaExcerpt(q.body),
      scope: q.scope,
      visibility: q.visibility,
      status: q.status,
      tags: q.tags || [],
      hasCodeSnippet: Boolean(q.codeSnippet && q.codeSnippet.code),
      attachmentsCount: Array.isArray(q.attachments) ? q.attachments.length : 0,
      author,
      isEnrolledAuthor: Boolean(q.isEnrolledAuthor),
      course,
      lesson,
      acceptedAnswerId: q.acceptedAnswerId ? q.acceptedAnswerId.toString() : null,
      viewsCount: q.viewsCount || 0,
      upvotesCount: q.upvotesCount || 0,
      answersCount: q.answersCount || 0,
      isPinned: Boolean(q.isPinned),
      isHidden: Boolean(q.isHidden),
      hasInstructorReply: Boolean(q.hasInstructorReply),
      needsInstructorReply: Boolean(q.needsInstructorReply),
      hasUserUpvoted: votedQuestionIds.has(q._id.toString()),
      lastActivityAt: new Date(q.lastActivityAt || q.createdAt).toISOString(),
      createdAt: new Date(q.createdAt).toISOString(),
      updatedAt: new Date(q.updatedAt).toISOString(),
    };
  }

  private async getUserVotedIdSet(
    userId: string | undefined,
    targetType: 'question' | 'answer',
    targetIds: Types.ObjectId[]
  ): Promise<Set<string>> {
    const out = new Set<string>();
    if (!userId || !isValidObjectIdString(userId) || targetIds.length === 0) return out;

    const votes = await QaVoteModel.find(
      {
        userId: new Types.ObjectId(userId),
        targetType,
        targetId: { $in: targetIds },
      },
      { targetId: 1 }
    ).lean();

    for (const v of votes) {
      out.add(v.targetId.toString());
    }
    return out;
  }

  private async generateUniqueSlug(title: string): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = generateQaSlug(title);
      const exists = await QaQuestionModel.exists({ slug: candidate });
      if (!exists) return candidate;
    }
    return generateQaSlug(title, crypto.randomBytes(6).toString('hex'));
  }

  // ===========================================================================
  // 1. Public & Contextual List
  // ===========================================================================

  public async listQuestions(
    query: QaListQuestionsQuery,
    actor?: QaActorContext | null
  ): Promise<QaListQuestionsResponseDto> {
    ensureDbConnected();

    const staff = isStaffRoles(actor?.roles);
    const enrolledCourseIds = !staff ? await this.getActiveEnrolledCourseIds(actor?.userId) : new Set<string>();

    // Resolve optional courseSlug / lessonSlug
    let resolvedCourseId: Types.ObjectId | null = query.courseId
      ? new Types.ObjectId(query.courseId)
      : null;
    if (!resolvedCourseId && query.courseSlug) {
      const c = await CourseModel.findOne({ slug: query.courseSlug.toLowerCase() }, { _id: 1 }).lean();
      if (!c) {
        return {
          items: [],
          pagination: { page: query.page, limit: query.limit, total: 0, totalPages: 0, hasMore: false },
          popularTags: query.includeTags ? [] : undefined,
        };
      }
      resolvedCourseId = c._id;
    }

    let resolvedLessonId: Types.ObjectId | null = query.lessonId
      ? new Types.ObjectId(query.lessonId)
      : null;
    if (!resolvedLessonId && query.lessonSlug) {
      const lessonFilter: Record<string, unknown> = { slug: query.lessonSlug.toLowerCase() };
      if (resolvedCourseId) {
        lessonFilter.courseId = resolvedCourseId;
      }
      const l = await LessonModel.findOne(lessonFilter, { _id: 1 }).lean();
      if (!l) {
        return {
          items: [],
          pagination: { page: query.page, limit: query.limit, total: 0, totalPages: 0, hasMore: false },
          popularTags: query.includeTags ? [] : undefined,
        };
      }
      resolvedLessonId = l._id;
    }

    const andConditions: Record<string, unknown>[] = [];

    if (!staff) {
      andConditions.push({ isHidden: false });
      const visibilityOr: Record<string, unknown>[] = [{ visibility: 'public' }];
      if (enrolledCourseIds.size > 0) {
        visibilityOr.push({
          visibility: 'enrolled_only',
          courseId: { $in: Array.from(enrolledCourseIds).map((id) => new Types.ObjectId(id)) },
        });
      }
      andConditions.push({ $or: visibilityOr });
    }

    if (query.scope) {
      andConditions.push({ scope: query.scope });
    }

    if (resolvedCourseId) {
      andConditions.push({ courseId: resolvedCourseId });
    }

    if (resolvedLessonId) {
      andConditions.push({ lessonId: resolvedLessonId });
    }

    if (query.tag) {
      const cleanTag = normalizeQaTag(query.tag);
      if (cleanTag) {
        andConditions.push({ tags: cleanTag });
      }
    }

    if (query.status && query.status !== 'all') {
      if (query.status === 'unanswered') {
        andConditions.push({ answersCount: 0, status: { $ne: 'closed' } });
      } else if (query.status === 'instructor_replied') {
        andConditions.push({ hasInstructorReply: true });
      } else {
        andConditions.push({ status: query.status });
      }
    }

    if (query.sort === 'unanswered') {
      andConditions.push({ answersCount: 0, status: { $ne: 'closed' } });
    }

    if (query.search && query.search.trim().length > 0) {
      const rx = new RegExp(escapeRegex(query.search.trim().slice(0, 80)), 'i');
      andConditions.push({
        $or: [
          { title: { $regex: rx } },
          { body: { $regex: rx } },
          { tags: { $in: [rx] } },
        ],
      });
    }

    const filter: Record<string, unknown> =
      andConditions.length === 0
        ? {}
        : andConditions.length === 1
          ? andConditions[0]
          : { $and: andConditions };

    let sortSpec: Record<string, 1 | -1>;
    switch (query.sort) {
      case 'newest':
        sortSpec = { isPinned: -1, createdAt: -1 };
        break;
      case 'most_voted':
        sortSpec = { isPinned: -1, upvotesCount: -1, lastActivityAt: -1 };
        break;
      case 'unanswered':
        sortSpec = { isPinned: -1, createdAt: -1 };
        break;
      case 'active':
      default:
        sortSpec = { isPinned: -1, lastActivityAt: -1 };
        break;
    }

    const skip = (query.page - 1) * query.limit;

    const [itemsRaw, total, popularTagsRaw] = await Promise.all([
      QaQuestionModel.find(filter)
        .sort(sortSpec)
        .skip(skip)
        .limit(query.limit)
        .lean<QaQuestionRaw[]>(),
      QaQuestionModel.countDocuments(filter),
      query.includeTags
        ? QaQuestionModel.aggregate<{ _id: string; count: number }>([
            { $match: filter },
            { $unwind: '$tags' },
            { $group: { _id: '$tags', count: { $sum: 1 } } },
            { $sort: { count: -1, _id: 1 } },
            { $limit: 16 },
          ])
        : Promise.resolve(null),
    ]);

    const maps = await this.buildHydrationMaps({
      authorIds: itemsRaw.map((q) => q.authorId),
      courseIds: itemsRaw.map((q) => q.courseId).filter((id): id is Types.ObjectId => Boolean(id)),
      lessonIds: itemsRaw.map((q) => q.lessonId).filter((id): id is Types.ObjectId => Boolean(id)),
    });

    const votedQuestionIds = await this.getUserVotedIdSet(
      actor?.userId,
      'question',
      itemsRaw.map((q) => q._id)
    );

    const items = itemsRaw.map((q) => this.mapQuestionToListItem(q, maps, votedQuestionIds));
    const totalPages = Math.ceil(total / query.limit);

    const response: QaListQuestionsResponseDto = {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasMore: query.page < totalPages,
      },
    };

    if (popularTagsRaw) {
      response.popularTags = popularTagsRaw.map(
        (t): QaPopularTagDto => ({ tag: t._id, count: t.count })
      );
    }

    return response;
  }

  // ===========================================================================
  // 2. Smart Duplicate / Similar Question Detection
  // ===========================================================================

  public async findSimilarQuestions(
    query: QaSimilarQuestionsQuery,
    actor?: QaActorContext | null
  ): Promise<QaSimilarQuestionDto[]> {
    ensureDbConnected();

    const keywords = extractSimilarKeywords(query.title, 5);
    if (keywords.length === 0) return [];

    const staff = isStaffRoles(actor?.roles);
    const enrolledCourseIds = !staff ? await this.getActiveEnrolledCourseIds(actor?.userId) : new Set<string>();

    const andConditions: Record<string, unknown>[] = [
      {
        $or: [{ status: 'solved' }, { answersCount: { $gt: 0 } }],
      },
      {
        $or: keywords.flatMap((kw) => {
          const rx = new RegExp(escapeRegex(kw), 'i');
          return [{ title: { $regex: rx } }, { tags: { $in: [rx] } }];
        }),
      },
    ];

    if (!staff) {
      andConditions.push({ isHidden: false });
      const visibilityOr: Record<string, unknown>[] = [{ visibility: 'public' }];
      if (enrolledCourseIds.size > 0) {
        visibilityOr.push({
          visibility: 'enrolled_only',
          courseId: { $in: Array.from(enrolledCourseIds).map((id) => new Types.ObjectId(id)) },
        });
      }
      andConditions.push({ $or: visibilityOr });
    }

    if (query.courseId) {
      andConditions.push({ courseId: new Types.ObjectId(query.courseId) });
    }
    if (query.lessonId) {
      andConditions.push({ lessonId: new Types.ObjectId(query.lessonId) });
    }
    if (query.scope) {
      andConditions.push({ scope: query.scope });
    }

    const matches = await QaQuestionModel.find({ $and: andConditions })
      .sort({ status: -1, hasInstructorReply: -1, upvotesCount: -1, answersCount: -1 })
      .limit(Math.min(query.limit, 10))
      .lean<QaQuestionRaw[]>();

    if (matches.length === 0) return [];

    const maps = await this.buildHydrationMaps({
      authorIds: [],
      courseIds: matches.map((q) => q.courseId).filter((id): id is Types.ObjectId => Boolean(id)),
      lessonIds: matches.map((q) => q.lessonId).filter((id): id is Types.ObjectId => Boolean(id)),
    });

    return matches.map((q) => ({
      id: q._id.toString(),
      slug: q.slug,
      title: q.title,
      status: q.status,
      scope: q.scope,
      visibility: q.visibility,
      answersCount: q.answersCount || 0,
      upvotesCount: q.upvotesCount || 0,
      hasInstructorReply: Boolean(q.hasInstructorReply),
      courseTitle: q.courseId ? maps.courses.get(q.courseId.toString())?.title ?? null : null,
      lessonTitle: q.lessonId ? maps.lessons.get(q.lessonId.toString())?.title ?? null : null,
    }));
  }

  // ===========================================================================
  // 3. Question Detail (Atomic View Increment + Sorted Answers)
  // ===========================================================================

  public async getQuestionByIdOrSlug(
    idOrSlug: string,
    actor?: QaActorContext | null
  ): Promise<QaQuestionDetailDto> {
    ensureDbConnected();

    const cleanParam = String(idOrSlug || '').trim();
    if (!cleanParam) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    const lookup: Record<string, unknown> = isValidObjectIdString(cleanParam)
      ? { _id: new Types.ObjectId(cleanParam) }
      : { slug: cleanParam.toLowerCase() };

    const question = await QaQuestionModel.findOne(lookup).lean<QaQuestionRaw | null>();
    if (!question) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    await this.assertCanViewQuestion(question, actor);

    // Non-blocking atomic view count increment
    void QaQuestionModel.updateOne({ _id: question._id }, { $inc: { viewsCount: 1 } }).catch(() => {});

    const answersRaw = await QaAnswerModel.find({ questionId: question._id })
      .sort({ isAccepted: -1, isInstructorReply: -1, upvotesCount: -1, createdAt: 1 })
      .lean<QaAnswerRaw[]>();

    const maps = await this.buildHydrationMaps({
      authorIds: [question.authorId, ...answersRaw.map((a) => a.authorId)],
      courseIds: question.courseId ? [question.courseId] : [],
      lessonIds: question.lessonId ? [question.lessonId] : [],
    });

    const [votedQ, votedA] = await Promise.all([
      this.getUserVotedIdSet(actor?.userId, 'question', [question._id]),
      this.getUserVotedIdSet(
        actor?.userId,
        'answer',
        answersRaw.map((a) => a._id)
      ),
    ]);

    const staff = isStaffRoles(actor?.roles);
    const isAuthor = Boolean(actor?.userId && question.authorId.toString() === actor.userId);

    const answers: QaAnswerDto[] = answersRaw.map((ans) => {
      const ansAuthorId = ans.authorId.toString();
      return {
        id: ans._id.toString(),
        questionId: ans.questionId.toString(),
        body: ans.body,
        codeSnippet: serializeCodeSnippet(ans.codeSnippet),
        attachments: serializeAttachments(ans.attachments),
        author: maps.authors.get(ansAuthorId) ?? {
          id: ansAuthorId,
          displayName: 'کاربر تکا',
          avatarUrl: null,
          isStaff: false,
        },
        isInstructorReply: Boolean(ans.isInstructorReply),
        isAccepted: Boolean(ans.isAccepted),
        upvotesCount: ans.upvotesCount || 0,
        hasUserUpvoted: votedA.has(ans._id.toString()),
        createdAt: new Date(ans.createdAt).toISOString(),
        updatedAt: new Date(ans.updatedAt).toISOString(),
      };
    });

    const questionAuthorId = question.authorId.toString();
    const author = maps.authors.get(questionAuthorId) ?? {
      id: questionAuthorId,
      displayName: 'کاربر تکا',
      avatarUrl: null,
      isStaff: false,
    };

    return {
      id: question._id.toString(),
      slug: question.slug,
      title: question.title,
      body: question.body,
      scope: question.scope,
      visibility: question.visibility,
      status: question.status,
      tags: question.tags || [],
      codeSnippet: serializeCodeSnippet(question.codeSnippet),
      attachments: serializeAttachments(question.attachments),
      author,
      isEnrolledAuthor: Boolean(question.isEnrolledAuthor),
      course: question.courseId ? maps.courses.get(question.courseId.toString()) ?? null : null,
      lesson: question.lessonId ? maps.lessons.get(question.lessonId.toString()) ?? null : null,
      acceptedAnswerId: question.acceptedAnswerId ? question.acceptedAnswerId.toString() : null,
      viewsCount: (question.viewsCount || 0) + 1,
      upvotesCount: question.upvotesCount || 0,
      answersCount: question.answersCount || 0,
      isPinned: Boolean(question.isPinned),
      isHidden: Boolean(question.isHidden),
      hasInstructorReply: Boolean(question.hasInstructorReply),
      needsInstructorReply: Boolean(question.needsInstructorReply),
      hasUserUpvoted: votedQ.has(question._id.toString()),
      canEdit: Boolean(staff || isAuthor),
      canDelete: Boolean(staff || (isAuthor && (question.answersCount || 0) === 0)),
      canAcceptAnswer: Boolean(staff || isAuthor),
      canAnswer: Boolean(actor?.userId && (staff || question.status !== 'closed')),
      lastActivityAt: new Date(question.lastActivityAt || question.createdAt).toISOString(),
      createdAt: new Date(question.createdAt).toISOString(),
      updatedAt: new Date(question.updatedAt).toISOString(),
      answers,
      userVotedIds: {
        question: votedQ.has(question._id.toString()),
        answerIds: Array.from(votedA),
      },
    };
  }

  // ===========================================================================
  // 4. Create / Update / Delete Question
  // ===========================================================================

  public async createQuestion(
    input: QaCreateQuestionInput,
    actor: QaActorContext
  ): Promise<QaQuestionDetailDto> {
    ensureDbConnected();

    const staff = isStaffRoles(actor.roles);
    let courseObjId: Types.ObjectId | null = null;
    let lessonObjId: Types.ObjectId | null = null;
    let visibility: QaVisibility = 'public';
    let isEnrolledAuthor = false;

    if (input.scope === 'course' || input.scope === 'lesson') {
      if (!input.courseId) {
        throw new BadRequestError('انتخاب دوره برای این نوع سوال الزامی است.');
      }
      const course = await CourseModel.findById(input.courseId, {
        _id: 1,
        slug: 1,
        title: 1,
        price: 1,
        discountPrice: 1,
        isFree: 1,
        status: 1,
      }).lean<CourseRaw | null>();

      if (!course || (!staff && course.status !== 'published')) {
        throw new NotFoundError('دوره انتخاب‌شده یافت نشد.');
      }

      courseObjId = course._id;
      const isFreeCourse = isCourseDocFree(course);
      isEnrolledAuthor = await this.hasActiveEnrollment(actor.userId, course._id);

      if (input.scope === 'lesson') {
        if (!input.lessonId) {
          throw new BadRequestError('انتخاب درس برای سوال درسی الزامی است.');
        }
        const lesson = await LessonModel.findOne(
          { _id: new Types.ObjectId(input.lessonId), courseId: course._id },
          { _id: 1, status: 1 }
        ).lean<LessonRaw | null>();

        if (!lesson || (!staff && lesson.status !== 'published')) {
          throw new NotFoundError('درس انتخاب‌شده در این دوره یافت نشد.');
        }
        lessonObjId = lesson._id;

        if (!isFreeCourse) {
          visibility = 'enrolled_only';
          if (!staff && !isEnrolledAuthor) {
            throw new CourseNotPurchasedError(
              'ثبت سوال در بخش درس‌های دوره پولی فقط برای دانشجویان دارای اشتراک فعال امکان‌پذیر است.'
            );
          }
        }
      }
    }

    const slug = await this.generateUniqueSlug(input.title);
    const now = new Date();

    const created = await QaQuestionModel.create({
      slug,
      title: input.title.trim(),
      body: input.body.trim(),
      scope: input.scope,
      visibility,
      status: 'open',
      tags: input.tags || [],
      codeSnippet: input.codeSnippet
        ? {
            language: input.codeSnippet.language,
            code: input.codeSnippet.code,
            filename: input.codeSnippet.filename ?? null,
          }
        : null,
      attachments: (input.attachments || []).map((a) => ({
        url: a.url,
        alt: a.alt ?? null,
        width: a.width ?? null,
        height: a.height ?? null,
      })),
      authorId: new Types.ObjectId(actor.userId),
      isEnrolledAuthor,
      courseId: courseObjId,
      lessonId: lessonObjId,
      acceptedAnswerId: null,
      viewsCount: 0,
      upvotesCount: 0,
      answersCount: 0,
      isPinned: false,
      isHidden: false,
      hasInstructorReply: false,
      needsInstructorReply: !staff,
      lastActivityAt: now,
    });

    return this.getQuestionByIdOrSlug(created._id.toString(), actor);
  }

  public async updateQuestion(
    questionId: string,
    input: QaUpdateQuestionInput,
    actor: QaActorContext
  ): Promise<QaQuestionDetailDto> {
    ensureDbConnected();

    if (!isValidObjectIdString(questionId)) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    const question = await QaQuestionModel.findById(questionId);
    if (!question) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    const staff = isStaffRoles(actor.roles);
    const isAuthor = question.authorId.toString() === actor.userId;
    if (!staff && !isAuthor) {
      throw new ForbiddenError('شما اجازه ویرایش این سوال را ندارید.');
    }

    if (input.title !== undefined) {
      question.title = input.title.trim();
    }
    if (input.body !== undefined) {
      question.body = input.body.trim();
    }
    if (input.tags !== undefined) {
      question.tags = input.tags;
    }
    if (input.codeSnippet !== undefined) {
      question.codeSnippet = input.codeSnippet
        ? {
            language: input.codeSnippet.language,
            code: input.codeSnippet.code,
            filename: input.codeSnippet.filename ?? null,
          }
        : null;
    }
    if (input.attachments !== undefined) {
      question.attachments = input.attachments.map((a) => ({
        url: a.url,
        alt: a.alt ?? null,
        width: a.width ?? null,
        height: a.height ?? null,
      }));
    }

    await question.save();
    return this.getQuestionByIdOrSlug(question._id.toString(), actor);
  }

  public async deleteQuestion(questionId: string, actor: QaActorContext): Promise<{ deleted: true }> {
    ensureDbConnected();

    if (!isValidObjectIdString(questionId)) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    const question = await QaQuestionModel.findById(questionId).lean<QaQuestionRaw | null>();
    if (!question) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    const staff = isStaffRoles(actor.roles);
    const isAuthor = question.authorId.toString() === actor.userId;

    if (!staff) {
      if (!isAuthor) {
        throw new ForbiddenError('شما اجازه حذف این سوال را ندارید.');
      }
      if ((question.answersCount || 0) > 0) {
        throw new BadRequestError('سوالی که دارای پاسخ است توسط نویسنده قابل حذف نیست.');
      }
    }

    await this.cascadeDeleteQuestion(question._id);
    return { deleted: true };
  }

  private async cascadeDeleteQuestion(questionId: Types.ObjectId): Promise<void> {
    const answerIds = await QaAnswerModel.find({ questionId }, { _id: 1 }).lean();
    const ansObjIds = answerIds.map((a) => a._id);

    await Promise.all([
      QaVoteModel.deleteMany({ targetType: 'question', targetId: questionId }),
      ansObjIds.length > 0
        ? QaVoteModel.deleteMany({ targetType: 'answer', targetId: { $in: ansObjIds } })
        : Promise.resolve(),
      QaAnswerModel.deleteMany({ questionId }),
      QaQuestionModel.deleteOne({ _id: questionId }),
    ]);
  }

  // ===========================================================================
  // 5. Answers & Accept Solution
  // ===========================================================================

  public async createAnswer(
    questionId: string,
    input: QaCreateAnswerInput,
    actor: QaActorContext
  ): Promise<QaAnswerDto> {
    ensureDbConnected();

    if (!isValidObjectIdString(questionId)) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    const question = await QaQuestionModel.findById(questionId).lean<QaQuestionRaw | null>();
    if (!question) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    await this.assertCanViewQuestion(question, actor);

    const staff = isStaffRoles(actor.roles);
    if (question.status === 'closed' && !staff) {
      throw new ForbiddenError('این سوال بسته شده است و امکان ثبت پاسخ جدید وجود ندارد.');
    }

    const created = await QaAnswerModel.create({
      questionId: question._id,
      authorId: new Types.ObjectId(actor.userId),
      body: input.body.trim(),
      codeSnippet: input.codeSnippet
        ? {
            language: input.codeSnippet.language,
            code: input.codeSnippet.code,
            filename: input.codeSnippet.filename ?? null,
          }
        : null,
      attachments: (input.attachments || []).map((a) => ({
        url: a.url,
        alt: a.alt ?? null,
        width: a.width ?? null,
        height: a.height ?? null,
      })),
      isInstructorReply: staff,
      isAccepted: false,
      upvotesCount: 0,
    });

    const updateSet: Record<string, unknown> = { lastActivityAt: new Date() };
    if (staff) {
      updateSet.hasInstructorReply = true;
      updateSet.needsInstructorReply = false;
    }

    await QaQuestionModel.updateOne(
      { _id: question._id },
      {
        $inc: { answersCount: 1 },
        $set: updateSet,
      }
    );

    // Notify question author (skip self-reply)
    if (question.authorId.toString() !== actor.userId) {
      const notifTitle = staff
        ? 'پاسخ مدرس به سوال شما ثبت شد'
        : 'پاسخ جدیدی برای سوال شما ثبت شد';
      void notificationService.createForUser({
        userId: question.authorId,
        type: 'system',
        title: notifTitle,
        message: `برای سوال «${question.title}» یک پاسخ جدید ارسال شد.`,
        actionUrl: `/qa/${question.slug}`,
        actionLabel: 'مشاهده پاسخ',
        metadata: {
          courseId: question.courseId ?? null,
        },
      });
    }

    const maps = await this.buildHydrationMaps({
      authorIds: [created.authorId],
      courseIds: [],
      lessonIds: [],
    });

    return {
      id: created._id.toString(),
      questionId: created.questionId.toString(),
      body: created.body,
      codeSnippet: serializeCodeSnippet(created.codeSnippet),
      attachments: serializeAttachments(created.attachments),
      author: maps.authors.get(actor.userId) ?? {
        id: actor.userId,
        displayName: 'کاربر تکا',
        avatarUrl: null,
        isStaff: staff,
      },
      isInstructorReply: Boolean(created.isInstructorReply),
      isAccepted: Boolean(created.isAccepted),
      upvotesCount: 0,
      hasUserUpvoted: false,
      createdAt: new Date(created.createdAt).toISOString(),
      updatedAt: new Date(created.updatedAt).toISOString(),
    };
  }

  public async toggleAcceptAnswer(
    questionId: string,
    answerId: string,
    actor: QaActorContext
  ): Promise<{
    questionId: string;
    acceptedAnswerId: string | null;
    status: 'open' | 'solved' | 'closed';
  }> {
    ensureDbConnected();

    if (!isValidObjectIdString(questionId) || !isValidObjectIdString(answerId)) {
      throw new NotFoundError('سوال یا پاسخ مورد نظر یافت نشد.');
    }

    const question = await QaQuestionModel.findById(questionId);
    if (!question) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    const staff = isStaffRoles(actor.roles);
    const isAuthor = question.authorId.toString() === actor.userId;
    if (!staff && !isAuthor) {
      throw new ForbiddenError('فقط نویسنده سوال یا تیم آموزشی می‌توانند پاسخ صحیح را انتخاب کنند.');
    }

    const answer = await QaAnswerModel.findOne({ _id: answerId, questionId: question._id });
    if (!answer) {
      throw new NotFoundError('پاسخ مورد نظر برای این سوال یافت نشد.');
    }

    const currentlyAccepted =
      question.acceptedAnswerId && question.acceptedAnswerId.toString() === answer._id.toString();

    if (currentlyAccepted) {
      await Promise.all([
        QaAnswerModel.updateMany({ questionId: question._id }, { $set: { isAccepted: false } }),
        QaQuestionModel.updateOne(
          { _id: question._id },
          {
            $set: {
              acceptedAnswerId: null,
              status: question.status === 'closed' ? 'closed' : 'open',
              needsInstructorReply: !question.hasInstructorReply,
              lastActivityAt: new Date(),
            },
          }
        ),
      ]);

      return {
        questionId: question._id.toString(),
        acceptedAnswerId: null,
        status: question.status === 'closed' ? 'closed' : 'open',
      };
    }

    await Promise.all([
      QaAnswerModel.updateMany({ questionId: question._id }, { $set: { isAccepted: false } }),
      QaAnswerModel.updateOne({ _id: answer._id }, { $set: { isAccepted: true } }),
      QaQuestionModel.updateOne(
        { _id: question._id },
        {
          $set: {
            acceptedAnswerId: answer._id,
            status: 'solved',
            needsInstructorReply: false,
            lastActivityAt: new Date(),
          },
        }
      ),
    ]);

    // Notify answer author (skip self-accept)
    if (answer.authorId.toString() !== actor.userId) {
      void notificationService.createForUser({
        userId: answer.authorId,
        type: 'system',
        title: 'پاسخ شما به عنوان راه‌حل نهایی انتخاب شد',
        message: `پاسخ شما در سوال «${question.title}» توسط پرسشگر تأیید و حل‌شده علامت خورد.`,
        actionUrl: `/qa/${question.slug}`,
        actionLabel: 'مشاهده سوال',
        metadata: {
          courseId: question.courseId ?? null,
        },
      });
    }

    return {
      questionId: question._id.toString(),
      acceptedAnswerId: answer._id.toString(),
      status: 'solved',
    };
  }

  // ===========================================================================
  // 6. Atomic Upvote Toggle
  // ===========================================================================

  public async toggleVote(
    input: QaToggleVoteInput,
    actor: QaActorContext
  ): Promise<QaToggleVoteResponseDto> {
    ensureDbConnected();

    const targetObjId = new Types.ObjectId(input.targetId);
    const userObjId = new Types.ObjectId(actor.userId);

    if (input.targetType === 'question') {
      const q = await QaQuestionModel.findById(targetObjId).lean<QaQuestionRaw | null>();
      if (!q) throw new NotFoundError('سوال مورد نظر یافت نشد.');
      await this.assertCanViewQuestion(q, actor);
    } else {
      const a = await QaAnswerModel.findById(targetObjId).lean<QaAnswerRaw | null>();
      if (!a) throw new NotFoundError('پاسخ مورد نظر یافت نشد.');
      const q = await QaQuestionModel.findById(a.questionId).lean<QaQuestionRaw | null>();
      if (!q) throw new NotFoundError('سوال مرتبط با این پاسخ یافت نشد.');
      await this.assertCanViewQuestion(q, actor);
    }

    const existingVote = await QaVoteModel.findOneAndDelete({
      userId: userObjId,
      targetType: input.targetType,
      targetId: targetObjId,
    }).lean();

    let voted = false;
    let delta = -1;

    if (!existingVote) {
      try {
        await QaVoteModel.create({
          userId: userObjId,
          targetType: input.targetType,
          targetId: targetObjId,
          createdAt: new Date(),
        });
        voted = true;
        delta = 1;
      } catch (err: unknown) {
        const mongoCode = (err as { code?: number })?.code;
        if (mongoCode === 11000) {
          // Concurrent double-vote caught by unique index; return current count without double incrementing
          const currentDoc =
            input.targetType === 'question'
              ? await QaQuestionModel.findById(targetObjId, { upvotesCount: 1 }).lean()
              : await QaAnswerModel.findById(targetObjId, { upvotesCount: 1 }).lean();
          return {
            targetType: input.targetType,
            targetId: input.targetId,
            voted: true,
            upvotesCount: currentDoc?.upvotesCount ?? 0,
          };
        }
        throw err;
      }
    }

    const updated =
      input.targetType === 'question'
        ? await QaQuestionModel.findByIdAndUpdate(
            targetObjId,
            { $inc: { upvotesCount: delta } },
            { new: true, projection: { upvotesCount: 1 } }
          ).lean()
        : await QaAnswerModel.findByIdAndUpdate(
            targetObjId,
            { $inc: { upvotesCount: delta } },
            { new: true, projection: { upvotesCount: 1 } }
          ).lean();

    const safeCount = Math.max(0, updated?.upvotesCount ?? 0);
    if ((updated?.upvotesCount ?? 0) < 0) {
      if (input.targetType === 'question') {
        void QaQuestionModel.updateOne({ _id: targetObjId }, { $set: { upvotesCount: 0 } }).catch(() => {});
      } else {
        void QaAnswerModel.updateOne({ _id: targetObjId }, { $set: { upvotesCount: 0 } }).catch(() => {});
      }
    }

    return {
      targetType: input.targetType,
      targetId: input.targetId,
      voted,
      upvotesCount: safeCount,
    };
  }

  // ===========================================================================
  // 7. Student Account Q&A Tab (/api/account/qa)
  // ===========================================================================

  public async getAccountQa(actor: QaActorContext): Promise<AccountQaResponseDto> {
    ensureDbConnected();

    const userObjId = new Types.ObjectId(actor.userId);

    const [myQuestionsRaw, myAnswersRaw] = await Promise.all([
      QaQuestionModel.find({ authorId: userObjId })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean<QaQuestionRaw[]>(),
      QaAnswerModel.find({ authorId: userObjId })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean<QaAnswerRaw[]>(),
    ]);

    const answerQuestionIds = Array.from(
      new Set(myAnswersRaw.map((a) => a.questionId.toString()))
    ).map((id) => new Types.ObjectId(id));

    const parentQuestionsRaw =
      answerQuestionIds.length > 0
        ? await QaQuestionModel.find(
            { _id: { $in: answerQuestionIds } },
            { slug: 1, title: 1, scope: 1, status: 1 }
          ).lean<QaQuestionRaw[]>()
        : [];

    const parentMap = new Map<string, QaQuestionRaw>();
    for (const pq of parentQuestionsRaw) {
      parentMap.set(pq._id.toString(), pq);
    }

    const maps = await this.buildHydrationMaps({
      authorIds: [userObjId],
      courseIds: myQuestionsRaw.map((q) => q.courseId).filter((id): id is Types.ObjectId => Boolean(id)),
      lessonIds: myQuestionsRaw.map((q) => q.lessonId).filter((id): id is Types.ObjectId => Boolean(id)),
    });

    const votedQ = await this.getUserVotedIdSet(
      actor.userId,
      'question',
      myQuestionsRaw.map((q) => q._id)
    );

    const myQuestions = myQuestionsRaw.map((q) => this.mapQuestionToListItem(q, maps, votedQ));

    const myAnswers: AccountQaAnswerItemDto[] = myAnswersRaw
      .map((a) => {
        const parent = parentMap.get(a.questionId.toString());
        if (!parent) return null;
        return {
          id: a._id.toString(),
          questionId: a.questionId.toString(),
          questionSlug: parent.slug,
          questionTitle: parent.title,
          questionScope: parent.scope,
          questionStatus: parent.status,
          bodyExcerpt: buildQaExcerpt(a.body, 150),
          isAccepted: Boolean(a.isAccepted),
          isInstructorReply: Boolean(a.isInstructorReply),
          upvotesCount: a.upvotesCount || 0,
          createdAt: new Date(a.createdAt).toISOString(),
        };
      })
      .filter((item): item is AccountQaAnswerItemDto => item !== null);

    const totalUpvotesReceived =
      myQuestionsRaw.reduce((sum, q) => sum + (q.upvotesCount || 0), 0) +
      myAnswersRaw.reduce((sum, a) => sum + (a.upvotesCount || 0), 0);

    return {
      myQuestions,
      myAnswers,
      stats: {
        questionsCount: myQuestionsRaw.length,
        solvedQuestionsCount: myQuestionsRaw.filter((q) => q.status === 'solved').length,
        answersCount: myAnswersRaw.length,
        acceptedAnswersCount: myAnswersRaw.filter((a) => a.isAccepted).length,
        totalUpvotesReceived,
      },
    };
  }

  // ===========================================================================
  // 8. Admin Support Inbox & Moderation (/api/admin/qa)
  // ===========================================================================

  public async getAdminStats(): Promise<AdminQaStatsDto> {
    ensureDbConnected();

    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);

    const [
      totalQuestions,
      openQuestions,
      solvedQuestions,
      closedQuestions,
      unansweredCount,
      needsInstructorReplyCount,
      enrolledPriorityCount,
      hiddenCount,
      pinnedCount,
      totalAnswers,
      todayQuestionsCount,
    ] = await Promise.all([
      QaQuestionModel.countDocuments({}),
      QaQuestionModel.countDocuments({ status: 'open' }),
      QaQuestionModel.countDocuments({ status: 'solved' }),
      QaQuestionModel.countDocuments({ status: 'closed' }),
      QaQuestionModel.countDocuments({ answersCount: 0, isHidden: false, status: { $ne: 'closed' } }),
      QaQuestionModel.countDocuments({ needsInstructorReply: true, isHidden: false, status: { $ne: 'closed' } }),
      QaQuestionModel.countDocuments({
        isEnrolledAuthor: true,
        needsInstructorReply: true,
        isHidden: false,
        status: { $ne: 'closed' },
      }),
      QaQuestionModel.countDocuments({ isHidden: true }),
      QaQuestionModel.countDocuments({ isPinned: true }),
      QaAnswerModel.countDocuments({}),
      QaQuestionModel.countDocuments({ createdAt: { $gte: startOfToday } }),
    ]);

    return {
      totalQuestions,
      openQuestions,
      solvedQuestions,
      closedQuestions,
      unansweredCount,
      needsInstructorReplyCount,
      enrolledPriorityCount,
      hiddenCount,
      pinnedCount,
      totalAnswers,
      todayQuestionsCount,
    };
  }

  public async listAdminQuestions(
    query: QaAdminListQuestionsQuery
  ): Promise<AdminQaListQuestionsResponseDto> {
    ensureDbConnected();

    const andConditions: Record<string, unknown>[] = [];

    switch (query.queue) {
      case 'needs_reply':
        andConditions.push({ needsInstructorReply: true, isHidden: false, status: { $ne: 'closed' } });
        break;
      case 'enrolled_priority':
        andConditions.push({
          isEnrolledAuthor: true,
          needsInstructorReply: true,
          isHidden: false,
          status: { $ne: 'closed' },
        });
        break;
      case 'unsolved':
        andConditions.push({ status: 'open', isHidden: false });
        break;
      case 'hidden':
        andConditions.push({ isHidden: true });
        break;
      case 'pinned':
        andConditions.push({ isPinned: true });
        break;
      case 'all':
      default:
        break;
    }

    if (query.scope) andConditions.push({ scope: query.scope });
    if (query.visibility) andConditions.push({ visibility: query.visibility });
    if (query.status) andConditions.push({ status: query.status });
    if (query.courseId) andConditions.push({ courseId: new Types.ObjectId(query.courseId) });

    if (query.search && query.search.trim().length > 0) {
      const rx = new RegExp(escapeRegex(query.search.trim().slice(0, 80)), 'i');
      andConditions.push({
        $or: [
          { title: { $regex: rx } },
          { body: { $regex: rx } },
          { slug: { $regex: rx } },
          { tags: { $in: [rx] } },
        ],
      });
    }

    const filter: Record<string, unknown> =
      andConditions.length === 0
        ? {}
        : andConditions.length === 1
          ? andConditions[0]
          : { $and: andConditions };

    const skip = (query.page - 1) * query.limit;

    const [itemsRaw, total] = await Promise.all([
      QaQuestionModel.find(filter)
        // Priority Support Inbox sorting: Needs instructor reply -> Enrolled student -> Oldest first
        .sort({ needsInstructorReply: -1, isEnrolledAuthor: -1, createdAt: 1 })
        .skip(skip)
        .limit(query.limit)
        .lean<QaQuestionRaw[]>(),
      QaQuestionModel.countDocuments(filter),
    ]);

    const maps = await this.buildHydrationMaps({
      authorIds: itemsRaw.map((q) => q.authorId),
      courseIds: itemsRaw.map((q) => q.courseId).filter((id): id is Types.ObjectId => Boolean(id)),
      lessonIds: itemsRaw.map((q) => q.lessonId).filter((id): id is Types.ObjectId => Boolean(id)),
    });

    const totalPages = Math.ceil(total / query.limit);

    return {
      items: itemsRaw.map((q) => this.mapQuestionToListItem(q, maps, new Set())),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasMore: query.page < totalPages,
      },
    };
  }

  public async moderateQuestion(
    questionId: string,
    input: QaAdminModerateQuestionInput
  ): Promise<QaQuestionListItemDto> {
    ensureDbConnected();

    if (!isValidObjectIdString(questionId)) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    const question = await QaQuestionModel.findById(questionId);
    if (!question) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    if (input.isPinned !== undefined) question.isPinned = input.isPinned;
    if (input.isHidden !== undefined) question.isHidden = input.isHidden;
    if (input.status !== undefined) {
      question.status = input.status;
      if (input.status === 'closed' || input.status === 'solved') {
        question.needsInstructorReply = false;
      }
    }
    if (input.needsInstructorReply !== undefined) {
      question.needsInstructorReply = input.needsInstructorReply;
    }

    await question.save();
    const lean = question.toObject() as QaQuestionRaw;

    const maps = await this.buildHydrationMaps({
      authorIds: [lean.authorId],
      courseIds: lean.courseId ? [lean.courseId] : [],
      lessonIds: lean.lessonId ? [lean.lessonId] : [],
    });

    return this.mapQuestionToListItem(lean, maps, new Set());
  }

  public async deleteAdminQuestion(questionId: string): Promise<{ deleted: true }> {
    ensureDbConnected();

    if (!isValidObjectIdString(questionId)) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    const question = await QaQuestionModel.findById(questionId).lean<QaQuestionRaw | null>();
    if (!question) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    await this.cascadeDeleteQuestion(question._id);
    return { deleted: true };
  }

  public async deleteAdminAnswer(answerId: string): Promise<{ deleted: true; questionId: string }> {
    ensureDbConnected();

    if (!isValidObjectIdString(answerId)) {
      throw new NotFoundError('پاسخ مورد نظر یافت نشد.');
    }

    const answer = await QaAnswerModel.findById(answerId).lean<QaAnswerRaw | null>();
    if (!answer) {
      throw new NotFoundError('پاسخ مورد نظر یافت نشد.');
    }

    await Promise.all([
      QaVoteModel.deleteMany({ targetType: 'answer', targetId: answer._id }),
      QaAnswerModel.deleteOne({ _id: answer._id }),
    ]);

    // Recalculate parent question counters & instructor/accepted state accurately
    const [remainingCount, hasInstructorReply, acceptedAns] = await Promise.all([
      QaAnswerModel.countDocuments({ questionId: answer.questionId }),
      QaAnswerModel.exists({ questionId: answer.questionId, isInstructorReply: true }),
      QaAnswerModel.findOne({ questionId: answer.questionId, isAccepted: true }, { _id: 1 }).lean(),
    ]);

    const question = await QaQuestionModel.findById(answer.questionId);
    if (question) {
      question.answersCount = remainingCount;
      question.hasInstructorReply = Boolean(hasInstructorReply);
      if (acceptedAns) {
        question.acceptedAnswerId = acceptedAns._id;
      } else if (question.acceptedAnswerId?.toString() === answer._id.toString()) {
        question.acceptedAnswerId = null;
        if (question.status === 'solved') {
          question.status = 'open';
        }
      }
      if (!hasInstructorReply && question.status === 'open') {
        question.needsInstructorReply = true;
      }
      await question.save();
    }

    return { deleted: true, questionId: answer.questionId.toString() };
  }
}

export const qaService = new QaService();
