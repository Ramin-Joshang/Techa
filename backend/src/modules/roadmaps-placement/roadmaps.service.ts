import { Types } from 'mongoose';
import {
  AccountRoadmapOverviewDto,
  AdminCreateRoadmapDto,
  AdminRoadmapDto,
  AdminRoadmapListQuery,
  AdminUpdateRoadmapDto,
  PlacementRewardCouponDto,
  PublicRoadmapDetailDto,
  PublicRoadmapListItemDto,
  RoadmapLinkedCourseSummaryDto,
  RoadmapPhasePreviewDto,
  computeCoursePricing,
} from '@techa/shared';
import { RoadmapModel, RoadmapRaw } from '../../models/roadmap.model';
import { PlacementTestModel, PlacementTestRaw } from '../../models/placement-test.model';
import { PlacementAttemptModel, PlacementAttemptRaw } from '../../models/placement-attempt.model';
import { CourseModel, CourseRaw } from '../../models/course.model';
import { CourseEnrollmentModel } from '../../models/course-enrollment.model';
import { UserCourseProgressModel } from '../../models/user-course-progress.model';
import { ExerciseModel } from '../../models/exercise.model';
import { ExamModel } from '../../models/exam.model';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../core/errors/app-error';
import { escapeRegex } from '../../core/utils/regex';
import { AuthenticatedAdminActor } from '../admin/authz/permissions.middleware';
import { adminAuditService } from '../admin/audit/audit.service';
import { RequestAuditContext } from '../admin/media/media.service';
import {
  SyncRoadmapInputPhase,
  computeSyncedRoadmap,
} from './placement-engine';

async function recordRoadmapAudit(params: {
  actor: AuthenticatedAdminActor;
  action: 'create' | 'update' | 'delete';
  resourceId: string;
  changedFields: string[];
  changeSummary: string;
  ctx: RequestAuditContext;
}): Promise<void> {
  await adminAuditService.record({
    actorUserId: params.actor.userId,
    actorRole: params.actor.primaryRole,
    action: params.action,
    resourceType: 'roadmap',
    resourceId: params.resourceId,
    requestId: params.ctx.requestId,
    changedFields: params.changedFields,
    changeSummary: params.changeSummary,
    ipHash: params.ctx.ipHash,
    userAgent: params.ctx.userAgent,
  });
}

function toSyncPhases(roadmap: RoadmapRaw): SyncRoadmapInputPhase[] {
  return (roadmap.phases || []).map((phase, pIdx) => ({
    phaseId: phase.phaseId,
    title: phase.title,
    description: phase.description || '',
    order: typeof phase.order === 'number' ? phase.order : pIdx,
    nodes: (phase.nodes || []).map((node, nIdx) => ({
      nodeId: node.nodeId,
      skillKey: node.skillKey,
      title: node.title,
      description: node.description || '',
      statusType: node.statusType,
      courseId: node.courseId ? node.courseId.toString() : null,
      isOptional: Boolean(node.isOptional),
      estimatedHours: Number(node.estimatedHours || 0),
      masteryThresholdPercent: Number(node.masteryThresholdPercent || 70),
      outcomes: Array.isArray(node.outcomes) ? node.outcomes : [],
      order: typeof node.order === 'number' ? node.order : nIdx,
    })),
  }));
}

export async function buildLinkedCoursesSummaryMap(
  courseIds: string[],
  includeUnpublished = false
): Promise<Map<string, RoadmapLinkedCourseSummaryDto>> {
  const uniqueIds = Array.from(new Set(courseIds.filter((id) => Types.ObjectId.isValid(id))));
  const result = new Map<string, RoadmapLinkedCourseSummaryDto>();
  if (uniqueIds.length === 0) return result;

  const objectIds = uniqueIds.map((id) => new Types.ObjectId(id));
  const courseFilter: Record<string, unknown> = { _id: { $in: objectIds } };
  if (!includeUnpublished) {
    courseFilter.status = 'published';
  }

  const [courses, exerciseCounts, examCounts] = await Promise.all([
    CourseModel.find(courseFilter)
      .select({
        _id: 1,
        slug: 1,
        title: 1,
        summary: 1,
        level: 1,
        coverStorageKey: 1,
        price: 1,
        discountPrice: 1,
        isFree: 1,
        stats: 1,
      })
      .lean<CourseRaw[]>(),
    ExerciseModel.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { courseId: { $in: objectIds }, status: 'published' } },
      { $group: { _id: '$courseId', count: { $sum: 1 } } },
    ]),
    ExamModel.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { courseId: { $in: objectIds }, status: 'published' } },
      { $group: { _id: '$courseId', count: { $sum: 1 } } },
    ]),
  ]);

  const exCountMap = new Map(exerciseCounts.map((e) => [e._id.toString(), e.count]));
  const examCountMap = new Map(examCounts.map((e) => [e._id.toString(), e.count]));

  for (const c of courses || []) {
    const id = c._id.toString();
    const pricing = computeCoursePricing({
      price: c.price,
      discountPrice: c.discountPrice,
      isFree: c.isFree,
    });
    result.set(id, {
      id,
      slug: c.slug,
      title: c.title,
      summary: c.summary || '',
      level: c.level,
      coverStorageKey: c.coverStorageKey ?? null,
      price: pricing.price,
      discountPrice: pricing.discountPrice,
      isFree: pricing.isFree,
      effectivePrice: pricing.effectivePrice,
      discountPercent: pricing.discountPercent,
      totalChapters: c.stats?.totalChapters ?? 0,
      totalLessons: c.stats?.totalLessons ?? 0,
      estimatedReadingTimeMinutes: c.stats?.estimatedReadingTimeMinutes ?? 0,
      exercisesCount: exCountMap.get(id) ?? 0,
      examsCount: examCountMap.get(id) ?? 0,
    });
  }

  return result;
}

export class RoadmapsService {
  /**
   * Builds a fully synchronized roadmap detail DTO for a given Roadmap document and optional user.
   * Uses batched $in queries to avoid N+1 database roundtrips.
   */
  public async buildSyncedRoadmapDetail(
    roadmap: RoadmapRaw,
    userId?: string,
    overridePlacementAttempt?: PlacementAttemptRaw | null
  ): Promise<PublicRoadmapDetailDto> {
    const courseIds: string[] = [];
    for (const phase of roadmap.phases || []) {
      for (const node of phase.nodes || []) {
        if (node.courseId) {
          courseIds.push(node.courseId.toString());
        }
      }
    }

    const uniqueCourseObjectIds = Array.from(
      new Set(courseIds.filter((id) => Types.ObjectId.isValid(id)))
    ).map((id) => new Types.ObjectId(id));

    const placementTestQuery = roadmap.placementTestId
      ? PlacementTestModel.findOne({ _id: roadmap.placementTestId, isPublished: true })
          .select({
            _id: 1,
            slug: 1,
            title: 1,
            estimatedMinutes: 1,
            allowZeroExperienceFastTrack: 1,
          })
          .lean<PlacementTestRaw>()
      : PlacementTestModel.findOne({ roadmapId: roadmap._id, isPublished: true })
          .select({
            _id: 1,
            slug: 1,
            title: 1,
            estimatedMinutes: 1,
            allowZeroExperienceFastTrack: 1,
          })
          .lean<PlacementTestRaw>();

    const userObjectId =
      userId && Types.ObjectId.isValid(userId) ? new Types.ObjectId(userId) : null;

    const [coursesById, placementTest, enrollments, progresses, fetchedLatestAttempt] =
      await Promise.all([
        buildLinkedCoursesSummaryMap(courseIds, false),
        placementTestQuery,
        userObjectId && uniqueCourseObjectIds.length > 0
          ? CourseEnrollmentModel.find({
              userId: userObjectId,
              courseId: { $in: uniqueCourseObjectIds },
              status: 'active',
            })
              .select({ courseId: 1 })
              .lean()
          : Promise.resolve([]),
        userObjectId && uniqueCourseObjectIds.length > 0
          ? UserCourseProgressModel.find({
              userId: userObjectId,
              courseId: { $in: uniqueCourseObjectIds },
            })
              .select({ courseId: 1, progressPercent: 1 })
              .lean()
          : Promise.resolve([]),
        overridePlacementAttempt !== undefined
          ? Promise.resolve(overridePlacementAttempt)
          : userObjectId
            ? PlacementAttemptModel.findOne({
                userId: userObjectId,
                roadmapId: roadmap._id,
                status: 'completed',
              })
                .sort({ completedAt: -1, createdAt: -1 })
                .lean<PlacementAttemptRaw>()
            : Promise.resolve(null),
      ]);

    const activeEnrolledCourseIds = new Set<string>(
      (enrollments || []).map((e) => e.courseId.toString())
    );
    const progressByCourseId = new Map<string, number>(
      (progresses || []).map((p) => [p.courseId.toString(), Number(p.progressPercent || 0)])
    );

    const placementScoreBySkillKey = new Map<string, { scorePercent: number; isMastered: boolean }>();
    if (fetchedLatestAttempt && Array.isArray(fetchedLatestAttempt.skillBreakdown)) {
      for (const item of fetchedLatestAttempt.skillBreakdown) {
        if (item.totalCount > 0 || item.isMastered) {
          placementScoreBySkillKey.set(item.skillKey.toLowerCase(), {
            scorePercent: item.scorePercent,
            isMastered: item.isMastered,
          });
        }
      }
    }

    const synced = computeSyncedRoadmap({
      phases: toSyncPhases(roadmap),
      coursesById,
      activeEnrolledCourseIds,
      progressByCourseId,
      placementScoreBySkillKey,
    });

    const computedEstimatedHours =
      roadmap.estimatedTotalHours > 0
        ? roadmap.estimatedTotalHours
        : synced.phases.reduce(
            (sum, p) => sum + p.nodes.reduce((ns, n) => ns + (n.estimatedHours || 0), 0),
            0
          );

    return {
      id: roadmap._id.toString(),
      slug: roadmap.slug,
      title: roadmap.title,
      subtitle: roadmap.subtitle || '',
      description: roadmap.description || '',
      icon: roadmap.icon || 'map',
      accentColor: roadmap.accentColor || '#22d3ee',
      level: roadmap.level || 'all',
      estimatedTotalHours: computedEstimatedHours,
      targetOutcome: roadmap.targetOutcome || '',
      phases: synced.phases,
      placementTest: placementTest
        ? {
            id: placementTest._id.toString(),
            slug: placementTest.slug,
            title: placementTest.title,
            estimatedMinutes: placementTest.estimatedMinutes,
            allowZeroExperienceFastTrack: placementTest.allowZeroExperienceFastTrack,
          }
        : null,
      stats: synced.stats,
      latestPlacementSummary:
        fetchedLatestAttempt && fetchedLatestAttempt.completedAt
          ? {
              attemptId: fetchedLatestAttempt._id.toString(),
              overallScorePercent: fetchedLatestAttempt.overallScorePercent,
              determinedLevel: fetchedLatestAttempt.determinedLevel,
              recommendedNodeId: fetchedLatestAttempt.recommendedNodeId ?? null,
              completedAt: new Date(fetchedLatestAttempt.completedAt).toISOString(),
            }
          : null,
      recommendedStartNode: synced.recommendedStartNode,
    };
  }

  // ===========================================================================
  // 1. Public & Student Endpoints
  // ===========================================================================

  public async listPublishedRoadmaps(userId?: string): Promise<PublicRoadmapListItemDto[]> {
    const roadmaps = await RoadmapModel.find({ isPublished: true })
      .sort({ order: 1, createdAt: 1 })
      .lean<RoadmapRaw[]>();

    if (!roadmaps || roadmaps.length === 0) return [];

    const roadmapIds = roadmaps.map((r) => r._id);
    const allCourseIds: string[] = [];
    for (const r of roadmaps) {
      for (const p of r.phases || []) {
        for (const n of p.nodes || []) {
          if (n.courseId) allCourseIds.push(n.courseId.toString());
        }
      }
    }
    const uniqueCourseObjectIds = Array.from(
      new Set(allCourseIds.filter((id) => Types.ObjectId.isValid(id)))
    ).map((id) => new Types.ObjectId(id));

    const userObjectId =
      userId && Types.ObjectId.isValid(userId) ? new Types.ObjectId(userId) : null;

    const [placementTests, coursesById, enrollments, progresses, attempts] = await Promise.all([
      PlacementTestModel.find({ roadmapId: { $in: roadmapIds }, isPublished: true })
        .select({ _id: 1, slug: 1, title: 1, roadmapId: 1, estimatedMinutes: 1 })
        .lean<PlacementTestRaw[]>(),
      buildLinkedCoursesSummaryMap(allCourseIds, false),
      userObjectId && uniqueCourseObjectIds.length > 0
        ? CourseEnrollmentModel.find({
            userId: userObjectId,
            courseId: { $in: uniqueCourseObjectIds },
            status: 'active',
          })
            .select({ courseId: 1 })
            .lean()
        : Promise.resolve([]),
      userObjectId && uniqueCourseObjectIds.length > 0
        ? UserCourseProgressModel.find({
            userId: userObjectId,
            courseId: { $in: uniqueCourseObjectIds },
          })
            .select({ courseId: 1, progressPercent: 1 })
            .lean()
        : Promise.resolve([]),
      userObjectId
        ? PlacementAttemptModel.find({
            userId: userObjectId,
            roadmapId: { $in: roadmapIds },
            status: 'completed',
          })
            .sort({ completedAt: -1, createdAt: -1 })
            .lean<PlacementAttemptRaw[]>()
        : Promise.resolve([]),
    ]);

    const testByRoadmapId = new Map<string, PlacementTestRaw>();
    for (const pt of placementTests || []) {
      const rId = pt.roadmapId.toString();
      if (!testByRoadmapId.has(rId)) testByRoadmapId.set(rId, pt);
    }

    const latestAttemptByRoadmapId = new Map<string, PlacementAttemptRaw>();
    for (const att of attempts || []) {
      const rId = att.roadmapId.toString();
      if (!latestAttemptByRoadmapId.has(rId)) latestAttemptByRoadmapId.set(rId, att);
    }

    const activeEnrolledCourseIds = new Set<string>(
      (enrollments || []).map((e) => e.courseId.toString())
    );
    const progressByCourseId = new Map<string, number>(
      (progresses || []).map((p) => [p.courseId.toString(), Number(p.progressPercent || 0)])
    );

    return roadmaps.map((roadmap) => {
      const rId = roadmap._id.toString();
      const pt = testByRoadmapId.get(rId) || null;
      const latestAtt = latestAttemptByRoadmapId.get(rId) || null;

      let nodesCount = 0;
      let coursesCount = 0;
      let sumHours = 0;
      for (const p of roadmap.phases || []) {
        for (const n of p.nodes || []) {
          nodesCount++;
          sumHours += Number(n.estimatedHours || 0);
          if (n.statusType === 'course' && n.courseId && coursesById.has(n.courseId.toString())) {
            coursesCount++;
          }
        }
      }

      const placementScoreBySkillKey = new Map<
        string,
        { scorePercent: number; isMastered: boolean }
      >();
      if (userObjectId && latestAtt && Array.isArray(latestAtt.skillBreakdown)) {
        for (const item of latestAtt.skillBreakdown) {
          if (item.totalCount > 0 || item.isMastered) {
            placementScoreBySkillKey.set(item.skillKey.toLowerCase(), {
              scorePercent: item.scorePercent,
              isMastered: item.isMastered,
            });
          }
        }
      }

      const synced = computeSyncedRoadmap({
        phases: toSyncPhases(roadmap),
        coursesById,
        activeEnrolledCourseIds: userObjectId ? activeEnrolledCourseIds : new Set<string>(),
        progressByCourseId: userObjectId ? progressByCourseId : new Map<string, number>(),
        placementScoreBySkillKey,
      });

      const phasesPreview: RoadmapPhasePreviewDto[] = synced.phases.map((phase) => ({
        phaseId: phase.phaseId,
        title: phase.title,
        description: phase.description,
        order: phase.order,
        nodes: phase.nodes.map((node) => ({
          nodeId: node.nodeId,
          skillKey: node.skillKey,
          title: node.title,
          statusType: node.statusType,
          courseId: node.courseId,
          courseSlug: node.course?.slug ?? null,
          courseTitle: node.course?.title ?? null,
          courseLevel: node.course?.level ?? null,
          isOptional: node.isOptional,
          estimatedHours: node.estimatedHours,
          order: node.order,
          userStatus: node.userStatus,
          isEnrolled: node.isEnrolled,
          courseProgressPercent: node.courseProgressPercent,
          placementScorePercent: node.placementScorePercent,
        })),
      }));

      let userSummary: PublicRoadmapListItemDto['userSummary'] = null;
      if (userObjectId) {
        userSummary = {
          masteredNodesCount: synced.stats.masteredNodesCount,
          inProgressNodesCount: synced.stats.inProgressNodesCount,
          overallProgressPercent: synced.stats.overallProgressPercent,
          hasPlacementResult: Boolean(latestAtt),
          determinedLevel: latestAtt ? latestAtt.determinedLevel : null,
          recommendedNodeTitle: synced.recommendedStartNode?.title ?? null,
        };
      }

      return {
        id: rId,
        slug: roadmap.slug,
        title: roadmap.title,
        subtitle: roadmap.subtitle || '',
        description: roadmap.description || '',
        icon: roadmap.icon || 'map',
        accentColor: roadmap.accentColor || '#22d3ee',
        level: roadmap.level || 'all',
        estimatedTotalHours:
          roadmap.estimatedTotalHours > 0 ? roadmap.estimatedTotalHours : sumHours,
        targetOutcome: roadmap.targetOutcome || '',
        phasesCount: (roadmap.phases || []).length,
        nodesCount,
        coursesCount,
        phasesPreview,
        placementTest: pt
          ? {
              id: pt._id.toString(),
              slug: pt.slug,
              title: pt.title,
              estimatedMinutes: pt.estimatedMinutes,
            }
          : null,
        userSummary,
      };
    });
  }

  public async getPublishedRoadmapBySlug(
    slug: string,
    userId?: string
  ): Promise<PublicRoadmapDetailDto> {
    const roadmap = await RoadmapModel.findOne({
      slug: slug.trim().toLowerCase(),
      isPublished: true,
    }).lean<RoadmapRaw>();

    if (!roadmap) {
      throw new NotFoundError('نقشه راه مورد نظر یافت نشد.');
    }

    return this.buildSyncedRoadmapDetail(roadmap, userId);
  }

  public async getAccountRoadmapOverview(userId: string): Promise<AccountRoadmapOverviewDto> {
    const userObjectId = new Types.ObjectId(userId);
    const [allRoadmaps, attempts] = await Promise.all([
      this.listPublishedRoadmaps(userId),
      PlacementAttemptModel.find({ userId: userObjectId, status: 'completed' })
        .sort({ completedAt: -1, createdAt: -1 })
        .limit(20)
        .lean<PlacementAttemptRaw[]>(),
    ]);

    const testIds = Array.from(new Set((attempts || []).map((a) => a.placementTestId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );
    const roadmapIds = Array.from(new Set((attempts || []).map((a) => a.roadmapId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );

    const [tests, attemptRoadmaps] = await Promise.all([
      testIds.length > 0
        ? PlacementTestModel.find({ _id: { $in: testIds } })
            .select({ _id: 1, slug: 1, title: 1, rewardCouponConfig: 1 })
            .lean<PlacementTestRaw[]>()
        : Promise.resolve([]),
      roadmapIds.length > 0
        ? RoadmapModel.find({ _id: { $in: roadmapIds } })
            .select({ _id: 1, slug: 1, title: 1 })
            .lean<RoadmapRaw[]>()
        : Promise.resolve([]),
    ]);

    const testMap = new Map((tests || []).map((t) => [t._id.toString(), t]));
    const roadmapMap = new Map((attemptRoadmaps || []).map((r) => [r._id.toString(), r]));

    // Dynamic import avoids circular initialization between roadmapsService and placementService
    const { hydratePlacementRewardCoupons } = await import('./placement.service');
    const testMetaById = new Map(
      (tests || []).map((t) => [
        t._id.toString(),
        {
          title: t.title,
          discountPercent: t.rewardCouponConfig?.discountPercent ?? 15,
          maxDiscountAmount: t.rewardCouponConfig?.maxDiscountAmount ?? null,
        },
      ])
    );
    const hydratedCouponsByAttemptId = await hydratePlacementRewardCoupons(
      attempts || [],
      userId,
      testMetaById
    );

    const activeRewardCoupons: PlacementRewardCouponDto[] = [];
    const seenCouponCodes = new Set<string>();

    const placementHistory: AccountRoadmapOverviewDto['placementHistory'] = (attempts || []).map(
      (att) => {
        const pt = testMap.get(att.placementTestId.toString());
        const rm = roadmapMap.get(att.roadmapId.toString());
        const rewardCoupon = hydratedCouponsByAttemptId.get(att._id.toString()) ?? null;

        if (rewardCoupon && !rewardCoupon.isUsed && !rewardCoupon.isExpired) {
          const upper = rewardCoupon.code.toUpperCase();
          if (!seenCouponCodes.has(upper)) {
            seenCouponCodes.add(upper);
            activeRewardCoupons.push(rewardCoupon);
          }
        }

        return {
          attemptId: att._id.toString(),
          placementTestId: att.placementTestId.toString(),
          placementTestSlug: pt?.slug || '',
          placementTestTitle: pt?.title || 'آزمون تعیین سطح',
          roadmapId: att.roadmapId.toString(),
          roadmapSlug: rm?.slug || '',
          roadmapTitle: rm?.title || 'نقشه راه',
          overallScorePercent: att.overallScorePercent,
          determinedLevel: att.determinedLevel,
          isZeroExperienceFastTrack: Boolean(att.isZeroExperienceFastTrack),
          rewardCouponCode: rewardCoupon?.code ?? att.rewardCouponCode ?? null,
          rewardCouponExpiresAt:
            rewardCoupon?.expiresAt ??
            (att.rewardCouponExpiresAt
              ? new Date(att.rewardCouponExpiresAt).toISOString()
              : null),
          rewardCoupon,
          completedAt: (att.completedAt ? new Date(att.completedAt) : new Date(att.createdAt)).toISOString(),
        };
      }
    );

    // Pick primary roadmap: latest roadmap with a placement attempt, else first roadmap with progress, else first published
    let primaryRoadmapSlug: string | null = null;
    if (attempts && attempts.length > 0) {
      const latestRm = roadmapMap.get(attempts[0].roadmapId.toString());
      if (latestRm?.slug) primaryRoadmapSlug = latestRm.slug;
    }
    if (!primaryRoadmapSlug) {
      const active = allRoadmaps.find(
        (r) =>
          (r.userSummary?.inProgressNodesCount ?? 0) > 0 ||
          (r.userSummary?.masteredNodesCount ?? 0) > 0
      );
      primaryRoadmapSlug = active?.slug || allRoadmaps[0]?.slug || null;
    }

    let primaryRoadmap: PublicRoadmapDetailDto | null = null;
    if (primaryRoadmapSlug) {
      const primaryDoc = await RoadmapModel.findOne({
        slug: primaryRoadmapSlug,
        isPublished: true,
      }).lean<RoadmapRaw>();
      if (primaryDoc) {
        primaryRoadmap = await this.buildSyncedRoadmapDetail(primaryDoc, userId);
      }
    }

    // Aggregate latest skill mastery across completed attempts (deduplicated by skillKey, newest wins)
    const skillMasterySummary: AccountRoadmapOverviewDto['skillMasterySummary'] = [];
    const seenSkills = new Set<string>();
    for (const att of attempts || []) {
      const rmTitle = roadmapMap.get(att.roadmapId.toString())?.title || 'نقشه راه';
      for (const sk of att.skillBreakdown || []) {
        const key = `${att.roadmapId.toString()}:${sk.skillKey}`;
        if (seenSkills.has(key)) continue;
        seenSkills.add(key);
        if (sk.totalCount > 0 || sk.isMastered) {
          skillMasterySummary.push({
            skillKey: sk.skillKey,
            title: sk.title,
            scorePercent: sk.scorePercent,
            isMastered: sk.isMastered,
            roadmapTitle: rmTitle,
          });
        }
      }
    }

    return {
      activeRoadmaps: allRoadmaps,
      primaryRoadmap,
      activeRewardCoupons,
      placementHistory,
      skillMasterySummary: skillMasterySummary.slice(0, 24),
    };
  }

  // ===========================================================================
  // 2. Admin Roadmap CRUD
  // ===========================================================================

  private async toAdminRoadmapDto(doc: RoadmapRaw): Promise<AdminRoadmapDto> {
    const courseIds: string[] = [];
    for (const p of doc.phases || []) {
      for (const n of p.nodes || []) {
        if (n.courseId) courseIds.push(n.courseId.toString());
      }
    }
    const uniqueObjectIds = Array.from(
      new Set(courseIds.filter((id) => Types.ObjectId.isValid(id)))
    ).map((id) => new Types.ObjectId(id));

    const courses =
      uniqueObjectIds.length > 0
        ? await CourseModel.find({ _id: { $in: uniqueObjectIds } })
            .select({ _id: 1, title: 1, slug: 1 })
            .lean<CourseRaw[]>()
        : [];
    const courseById = new Map((courses || []).map((c) => [c._id.toString(), c]));

    let nodesCount = 0;
    const phases = (doc.phases || []).map((p, pIdx) => {
      const nodes = (p.nodes || []).map((n, nIdx) => {
        nodesCount++;
        const cId = n.courseId ? n.courseId.toString() : null;
        const c = cId ? courseById.get(cId) : undefined;
        return {
          nodeId: n.nodeId,
          skillKey: n.skillKey,
          title: n.title,
          description: n.description || '',
          statusType: n.statusType,
          courseId: cId,
          courseTitle: c?.title ?? null,
          courseSlug: c?.slug ?? null,
          isOptional: Boolean(n.isOptional),
          estimatedHours: Number(n.estimatedHours || 0),
          masteryThresholdPercent: Number(n.masteryThresholdPercent || 70),
          outcomes: Array.isArray(n.outcomes) ? n.outcomes : [],
          order: typeof n.order === 'number' ? n.order : nIdx,
        };
      });
      return {
        phaseId: p.phaseId,
        title: p.title,
        description: p.description || '',
        order: typeof p.order === 'number' ? p.order : pIdx,
        nodes,
      };
    });

    return {
      id: doc._id.toString(),
      slug: doc.slug,
      title: doc.title,
      subtitle: doc.subtitle || '',
      description: doc.description || '',
      icon: doc.icon || 'map',
      accentColor: doc.accentColor || '#22d3ee',
      level: doc.level || 'all',
      estimatedTotalHours: Number(doc.estimatedTotalHours || 0),
      targetOutcome: doc.targetOutcome || '',
      placementTestId: doc.placementTestId ? doc.placementTestId.toString() : null,
      isPublished: Boolean(doc.isPublished),
      order: Number(doc.order || 0),
      phases,
      phasesCount: phases.length,
      nodesCount,
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
    };
  }

  private async validateReferencedCourses(phases: AdminCreateRoadmapDto['phases'] | undefined): Promise<void> {
    if (!phases || phases.length === 0) return;
    const courseIds: string[] = [];
    for (const p of phases) {
      for (const n of p.nodes || []) {
        if (n.statusType === 'course' && n.courseId) {
          courseIds.push(n.courseId);
        }
      }
    }
    const uniqueIds = Array.from(new Set(courseIds));
    if (uniqueIds.length === 0) return;

    const existingCount = await CourseModel.countDocuments({
      _id: { $in: uniqueIds.map((id) => new Types.ObjectId(id)) },
    });
    if (existingCount !== uniqueIds.length) {
      throw new BadRequestError('یک یا چند دوره انتخاب‌شده در گره‌های نقشه راه در سیستم یافت نشد.');
    }
  }

  private normalizePhasesForPersistence(phases: AdminCreateRoadmapDto['phases']) {
    return (phases || []).map((p, pIdx) => ({
      phaseId: p.phaseId,
      title: p.title,
      description: p.description || '',
      order: typeof p.order === 'number' ? p.order : pIdx,
      nodes: (p.nodes || []).map((n, nIdx) => ({
        nodeId: n.nodeId,
        skillKey: n.skillKey.toLowerCase(),
        title: n.title,
        description: n.description || '',
        statusType: n.statusType,
        courseId: n.statusType === 'course' && n.courseId ? new Types.ObjectId(n.courseId) : null,
        isOptional: Boolean(n.isOptional),
        estimatedHours: Number(n.estimatedHours || 0),
        masteryThresholdPercent: Number(n.masteryThresholdPercent || 70),
        outcomes: Array.isArray(n.outcomes) ? n.outcomes : [],
        order: typeof n.order === 'number' ? n.order : nIdx,
      })),
    }));
  }

  public async listAdminRoadmaps(query: AdminRoadmapListQuery) {
    const filter: Record<string, unknown> = {};
    if (query.isPublished !== undefined) {
      filter.isPublished = query.isPublished;
    }
    if (query.q && query.q.trim()) {
      const regex = new RegExp(escapeRegex(query.q.trim()), 'i');
      filter.$or = [
        { title: { $regex: regex } },
        { slug: { $regex: regex } },
        { subtitle: { $regex: regex } },
      ];
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [total, docs] = await Promise.all([
      RoadmapModel.countDocuments(filter),
      RoadmapModel.find(filter)
        .sort({ order: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean<RoadmapRaw[]>(),
    ]);

    const items = await Promise.all((docs || []).map((d) => this.toAdminRoadmapDto(d)));

    return {
      items,
      total: total || 0,
      page,
      limit,
      totalPages: Math.ceil((total || 0) / limit) || 1,
    };
  }

  public async getAdminRoadmap(id: string): Promise<AdminRoadmapDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundError('نقشه راه مورد نظر یافت نشد.');
    }
    const doc = await RoadmapModel.findById(id).lean<RoadmapRaw>();
    if (!doc) {
      throw new NotFoundError('نقشه راه مورد نظر یافت نشد.');
    }
    return this.toAdminRoadmapDto(doc);
  }

  public async createAdminRoadmap(
    dto: AdminCreateRoadmapDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<AdminRoadmapDto> {
    const normalizedSlug = dto.slug.trim().toLowerCase();
    const existing = await RoadmapModel.exists({ slug: normalizedSlug });
    if (existing) {
      throw new ConflictError('نقشه راهی با این اسلاگ قبلاً ثبت شده است.');
    }

    await this.validateReferencedCourses(dto.phases);

    const created = await RoadmapModel.create({
      slug: normalizedSlug,
      title: dto.title,
      subtitle: dto.subtitle || '',
      description: dto.description || '',
      icon: dto.icon || 'map',
      accentColor: dto.accentColor || '#22d3ee',
      level: dto.level || 'all',
      estimatedTotalHours: dto.estimatedTotalHours || 0,
      targetOutcome: dto.targetOutcome || '',
      placementTestId: dto.placementTestId ? new Types.ObjectId(dto.placementTestId) : null,
      isPublished: Boolean(dto.isPublished),
      order: dto.order || 0,
      phases: this.normalizePhasesForPersistence(dto.phases),
      createdBy: new Types.ObjectId(actor.userId),
      updatedBy: new Types.ObjectId(actor.userId),
    });

    await recordRoadmapAudit({
      actor,
      action: 'create',
      resourceId: created._id.toString(),
      changedFields: Object.keys(dto),
      changeSummary: `ایجاد نقشه راه «${created.title}» (${created.slug})`,
      ctx,
    });

    return this.toAdminRoadmapDto(created.toObject());
  }

  public async updateAdminRoadmap(
    id: string,
    dto: AdminUpdateRoadmapDto,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<AdminRoadmapDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundError('نقشه راه مورد نظر یافت نشد.');
    }

    const existing = await RoadmapModel.findById(id);
    if (!existing) {
      throw new NotFoundError('نقشه راه مورد نظر یافت نشد.');
    }

    if (dto.slug !== undefined) {
      const normalizedSlug = dto.slug.trim().toLowerCase();
      if (normalizedSlug !== existing.slug) {
        const dup = await RoadmapModel.exists({
          slug: normalizedSlug,
          _id: { $ne: existing._id },
        });
        if (dup) {
          throw new ConflictError('نقشه راه دیگری با این اسلاگ وجود دارد.');
        }
        existing.slug = normalizedSlug;
      }
    }

    if (dto.phases !== undefined) {
      await this.validateReferencedCourses(dto.phases);
      existing.phases = this.normalizePhasesForPersistence(dto.phases);
    }

    if (dto.title !== undefined) existing.title = dto.title;
    if (dto.subtitle !== undefined) existing.subtitle = dto.subtitle;
    if (dto.description !== undefined) existing.description = dto.description;
    if (dto.icon !== undefined) existing.icon = dto.icon;
    if (dto.accentColor !== undefined) existing.accentColor = dto.accentColor;
    if (dto.level !== undefined) existing.level = dto.level;
    if (dto.estimatedTotalHours !== undefined) existing.estimatedTotalHours = dto.estimatedTotalHours;
    if (dto.targetOutcome !== undefined) existing.targetOutcome = dto.targetOutcome;
    if (dto.placementTestId !== undefined) {
      existing.placementTestId = dto.placementTestId ? new Types.ObjectId(dto.placementTestId) : null;
    }
    if (dto.isPublished !== undefined) existing.isPublished = dto.isPublished;
    if (dto.order !== undefined) existing.order = dto.order;
    existing.updatedBy = new Types.ObjectId(actor.userId);

    await existing.save();

    await recordRoadmapAudit({
      actor,
      action: 'update',
      resourceId: existing._id.toString(),
      changedFields: Object.keys(dto),
      changeSummary: `ویرایش نقشه راه «${existing.title}»`,
      ctx,
    });

    return this.toAdminRoadmapDto(existing.toObject());
  }

  public async deleteAdminRoadmap(
    id: string,
    actor: AuthenticatedAdminActor,
    ctx: RequestAuditContext
  ): Promise<{ deleted: true; id: string }> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundError('نقشه راه مورد نظر یافت نشد.');
    }

    const existing = await RoadmapModel.findById(id).lean<RoadmapRaw>();
    if (!existing) {
      throw new NotFoundError('نقشه راه مورد نظر یافت نشد.');
    }

    const linkedTestExists = await PlacementTestModel.exists({ roadmapId: existing._id });
    if (linkedTestExists) {
      throw new ConflictError(
        'ابتدا آزمون‌های تعیین سطح متصل به این نقشه راه را حذف یا به نقشه راه دیگری منتقل کنید.'
      );
    }

    await RoadmapModel.deleteOne({ _id: existing._id });

    await recordRoadmapAudit({
      actor,
      action: 'delete',
      resourceId: existing._id.toString(),
      changedFields: ['deleted'],
      changeSummary: `حذف نقشه راه «${existing.title}»`,
      ctx,
    });

    return { deleted: true, id: existing._id.toString() };
  }
}

export const roadmapsService = new RoadmapsService();
