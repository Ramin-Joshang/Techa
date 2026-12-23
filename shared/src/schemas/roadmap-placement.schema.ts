import { z } from 'zod';
import { ObjectIdSchema, SlugSchema } from './primitives.schema';
import { SafeTomanAmountSchema } from './commerce.schema';

// =============================================================================
// 1. Constants & Enums
// =============================================================================

export const ROADMAP_NODE_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export type RoadmapNodeLevel = (typeof ROADMAP_NODE_LEVELS)[number];
export const RoadmapNodeLevelSchema = z.enum(ROADMAP_NODE_LEVELS);

export const ROADMAP_NODE_STATUS_TYPES = ['course', 'coming_soon'] as const;
export type RoadmapNodeStatusType = (typeof ROADMAP_NODE_STATUS_TYPES)[number];
export const RoadmapNodeStatusTypeSchema = z.enum(ROADMAP_NODE_STATUS_TYPES);

export const ROADMAP_USER_NODE_STATUSES = [
  'mastered',
  'recommended_start',
  'in_progress',
  'upcoming',
  'coming_soon',
] as const;
export type RoadmapUserNodeStatus = (typeof ROADMAP_USER_NODE_STATUSES)[number];
export const RoadmapUserNodeStatusSchema = z.enum(ROADMAP_USER_NODE_STATUSES);

export const PLACEMENT_ATTEMPT_STATUSES = [
  'in_progress',
  'completed_guest_locked',
  'completed',
] as const;
export type PlacementAttemptStatus = (typeof PLACEMENT_ATTEMPT_STATUSES)[number];
export const PlacementAttemptStatusSchema = z.enum(PLACEMENT_ATTEMPT_STATUSES);

export const PLACEMENT_CODE_LANGUAGES = [
  'javascript',
  'typescript',
  'html',
  'css',
  'jsx',
  'tsx',
  'json',
  'bash',
  'sql',
  'python',
  'plaintext',
] as const;
export type PlacementCodeLanguage = (typeof PLACEMENT_CODE_LANGUAGES)[number];

// =============================================================================
// 2. Param Schemas
// =============================================================================

export const RoadmapIdParamSchema = z.object({ id: ObjectIdSchema });
export const RoadmapSlugParamSchema = z.object({ slug: SlugSchema });
export const PlacementTestIdParamSchema = z.object({ testId: ObjectIdSchema });
export const PlacementSlugParamSchema = z.object({ slug: SlugSchema });
export const PlacementQuestionIdParamSchema = z.object({ questionId: ObjectIdSchema });
export const PlacementAttemptIdParamSchema = z.object({ attemptId: ObjectIdSchema });

export const SkillKeySchema = z
  .string()
  .trim()
  .min(2, 'کلید مهارت باید حداقل ۲ کاراکتر باشد')
  .max(64, 'کلید مهارت نباید بیش از ۶۴ کاراکتر باشد')
  .transform((v) => v.toLowerCase())
  .refine(
    (v) => /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(v),
    'کلید مهارت باید فقط شامل حروف کوچک انگلیسی، عدد، خط تیره یا زیرخط باشد'
  );

// =============================================================================
// 3. Roadmap Input & Admin Schemas
// =============================================================================

export const RoadmapNodeInputSchema = z
  .object({
    nodeId: z
      .string()
      .trim()
      .min(2, 'شناسه گره باید حداقل ۲ کاراکتر باشد')
      .max(64, 'شناسه گره نباید بیش از ۶۴ کاراکتر باشد')
      .regex(
        /^[a-zA-Z0-9_-]+$/,
        'شناسه گره فقط می‌تواند شامل حروف انگلیسی، عدد، خط تیره و زیرخط باشد'
      ),
    skillKey: SkillKeySchema,
    title: z.string().trim().min(2, 'عنوان مهارت الزامی است').max(140),
    description: z.string().trim().max(1500).optional().default(''),
    statusType: RoadmapNodeStatusTypeSchema.default('course'),
    courseId: ObjectIdSchema.nullable().optional().default(null),
    isOptional: z.boolean().optional().default(false),
    estimatedHours: z.number().min(0).max(500).optional().default(0),
    masteryThresholdPercent: z.number().int().min(30).max(100).optional().default(70),
    outcomes: z.array(z.string().trim().min(1).max(200)).max(12).optional().default([]),
    order: z.number().int().min(0).max(1000).optional().default(0),
  })
  .superRefine((node, ctx) => {
    if (node.statusType === 'course' && !node.courseId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['courseId'],
        message: 'برای گره‌های متصل به دوره، انتخاب دوره الزامی است',
      });
    }
  });

export const RoadmapPhaseInputSchema = z.object({
  phaseId: z
    .string()
    .trim()
    .min(2, 'شناسه فاز باید حداقل ۲ کاراکتر باشد')
    .max(64)
    .regex(/^[a-zA-Z0-9_-]+$/, 'شناسه فاز معتبر نیست'),
  title: z.string().trim().min(2, 'عنوان فاز الزامی است').max(140),
  description: z.string().trim().max(1000).optional().default(''),
  order: z.number().int().min(0).max(500).optional().default(0),
  nodes: z.array(RoadmapNodeInputSchema).max(30).default([]),
});

const RoadmapBaseFieldsSchema = z.object({
  slug: SlugSchema,
  title: z.string().trim().min(3, 'عنوان نقشه راه الزامی است').max(160),
  subtitle: z.string().trim().max(260).optional().default(''),
  description: z.string().trim().max(4000).optional().default(''),
  icon: z.string().trim().min(1).max(80).optional().default('map'),
  accentColor: z
    .string()
    .trim()
    .regex(/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/, 'کد رنگ باید فرمت Hex معتبر باشد')
    .optional()
    .default('#22d3ee'),
  level: z.enum(['beginner', 'intermediate', 'advanced', 'all']).optional().default('all'),
  estimatedTotalHours: z.number().min(0).max(2000).optional().default(0),
  targetOutcome: z.string().trim().max(300).optional().default(''),
  placementTestId: ObjectIdSchema.nullable().optional().default(null),
  isPublished: z.boolean().optional().default(false),
  order: z.number().int().min(0).max(1000).optional().default(0),
  phases: z.array(RoadmapPhaseInputSchema).max(20).optional().default([]),
});

function validateRoadmapUniqueness(
  phases: z.infer<typeof RoadmapPhaseInputSchema>[] | undefined,
  ctx: z.RefinementCtx
): void {
  if (!phases) return;
  const phaseIds = new Set<string>();
  const nodeIds = new Set<string>();
  const skillKeys = new Set<string>();

  phases.forEach((phase, pIdx) => {
    if (phaseIds.has(phase.phaseId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['phases', pIdx, 'phaseId'],
        message: `شناسه فاز «${phase.phaseId}» تکراری است`,
      });
    }
    phaseIds.add(phase.phaseId);

    phase.nodes.forEach((node, nIdx) => {
      if (nodeIds.has(node.nodeId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['phases', pIdx, 'nodes', nIdx, 'nodeId'],
          message: `شناسه گره «${node.nodeId}» تکراری است`,
        });
      }
      nodeIds.add(node.nodeId);

      if (skillKeys.has(node.skillKey)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['phases', pIdx, 'nodes', nIdx, 'skillKey'],
          message: `کلید مهارت «${node.skillKey}» در این نقشه راه تکراری است`,
        });
      }
      skillKeys.add(node.skillKey);
    });
  });
}

export const AdminCreateRoadmapDtoSchema = RoadmapBaseFieldsSchema.superRefine((data, ctx) => {
  validateRoadmapUniqueness(data.phases, ctx);
});

export const AdminUpdateRoadmapDtoSchema = RoadmapBaseFieldsSchema.partial().superRefine(
  (data, ctx) => {
    validateRoadmapUniqueness(data.phases, ctx);
  }
);

export const AdminRoadmapListQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  q: z.string().trim().max(120).optional(),
  isPublished: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) =>
      v === true || v === 'true' ? true : v === false || v === 'false' ? false : undefined
    )
    .optional(),
});

// =============================================================================
// 4. Placement Test & Question Admin Schemas
// =============================================================================

export const PlacementLevelThresholdsSchema = z
  .object({
    intermediateMinPercent: z.number().int().min(10).max(95).default(45),
    advancedMinPercent: z.number().int().min(20).max(100).default(78),
  })
  .superRefine((val, ctx) => {
    if (val.advancedMinPercent <= val.intermediateMinPercent) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['advancedMinPercent'],
        message: 'حد نصاب سطح پیشرفته باید بیشتر از سطح متوسط باشد',
      });
    }
  });

export const PlacementRewardCouponConfigSchema = z.object({
  enabled: z.boolean().default(false),
  discountPercent: z.number().int().min(1).max(100).default(15),
  maxDiscountAmount: SafeTomanAmountSchema.nullable().optional().default(null),
  validHours: z.number().int().min(1).max(720).default(48),
  codePrefix: z
    .string()
    .trim()
    .min(2)
    .max(12)
    .transform((v) => v.toUpperCase())
    .refine((v) => /^[A-Z0-9_-]+$/.test(v), 'پیشوند کد تخفیف معتبر نیست')
    .default('TECHA-PL'),
});

const PlacementTestBaseFieldsSchema = z.object({
  slug: SlugSchema,
  title: z.string().trim().min(3, 'عنوان آزمون تعیین سطح الزامی است').max(160),
  description: z.string().trim().max(3000).optional().default(''),
  roadmapId: ObjectIdSchema,
  estimatedMinutes: z.number().int().min(1).max(120).optional().default(10),
  allowZeroExperienceFastTrack: z.boolean().optional().default(true),
  retakeCooldownHours: z.number().int().min(0).max(720).optional().default(24),
  maxQuestionsPerAttempt: z.number().int().min(1).max(60).optional().default(18),
  levelThresholds: PlacementLevelThresholdsSchema.optional().default({
    intermediateMinPercent: 45,
    advancedMinPercent: 78,
  }),
  rewardCouponConfig: PlacementRewardCouponConfigSchema.optional().default({
    enabled: false,
    discountPercent: 15,
    maxDiscountAmount: null,
    validHours: 48,
    codePrefix: 'TECHA-PL',
  }),
  isPublished: z.boolean().optional().default(false),
});

export const AdminCreatePlacementTestDtoSchema = PlacementTestBaseFieldsSchema;
export const AdminUpdatePlacementTestDtoSchema = PlacementTestBaseFieldsSchema.partial();

export const AdminPlacementTestListQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  q: z.string().trim().max(120).optional(),
  roadmapId: ObjectIdSchema.optional(),
  isPublished: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) =>
      v === true || v === 'true' ? true : v === false || v === 'false' ? false : undefined
    )
    .optional(),
});

export const PlacementOptionSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1, 'شناسه گزینه الزامی است')
    .max(32)
    .regex(/^[a-zA-Z0-9_-]+$/, 'شناسه گزینه معتبر نیست'),
  text: z.string().trim().min(1, 'متن گزینه الزامی است').max(600),
});

export const PlacementCodeSnippetSchema = z
  .object({
    language: z.enum(PLACEMENT_CODE_LANGUAGES).default('javascript'),
    code: z.string().min(1).max(4000),
  })
  .nullable()
  .optional()
  .default(null);

const PlacementQuestionFieldsSchema = z.object({
  skillKey: SkillKeySchema,
  level: RoadmapNodeLevelSchema.default('beginner'),
  order: z.number().int().min(0).max(1000).optional().default(0),
  isActive: z.boolean().optional().default(true),
  weight: z.number().min(1).max(10).optional().default(1),
  prompt: z.string().trim().min(5, 'صورت سوال باید حداقل ۵ کاراکتر باشد').max(2000),
  codeSnippet: PlacementCodeSnippetSchema,
  options: z
    .array(PlacementOptionSchema)
    .min(2, 'هر سوال باید حداقل ۲ گزینه داشته باشد')
    .max(6, 'هر سوال حداکثر ۶ گزینه می‌تواند داشته باشد'),
  correctOptionId: z.string().trim().min(1, 'گزینه صحیح الزامی است').max(32),
  explanation: z.string().trim().max(2000).optional().default(''),
});

export const AdminCreatePlacementQuestionDtoSchema = PlacementQuestionFieldsSchema.superRefine(
  (q, ctx) => {
    const optionIds = new Set<string>();
    q.options.forEach((opt, idx) => {
      if (optionIds.has(opt.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['options', idx, 'id'],
          message: `شناسه گزینه «${opt.id}» تکراری است`,
        });
      }
      optionIds.add(opt.id);
    });
    if (!optionIds.has(q.correctOptionId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['correctOptionId'],
        message: 'شناسه گزینه صحیح باید با یکی از گزینه‌ها مطابقت داشته باشد',
      });
    }
  }
);

export const AdminUpdatePlacementQuestionDtoSchema =
  PlacementQuestionFieldsSchema.partial().superRefine((q, ctx) => {
    if (q.options) {
      const optionIds = new Set<string>();
      q.options.forEach((opt, idx) => {
        if (optionIds.has(opt.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['options', idx, 'id'],
            message: `شناسه گزینه «${opt.id}» تکراری است`,
          });
        }
        optionIds.add(opt.id);
      });
      if (q.correctOptionId && !optionIds.has(q.correctOptionId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['correctOptionId'],
          message: 'شناسه گزینه صحیح باید با یکی از گزینه‌ها مطابقت داشته باشد',
        });
      }
    }
  });

export const AdminBulkImportPlacementQuestionsDtoSchema = z.object({
  questions: z
    .array(z.unknown())
    .min(1, 'لیست سوالات نمی‌تواند خالی باشد')
    .max(150, 'حداکثر ۱۵۰ سوال در هر بار ایمپورت مجاز است'),
});

// =============================================================================
// 5. Public & Student Placement Attempt Request Schemas
// =============================================================================

export const StartPlacementAttemptDtoSchema = z
  .object({
    isZeroExperienceFastTrack: z.boolean().optional().default(false),
  })
  .optional()
  .default({ isZeroExperienceFastTrack: false });

export const PlacementAnswerInputSchema = z
  .object({
    questionId: ObjectIdSchema,
    selectedOptionId: z.string().trim().min(1).max(32).nullable().optional().default(null),
    isDontKnow: z.boolean().optional().default(false),
  })
  .superRefine((ans, ctx) => {
    if (!ans.isDontKnow && !ans.selectedOptionId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['selectedOptionId'],
        message: 'باید یک گزینه انتخاب کنید یا گزینه «نمی‌دانم» را بزنید',
      });
    }
  });

export const SubmitPlacementAttemptDtoSchema = z.object({
  answers: z.array(PlacementAnswerInputSchema).max(100),
  guestToken: z.string().trim().min(16).max(128).optional(),
});

export const ClaimPlacementAttemptDtoSchema = z.object({
  guestToken: z.string().trim().min(16, 'توکن مهمان نامعتبر است').max(128),
});

// =============================================================================
// 6. Response DTO Interfaces
// =============================================================================

export interface RoadmapLinkedCourseSummaryDto {
  id: string;
  slug: string;
  title: string;
  summary: string;
  level: string;
  coverStorageKey: string | null;
  price: number;
  discountPrice: number | null;
  isFree: boolean;
  effectivePrice: number;
  discountPercent: number;
  totalChapters: number;
  totalLessons: number;
  estimatedReadingTimeMinutes: number;
  exercisesCount: number;
  examsCount: number;
}

export interface RoadmapNodeSyncedDto {
  nodeId: string;
  skillKey: string;
  title: string;
  description: string;
  statusType: RoadmapNodeStatusType;
  courseId: string | null;
  isOptional: boolean;
  estimatedHours: number;
  masteryThresholdPercent: number;
  outcomes: string[];
  order: number;
  userStatus: RoadmapUserNodeStatus;
  isEnrolled: boolean;
  courseProgressPercent: number;
  placementScorePercent: number | null;
  course: RoadmapLinkedCourseSummaryDto | null;
}

export interface RoadmapPhaseSyncedDto {
  phaseId: string;
  title: string;
  description: string;
  order: number;
  nodes: RoadmapNodeSyncedDto[];
}

export interface RoadmapNodePreviewDto {
  nodeId: string;
  skillKey: string;
  title: string;
  statusType: RoadmapNodeStatusType;
  courseId: string | null;
  courseSlug: string | null;
  courseTitle: string | null;
  courseLevel: string | null;
  isOptional: boolean;
  estimatedHours: number;
  order: number;
  userStatus: RoadmapUserNodeStatus;
  isEnrolled: boolean;
  courseProgressPercent: number;
  placementScorePercent: number | null;
}

export interface RoadmapPhasePreviewDto {
  phaseId: string;
  title: string;
  description: string;
  order: number;
  nodes: RoadmapNodePreviewDto[];
}

export interface PublicRoadmapListItemDto {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  icon: string;
  accentColor: string;
  level: 'beginner' | 'intermediate' | 'advanced' | 'all';
  estimatedTotalHours: number;
  targetOutcome: string;
  phasesCount: number;
  nodesCount: number;
  coursesCount: number;
  phasesPreview: RoadmapPhasePreviewDto[];
  placementTest: {
    id: string;
    slug: string;
    title: string;
    estimatedMinutes: number;
  } | null;
  userSummary: {
    masteredNodesCount: number;
    inProgressNodesCount: number;
    overallProgressPercent: number;
    hasPlacementResult: boolean;
    determinedLevel: RoadmapNodeLevel | null;
    recommendedNodeTitle: string | null;
  } | null;
}

export interface PublicRoadmapDetailDto {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  icon: string;
  accentColor: string;
  level: 'beginner' | 'intermediate' | 'advanced' | 'all';
  estimatedTotalHours: number;
  targetOutcome: string;
  phases: RoadmapPhaseSyncedDto[];
  placementTest: {
    id: string;
    slug: string;
    title: string;
    estimatedMinutes: number;
    allowZeroExperienceFastTrack: boolean;
  } | null;
  stats: {
    totalNodesCount: number;
    totalCoursesCount: number;
    masteredNodesCount: number;
    inProgressNodesCount: number;
    overallProgressPercent: number;
    remainingEstimatedHours: number;
    remainingPaidCoursesCount: number;
    remainingPaidCoursesTotalToman: number;
  };
  latestPlacementSummary: {
    attemptId: string;
    overallScorePercent: number;
    determinedLevel: RoadmapNodeLevel;
    recommendedNodeId: string | null;
    completedAt: string;
  } | null;
  recommendedStartNode: {
    nodeId: string;
    skillKey: string;
    title: string;
    courseSlug: string | null;
    courseTitle: string | null;
    isEnrolled: boolean;
  } | null;
}

export interface PublicPlacementTestListItemDto {
  id: string;
  slug: string;
  title: string;
  description: string;
  estimatedMinutes: number;
  questionsCount: number;
  allowZeroExperienceFastTrack: boolean;
  hasWelcomeReward: boolean;
  welcomeDiscountPercent: number | null;
  roadmap: {
    id: string;
    slug: string;
    title: string;
    accentColor: string;
  };
  userLatestAttempt: {
    attemptId: string;
    overallScorePercent: number;
    determinedLevel: RoadmapNodeLevel;
    completedAt: string;
  } | null;
}

export interface PublicPlacementTestDetailDto extends PublicPlacementTestListItemDto {
  retakeCooldownHours: number;
  canRetakeNow: boolean;
  nextRetakeAvailableAt: string | null;
  skillTopics: Array<{
    skillKey: string;
    title: string;
    questionsCount: number;
  }>;
  userPastAttempts: Array<{
    attemptId: string;
    overallScorePercent: number;
    determinedLevel: RoadmapNodeLevel;
    isZeroExperienceFastTrack: boolean;
    completedAt: string;
  }>;
}

export interface SanitizedPlacementQuestionDto {
  questionId: string;
  skillKey: string;
  skillTitle: string;
  level: RoadmapNodeLevel;
  weight: number;
  prompt: string;
  codeSnippet: {
    language: PlacementCodeLanguage;
    code: string;
  } | null;
  options: Array<{
    id: string;
    text: string;
  }>;
}

export interface PlacementSkillBreakdownItemDto {
  skillKey: string;
  nodeId: string | null;
  title: string;
  correctCount: number;
  totalCount: number;
  dontKnowCount: number;
  scorePercent: number;
  masteryThresholdPercent: number;
  isMastered: boolean;
}

export interface PlacementRewardCouponDto {
  code: string;
  discountPercent: number;
  maxDiscountAmount: number | null;
  expiresAt: string;
  courseId: string | null;
  courseSlug: string | null;
  courseTitle: string | null;
  isRoadmapWide?: boolean;
  isUsed?: boolean;
  isExpired?: boolean;
  applicableCourseIds?: string[];
  placementTestTitle?: string | null;
}

export interface StartPlacementAttemptResponseDto {
  attemptId: string;
  status: PlacementAttemptStatus;
  isZeroExperienceFastTrack: boolean;
  guestToken: string | null;
  questions: SanitizedPlacementQuestionDto[];
  totalQuestions: number;
  /** Populated immediately if isZeroExperienceFastTrack is true */
  lockedResult?: PlacementGuestLockedResultDto | null;
  fullResult?: PlacementAttemptResultDto | null;
}

export interface PlacementGuestLockedResultDto {
  attemptId: string;
  status: 'completed_guest_locked';
  isGuestLocked: true;
  placementTest: {
    id: string;
    slug: string;
    title: string;
  };
  roadmap: {
    id: string;
    slug: string;
    title: string;
  };
  determinedLevel: RoadmapNodeLevel;
  overallScorePercent: number;
  skillsAnalyzedCount: number;
  masteredSkillsCount: number;
  hasPotentialWelcomeCoupon: boolean;
  welcomeDiscountPercent: number | null;
  guestExpiresAt: string | null;
  completedAt: string;
}

export interface PlacementAttemptResultDto {
  attemptId: string;
  status: 'completed';
  isGuestLocked: false;
  isZeroExperienceFastTrack: boolean;
  placementTest: {
    id: string;
    slug: string;
    title: string;
  };
  roadmap: {
    id: string;
    slug: string;
    title: string;
    accentColor: string;
  };
  overallScorePercent: number;
  determinedLevel: RoadmapNodeLevel;
  totalQuestions: number;
  correctAnswersCount: number;
  dontKnowCount: number;
  skillBreakdown: PlacementSkillBreakdownItemDto[];
  recommendedNodeId: string | null;
  recommendedCourse: RoadmapLinkedCourseSummaryDto | null;
  recommendedCourseAlreadyEnrolled: boolean;
  rewardCoupon: PlacementRewardCouponDto | null;
  syncedRoadmap: PublicRoadmapDetailDto;
  completedAt: string;
}

export interface AccountRoadmapOverviewDto {
  activeRoadmaps: PublicRoadmapListItemDto[];
  primaryRoadmap: PublicRoadmapDetailDto | null;
  activeRewardCoupons: PlacementRewardCouponDto[];
  placementHistory: Array<{
    attemptId: string;
    placementTestId: string;
    placementTestSlug: string;
    placementTestTitle: string;
    roadmapId: string;
    roadmapSlug: string;
    roadmapTitle: string;
    overallScorePercent: number;
    determinedLevel: RoadmapNodeLevel;
    isZeroExperienceFastTrack: boolean;
    rewardCouponCode: string | null;
    rewardCouponExpiresAt: string | null;
    rewardCoupon: PlacementRewardCouponDto | null;
    completedAt: string;
  }>;
  skillMasterySummary: Array<{
    skillKey: string;
    title: string;
    scorePercent: number;
    isMastered: boolean;
    roadmapTitle: string;
  }>;
}

export interface AdminRoadmapDto {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  icon: string;
  accentColor: string;
  level: 'beginner' | 'intermediate' | 'advanced' | 'all';
  estimatedTotalHours: number;
  targetOutcome: string;
  placementTestId: string | null;
  isPublished: boolean;
  order: number;
  phases: Array<{
    phaseId: string;
    title: string;
    description: string;
    order: number;
    nodes: Array<{
      nodeId: string;
      skillKey: string;
      title: string;
      description: string;
      statusType: RoadmapNodeStatusType;
      courseId: string | null;
      courseTitle: string | null;
      courseSlug: string | null;
      isOptional: boolean;
      estimatedHours: number;
      masteryThresholdPercent: number;
      outcomes: string[];
      order: number;
    }>;
  }>;
  phasesCount: number;
  nodesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPlacementTestDto {
  id: string;
  slug: string;
  title: string;
  description: string;
  roadmapId: string;
  roadmapTitle: string | null;
  roadmapSlug: string | null;
  estimatedMinutes: number;
  allowZeroExperienceFastTrack: boolean;
  retakeCooldownHours: number;
  maxQuestionsPerAttempt: number;
  levelThresholds: {
    intermediateMinPercent: number;
    advancedMinPercent: number;
  };
  rewardCouponConfig: {
    enabled: boolean;
    discountPercent: number;
    maxDiscountAmount: number | null;
    validHours: number;
    codePrefix: string;
  };
  isPublished: boolean;
  questionsCount: number;
  activeQuestionsCount: number;
  attemptsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPlacementQuestionDto {
  id: string;
  placementTestId: string;
  skillKey: string;
  level: RoadmapNodeLevel;
  order: number;
  isActive: boolean;
  weight: number;
  prompt: string;
  codeSnippet: {
    language: PlacementCodeLanguage;
    code: string;
  } | null;
  options: Array<{ id: string; text: string }>;
  correctOptionId: string;
  explanation: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPlacementAnalyticsDto {
  placementTestId: string;
  placementTestTitle: string;
  roadmapTitle: string;
  kpis: {
    totalStarted: number;
    totalCompleted: number;
    guestLockedCount: number;
    guestClaimedCount: number;
    fastTrackCount: number;
    completionRatePercent: number;
    averageScorePercent: number;
    couponsIssuedCount: number;
    couponsRedeemedCount: number;
    conversionToPurchasePercent: number;
  };
  levelDistribution: {
    beginner: number;
    intermediate: number;
    advanced: number;
  };
  weakestSkills: Array<{
    skillKey: string;
    title: string;
    attemptsCount: number;
    averageScorePercent: number;
    dontKnowRatePercent: number;
    masteryRatePercent: number;
  }>;
  recentAttempts: Array<{
    attemptId: string;
    studentName: string | null;
    maskedPhone: string | null;
    status: PlacementAttemptStatus;
    overallScorePercent: number;
    determinedLevel: RoadmapNodeLevel;
    isZeroExperienceFastTrack: boolean;
    rewardCouponCode: string | null;
    completedAt: string | null;
    createdAt: string;
  }>;
}

// =============================================================================
// 7. Inferred Input Types
// =============================================================================

export type RoadmapNodeInput = z.infer<typeof RoadmapNodeInputSchema>;
export type RoadmapPhaseInput = z.infer<typeof RoadmapPhaseInputSchema>;
export type AdminCreateRoadmapDto = z.infer<typeof AdminCreateRoadmapDtoSchema>;
export type AdminUpdateRoadmapDto = z.infer<typeof AdminUpdateRoadmapDtoSchema>;
export type AdminRoadmapListQuery = z.infer<typeof AdminRoadmapListQuerySchema>;

export type AdminCreatePlacementTestDto = z.infer<typeof AdminCreatePlacementTestDtoSchema>;
export type AdminUpdatePlacementTestDto = z.infer<typeof AdminUpdatePlacementTestDtoSchema>;
export type AdminPlacementTestListQuery = z.infer<typeof AdminPlacementTestListQuerySchema>;

export type AdminCreatePlacementQuestionDto = z.infer<typeof AdminCreatePlacementQuestionDtoSchema>;
export type AdminUpdatePlacementQuestionDto = z.infer<typeof AdminUpdatePlacementQuestionDtoSchema>;
export type AdminBulkImportPlacementQuestionsDto = z.infer<
  typeof AdminBulkImportPlacementQuestionsDtoSchema
>;

export type StartPlacementAttemptDto = z.infer<typeof StartPlacementAttemptDtoSchema>;
export type PlacementAnswerInput = z.infer<typeof PlacementAnswerInputSchema>;
export type SubmitPlacementAttemptDto = z.infer<typeof SubmitPlacementAttemptDtoSchema>;
export type ClaimPlacementAttemptDto = z.infer<typeof ClaimPlacementAttemptDtoSchema>;
