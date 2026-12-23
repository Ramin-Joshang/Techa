import crypto from 'node:crypto';
import { Types } from 'mongoose';
import {
  AdminCreatePlacementQuestionDto,
  AdminCreatePlacementQuestionDtoSchema,
  AdminCreatePlacementTestDto,
  AdminPlacementAnalyticsDto,
  AdminPlacementQuestionDto,
  AdminPlacementTestDto,
  AdminPlacementTestListQuery,
  AdminUpdatePlacementQuestionDto,
  AdminUpdatePlacementTestDto,
  PlacementAttemptResultDto,
  PlacementGuestLockedResultDto,
  PlacementRewardCouponDto,
  PublicPlacementTestDetailDto,
  PublicPlacementTestListItemDto,
  SanitizedPlacementQuestionDto,
  StartPlacementAttemptDto,
  StartPlacementAttemptResponseDto,
  SubmitPlacementAttemptDto,
  UserRole,
  computeCoursePricing,
} from '@techa/shared';
import { RoadmapModel, RoadmapRaw } from '../../models/roadmap.model';
import { PlacementTestModel, PlacementTestRaw } from '../../models/placement-test.model';
import {
  PlacementQuestionModel,
  PlacementQuestionRaw,
} from '../../models/placement-question.model';
import {
  PlacementAttemptModel,
  PlacementAttemptRaw,
  PlacementQuestionSnapshotItemRaw,
} from '../../models/placement-attempt.model';
import { CourseModel, CourseRaw } from '../../models/course.model';
import { CourseEnrollmentModel } from '../../models/course-enrollment.model';
import { CouponModel, CouponRaw } from '../../models/coupon.model';
import { OrderModel } from '../../models/order.model';
import { UserModel } from '../../models/user.model';
import { notificationService } from '../notifications/notification.service';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/app-error';
import { escapeRegex } from '../../core/utils/regex';
import { maskPhoneNumber } from '../auth/auth.security';
import { AuthenticatedAdminActor } from '../admin/authz/permissions.middleware';
import { adminAuditService } from '../admin/audit/audit.service';
import { RequestAuditContext } from '../admin/media/media.service';
import {
  GUEST_TOKEN_TTL_MS,
  RoadmapNodeMeta,
  buildZeroExperienceFastTrackResult,
  generateGuestToken,
  gradePlacementAttempt,
  hashGuestToken,
  roundPercent,
  selectAndOrderTieredQuestions,
  verifyGuestTokenHash,
} from './placement-engine';
import { buildLinkedCoursesSummaryMap, roadmapsService } from './roadmaps.service';

async function recordPlacementAudit(params: {
  actor: AuthenticatedAdminActor;
  action: 'create' | 'update' | 'delete';
  resourceType: 'placement_test' | 'placement_question';
  resourceId: string;
  changedFields: string[];
  changeSummary: string;
  ctx: RequestAuditContext;
}): Promise<void> {
  await adminAuditService.record({
    actorUserId: params.actor.userId,
    actorRole: params.actor.primaryRole,
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId,
    requestId: params.ctx.requestId,
    changedFields: params.changedFields,
    changeSummary: params.changeSummary,
    ipHash: params.ctx.ipHash,
    userAgent: params.ctx.userAgent,
  });
}

function extractRoadmapNodesMeta(roadmap: RoadmapRaw): RoadmapNodeMeta[] {
  const result: RoadmapNodeMeta[] = [];
  (roadmap.phases || []).forEach((phase, pIdx) => {
    const phaseOrder = typeof phase.order === 'number' ? phase.order : pIdx;
    (phase.nodes || []).forEach((node, nIdx) => {
      result.push({
        nodeId: node.nodeId,
        skillKey: node.skillKey.toLowerCase(),
        title: node.title,
        statusType: node.statusType,
        courseId: node.courseId ? node.courseId.toString() : null,
        isOptional: Boolean(node.isOptional),
        masteryThresholdPercent: Number(node.masteryThresholdPercent || 70),
        phaseOrder,
        nodeOrder: typeof node.order === 'number' ? node.order : nIdx,
      });
    });
  });
  return result;
}

function getRoadmapSkillTitleMap(roadmap: RoadmapRaw): Map<string, string> {
  const map = new Map<string, string>();
  for (const phase of roadmap.phases || []) {
    for (const node of phase.nodes || []) {
      map.set(node.skillKey.toLowerCase(), node.title);
    }
  }
  return map;
}

function sanitizeSnapshotQuestion(
  q: PlacementQuestionSnapshotItemRaw,
  skillTitleMap: Map<string, string>
): SanitizedPlacementQuestionDto {
  return {
    questionId: q.questionId.toString(),
    skillKey: q.skillKey,
    skillTitle: skillTitleMap.get(q.skillKey.toLowerCase()) || q.skillKey,
    level: q.level,
    weight: q.weight,
    prompt: q.prompt,
    codeSnippet: q.codeSnippet
      ? { language: q.codeSnippet.language, code: q.codeSnippet.code }
      : null,
    options: (q.options || []).map((o) => ({ id: o.id, text: o.text })),
  };
}

function generatePersonalCouponCode(prefix: string): string {
  const cleanPrefix =
    (prefix || 'TECHA-PLC').replace(/[^A-Z0-9_-]/gi, '').toUpperCase().slice(0, 12) || 'TECHA-PLC';
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${cleanPrefix}-${rand}`;
}

export async function hydratePlacementRewardCoupons(
  attempts: PlacementAttemptRaw[],
  userId?: string,
  testConfigById?: Map<string, { title?: string; discountPercent?: number; maxDiscountAmount?: number | null }>
): Promise<Map<string, PlacementRewardCouponDto>> {
  const result = new Map<string, PlacementRewardCouponDto>();
  const withCoupon = attempts.filter((a) => Boolean(a.rewardCouponCode || a.rewardCouponId));
  if (withCoupon.length === 0) return result;

  const couponIds = Array.from(
    new Set(
      withCoupon
        .map((a) => a.rewardCouponId?.toString())
        .filter((id): id is string => Boolean(id && Types.ObjectId.isValid(id)))
    )
  ).map((id) => new Types.ObjectId(id));

  const couponCodes = Array.from(
    new Set(
      withCoupon
        .map((a) => a.rewardCouponCode?.trim().toUpperCase())
        .filter((c): c is string => Boolean(c))
    )
  );

  const orQuery: Record<string, unknown>[] = [];
  if (couponIds.length > 0) orQuery.push({ _id: { $in: couponIds } });
  if (couponCodes.length > 0) orQuery.push({ code: { $in: couponCodes } });

  const [coupons, paidOrders] = await Promise.all([
    orQuery.length > 0 ? CouponModel.find({ $or: orQuery }).lean<CouponRaw[]>() : Promise.resolve([]),
    userId && Types.ObjectId.isValid(userId) && couponCodes.length > 0
      ? OrderModel.find({
          userId: new Types.ObjectId(userId),
          status: 'paid',
          couponCode: { $in: couponCodes },
        })
          .select({ couponCode: 1, couponId: 1 })
          .lean()
      : Promise.resolve([]),
  ]);

  const couponById = new Map<string, CouponRaw>();
  const couponByCode = new Map<string, CouponRaw>();
  const referencedCourseIds = new Set<string>();

  for (const c of coupons || []) {
    couponById.set(c._id.toString(), c);
    couponByCode.set(c.code.toUpperCase(), c);
    if (Array.isArray(c.applicableCourseIds) && c.applicableCourseIds.length === 1) {
      referencedCourseIds.add(c.applicableCourseIds[0].toString());
    }
  }

  for (const att of withCoupon) {
    const snapCourseId = att.rewardCouponSnapshot?.courseId?.toString();
    const recCourseId = att.recommendedCourseId?.toString();
    if (snapCourseId) referencedCourseIds.add(snapCourseId);
    if (recCourseId) referencedCourseIds.add(recCourseId);
  }

  const courseObjIds = Array.from(referencedCourseIds)
    .filter((id) => Types.ObjectId.isValid(id))
    .map((id) => new Types.ObjectId(id));

  const courses =
    courseObjIds.length > 0
      ? await CourseModel.find({ _id: { $in: courseObjIds } })
          .select({ _id: 1, slug: 1, title: 1 })
          .lean<Array<{ _id: Types.ObjectId; slug: string; title: string }>>()
      : [];
  const courseById = new Map(courses.map((c) => [c._id.toString(), c]));

  const usedCodes = new Set<string>();
  const usedIds = new Set<string>();
  for (const o of paidOrders || []) {
    if (o.couponCode) usedCodes.add(String(o.couponCode).toUpperCase());
    if (o.couponId) usedIds.add(o.couponId.toString());
  }

  const now = Date.now();
  for (const att of withCoupon) {
    const attId = att._id.toString();
    const coupon =
      (att.rewardCouponId ? couponById.get(att.rewardCouponId.toString()) : undefined) ||
      (att.rewardCouponCode ? couponByCode.get(att.rewardCouponCode.toUpperCase()) : undefined);

    const code = coupon?.code || att.rewardCouponCode;
    if (!code) continue;

    const testMeta = testConfigById?.get(att.placementTestId.toString());
    const snap = att.rewardCouponSnapshot;
    const expiresAtDate = coupon?.expiresAt || att.rewardCouponExpiresAt || null;
    const expiresAtIso = expiresAtDate
      ? new Date(expiresAtDate).toISOString()
      : new Date(now + 48 * 60 * 60 * 1000).toISOString();

    const isExpired = expiresAtDate ? new Date(expiresAtDate).getTime() < now : false;
    const isUsed = Boolean(
      (coupon &&
        coupon.usageLimit !== null &&
        coupon.usageLimit !== undefined &&
        coupon.usedCount >= coupon.usageLimit) ||
        (coupon && usedIds.has(coupon._id.toString())) ||
        usedCodes.has(code.toUpperCase())
    );

    const applicableCourseIds = coupon?.applicableCourseIds
      ? coupon.applicableCourseIds.map((id) => id.toString())
      : snap?.courseId
        ? [snap.courseId.toString()]
        : [];

    const isRoadmapWide =
      snap?.isRoadmapWide !== undefined
        ? Boolean(snap.isRoadmapWide)
        : applicableCourseIds.length !== 1;

    const primaryCourseId =
      applicableCourseIds.length === 1
        ? applicableCourseIds[0]
        : snap?.courseId?.toString() || att.recommendedCourseId?.toString() || null;

    const primaryCourse = primaryCourseId ? courseById.get(primaryCourseId) : undefined;

    result.set(attId, {
      code,
      discountPercent: coupon?.value ?? snap?.discountPercent ?? testMeta?.discountPercent ?? 15,
      maxDiscountAmount:
        coupon?.maxDiscountAmount ??
        snap?.maxDiscountAmount ??
        testMeta?.maxDiscountAmount ??
        null,
      expiresAt: expiresAtIso,
      courseId: primaryCourse?._id?.toString() ?? primaryCourseId ?? null,
      courseSlug: primaryCourse?.slug ?? snap?.courseSlug ?? null,
      courseTitle:
        primaryCourse?.title ??
        snap?.courseTitle ??
        (isRoadmapWide ? 'تمام دوره‌های پولی نقشه راه' : null),
      isRoadmapWide,
      isUsed,
      isExpired,
      applicableCourseIds,
      placementTestTitle: testMeta?.title ?? null,
    });
  }

  return result;
}

interface IssuedCouponResult {
  couponId: Types.ObjectId | null;
  dto: PlacementRewardCouponDto;
  isNew: boolean;
}

export class PlacementService {
  // ===========================================================================
  // Helper: One-Time Anti-Abuse Personal Welcome Coupon Generator
  // ===========================================================================

  private async resolveCouponTargetCourses(params: {
    userObjectId: Types.ObjectId;
    roadmap: RoadmapRaw;
    recommendedCourseId: string | null;
  }): Promise<{
    applicableCourseIds: Types.ObjectId[];
    primaryCourse: CourseRaw | null;
    isRoadmapWide: boolean;
  }> {
    // Collect ordered course IDs from roadmap
    const roadmapCourseIds: Types.ObjectId[] = [];
    const seen = new Set<string>();
    const sortedPhases = [...(params.roadmap.phases || [])].sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0)
    );
    for (const p of sortedPhases) {
      const sortedNodes = [...(p.nodes || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      for (const n of sortedNodes) {
        if (n.statusType === 'course' && n.courseId) {
          const idStr = n.courseId.toString();
          if (Types.ObjectId.isValid(idStr) && !seen.has(idStr)) {
            seen.add(idStr);
            roadmapCourseIds.push(new Types.ObjectId(idStr));
          }
        }
      }
    }

    if (
      params.recommendedCourseId &&
      Types.ObjectId.isValid(params.recommendedCourseId) &&
      !seen.has(params.recommendedCourseId)
    ) {
      seen.add(params.recommendedCourseId);
      roadmapCourseIds.unshift(new Types.ObjectId(params.recommendedCourseId));
    }

    const [courses, activeEnrollments] = await Promise.all([
      roadmapCourseIds.length > 0
        ? CourseModel.find({ _id: { $in: roadmapCourseIds }, status: 'published' })
            .select({ _id: 1, slug: 1, title: 1, price: 1, discountPrice: 1, isFree: 1 })
            .lean<CourseRaw[]>()
        : Promise.resolve([]),
      roadmapCourseIds.length > 0
        ? CourseEnrollmentModel.find({
            userId: params.userObjectId,
            courseId: { $in: roadmapCourseIds },
            status: 'active',
          })
            .select({ courseId: 1 })
            .lean()
        : Promise.resolve([]),
    ]);

    const courseById = new Map((courses || []).map((c) => [c._id.toString(), c]));
    const ownedSet = new Set((activeEnrollments || []).map((e) => e.courseId.toString()));

    const isPaidCourse = (c: CourseRaw): boolean => {
      const pricing = computeCoursePricing({
        price: c.price,
        discountPrice: c.discountPrice,
        isFree: c.isFree,
      });
      return !pricing.isFree && pricing.effectivePrice > 0;
    };

    // 1. Prefer recommendedCourseId if published, paid, and not already owned
    if (params.recommendedCourseId) {
      const recCourse = courseById.get(params.recommendedCourseId);
      if (recCourse && isPaidCourse(recCourse) && !ownedSet.has(recCourse._id.toString())) {
        return {
          applicableCourseIds: [recCourse._id],
          primaryCourse: recCourse,
          isRoadmapWide: false,
        };
      }
    }

    // 2. Fallback: next unowned paid course in roadmap phase/node order
    for (const cId of roadmapCourseIds) {
      const idStr = cId.toString();
      const course = courseById.get(idStr);
      if (course && isPaidCourse(course) && !ownedSet.has(idStr)) {
        return {
          applicableCourseIds: [course._id],
          primaryCourse: course,
          isRoadmapWide: false,
        };
      }
    }

    // 3. Fallback: valid for all paid courses in the roadmap (if any)
    const allRoadmapPaidCourses = roadmapCourseIds
      .map((id) => courseById.get(id.toString()))
      .filter((c): c is CourseRaw => Boolean(c && isPaidCourse(c)));

    if (allRoadmapPaidCourses.length > 0) {
      return {
        applicableCourseIds: allRoadmapPaidCourses.map((c) => c._id),
        primaryCourse: allRoadmapPaidCourses[0],
        isRoadmapWide: allRoadmapPaidCourses.length > 1,
      };
    }

    // 4. Final fallback: empty applicableCourseIds (valid across platform paid courses) so enabled coupon is never silently skipped
    return {
      applicableCourseIds: [],
      primaryCourse: null,
      isRoadmapWide: true,
    };
  }

  private async issueWelcomeCouponIfEligible(params: {
    userId: string;
    test: PlacementTestRaw;
    roadmap: RoadmapRaw;
    recommendedCourseId: string | null;
  }): Promise<IssuedCouponResult | null> {
    const cfg = params.test.rewardCouponConfig;
    if (!cfg || !cfg.enabled) {
      return null;
    }

    if (!Types.ObjectId.isValid(params.userId)) {
      return null;
    }

    const userObjectId = new Types.ObjectId(params.userId);

    // Check previous reward coupon issued to this user for this placement test
    const previousRewardAttempt = await PlacementAttemptModel.findOne({
      userId: userObjectId,
      placementTestId: params.test._id,
      $or: [{ rewardCouponCode: { $ne: null } }, { rewardCouponId: { $ne: null } }],
    })
      .sort({ completedAt: -1, createdAt: -1 })
      .lean<PlacementAttemptRaw>();

    if (previousRewardAttempt) {
      const hydrated = await hydratePlacementRewardCoupons(
        [previousRewardAttempt],
        params.userId,
        new Map([
          [
            params.test._id.toString(),
            {
              title: params.test.title,
              discountPercent: cfg.discountPercent,
              maxDiscountAmount: cfg.maxDiscountAmount ?? null,
            },
          ],
        ])
      );
      const existingDto = hydrated.get(previousRewardAttempt._id.toString());
      // If user has an active, unused, unexpired coupon from an earlier attempt, return it!
      if (existingDto && !existingDto.isUsed && !existingDto.isExpired) {
        return {
          couponId: previousRewardAttempt.rewardCouponId ?? null,
          dto: existingDto,
          isNew: false,
        };
      }
      // Anti-abuse: if they already consumed or expired a reward coupon for this test, do not mint another
      if (existingDto && (existingDto.isUsed || existingDto.isExpired)) {
        return null;
      }
    }

    const target = await this.resolveCouponTargetCourses({
      userObjectId,
      roadmap: params.roadmap,
      recommendedCourseId: params.recommendedCourseId,
    });

    const validHours = Math.min(720, Math.max(1, Number(cfg.validHours) || 48));
    const expiresAt = new Date(Date.now() + validHours * 60 * 60 * 1000);
    const discountPercent = Math.min(100, Math.max(1, Math.round(cfg.discountPercent || 15)));

    // Generate unique personal coupon bound strictly to this user
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generatePersonalCouponCode(cfg.codePrefix || 'TECHA-PLC');
      try {
        const coupon = await CouponModel.create({
          code,
          description: `کد تخفیف خوش‌آمدگویی تعیین سطح «${params.test.title}»`,
          type: 'percent',
          value: discountPercent,
          maxDiscountAmount: cfg.maxDiscountAmount ?? null,
          minOrderAmount: 0,
          usageLimit: 1,
          usedCount: 0,
          perUserLimit: 1,
          applicableCourseIds: target.applicableCourseIds,
          restrictedUserId: userObjectId,
          startsAt: new Date(),
          expiresAt,
          isActive: true,
        });

        const dto: PlacementRewardCouponDto = {
          code: coupon.code,
          discountPercent: coupon.value,
          maxDiscountAmount: coupon.maxDiscountAmount ?? null,
          expiresAt: expiresAt.toISOString(),
          courseId: target.primaryCourse ? target.primaryCourse._id.toString() : null,
          courseSlug: target.primaryCourse ? target.primaryCourse.slug : null,
          courseTitle: target.isRoadmapWide
            ? `تمام دوره‌های نقشه راه «${params.roadmap.title}»`
            : target.primaryCourse?.title ?? null,
          isRoadmapWide: target.isRoadmapWide,
          isUsed: false,
          isExpired: false,
          applicableCourseIds: target.applicableCourseIds.map((id) => id.toString()),
          placementTestTitle: params.test.title,
        };

        return {
          couponId: coupon._id,
          dto,
          isNew: true,
        };
      } catch (err: any) {
        if (err?.code === 11000) continue; // Retry on rare code collision
        throw err;
      }
    }

    return null;
  }

  private async notifyWelcomeCouponIssued(params: {
    userId: string;
    attemptId: string;
    testTitle: string;
    coupon: PlacementRewardCouponDto;
  }): Promise<void> {
    const expiryHours = Math.max(
      1,
      Math.round((new Date(params.coupon.expiresAt).getTime() - Date.now()) / (60 * 60 * 1000))
    );
    const scopeText = params.coupon.courseTitle
      ? `برای «${params.coupon.courseTitle}»`
      : 'برای شروع مسیر یادگیری شما';

    await notificationService.createForUser({
      userId: params.userId,
      type: 'coupon',
      title: `کد تخفیف ${params.coupon.discountPercent}٪ خوش‌آمدگویی شما آماده است!`,
      message: `بابت تکمیل آزمون تعیین سطح «${params.testTitle}»، کد تخفیف اختصاصی ${params.coupon.code} ${scopeText} صادر شد. مهلت استفاده: حدود ${expiryHours} ساعت.`,
      actionUrl: `/placement/result/${params.attemptId}`,
      actionLabel: 'ثبت‌نام با تخفیف',
      metadata: {
        couponCode: params.coupon.code,
        discountPercent: params.coupon.discountPercent,
        expiresAt: params.coupon.expiresAt,
        courseId: params.coupon.courseId,
        courseSlug: params.coupon.courseSlug,
        attemptId: params.attemptId,
      },
    });
  }

  private buildCouponSnapshotField(issued: IssuedCouponResult) {
    return {
      discountPercent: issued.dto.discountPercent,
      maxDiscountAmount: issued.dto.maxDiscountAmount ?? null,
      courseId:
        issued.dto.courseId && Types.ObjectId.isValid(issued.dto.courseId)
          ? new Types.ObjectId(issued.dto.courseId)
          : null,
      courseSlug: issued.dto.courseSlug ?? null,
      courseTitle: issued.dto.courseTitle ?? null,
      isRoadmapWide: Boolean(issued.dto.isRoadmapWide),
    };
  }

  private async buildGuestLockedResult(
    attempt: PlacementAttemptRaw,
    test: PlacementTestRaw,
    roadmap: RoadmapRaw
  ): Promise<PlacementGuestLockedResultDto> {
    const masteredSkillsCount = (attempt.skillBreakdown || []).filter((s) => s.isMastered).length;
    const cfg = test.rewardCouponConfig;

    return {
      attemptId: attempt._id.toString(),
      status: 'completed_guest_locked',
      isGuestLocked: true,
      placementTest: {
        id: test._id.toString(),
        slug: test.slug,
        title: test.title,
      },
      roadmap: {
        id: roadmap._id.toString(),
        slug: roadmap.slug,
        title: roadmap.title,
      },
      determinedLevel: attempt.determinedLevel,
      overallScorePercent: attempt.overallScorePercent,
      skillsAnalyzedCount: (attempt.skillBreakdown || []).length,
      masteredSkillsCount,
      hasPotentialWelcomeCoupon: Boolean(cfg?.enabled),
      welcomeDiscountPercent: cfg?.enabled ? cfg.discountPercent : null,
      guestExpiresAt: attempt.guestExpiresAt
        ? new Date(attempt.guestExpiresAt).toISOString()
        : null,
      completedAt: (attempt.completedAt ? new Date(attempt.completedAt) : new Date()).toISOString(),
    };
  }

  private async buildFullAttemptResult(
    attempt: PlacementAttemptRaw,
    test: PlacementTestRaw,
    roadmap: RoadmapRaw,
    userId: string
  ): Promise<PlacementAttemptResultDto> {
    const recommendedCourseId = attempt.recommendedCourseId
      ? attempt.recommendedCourseId.toString()
      : null;

    const [coursesMap, enrolledRecommended, syncedRoadmap, hydratedCoupons] = await Promise.all([
      recommendedCourseId ? buildLinkedCoursesSummaryMap([recommendedCourseId], false) : Promise.resolve(new Map()),
      recommendedCourseId && Types.ObjectId.isValid(userId)
        ? CourseEnrollmentModel.exists({
            userId: new Types.ObjectId(userId),
            courseId: new Types.ObjectId(recommendedCourseId),
            status: 'active',
          })
        : Promise.resolve(null),
      roadmapsService.buildSyncedRoadmapDetail(roadmap, userId, attempt),
      hydratePlacementRewardCoupons(
        [attempt],
        userId,
        new Map([
          [
            test._id.toString(),
            {
              title: test.title,
              discountPercent: test.rewardCouponConfig?.discountPercent ?? 15,
              maxDiscountAmount: test.rewardCouponConfig?.maxDiscountAmount ?? null,
            },
          ],
        ])
      ),
    ]);

    const recommendedCourse = recommendedCourseId ? coursesMap.get(recommendedCourseId) ?? null : null;
    const rewardCoupon = hydratedCoupons.get(attempt._id.toString()) ?? null;

    const correctAnswersCount = (attempt.answers || []).filter((a) => a.isCorrect).length;
    const dontKnowCount = (attempt.answers || []).filter((a) => a.isDontKnow).length;

    return {
      attemptId: attempt._id.toString(),
      status: 'completed',
      isGuestLocked: false,
      isZeroExperienceFastTrack: Boolean(attempt.isZeroExperienceFastTrack),
      placementTest: {
        id: test._id.toString(),
        slug: test.slug,
        title: test.title,
      },
      roadmap: {
        id: roadmap._id.toString(),
        slug: roadmap.slug,
        title: roadmap.title,
        accentColor: roadmap.accentColor || '#22d3ee',
      },
      overallScorePercent: attempt.overallScorePercent,
      determinedLevel: attempt.determinedLevel,
      totalQuestions: (attempt.questionSnapshot || []).length,
      correctAnswersCount,
      dontKnowCount,
      skillBreakdown: (attempt.skillBreakdown || []).map((s) => ({
        skillKey: s.skillKey,
        nodeId: s.nodeId ?? null,
        title: s.title,
        correctCount: s.correctCount,
        totalCount: s.totalCount,
        dontKnowCount: s.dontKnowCount,
        scorePercent: s.scorePercent,
        masteryThresholdPercent: s.masteryThresholdPercent,
        isMastered: s.isMastered,
      })),
      recommendedNodeId: attempt.recommendedNodeId ?? null,
      recommendedCourse,
      recommendedCourseAlreadyEnrolled: Boolean(enrolledRecommended),
      rewardCoupon,
      syncedRoadmap,
      completedAt: (attempt.completedAt ? new Date(attempt.completedAt) : new Date()).toISOString(),
    };
  }

  // ===========================================================================
  // 1. Public & Student Placement Endpoints
  // ===========================================================================

  public async listPublishedPlacementTests(
    userId?: string
  ): Promise<PublicPlacementTestListItemDto[]> {
    const tests = await PlacementTestModel.find({ isPublished: true })
      .sort({ createdAt: -1 })
      .lean<PlacementTestRaw[]>();

    if (!tests || tests.length === 0) return [];

    const testIds = tests.map((t) => t._id);
    const roadmapIds = Array.from(new Set(tests.map((t) => t.roadmapId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );
    const userObjectId =
      userId && Types.ObjectId.isValid(userId) ? new Types.ObjectId(userId) : null;

    const [roadmaps, questionCounts, userAttempts] = await Promise.all([
      RoadmapModel.find({ _id: { $in: roadmapIds }, isPublished: true })
        .select({ _id: 1, slug: 1, title: 1, accentColor: 1 })
        .lean<RoadmapRaw[]>(),
      PlacementQuestionModel.aggregate<{ _id: Types.ObjectId; count: number }>([
        { $match: { placementTestId: { $in: testIds }, isActive: true } },
        { $group: { _id: '$placementTestId', count: { $sum: 1 } } },
      ]),
      userObjectId
        ? PlacementAttemptModel.find({
            userId: userObjectId,
            placementTestId: { $in: testIds },
            status: 'completed',
          })
            .sort({ completedAt: -1, createdAt: -1 })
            .lean<PlacementAttemptRaw[]>()
        : Promise.resolve([]),
    ]);

    const roadmapMap = new Map((roadmaps || []).map((r) => [r._id.toString(), r]));
    const qCountMap = new Map((questionCounts || []).map((c) => [c._id.toString(), c.count]));
    const latestAttemptByTestId = new Map<string, PlacementAttemptRaw>();
    for (const att of userAttempts || []) {
      const tid = att.placementTestId.toString();
      if (!latestAttemptByTestId.has(tid)) latestAttemptByTestId.set(tid, att);
    }

    const items: PublicPlacementTestListItemDto[] = [];
    for (const t of tests) {
      const rm = roadmapMap.get(t.roadmapId.toString());
      if (!rm) continue; // Only expose placement tests tied to a published roadmap

      const totalActive = qCountMap.get(t._id.toString()) ?? 0;
      const latest = latestAttemptByTestId.get(t._id.toString()) || null;

      items.push({
        id: t._id.toString(),
        slug: t.slug,
        title: t.title,
        description: t.description || '',
        estimatedMinutes: t.estimatedMinutes,
        questionsCount: Math.min(totalActive, t.maxQuestionsPerAttempt),
        allowZeroExperienceFastTrack: Boolean(t.allowZeroExperienceFastTrack),
        hasWelcomeReward: Boolean(t.rewardCouponConfig?.enabled),
        welcomeDiscountPercent: t.rewardCouponConfig?.enabled
          ? t.rewardCouponConfig.discountPercent
          : null,
        roadmap: {
          id: rm._id.toString(),
          slug: rm.slug,
          title: rm.title,
          accentColor: rm.accentColor || '#22d3ee',
        },
        userLatestAttempt: latest
          ? {
              attemptId: latest._id.toString(),
              overallScorePercent: latest.overallScorePercent,
              determinedLevel: latest.determinedLevel,
              completedAt: (
                latest.completedAt ? new Date(latest.completedAt) : new Date(latest.createdAt)
              ).toISOString(),
            }
          : null,
      });
    }

    return items;
  }

  public async getPublishedPlacementTestBySlug(
    slug: string,
    userId?: string
  ): Promise<PublicPlacementTestDetailDto> {
    const test = await PlacementTestModel.findOne({
      slug: slug.trim().toLowerCase(),
      isPublished: true,
    }).lean<PlacementTestRaw>();

    if (!test) {
      throw new NotFoundError('آزمون تعیین سطح مورد نظر یافت نشد.');
    }

    const roadmap = await RoadmapModel.findOne({
      _id: test.roadmapId,
      isPublished: true,
    }).lean<RoadmapRaw>();

    if (!roadmap) {
      throw new NotFoundError('نقشه راه مرتبط با این آزمون در دسترس نیست.');
    }

    const userObjectId =
      userId && Types.ObjectId.isValid(userId) ? new Types.ObjectId(userId) : null;

    const [activeQuestions, userPastAttempts] = await Promise.all([
      PlacementQuestionModel.find({ placementTestId: test._id, isActive: true })
        .select({ skillKey: 1 })
        .lean<Array<{ skillKey: string }>>(),
      userObjectId
        ? PlacementAttemptModel.find({
            userId: userObjectId,
            placementTestId: test._id,
            status: 'completed',
          })
            .sort({ completedAt: -1, createdAt: -1 })
            .limit(10)
            .lean<PlacementAttemptRaw[]>()
        : Promise.resolve([]),
    ]);

    const skillTitleMap = getRoadmapSkillTitleMap(roadmap);
    const skillCounts = new Map<string, number>();
    for (const q of activeQuestions || []) {
      const sk = q.skillKey.toLowerCase();
      skillCounts.set(sk, (skillCounts.get(sk) ?? 0) + 1);
    }

    const skillTopics = Array.from(skillCounts.entries()).map(([skillKey, questionsCount]) => ({
      skillKey,
      title: skillTitleMap.get(skillKey) || skillKey,
      questionsCount,
    }));

    const latest = userPastAttempts && userPastAttempts.length > 0 ? userPastAttempts[0] : null;
    let canRetakeNow = true;
    let nextRetakeAvailableAt: string | null = null;

    if (latest && latest.completedAt && test.retakeCooldownHours > 0) {
      const nextTime =
        new Date(latest.completedAt).getTime() + test.retakeCooldownHours * 60 * 60 * 1000;
      if (nextTime > Date.now()) {
        canRetakeNow = false;
        nextRetakeAvailableAt = new Date(nextTime).toISOString();
      }
    }

    return {
      id: test._id.toString(),
      slug: test.slug,
      title: test.title,
      description: test.description || '',
      estimatedMinutes: test.estimatedMinutes,
      questionsCount: Math.min((activeQuestions || []).length, test.maxQuestionsPerAttempt),
      allowZeroExperienceFastTrack: Boolean(test.allowZeroExperienceFastTrack),
      hasWelcomeReward: Boolean(test.rewardCouponConfig?.enabled),
      welcomeDiscountPercent: test.rewardCouponConfig?.enabled
        ? test.rewardCouponConfig.discountPercent
        : null,
      roadmap: {
        id: roadmap._id.toString(),
        slug: roadmap.slug,
        title: roadmap.title,
        accentColor: roadmap.accentColor || '#22d3ee',
      },
      retakeCooldownHours: test.retakeCooldownHours,
      canRetakeNow,
      nextRetakeAvailableAt,
      skillTopics,
      userLatestAttempt: latest
        ? {
            attemptId: latest._id.toString(),
            overallScorePercent: latest.overallScorePercent,
            determinedLevel: latest.determinedLevel,
            completedAt: (
              latest.completedAt ? new Date(latest.completedAt) : new Date(latest.createdAt)
            ).toISOString(),
          }
        : null,
      userPastAttempts: (userPastAttempts || []).map((att) => ({
        attemptId: att._id.toString(),
        overallScorePercent: att.overallScorePercent,
        determinedLevel: att.determinedLevel,
        isZeroExperienceFastTrack: Boolean(att.isZeroExperienceFastTrack),
        completedAt: (
          att.completedAt ? new Date(att.completedAt) : new Date(att.createdAt)
        ).toISOString(),
      })),
    };
  }

  public async startPlacementAttempt(
    slug: string,
    dto: StartPlacementAttemptDto,
    userId?: string
  ): Promise<StartPlacementAttemptResponseDto> {
    const test = await PlacementTestModel.findOne({
      slug: slug.trim().toLowerCase(),
      isPublished: true,
    }).lean<PlacementTestRaw>();

    if (!test) {
      throw new NotFoundError('آزمون تعیین سطح مورد نظر یافت نشد.');
    }

    const roadmap = await RoadmapModel.findOne({
      _id: test.roadmapId,
      isPublished: true,
    }).lean<RoadmapRaw>();

    if (!roadmap) {
      throw new NotFoundError('نقشه راه مرتبط با این آزمون در دسترس نیست.');
    }

    const isZeroExperienceFastTrack = Boolean(dto?.isZeroExperienceFastTrack);
    if (isZeroExperienceFastTrack && !test.allowZeroExperienceFastTrack) {
      throw new BadRequestError('مسیر شروع از صفر برای این آزمون فعال نیست.');
    }

    const userObjectId =
      userId && Types.ObjectId.isValid(userId) ? new Types.ObjectId(userId) : null;

    // Enforce retake cooldown for authenticated users
    if (userObjectId && test.retakeCooldownHours > 0) {
      const latestCompleted = await PlacementAttemptModel.findOne({
        userId: userObjectId,
        placementTestId: test._id,
        status: 'completed',
      })
        .sort({ completedAt: -1 })
        .select({ completedAt: 1 })
        .lean<{ completedAt?: Date | null }>();

      if (latestCompleted?.completedAt) {
        const nextAllowedMs =
          new Date(latestCompleted.completedAt).getTime() +
          test.retakeCooldownHours * 60 * 60 * 1000;
        if (nextAllowedMs > Date.now()) {
          const remainingHours = Math.ceil((nextAllowedMs - Date.now()) / (60 * 60 * 1000));
          throw new ConflictError(
            `شما اخیراً در این آزمون شرکت کرده‌اید. حدود ${remainingHours} ساعت دیگر می‌توانید مجدداً آزمون دهید.`
          );
        }
      }
    }

    const rawGuestToken = userObjectId ? null : generateGuestToken();
    const guestTokenHash = rawGuestToken ? hashGuestToken(rawGuestToken) : null;
    const guestExpiresAt = rawGuestToken ? new Date(Date.now() + GUEST_TOKEN_TTL_MS) : null;

    // Path A: "Start From Scratch" Zero-Experience Fast-Track
    if (isZeroExperienceFastTrack) {
      const roadmapNodes = extractRoadmapNodesMeta(roadmap);
      const fastTrackGrading = buildZeroExperienceFastTrackResult(roadmapNodes);
      const now = new Date();

      let issuedCoupon: IssuedCouponResult | null = null;
      if (userObjectId) {
        issuedCoupon = await this.issueWelcomeCouponIfEligible({
          userId: userObjectId.toString(),
          test,
          roadmap,
          recommendedCourseId: fastTrackGrading.recommendedCourseId,
        });
      }

      const attempt = await PlacementAttemptModel.create({
        placementTestId: test._id,
        roadmapId: roadmap._id,
        userId: userObjectId,
        guestTokenHash,
        guestExpiresAt,
        claimedFromGuest: false,
        status: userObjectId ? 'completed' : 'completed_guest_locked',
        isZeroExperienceFastTrack: true,
        questionSnapshot: [],
        answers: [],
        overallScorePercent: 0,
        determinedLevel: 'beginner',
        skillBreakdown: fastTrackGrading.skillBreakdown,
        recommendedNodeId: fastTrackGrading.recommendedNodeId,
        recommendedCourseId: fastTrackGrading.recommendedCourseId
          ? new Types.ObjectId(fastTrackGrading.recommendedCourseId)
          : null,
        rewardCouponId: issuedCoupon?.couponId ?? null,
        rewardCouponCode: issuedCoupon?.dto.code ?? null,
        rewardCouponExpiresAt: issuedCoupon ? new Date(issuedCoupon.dto.expiresAt) : null,
        rewardCouponSnapshot: issuedCoupon ? this.buildCouponSnapshotField(issuedCoupon) : null,
        completedAt: now,
      });

      if (userObjectId && issuedCoupon?.isNew) {
        await this.notifyWelcomeCouponIssued({
          userId: userObjectId.toString(),
          attemptId: attempt._id.toString(),
          testTitle: test.title,
          coupon: issuedCoupon.dto,
        });
      }

      const attemptObj = attempt.toObject();
      if (userObjectId) {
        const fullResult = await this.buildFullAttemptResult(
          attemptObj,
          test,
          roadmap,
          userObjectId.toString()
        );
        return {
          attemptId: attempt._id.toString(),
          status: 'completed',
          isZeroExperienceFastTrack: true,
          guestToken: null,
          questions: [],
          totalQuestions: 0,
          fullResult,
          lockedResult: null,
        };
      }

      const lockedResult = await this.buildGuestLockedResult(attemptObj, test, roadmap);
      return {
        attemptId: attempt._id.toString(),
        status: 'completed_guest_locked',
        isZeroExperienceFastTrack: true,
        guestToken: rawGuestToken,
        questions: [],
        totalQuestions: 0,
        lockedResult,
        fullResult: null,
      };
    }

    // Path B: Standard Tiered Skill-Bucket Assessment
    const activeQuestions = await PlacementQuestionModel.find({
      placementTestId: test._id,
      isActive: true,
    }).lean<PlacementQuestionRaw[]>();

    if (!activeQuestions || activeQuestions.length === 0) {
      throw new BadRequestError('سوال فعالی برای این آزمون تعیین سطح ثبت نشده است.');
    }

    const selected = selectAndOrderTieredQuestions(
      activeQuestions,
      test.maxQuestionsPerAttempt || 18
    );

    const snapshot: PlacementQuestionSnapshotItemRaw[] = selected.map((q) => ({
      questionId: q._id,
      skillKey: q.skillKey.toLowerCase(),
      level: q.level,
      weight: q.weight,
      prompt: q.prompt,
      codeSnippet: q.codeSnippet
        ? { language: q.codeSnippet.language, code: q.codeSnippet.code }
        : null,
      options: (q.options || []).map((o) => ({ id: o.id, text: o.text })),
      correctOptionId: q.correctOptionId,
      explanation: q.explanation || '',
    }));

    const attempt = await PlacementAttemptModel.create({
      placementTestId: test._id,
      roadmapId: roadmap._id,
      userId: userObjectId,
      guestTokenHash,
      guestExpiresAt,
      claimedFromGuest: false,
      status: 'in_progress',
      isZeroExperienceFastTrack: false,
      questionSnapshot: snapshot,
      answers: [],
      overallScorePercent: 0,
      determinedLevel: 'beginner',
      skillBreakdown: [],
    });

    const skillTitleMap = getRoadmapSkillTitleMap(roadmap);
    const sanitizedQuestions = snapshot.map((q) => sanitizeSnapshotQuestion(q, skillTitleMap));

    return {
      attemptId: attempt._id.toString(),
      status: 'in_progress',
      isZeroExperienceFastTrack: false,
      guestToken: rawGuestToken,
      questions: sanitizedQuestions,
      totalQuestions: sanitizedQuestions.length,
    };
  }

  public async submitPlacementAttempt(
    attemptId: string,
    dto: SubmitPlacementAttemptDto,
    userId?: string,
    headerGuestToken?: string
  ): Promise<PlacementAttemptResultDto | PlacementGuestLockedResultDto> {
    if (!Types.ObjectId.isValid(attemptId)) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد.');
    }

    const attempt = await PlacementAttemptModel.findById(attemptId);
    if (!attempt) {
      throw new NotFoundError('آزمون مورد نظر یافت نشد.');
    }

    const effectiveGuestToken = dto.guestToken || headerGuestToken || null;
    const isAuthenticatedOwner = Boolean(
      userId && attempt.userId && attempt.userId.toString() === userId
    );
    const isValidGuestOwner = Boolean(
      !attempt.userId && verifyGuestTokenHash(effectiveGuestToken, attempt.guestTokenHash)
    );

    // Also allow a logged-in user who started as guest and submits with valid guestToken
    const isAuthenticatedClaimingGuest = Boolean(
      userId && !attempt.userId && verifyGuestTokenHash(effectiveGuestToken, attempt.guestTokenHash)
    );

    if (!isAuthenticatedOwner && !isValidGuestOwner && !isAuthenticatedClaimingGuest) {
      throw new ForbiddenError('شما مجوز ثبت پاسخ برای این آزمون را ندارید.');
    }

    const [test, roadmap] = await Promise.all([
      PlacementTestModel.findById(attempt.placementTestId).lean<PlacementTestRaw>(),
      RoadmapModel.findById(attempt.roadmapId).lean<RoadmapRaw>(),
    ]);

    if (!test || !roadmap) {
      throw new NotFoundError('اطلاعات آزمون یا نقشه راه یافت نشد.');
    }

    // Idempotent handling if already submitted
    if (attempt.status === 'completed' && attempt.userId) {
      return this.buildFullAttemptResult(
        attempt.toObject(),
        test,
        roadmap,
        attempt.userId.toString()
      );
    }
    if (attempt.status === 'completed_guest_locked') {
      if (isAuthenticatedClaimingGuest && userId) {
        return this.claimGuestPlacementAttempt(attemptId, effectiveGuestToken!, userId);
      }
      return this.buildGuestLockedResult(attempt.toObject(), test, roadmap);
    }

    const roadmapNodes = extractRoadmapNodesMeta(roadmap);
    const grading = gradePlacementAttempt({
      questionSnapshot: attempt.questionSnapshot.map((q) => ({
        questionId: q.questionId.toString(),
        skillKey: q.skillKey,
        level: q.level,
        weight: q.weight,
        correctOptionId: q.correctOptionId,
      })),
      answers: dto.answers,
      roadmapNodes,
      levelThresholds: test.levelThresholds || {
        intermediateMinPercent: 45,
        advancedMinPercent: 78,
      },
    });

    const now = new Date();
    const finalUserId = isAuthenticatedOwner
      ? attempt.userId!.toString()
      : isAuthenticatedClaimingGuest && userId
        ? userId
        : null;

    let issuedCoupon: IssuedCouponResult | null = null;
    if (finalUserId) {
      issuedCoupon = await this.issueWelcomeCouponIfEligible({
        userId: finalUserId,
        test,
        roadmap,
        recommendedCourseId: grading.recommendedCourseId,
      });
    }

    const updateSet: Record<string, unknown> = {
      answers: grading.gradedAnswers.map((a) => ({
        questionId: new Types.ObjectId(a.questionId),
        skillKey: a.skillKey,
        selectedOptionId: a.selectedOptionId,
        isDontKnow: a.isDontKnow,
        isCorrect: a.isCorrect,
        earnedWeight: a.earnedWeight,
        maxWeight: a.maxWeight,
      })),
      overallScorePercent: grading.overallScorePercent,
      determinedLevel: grading.determinedLevel,
      skillBreakdown: grading.skillBreakdown,
      recommendedNodeId: grading.recommendedNodeId,
      recommendedCourseId: grading.recommendedCourseId
        ? new Types.ObjectId(grading.recommendedCourseId)
        : null,
      status: finalUserId ? 'completed' : 'completed_guest_locked',
      completedAt: now,
    };

    const updateUnset: Record<string, 1> = {};
    if (finalUserId) {
      updateSet.userId = new Types.ObjectId(finalUserId);
      if (isAuthenticatedClaimingGuest) {
        updateSet.claimedFromGuest = true;
      }
      if (issuedCoupon) {
        updateSet.rewardCouponId = issuedCoupon.couponId ?? null;
        updateSet.rewardCouponCode = issuedCoupon.dto.code;
        updateSet.rewardCouponExpiresAt = new Date(issuedCoupon.dto.expiresAt);
        updateSet.rewardCouponSnapshot = this.buildCouponSnapshotField(issuedCoupon);
      }
      updateUnset.guestTokenHash = 1;
      updateUnset.guestExpiresAt = 1;
    }

    const updated = await PlacementAttemptModel.findOneAndUpdate(
      { _id: attempt._id, status: 'in_progress' },
      Object.keys(updateUnset).length > 0
        ? { $set: updateSet, $unset: updateUnset }
        : { $set: updateSet },
      { returnDocument: 'after' }
    ).lean<PlacementAttemptRaw>();

    const finalDoc = updated || (await PlacementAttemptModel.findById(attempt._id).lean<PlacementAttemptRaw>())!;

    if (updated && finalUserId && issuedCoupon?.isNew) {
      await this.notifyWelcomeCouponIssued({
        userId: finalUserId,
        attemptId: finalDoc._id.toString(),
        testTitle: test.title,
        coupon: issuedCoupon.dto,
      });
    }

    if (finalDoc.status === 'completed' && finalDoc.userId) {
      return this.buildFullAttemptResult(finalDoc, test, roadmap, finalDoc.userId.toString());
    }

    return this.buildGuestLockedResult(finalDoc, test, roadmap);
  }

  /**
   * Atomically claims a guest-completed placement attempt for an authenticated user.
   * Prevents hijacking via SHA-256 timing-safe token check and atomic conditional update.
   */
  public async claimGuestPlacementAttempt(
    attemptId: string,
    guestToken: string,
    userId: string
  ): Promise<PlacementAttemptResultDto> {
    if (!Types.ObjectId.isValid(attemptId)) {
      throw new NotFoundError('نتیجه آزمون مورد نظر یافت نشد.');
    }

    const attempt = await PlacementAttemptModel.findById(attemptId).lean<PlacementAttemptRaw>();
    if (!attempt) {
      throw new NotFoundError('نتیجه آزمون مورد نظر یافت نشد یا منقضی شده است.');
    }

    // Idempotent: if already claimed by the SAME user, return full result cleanly
    if (attempt.status === 'completed' && attempt.userId?.toString() === userId) {
      const [test, roadmap] = await Promise.all([
        PlacementTestModel.findById(attempt.placementTestId).lean<PlacementTestRaw>(),
        RoadmapModel.findById(attempt.roadmapId).lean<RoadmapRaw>(),
      ]);
      if (!test || !roadmap) {
        throw new NotFoundError('اطلاعات آزمون یا نقشه راه یافت نشد.');
      }
      return this.buildFullAttemptResult(attempt, test, roadmap, userId);
    }

    if (attempt.status !== 'completed_guest_locked' || attempt.userId) {
      throw new ConflictError('این نتیجه آزمون قبلاً ثبت شده یا قابل بازیابی نیست.');
    }

    if (!verifyGuestTokenHash(guestToken, attempt.guestTokenHash)) {
      throw new ForbiddenError('توکن تایید نتیجه آزمون نامعتبر است.');
    }

    const tokenHash = hashGuestToken(guestToken);
    const userObjectId = new Types.ObjectId(userId);

    // Atomic single-winner claim transition
    const claimed = await PlacementAttemptModel.findOneAndUpdate(
      {
        _id: attempt._id,
        status: 'completed_guest_locked',
        userId: null,
        guestTokenHash: tokenHash,
      },
      {
        $set: {
          userId: userObjectId,
          status: 'completed',
          claimedFromGuest: true,
        },
        $unset: {
          guestTokenHash: 1,
          guestExpiresAt: 1,
        },
      },
      { returnDocument: 'after' }
    ).lean<PlacementAttemptRaw>();

    if (!claimed) {
      throw new ConflictError('این نتیجه آزمون هم‌اکنون توسط درخواست دیگری ثبت شده است.');
    }

    const [test, roadmap] = await Promise.all([
      PlacementTestModel.findById(claimed.placementTestId).lean<PlacementTestRaw>(),
      RoadmapModel.findById(claimed.roadmapId).lean<RoadmapRaw>(),
    ]);

    if (!test || !roadmap) {
      throw new NotFoundError('اطلاعات آزمون یا نقشه راه یافت نشد.');
    }

    // Issue welcome coupon if eligible now that user identity is verified
    const issuedCoupon = await this.issueWelcomeCouponIfEligible({
      userId,
      test,
      roadmap,
      recommendedCourseId: claimed.recommendedCourseId
        ? claimed.recommendedCourseId.toString()
        : null,
    });

    let finalDoc = claimed;
    if (issuedCoupon) {
      const withCoupon = await PlacementAttemptModel.findByIdAndUpdate(
        claimed._id,
        {
          $set: {
            rewardCouponId: issuedCoupon.couponId ?? null,
            rewardCouponCode: issuedCoupon.dto.code,
            rewardCouponExpiresAt: new Date(issuedCoupon.dto.expiresAt),
            rewardCouponSnapshot: this.buildCouponSnapshotField(issuedCoupon),
          },
        },
        { returnDocument: 'after' }
      ).lean<PlacementAttemptRaw>();
      if (withCoupon) finalDoc = withCoupon;

      if (issuedCoupon.isNew) {
        await this.notifyWelcomeCouponIssued({
          userId,
          attemptId: finalDoc._id.toString(),
          testTitle: test.title,
          coupon: issuedCoupon.dto,
        });
      }
    }

    return this.buildFullAttemptResult(finalDoc, test, roadmap, userId);
  }

  public async getPlacementAttemptResult(
    attemptId: string,
    userId?: string,
    roles: UserRole[] = [],
    guestToken?: string
  ): Promise<PlacementAttemptResultDto | PlacementGuestLockedResultDto> {
    if (!Types.ObjectId.isValid(attemptId)) {
      throw new NotFoundError('نتیجه آزمون یافت نشد.');
    }

    const attempt = await PlacementAttemptModel.findById(attemptId).lean<PlacementAttemptRaw>();
    if (!attempt) {
      throw new NotFoundError('نتیجه آزمون یافت نشد.');
    }

    const [test, roadmap] = await Promise.all([
      PlacementTestModel.findById(attempt.placementTestId).lean<PlacementTestRaw>(),
      RoadmapModel.findById(attempt.roadmapId).lean<RoadmapRaw>(),
    ]);

    if (!test || !roadmap) {
      throw new NotFoundError('اطلاعات آزمون یا نقشه راه یافت نشد.');
    }

    const isAdmin = roles.some((r) => r === 'admin' || r === 'super_admin' || r === 'content_manager');

    // Guest locked view requires valid guest token
    if (attempt.status === 'completed_guest_locked') {
      if (!isAdmin && !verifyGuestTokenHash(guestToken, attempt.guestTokenHash)) {
        throw new ForbiddenError('برای مشاهده این نتیجه آزمون، ورود به حساب یا توکن معتبر الزامی است.');
      }
      return this.buildGuestLockedResult(attempt, test, roadmap);
    }

    if (attempt.status !== 'completed') {
      throw new BadRequestError('این آزمون هنوز به پایان نرسیده است.');
    }

    const ownerId = attempt.userId?.toString();
    if (!isAdmin && (!userId || ownerId !== userId)) {
      throw new ForbiddenError('شما به نتیجه این آزمون دسترسی ندارید.');
    }

    return this.buildFullAttemptResult(attempt, test, roadmap, ownerId || userId || '');
  }

  // ===========================================================================
  // 2. Admin Placement Test & Question Bank CRUD + Bulk Import + Analytics
  // ===========================================================================

  private async toAdminTestDto(doc: PlacementTestRaw): Promise<AdminPlacementTestDto> {
    const [roadmap, totalQuestions, activeQuestions, attemptsCount] = await Promise.all([
      RoadmapModel.findById(doc.roadmapId).select({ _id: 1, title: 1, slug: 1 }).lean<RoadmapRaw>(),
      PlacementQuestionModel.countDocuments({ placementTestId: doc._id }),
      PlacementQuestionModel.countDocuments({ placementTestId: doc._id, isActive: true }),
      PlacementAttemptModel.countDocuments({
        placementTestId: doc._id,
        status: { $in: ['completed', 'completed_guest_locked'] },
      }),
    ]);

    return {
      id: doc._id.toString(),
      slug: doc.slug,
      title: doc.title,
      description: doc.description || '',
      roadmapId: doc.roadmapId.toString(),
      roadmapTitle: roadmap?.title ?? null,
      roadmapSlug: roadmap?.slug ?? null,
      estimatedMinutes: doc.estimatedMinutes,
      allowZeroExperienceFastTrack: Boolean(doc.allowZeroExperienceFastTrack),
      retakeCooldownHours: doc.retakeCooldownHours,
      maxQuestionsPerAttempt: doc.maxQuestionsPerAttempt,
      levelThresholds: {
        intermediateMinPercent: doc.levelThresholds?.intermediateMinPercent ?? 45,
        advancedMinPercent: doc.levelThresholds?.advancedMinPercent ?? 78,
      },
      rewardCouponConfig: {
        enabled: Boolean(doc.rewardCouponConfig?.enabled),
        discountPercent: doc.rewardCouponConfig?.discountPercent ?? 15,
        maxDiscountAmount: doc.rewardCouponConfig?.maxDiscountAmount ?? null,
        validHours: doc.rewardCouponConfig?.validHours ?? 48,
        codePrefix: doc.rewardCouponConfig?.codePrefix ?? 'TECHA-PL',
      },
      isPublished: Boolean(doc.isPublished),
      questionsCount: totalQuestions,
      activeQuestionsCount: activeQuestions,
      attemptsCount,
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
    };
  }

  private toAdminQuestionDto(doc: PlacementQuestionRaw): AdminPlacementQuestionDto {
    return {
      id: doc._id.toString(),
      placementTestId: doc.placementTestId.toString(),
      skillKey: doc.skillKey,
      level: doc.level,
      order: doc.order,
      isActive: Boolean(doc.isActive),
      weight: doc.weight,
      prompt: doc.prompt,
      codeSnippet: doc.codeSnippet
        ? { language: doc.codeSnippet.language, code: doc.codeSnippet.code }
        : null,
      options: (doc.options || []).map((o) => ({ id: o.id, text: o.text })),
      correctOptionId: doc.correctOptionId,
      explanation: doc.explanation || '',
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
    };
  }

  public async listAdminPlacementTests(query: AdminPlacementTestListQuery) {
    const filter: Record<string, unknown> = {};
    if (query.isPublished !== undefined) filter.isPublished = query.isPublished;
    if (query.roadmapId && Types.ObjectId.isValid(query.roadmapId)) {
      filter.roadmapId = new Types.ObjectId(query.roadmapId);
    }
    if (query.q && query.q.trim()) {
      const regex = new RegExp(escapeRegex(query.q.trim()), 'i');
      filter.$or = [{ title: { $regex: regex } }, { slug: { $regex: regex } }];
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [total, docs] = await Promise.all([
      PlacementTestModel.countDocuments(filter),
      PlacementTestModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean<PlacementTestRaw[]>(),
    ]);

    const items = await Promise.all((docs || []).map((d) => this.toAdminTestDto(d)));

    return {
      items,
      total: total || 0,
      page,
      limit,
      totalPages: Math.ceil((total || 0) / limit) || 1,
    };
  }

  public async getAdminPlacementTest(testId: string): Promise<AdminPlacementTestDto> {
    if (!Types.ObjectId.isValid(testId)) {
      throw new NotFoundError('آزمون تعیین سطح مورد نظر یافت نشد.');
    }
    const doc = await PlacementTestModel.findById(testId).lean<PlacementTestRaw>();
    if (!doc) {
      throw new NotFoundError('آزمون تعیین سطح مورد نظر یافت نشد.');
    }
    return this.toAdminTestDto(doc);
  }

  public async createAdminPlacementTest(
    dto: AdminCreatePlacementTestDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<AdminPlacementTestDto> {
    const normalizedSlug = dto.slug.trim().toLowerCase();
    const dup = await PlacementTestModel.exists({ slug: normalizedSlug });
    if (dup) {
      throw new ConflictError('آزمون تعیین سطحی با این اسلاگ قبلاً ثبت شده است.');
    }

    const roadmap = await RoadmapModel.findById(dto.roadmapId);
    if (!roadmap) {
      throw new BadRequestError('نقشه راه انتخاب‌شده یافت نشد.');
    }

    const created = await PlacementTestModel.create({
      slug: normalizedSlug,
      title: dto.title,
      description: dto.description || '',
      roadmapId: roadmap._id,
      estimatedMinutes: dto.estimatedMinutes ?? 10,
      allowZeroExperienceFastTrack: dto.allowZeroExperienceFastTrack ?? true,
      retakeCooldownHours: dto.retakeCooldownHours ?? 24,
      maxQuestionsPerAttempt: dto.maxQuestionsPerAttempt ?? 18,
      levelThresholds: dto.levelThresholds ?? {
        intermediateMinPercent: 45,
        advancedMinPercent: 78,
      },
      rewardCouponConfig: dto.rewardCouponConfig ?? {
        enabled: false,
        discountPercent: 15,
        maxDiscountAmount: null,
        validHours: 48,
        codePrefix: 'TECHA-PL',
      },
      isPublished: Boolean(dto.isPublished),
      createdBy: new Types.ObjectId(actor.userId),
      updatedBy: new Types.ObjectId(actor.userId),
    });

    // Link roadmap.placementTestId if not set yet
    if (!roadmap.placementTestId) {
      roadmap.placementTestId = created._id;
      await roadmap.save();
    }

    await recordPlacementAudit({
      actor,
      action: 'create',
      resourceType: 'placement_test',
      resourceId: created._id.toString(),
      changedFields: Object.keys(dto),
      changeSummary: `ایجاد آزمون تعیین سطح «${created.title}»`,
      ctx,
    });

    return this.toAdminTestDto(created.toObject());
  }

  public async updateAdminPlacementTest(
    testId: string,
    dto: AdminUpdatePlacementTestDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<AdminPlacementTestDto> {
    if (!Types.ObjectId.isValid(testId)) {
      throw new NotFoundError('آزمون تعیین سطح مورد نظر یافت نشد.');
    }
    const existing = await PlacementTestModel.findById(testId);
    if (!existing) {
      throw new NotFoundError('آزمون تعیین سطح مورد نظر یافت نشد.');
    }

    if (dto.slug !== undefined) {
      const normalizedSlug = dto.slug.trim().toLowerCase();
      if (normalizedSlug !== existing.slug) {
        const dup = await PlacementTestModel.exists({
          slug: normalizedSlug,
          _id: { $ne: existing._id },
        });
        if (dup) {
          throw new ConflictError('آزمون تعیین سطح دیگری با این اسلاگ وجود دارد.');
        }
        existing.slug = normalizedSlug;
      }
    }

    if (dto.roadmapId !== undefined) {
      const rmExists = await RoadmapModel.exists({ _id: dto.roadmapId });
      if (!rmExists) {
        throw new BadRequestError('نقشه راه انتخاب‌شده یافت نشد.');
      }
      existing.roadmapId = new Types.ObjectId(dto.roadmapId);
    }

    if (dto.title !== undefined) existing.title = dto.title;
    if (dto.description !== undefined) existing.description = dto.description;
    if (dto.estimatedMinutes !== undefined) existing.estimatedMinutes = dto.estimatedMinutes;
    if (dto.allowZeroExperienceFastTrack !== undefined) {
      existing.allowZeroExperienceFastTrack = dto.allowZeroExperienceFastTrack;
    }
    if (dto.retakeCooldownHours !== undefined) existing.retakeCooldownHours = dto.retakeCooldownHours;
    if (dto.maxQuestionsPerAttempt !== undefined) {
      existing.maxQuestionsPerAttempt = dto.maxQuestionsPerAttempt;
    }
    if (dto.levelThresholds !== undefined) existing.levelThresholds = dto.levelThresholds;
    if (dto.rewardCouponConfig !== undefined) existing.rewardCouponConfig = dto.rewardCouponConfig;
    if (dto.isPublished !== undefined) existing.isPublished = dto.isPublished;
    existing.updatedBy = new Types.ObjectId(actor.userId);

    await existing.save();

    await recordPlacementAudit({
      actor,
      action: 'update',
      resourceType: 'placement_test',
      resourceId: existing._id.toString(),
      changedFields: Object.keys(dto),
      changeSummary: `ویرایش آزمون تعیین سطح «${existing.title}»`,
      ctx,
    });

    return this.toAdminTestDto(existing.toObject());
  }

  public async deleteAdminPlacementTest(
    testId: string,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<{ deleted: true; id: string }> {
    if (!Types.ObjectId.isValid(testId)) {
      throw new NotFoundError('آزمون تعیین سطح مورد نظر یافت نشد.');
    }

    const existing = await PlacementTestModel.findById(testId).lean<PlacementTestRaw>();
    if (!existing) {
      throw new NotFoundError('آزمون تعیین سطح مورد نظر یافت نشد.');
    }

    await Promise.all([
      PlacementQuestionModel.deleteMany({ placementTestId: existing._id }),
      PlacementTestModel.deleteOne({ _id: existing._id }),
      RoadmapModel.updateMany(
        { placementTestId: existing._id },
        { $set: { placementTestId: null } }
      ),
    ]);

    await recordPlacementAudit({
      actor,
      action: 'delete',
      resourceType: 'placement_test',
      resourceId: existing._id.toString(),
      changedFields: ['deleted'],
      changeSummary: `حذف آزمون تعیین سطح «${existing.title}»`,
      ctx,
    });

    return { deleted: true, id: existing._id.toString() };
  }

  private async getValidSkillKeysForTest(testId: string): Promise<{
    test: PlacementTestRaw;
    roadmap: RoadmapRaw;
    validSkillKeys: Set<string>;
  }> {
    if (!Types.ObjectId.isValid(testId)) {
      throw new NotFoundError('آزمون تعیین سطح مورد نظر یافت نشد.');
    }
    const test = await PlacementTestModel.findById(testId).lean<PlacementTestRaw>();
    if (!test) {
      throw new NotFoundError('آزمون تعیین سطح مورد نظر یافت نشد.');
    }
    const roadmap = await RoadmapModel.findById(test.roadmapId).lean<RoadmapRaw>();
    if (!roadmap) {
      throw new NotFoundError('نقشه راه مرتبط با این آزمون یافت نشد.');
    }
    const validSkillKeys = new Set<string>();
    for (const p of roadmap.phases || []) {
      for (const n of p.nodes || []) {
        validSkillKeys.add(n.skillKey.toLowerCase());
      }
    }
    return { test, roadmap, validSkillKeys };
  }

  public async listAdminPlacementQuestions(testId: string): Promise<{
    test: AdminPlacementTestDto;
    availableSkills: Array<{ skillKey: string; title: string; phaseTitle: string }>;
    questions: AdminPlacementQuestionDto[];
  }> {
    const { test, roadmap } = await this.getValidSkillKeysForTest(testId);
    const [testDto, docs] = await Promise.all([
      this.toAdminTestDto(test),
      PlacementQuestionModel.find({ placementTestId: test._id })
        .sort({ order: 1, createdAt: 1 })
        .lean<PlacementQuestionRaw[]>(),
    ]);

    const availableSkills: Array<{ skillKey: string; title: string; phaseTitle: string }> = [];
    for (const p of roadmap.phases || []) {
      for (const n of p.nodes || []) {
        availableSkills.push({
          skillKey: n.skillKey.toLowerCase(),
          title: n.title,
          phaseTitle: p.title,
        });
      }
    }

    return {
      test: testDto,
      availableSkills,
      questions: (docs || []).map((q) => this.toAdminQuestionDto(q)),
    };
  }

  public async createAdminPlacementQuestion(
    testId: string,
    dto: AdminCreatePlacementQuestionDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<AdminPlacementQuestionDto> {
    const { test, validSkillKeys } = await this.getValidSkillKeysForTest(testId);
    const normalizedSkillKey = dto.skillKey.toLowerCase();
    if (validSkillKeys.size > 0 && !validSkillKeys.has(normalizedSkillKey)) {
      throw new BadRequestError(
        `کلید مهارت «${normalizedSkillKey}» در گره‌های نقشه راه متصل به این آزمون تعریف نشده است.`
      );
    }

    const created = await PlacementQuestionModel.create({
      placementTestId: test._id,
      skillKey: normalizedSkillKey,
      level: dto.level,
      order: dto.order ?? 0,
      isActive: dto.isActive ?? true,
      weight: dto.weight ?? 1,
      prompt: dto.prompt,
      codeSnippet: dto.codeSnippet ?? null,
      options: dto.options,
      correctOptionId: dto.correctOptionId,
      explanation: dto.explanation || '',
      createdBy: new Types.ObjectId(actor.userId),
      updatedBy: new Types.ObjectId(actor.userId),
    });

    await recordPlacementAudit({
      actor,
      action: 'create',
      resourceType: 'placement_question',
      resourceId: created._id.toString(),
      changedFields: ['skillKey', 'level', 'prompt'],
      changeSummary: `افزودن سوال تعیین سطح برای مهارت ${normalizedSkillKey}`,
      ctx,
    });

    return this.toAdminQuestionDto(created.toObject());
  }

  public async updateAdminPlacementQuestion(
    questionId: string,
    dto: AdminUpdatePlacementQuestionDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<AdminPlacementQuestionDto> {
    if (!Types.ObjectId.isValid(questionId)) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    const existing = await PlacementQuestionModel.findById(questionId);
    if (!existing) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    if (dto.skillKey !== undefined) {
      const { validSkillKeys } = await this.getValidSkillKeysForTest(
        existing.placementTestId.toString()
      );
      const normalizedSkillKey = dto.skillKey.toLowerCase();
      if (validSkillKeys.size > 0 && !validSkillKeys.has(normalizedSkillKey)) {
        throw new BadRequestError(
          `کلید مهارت «${normalizedSkillKey}» در نقشه راه مرتبط تعریف نشده است.`
        );
      }
      existing.skillKey = normalizedSkillKey;
    }

    const nextOptions = dto.options !== undefined ? dto.options : existing.options;
    const nextCorrectId =
      dto.correctOptionId !== undefined ? dto.correctOptionId : existing.correctOptionId;

    if (!nextOptions.some((o) => o.id === nextCorrectId)) {
      throw new BadRequestError('شناسه گزینه صحیح باید با یکی از گزینه‌ها مطابقت داشته باشد.');
    }

    if (dto.level !== undefined) existing.level = dto.level;
    if (dto.order !== undefined) existing.order = dto.order;
    if (dto.isActive !== undefined) existing.isActive = dto.isActive;
    if (dto.weight !== undefined) existing.weight = dto.weight;
    if (dto.prompt !== undefined) existing.prompt = dto.prompt;
    if (dto.codeSnippet !== undefined) existing.codeSnippet = dto.codeSnippet;
    if (dto.options !== undefined) existing.options = dto.options;
    if (dto.correctOptionId !== undefined) existing.correctOptionId = dto.correctOptionId;
    if (dto.explanation !== undefined) existing.explanation = dto.explanation;
    existing.updatedBy = new Types.ObjectId(actor.userId);

    await existing.save();

    await recordPlacementAudit({
      actor,
      action: 'update',
      resourceType: 'placement_question',
      resourceId: existing._id.toString(),
      changedFields: Object.keys(dto),
      changeSummary: `ویرایش سوال تعیین سطح (${existing.skillKey})`,
      ctx,
    });

    return this.toAdminQuestionDto(existing.toObject());
  }

  public async deleteAdminPlacementQuestion(
    questionId: string,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<{ deleted: true; id: string }> {
    if (!Types.ObjectId.isValid(questionId)) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }
    const existing = await PlacementQuestionModel.findById(questionId).lean<PlacementQuestionRaw>();
    if (!existing) {
      throw new NotFoundError('سوال مورد نظر یافت نشد.');
    }

    await PlacementQuestionModel.deleteOne({ _id: existing._id });

    await recordPlacementAudit({
      actor,
      action: 'delete',
      resourceType: 'placement_question',
      resourceId: existing._id.toString(),
      changedFields: ['deleted'],
      changeSummary: `حذف سوال تعیین سطح (${existing.skillKey})`,
      ctx,
    });

    return { deleted: true, id: existing._id.toString() };
  }

  public async bulkImportAdminPlacementQuestions(
    testId: string,
    rawQuestions: unknown[],
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<{ importedCount: number; questions: AdminPlacementQuestionDto[] }> {
    const { test, validSkillKeys } = await this.getValidSkillKeysForTest(testId);

    const validatedRows: AdminCreatePlacementQuestionDto[] = [];
    const errors: Array<{ index: number; message: string }> = [];

    rawQuestions.forEach((raw, idx) => {
      const parsed = AdminCreatePlacementQuestionDtoSchema.safeParse(raw);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        errors.push({
          index: idx + 1,
          message: `ردیف ${idx + 1}: ${firstIssue?.message || 'ساختار سوال نامعتبر است'}`,
        });
        return;
      }

      const sk = parsed.data.skillKey.toLowerCase();
      if (validSkillKeys.size > 0 && !validSkillKeys.has(sk)) {
        errors.push({
          index: idx + 1,
          message: `ردیف ${idx + 1}: کلید مهارت «${sk}» در گره‌های نقشه راه وجود ندارد`,
        });
        return;
      }

      validatedRows.push({ ...parsed.data, skillKey: sk });
    });

    if (errors.length > 0) {
      throw new ValidationError('خطا در اعتبارسنجی فایل ایمپورت سوالات تعیین سطح.', errors);
    }

    const baseOrder = await PlacementQuestionModel.countDocuments({ placementTestId: test._id });
    const docsToInsert = validatedRows.map((row, i) => ({
      placementTestId: test._id,
      skillKey: row.skillKey,
      level: row.level,
      order: row.order || baseOrder + i + 1,
      isActive: row.isActive ?? true,
      weight: row.weight ?? 1,
      prompt: row.prompt,
      codeSnippet: row.codeSnippet ?? null,
      options: row.options,
      correctOptionId: row.correctOptionId,
      explanation: row.explanation || '',
      createdBy: new Types.ObjectId(actor.userId),
      updatedBy: new Types.ObjectId(actor.userId),
    }));

    const inserted = await PlacementQuestionModel.insertMany(docsToInsert);

    await recordPlacementAudit({
      actor,
      action: 'create',
      resourceType: 'placement_question',
      resourceId: test._id.toString(),
      changedFields: ['bulkImport'],
      changeSummary: `ایمپورت گروهی ${inserted.length} سوال برای آزمون تعیین سطح «${test.title}»`,
      ctx,
    });

    return {
      importedCount: inserted.length,
      questions: inserted.map((doc) => this.toAdminQuestionDto(doc.toObject())),
    };
  }

  public async getAdminPlacementAnalytics(testId: string): Promise<AdminPlacementAnalyticsDto> {
    const { test, roadmap } = await this.getValidSkillKeysForTest(testId);
    const attempts = await PlacementAttemptModel.find({ placementTestId: test._id })
      .sort({ createdAt: -1 })
      .lean<PlacementAttemptRaw[]>();

    const totalStarted = attempts.length;
    const completedList = attempts.filter(
      (a) => a.status === 'completed' || a.status === 'completed_guest_locked'
    );
    const claimedCompletedList = attempts.filter((a) => a.status === 'completed');
    const guestLockedCount = attempts.filter((a) => a.status === 'completed_guest_locked').length;
    const guestClaimedCount = attempts.filter(
      (a) => a.status === 'completed' && a.claimedFromGuest
    ).length;
    const fastTrackCount = completedList.filter((a) => a.isZeroExperienceFastTrack).length;

    const completionRatePercent =
      totalStarted > 0 ? roundPercent((completedList.length / totalStarted) * 100) : 0;

    const scoredAttempts = completedList.filter((a) => !a.isZeroExperienceFastTrack);
    const averageScorePercent =
      scoredAttempts.length > 0
        ? roundPercent(
            scoredAttempts.reduce((sum, a) => sum + (a.overallScorePercent || 0), 0) /
              scoredAttempts.length
          )
        : 0;

    const levelDistribution = { beginner: 0, intermediate: 0, advanced: 0 };
    for (const a of completedList) {
      if (a.determinedLevel in levelDistribution) {
        levelDistribution[a.determinedLevel] += 1;
      }
    }

    // Skill weakness aggregation
    const skillTitleMap = getRoadmapSkillTitleMap(roadmap);
    const skillAgg = new Map<
      string,
      {
        attemptsCount: number;
        totalScore: number;
        masteredCount: number;
        totalQuestions: number;
        totalDontKnow: number;
      }
    >();

    for (const a of scoredAttempts) {
      for (const sb of a.skillBreakdown || []) {
        if (sb.totalCount <= 0) continue;
        const sk = sb.skillKey.toLowerCase();
        const curr = skillAgg.get(sk) || {
          attemptsCount: 0,
          totalScore: 0,
          masteredCount: 0,
          totalQuestions: 0,
          totalDontKnow: 0,
        };
        curr.attemptsCount += 1;
        curr.totalScore += sb.scorePercent;
        if (sb.isMastered) curr.masteredCount += 1;
        curr.totalQuestions += sb.totalCount;
        curr.totalDontKnow += sb.dontKnowCount;
        skillAgg.set(sk, curr);
      }
    }

    const weakestSkills = Array.from(skillAgg.entries())
      .map(([skillKey, s]) => ({
        skillKey,
        title: skillTitleMap.get(skillKey) || skillKey,
        attemptsCount: s.attemptsCount,
        averageScorePercent: s.attemptsCount > 0 ? roundPercent(s.totalScore / s.attemptsCount) : 0,
        dontKnowRatePercent:
          s.totalQuestions > 0 ? roundPercent((s.totalDontKnow / s.totalQuestions) * 100) : 0,
        masteryRatePercent:
          s.attemptsCount > 0 ? roundPercent((s.masteredCount / s.attemptsCount) * 100) : 0,
      }))
      .sort(
        (a, b) =>
          a.averageScorePercent - b.averageScorePercent ||
          b.dontKnowRatePercent - a.dontKnowRatePercent
      );

    // Coupons & Purchase Conversion KPIs
    const issuedCodes = attempts
      .map((a) => a.rewardCouponCode)
      .filter((code): code is string => Boolean(code));

    const completedUserIds = Array.from(
      new Set(
        claimedCompletedList
          .map((a) => a.userId?.toString())
          .filter((id): id is string => Boolean(id))
      )
    );

    const recommendedCourseIds = Array.from(
      new Set(
        claimedCompletedList
          .map((a) => a.recommendedCourseId?.toString())
          .filter((id): id is string => Boolean(id))
      )
    );

    const [couponsRedeemedCount, paidConversions, recentUsers] = await Promise.all([
      issuedCodes.length > 0
        ? OrderModel.countDocuments({ couponCode: { $in: issuedCodes }, status: 'paid' })
        : Promise.resolve(0),
      completedUserIds.length > 0 && recommendedCourseIds.length > 0
        ? CourseEnrollmentModel.distinct('userId', {
            userId: { $in: completedUserIds.map((id) => new Types.ObjectId(id)) },
            courseId: { $in: recommendedCourseIds.map((id) => new Types.ObjectId(id)) },
            status: 'active',
            source: 'purchase',
          })
        : Promise.resolve([]),
      UserModel.find({
        _id: {
          $in: Array.from(
            new Set(
              attempts
                .slice(0, 25)
                .map((a) => a.userId?.toString())
                .filter((id): id is string => Boolean(id))
            )
          ).map((id) => new Types.ObjectId(id)),
        },
      })
        .select({ _id: 1, fullName: 1, phoneE164: 1 })
        .lean(),
    ]);

    const conversionToPurchasePercent =
      completedUserIds.length > 0
        ? roundPercent(((paidConversions?.length || 0) / completedUserIds.length) * 100)
        : 0;

    const userById = new Map((recentUsers || []).map((u: any) => [u._id.toString(), u]));

    const recentAttempts = attempts.slice(0, 25).map((a) => {
      const u = a.userId ? userById.get(a.userId.toString()) : null;
      return {
        attemptId: a._id.toString(),
        studentName: u?.fullName || null,
        maskedPhone: u?.phoneE164 ? maskPhoneNumber(u.phoneE164) : null,
        status: a.status,
        overallScorePercent: a.overallScorePercent,
        determinedLevel: a.determinedLevel,
        isZeroExperienceFastTrack: Boolean(a.isZeroExperienceFastTrack),
        rewardCouponCode: a.rewardCouponCode ?? null,
        completedAt: a.completedAt ? new Date(a.completedAt).toISOString() : null,
        createdAt: a.createdAt ? new Date(a.createdAt).toISOString() : new Date().toISOString(),
      };
    });

    return {
      placementTestId: test._id.toString(),
      placementTestTitle: test.title,
      roadmapTitle: roadmap.title,
      kpis: {
        totalStarted,
        totalCompleted: completedList.length,
        guestLockedCount,
        guestClaimedCount,
        fastTrackCount,
        completionRatePercent,
        averageScorePercent,
        couponsIssuedCount: issuedCodes.length,
        couponsRedeemedCount,
        conversionToPurchasePercent,
      },
      levelDistribution,
      weakestSkills,
      recentAttempts,
    };
  }
}

export const placementService = new PlacementService();
