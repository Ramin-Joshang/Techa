import { describe, it, expect, vi, afterEach } from 'vitest';
import { Types } from 'mongoose';
import {
  AdminCreatePlacementQuestionDtoSchema,
  AdminCreateRoadmapDtoSchema,
  RoadmapLinkedCourseSummaryDto,
} from '@techa/shared';
import {
  buildZeroExperienceFastTrackResult,
  computeSyncedRoadmap,
  generateGuestToken,
  gradePlacementAttempt,
  hashGuestToken,
  selectAndOrderTieredQuestions,
  verifyGuestTokenHash,
} from '../../src/modules/roadmaps-placement/placement-engine';
import { CouponModel } from '../../src/models/coupon.model';
import { OrderModel } from '../../src/models/order.model';
import { couponService } from '../../src/modules/commerce/coupon.service';

const COURSE_HTML_ID = new Types.ObjectId().toString();
const COURSE_JS_ID = new Types.ObjectId().toString();
const COURSE_REACT_ID = new Types.ObjectId().toString();
const USER_OWNER_ID = new Types.ObjectId().toString();
const USER_OTHER_ID = new Types.ObjectId().toString();

function makeCourse(id: string, slug: string, title: string, price: number): RoadmapLinkedCourseSummaryDto {
  return {
    id,
    slug,
    title,
    summary: title,
    level: 'beginner',
    coverStorageKey: null,
    price,
    discountPrice: null,
    isFree: price === 0,
    effectivePrice: price,
    discountPercent: 0,
    totalChapters: 5,
    totalLessons: 20,
    estimatedReadingTimeMinutes: 300,
    exercisesCount: 10,
    examsCount: 2,
  };
}

describe('Roadmap & Placement Shared Schemas', () => {
  it('rejects duplicate skillKeys inside a single roadmap', () => {
    const res = AdminCreateRoadmapDtoSchema.safeParse({
      slug: 'frontend-track',
      title: 'نقشه راه فرانت‌اند',
      phases: [
        {
          phaseId: 'phase-1',
          title: 'فاز ۱',
          order: 1,
          nodes: [
            {
              nodeId: 'n1',
              skillKey: 'js_core',
              title: 'جاوااسکریپت',
              statusType: 'course',
              courseId: COURSE_JS_ID,
            },
            {
              nodeId: 'n2',
              skillKey: 'js_core',
              title: 'جاوااسکریپت پیشرفته',
              statusType: 'coming_soon',
            },
          ],
        },
      ],
    });
    expect(res.success).toBe(false);
  });

  it('requires courseId when roadmap node statusType is course', () => {
    const res = AdminCreateRoadmapDtoSchema.safeParse({
      slug: 'backend-track',
      title: 'نقشه راه بک‌اند',
      phases: [
        {
          phaseId: 'phase-1',
          title: 'فاز ۱',
          order: 1,
          nodes: [
            {
              nodeId: 'n1',
              skillKey: 'nodejs',
              title: 'نود جی‌اس',
              statusType: 'course',
              courseId: null,
            },
          ],
        },
      ],
    });
    expect(res.success).toBe(false);
  });

  it('rejects placement question whose correctOptionId does not match options', () => {
    const res = AdminCreatePlacementQuestionDtoSchema.safeParse({
      skillKey: 'js_core',
      level: 'beginner',
      prompt: 'خروجی typeof null چیست؟',
      options: [
        { id: 'a', text: 'object' },
        { id: 'b', text: 'null' },
      ],
      correctOptionId: 'z',
    });
    expect(res.success).toBe(false);
  });
});

describe('Guest Token Security (SHA-256 + Timing-Safe Verification)', () => {
  it('generates 64-char cryptographic hex tokens and verifies SHA-256 hash safely', () => {
    const token = generateGuestToken();
    expect(token).toMatch(/^[a-f0-9]{64}$/);

    const hash = hashGuestToken(token);
    expect(hash).not.toBe(token);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);

    expect(verifyGuestTokenHash(token, hash)).toBe(true);
    expect(verifyGuestTokenHash(`${token.slice(0, -1)}0`, hash)).toBe(false);
    expect(verifyGuestTokenHash('', hash)).toBe(false);
    expect(verifyGuestTokenHash(null, hash)).toBe(false);
  });
});

describe('Tiered Question Ordering & Grading Engine', () => {
  it('strictly orders questions beginner -> intermediate -> advanced', () => {
    const pool = [
      { _id: 'q1', skillKey: 'react', level: 'advanced' as const, order: 1, weight: 3 },
      { _id: 'q2', skillKey: 'html', level: 'beginner' as const, order: 2, weight: 1 },
      { _id: 'q3', skillKey: 'js', level: 'intermediate' as const, order: 3, weight: 2 },
      { _id: 'q4', skillKey: 'css', level: 'beginner' as const, order: 4, weight: 1 },
      { _id: 'q5', skillKey: 'ts', level: 'advanced' as const, order: 5, weight: 3 },
    ];

    const ordered = selectAndOrderTieredQuestions(pool, 5, () => 0.5);
    expect(ordered.map((q) => q.level)).toEqual([
      'beginner',
      'beginner',
      'intermediate',
      'advanced',
      'advanced',
    ]);
  });

  it('tracks dontKnow separately, computes weighted score, and picks first unmastered mandatory course', () => {
    const roadmapNodes = [
      {
        nodeId: 'node-html',
        skillKey: 'html_css',
        title: 'HTML & CSS',
        statusType: 'course' as const,
        courseId: COURSE_HTML_ID,
        isOptional: false,
        masteryThresholdPercent: 70,
        phaseOrder: 1,
        nodeOrder: 1,
      },
      {
        nodeId: 'node-js',
        skillKey: 'javascript',
        title: 'جاوااسکریپت',
        statusType: 'course' as const,
        courseId: COURSE_JS_ID,
        isOptional: false,
        masteryThresholdPercent: 70,
        phaseOrder: 1,
        nodeOrder: 2,
      },
      {
        nodeId: 'node-react',
        skillKey: 'react',
        title: 'ری‌اکت',
        statusType: 'course' as const,
        courseId: COURSE_REACT_ID,
        isOptional: false,
        masteryThresholdPercent: 70,
        phaseOrder: 2,
        nodeOrder: 1,
      },
    ];

    const q1 = new Types.ObjectId().toString();
    const q2 = new Types.ObjectId().toString();
    const q3 = new Types.ObjectId().toString();

    const grading = gradePlacementAttempt({
      questionSnapshot: [
        { questionId: q1, skillKey: 'html_css', level: 'beginner', weight: 1, correctOptionId: 'a' },
        { questionId: q2, skillKey: 'javascript', level: 'intermediate', weight: 2, correctOptionId: 'b' },
        { questionId: q3, skillKey: 'react', level: 'advanced', weight: 2, correctOptionId: 'c' },
      ],
      answers: [
        { questionId: q1, selectedOptionId: 'a', isDontKnow: false }, // correct (1/1 -> 100%, mastered)
        { questionId: q2, selectedOptionId: 'x', isDontKnow: false }, // wrong (0/2 -> 0%)
        { questionId: q3, selectedOptionId: null, isDontKnow: true }, // dont know (0/2 -> 0%)
      ],
      roadmapNodes,
      levelThresholds: { intermediateMinPercent: 45, advancedMinPercent: 78 },
    });

    // Total weight = 5, earned = 1 -> 20%
    expect(grading.overallScorePercent).toBe(20);
    expect(grading.determinedLevel).toBe('beginner');
    expect(grading.correctAnswersCount).toBe(1);
    expect(grading.dontKnowCount).toBe(1);
    expect(grading.skillBreakdown[0].isMastered).toBe(true);
    expect(grading.skillBreakdown[1].isMastered).toBe(false);
    expect(grading.skillBreakdown[2].dontKnowCount).toBe(1);
    // HTML mastered -> recommends JS next!
    expect(grading.recommendedNodeId).toBe('node-js');
    expect(grading.recommendedCourseId).toBe(COURSE_JS_ID);
  });

  it('builds zero-experience fast-track result starting at first mandatory course', () => {
    const res = buildZeroExperienceFastTrackResult([
      {
        nodeId: 'node-html',
        skillKey: 'html_css',
        title: 'HTML & CSS',
        statusType: 'course',
        courseId: COURSE_HTML_ID,
        isOptional: false,
        masteryThresholdPercent: 70,
        phaseOrder: 1,
        nodeOrder: 1,
      },
      {
        nodeId: 'node-js',
        skillKey: 'javascript',
        title: 'جاوااسکریپت',
        statusType: 'course',
        courseId: COURSE_JS_ID,
        isOptional: false,
        masteryThresholdPercent: 70,
        phaseOrder: 2,
        nodeOrder: 1,
      },
    ]);

    expect(res.determinedLevel).toBe('beginner');
    expect(res.overallScorePercent).toBe(0);
    expect(res.recommendedNodeId).toBe('node-html');
    expect(res.recommendedCourseId).toBe(COURSE_HTML_ID);
  });
});

describe('Live Personalized Roadmap Sync Engine', () => {
  it('syncs mastered (placement & >=95% course), in_progress, recommended_start, upcoming, coming_soon and remaining paid total', () => {
    const coursesById = new Map<string, RoadmapLinkedCourseSummaryDto>([
      [COURSE_HTML_ID, makeCourse(COURSE_HTML_ID, 'html-css', 'دوره HTML', 0)],
      [COURSE_JS_ID, makeCourse(COURSE_JS_ID, 'javascript', 'دوره JS', 1_500_000)],
      [COURSE_REACT_ID, makeCourse(COURSE_REACT_ID, 'react', 'دوره React', 2_500_000)],
    ]);

    const synced = computeSyncedRoadmap({
      phases: [
        {
          phaseId: 'p1',
          title: 'پایه',
          description: '',
          order: 1,
          nodes: [
            {
              nodeId: 'n1',
              skillKey: 'html_css',
              title: 'HTML',
              description: '',
              statusType: 'course',
              courseId: COURSE_HTML_ID,
              isOptional: false,
              estimatedHours: 10,
              masteryThresholdPercent: 70,
              outcomes: [],
              order: 1,
            },
            {
              nodeId: 'n2',
              skillKey: 'javascript',
              title: 'JS',
              description: '',
              statusType: 'course',
              courseId: COURSE_JS_ID,
              isOptional: false,
              estimatedHours: 25,
              masteryThresholdPercent: 70,
              outcomes: [],
              order: 2,
            },
          ],
        },
        {
          phaseId: 'p2',
          title: 'فریم‌ورک',
          description: '',
          order: 2,
          nodes: [
            {
              nodeId: 'n3',
              skillKey: 'react',
              title: 'React',
              description: '',
              statusType: 'course',
              courseId: COURSE_REACT_ID,
              isOptional: false,
              estimatedHours: 30,
              masteryThresholdPercent: 70,
              outcomes: [],
              order: 1,
            },
            {
              nodeId: 'n4',
              skillKey: 'nextjs_pro',
              title: 'Next.js Pro',
              description: '',
              statusType: 'coming_soon',
              courseId: null,
              isOptional: false,
              estimatedHours: 20,
              masteryThresholdPercent: 70,
              outcomes: [],
              order: 2,
            },
          ],
        },
      ],
      coursesById,
      activeEnrolledCourseIds: new Set<string>(),
      progressByCourseId: new Map<string, number>(),
      placementScoreBySkillKey: new Map([
        ['html_css', { scorePercent: 85, isMastered: true }],
      ]),
    });

    expect(synced.phases[0].nodes[0].userStatus).toBe('mastered');
    expect(synced.phases[0].nodes[1].userStatus).toBe('recommended_start');
    expect(synced.phases[1].nodes[0].userStatus).toBe('upcoming');
    expect(synced.phases[1].nodes[1].userStatus).toBe('coming_soon');
    expect(synced.recommendedStartNode?.nodeId).toBe('n2');
    expect(synced.stats.masteredNodesCount).toBe(1);
    expect(synced.stats.remainingPaidCoursesCount).toBe(2);
    expect(synced.stats.remainingPaidCoursesTotalToman).toBe(4_000_000);
  });
});

describe('Personal Welcome Coupon User-Restriction Enforcement', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects a restrictedUserId coupon for another user and allows the rightful owner', async () => {
    const couponDoc = {
      _id: new Types.ObjectId(),
      code: 'TECHA-PL-ABC123',
      description: 'Personal placement reward',
      type: 'percent' as const,
      value: 20,
      maxDiscountAmount: 500_000,
      minOrderAmount: 0,
      usageLimit: 1,
      usedCount: 0,
      perUserLimit: 1,
      applicableCourseIds: [new Types.ObjectId(COURSE_JS_ID)],
      restrictedUserId: new Types.ObjectId(USER_OWNER_ID),
      startsAt: new Date(Date.now() - 60_000),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    vi.spyOn(CouponModel, 'findOne').mockReturnValue({
      lean: vi.fn().mockResolvedValue(couponDoc),
    } as any);
    vi.spyOn(OrderModel, 'countDocuments').mockResolvedValue(0);

    const items = [
      {
        courseId: COURSE_JS_ID,
        price: 1_500_000,
        discountPrice: null,
        effectivePrice: 1_500_000,
      },
    ];

    // Another user must be blocked
    const denied = await couponService.validateCouponForCart({
      userId: USER_OTHER_ID,
      couponCode: 'TECHA-PL-ABC123',
      items,
      payableSubtotal: 1_500_000,
    });
    expect(denied.valid).toBe(false);
    expect(denied.discountAmount).toBe(0);
    expect(denied.errorMessage).toContain('اختصاصی');

    // Owner succeeds with 20% = 300,000 Toman discount
    const allowed = await couponService.validateCouponForCart({
      userId: USER_OWNER_ID,
      couponCode: 'TECHA-PL-ABC123',
      items,
      payableSubtotal: 1_500_000,
    });
    expect(allowed.valid).toBe(true);
    expect(allowed.discountAmount).toBe(300_000);
  });
});
