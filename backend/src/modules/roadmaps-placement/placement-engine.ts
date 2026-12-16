import crypto from 'node:crypto';
import {
  PlacementAnswerInput,
  PlacementSkillBreakdownItemDto,
  RoadmapLinkedCourseSummaryDto,
  RoadmapNodeLevel,
  RoadmapPhaseSyncedDto,
  RoadmapUserNodeStatus,
} from '@techa/shared';

export const GUEST_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const COURSE_MASTERY_PROGRESS_THRESHOLD = 95;

// =============================================================================
// 1. Cryptographic Guest Token Utilities (SHA-256 + Timing-Safe Comparison)
// =============================================================================

export function generateGuestToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashGuestToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
}

export function verifyGuestTokenHash(rawToken: string | undefined | null, storedHash: string | undefined | null): boolean {
  if (!rawToken || !storedHash) return false;
  const candidateHash = hashGuestToken(rawToken);
  const bufA = Buffer.from(candidateHash, 'utf8');
  const bufB = Buffer.from(storedHash, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// =============================================================================
// 2. Tiered Skill-Bucket Question Ordering (Beginner -> Intermediate -> Advanced)
// =============================================================================

export interface TieredQuestionCandidate {
  _id: { toString(): string } | string;
  skillKey: string;
  level: RoadmapNodeLevel;
  order: number;
  weight: number;
}

function fisherYatesShuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Selects up to `maxQuestions` questions keeping balanced skill coverage,
 * then orders strictly by tier: beginner -> intermediate -> advanced,
 * with Fisher-Yates randomization within each tier.
 */
export function selectAndOrderTieredQuestions<T extends TieredQuestionCandidate>(
  questions: T[],
  maxQuestions: number,
  rng: () => number = Math.random
): T[] {
  if (questions.length === 0 || maxQuestions <= 0) return [];

  const buckets: Record<RoadmapNodeLevel, T[]> = {
    beginner: [],
    intermediate: [],
    advanced: [],
  };

  for (const q of questions) {
    buckets[q.level].push(q);
  }

  const shuffledBeginner = fisherYatesShuffle(buckets.beginner, rng);
  const shuffledIntermediate = fisherYatesShuffle(buckets.intermediate, rng);
  const shuffledAdvanced = fisherYatesShuffle(buckets.advanced, rng);

  const totalAvailable = questions.length;
  if (totalAvailable <= maxQuestions) {
    return [...shuffledBeginner, ...shuffledIntermediate, ...shuffledAdvanced];
  }

  // Proportional draw across tiers while guaranteeing at least 1 from each non-empty tier when possible
  const tierLists: Array<{ level: RoadmapNodeLevel; list: T[]; selected: T[] }> = [
    { level: 'beginner', list: shuffledBeginner, selected: [] },
    { level: 'intermediate', list: shuffledIntermediate, selected: [] },
    { level: 'advanced', list: shuffledAdvanced, selected: [] },
  ];

  // Round-robin pick from non-empty tiers (with slight preference to unique skills first)
  const pickedIds = new Set<string>();
  const pickedSkills = new Set<string>();
  let remaining = maxQuestions;

  // Pass 1: try to cover distinct skillKeys across tiers
  let progress = true;
  while (remaining > 0 && progress) {
    progress = false;
    for (const tier of tierLists) {
      if (remaining <= 0) break;
      const candidate = tier.list.find((item) => {
        const id = item._id.toString();
        return !pickedIds.has(id) && !pickedSkills.has(item.skillKey);
      });
      if (candidate) {
        pickedIds.add(candidate._id.toString());
        pickedSkills.add(candidate.skillKey);
        tier.selected.push(candidate);
        remaining--;
        progress = true;
      }
    }
  }

  // Pass 2: fill remaining slots round-robin across tiers
  progress = true;
  while (remaining > 0 && progress) {
    progress = false;
    for (const tier of tierLists) {
      if (remaining <= 0) break;
      const candidate = tier.list.find((item) => !pickedIds.has(item._id.toString()));
      if (candidate) {
        pickedIds.add(candidate._id.toString());
        tier.selected.push(candidate);
        remaining--;
        progress = true;
      }
    }
  }

  return [...tierLists[0].selected, ...tierLists[1].selected, ...tierLists[2].selected];
}

// =============================================================================
// 3. Deterministic Placement Grading Engine
// =============================================================================

export interface GradingSnapshotQuestion {
  questionId: string;
  skillKey: string;
  level: RoadmapNodeLevel;
  weight: number;
  correctOptionId: string;
}

export interface RoadmapNodeMeta {
  nodeId: string;
  skillKey: string;
  title: string;
  statusType: 'course' | 'coming_soon';
  courseId: string | null;
  isOptional: boolean;
  masteryThresholdPercent: number;
  phaseOrder: number;
  nodeOrder: number;
}

export interface GradedAnswerRecord {
  questionId: string;
  skillKey: string;
  selectedOptionId: string | null;
  isDontKnow: boolean;
  isCorrect: boolean;
  earnedWeight: number;
  maxWeight: number;
}

export interface PlacementGradingOutput {
  gradedAnswers: GradedAnswerRecord[];
  overallScorePercent: number;
  determinedLevel: RoadmapNodeLevel;
  skillBreakdown: PlacementSkillBreakdownItemDto[];
  recommendedNodeId: string | null;
  recommendedCourseId: string | null;
  correctAnswersCount: number;
  dontKnowCount: number;
}

export function roundPercent(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 100) return 100;
  return Math.round(value);
}

export function determinePlacementLevel(
  overallScorePercent: number,
  thresholds: { intermediateMinPercent: number; advancedMinPercent: number }
): RoadmapNodeLevel {
  if (overallScorePercent >= thresholds.advancedMinPercent) return 'advanced';
  if (overallScorePercent >= thresholds.intermediateMinPercent) return 'intermediate';
  return 'beginner';
}

export function selectRecommendedRoadmapNode(
  orderedNodes: RoadmapNodeMeta[],
  masteredSkillKeys: Set<string>
): { recommendedNodeId: string | null; recommendedCourseId: string | null } {
  const sorted = [...orderedNodes].sort(
    (a, b) => a.phaseOrder - b.phaseOrder || a.nodeOrder - b.nodeOrder
  );

  // 1. First mandatory course node that is NOT mastered
  const firstMandatoryUnmastered = sorted.find(
    (node) =>
      node.statusType === 'course' &&
      !node.isOptional &&
      Boolean(node.courseId) &&
      !masteredSkillKeys.has(node.skillKey)
  );
  if (firstMandatoryUnmastered) {
    return {
      recommendedNodeId: firstMandatoryUnmastered.nodeId,
      recommendedCourseId: firstMandatoryUnmastered.courseId,
    };
  }

  // 2. Fallback: any course node that is NOT mastered (including optional)
  const firstAnyUnmastered = sorted.find(
    (node) =>
      node.statusType === 'course' &&
      Boolean(node.courseId) &&
      !masteredSkillKeys.has(node.skillKey)
  );
  if (firstAnyUnmastered) {
    return {
      recommendedNodeId: firstAnyUnmastered.nodeId,
      recommendedCourseId: firstAnyUnmastered.courseId,
    };
  }

  // 3. Fallback if all skills mastered: last available course node (advanced refinement)
  const courseNodes = sorted.filter((node) => node.statusType === 'course' && Boolean(node.courseId));
  if (courseNodes.length > 0) {
    const lastCourse = courseNodes[courseNodes.length - 1];
    return {
      recommendedNodeId: lastCourse.nodeId,
      recommendedCourseId: lastCourse.courseId,
    };
  }

  return { recommendedNodeId: null, recommendedCourseId: null };
}

export function gradePlacementAttempt(params: {
  questionSnapshot: GradingSnapshotQuestion[];
  answers: PlacementAnswerInput[];
  roadmapNodes: RoadmapNodeMeta[];
  levelThresholds: { intermediateMinPercent: number; advancedMinPercent: number };
}): PlacementGradingOutput {
  const answerByQuestionId = new Map<string, PlacementAnswerInput>();
  for (const ans of params.answers) {
    answerByQuestionId.set(ans.questionId, ans);
  }

  const nodeBySkillKey = new Map<string, RoadmapNodeMeta>();
  for (const node of params.roadmapNodes) {
    nodeBySkillKey.set(node.skillKey.toLowerCase(), node);
  }

  let totalEarnedWeight = 0;
  let totalMaxWeight = 0;
  let correctAnswersCount = 0;
  let dontKnowCount = 0;

  const skillStats = new Map<
    string,
    {
      correctCount: number;
      totalCount: number;
      dontKnowCount: number;
      earnedWeight: number;
      maxWeight: number;
    }
  >();

  const gradedAnswers: GradedAnswerRecord[] = [];

  for (const q of params.questionSnapshot) {
    const skillKey = q.skillKey.toLowerCase();
    const submitted = answerByQuestionId.get(q.questionId);
    const isDontKnow = !submitted || Boolean(submitted.isDontKnow) || !submitted.selectedOptionId;
    const selectedOptionId = isDontKnow ? null : submitted!.selectedOptionId ?? null;
    const isCorrect = !isDontKnow && selectedOptionId === q.correctOptionId;
    const weight = Math.max(1, Number(q.weight) || 1);
    const earnedWeight = isCorrect ? weight : 0;

    totalMaxWeight += weight;
    totalEarnedWeight += earnedWeight;
    if (isCorrect) correctAnswersCount++;
    if (isDontKnow) dontKnowCount++;

    gradedAnswers.push({
      questionId: q.questionId,
      skillKey,
      selectedOptionId,
      isDontKnow,
      isCorrect,
      earnedWeight,
      maxWeight: weight,
    });

    const current = skillStats.get(skillKey) || {
      correctCount: 0,
      totalCount: 0,
      dontKnowCount: 0,
      earnedWeight: 0,
      maxWeight: 0,
    };
    current.totalCount += 1;
    current.maxWeight += weight;
    current.earnedWeight += earnedWeight;
    if (isCorrect) current.correctCount += 1;
    if (isDontKnow) current.dontKnowCount += 1;
    skillStats.set(skillKey, current);
  }

  const overallScorePercent =
    totalMaxWeight > 0 ? roundPercent((totalEarnedWeight / totalMaxWeight) * 100) : 0;
  const determinedLevel = determinePlacementLevel(overallScorePercent, params.levelThresholds);

  // Order skill breakdown according to roadmap phase/node order, then any extra skills
  const orderedNodes = [...params.roadmapNodes].sort(
    (a, b) => a.phaseOrder - b.phaseOrder || a.nodeOrder - b.nodeOrder
  );

  const skillBreakdown: PlacementSkillBreakdownItemDto[] = [];
  const emittedSkills = new Set<string>();
  const masteredSkillKeys = new Set<string>();

  for (const node of orderedNodes) {
    const sk = node.skillKey.toLowerCase();
    const stats = skillStats.get(sk);
    if (!stats) continue;

    emittedSkills.add(sk);
    const scorePercent =
      stats.maxWeight > 0 ? roundPercent((stats.earnedWeight / stats.maxWeight) * 100) : 0;
    const threshold = node.masteryThresholdPercent || 70;
    const isMastered = scorePercent >= threshold;
    if (isMastered) masteredSkillKeys.add(sk);

    skillBreakdown.push({
      skillKey: sk,
      nodeId: node.nodeId,
      title: node.title,
      correctCount: stats.correctCount,
      totalCount: stats.totalCount,
      dontKnowCount: stats.dontKnowCount,
      scorePercent,
      masteryThresholdPercent: threshold,
      isMastered,
    });
  }

  for (const [sk, stats] of skillStats.entries()) {
    if (emittedSkills.has(sk)) continue;
    const scorePercent =
      stats.maxWeight > 0 ? roundPercent((stats.earnedWeight / stats.maxWeight) * 100) : 0;
    const isMastered = scorePercent >= 70;
    if (isMastered) masteredSkillKeys.add(sk);

    skillBreakdown.push({
      skillKey: sk,
      nodeId: nodeBySkillKey.get(sk)?.nodeId ?? null,
      title: nodeBySkillKey.get(sk)?.title ?? sk,
      correctCount: stats.correctCount,
      totalCount: stats.totalCount,
      dontKnowCount: stats.dontKnowCount,
      scorePercent,
      masteryThresholdPercent: 70,
      isMastered,
    });
  }

  const { recommendedNodeId, recommendedCourseId } = selectRecommendedRoadmapNode(
    orderedNodes,
    masteredSkillKeys
  );

  return {
    gradedAnswers,
    overallScorePercent,
    determinedLevel,
    skillBreakdown,
    recommendedNodeId,
    recommendedCourseId,
    correctAnswersCount,
    dontKnowCount,
  };
}

export function buildZeroExperienceFastTrackResult(
  roadmapNodes: RoadmapNodeMeta[]
): PlacementGradingOutput {
  const orderedNodes = [...roadmapNodes].sort(
    (a, b) => a.phaseOrder - b.phaseOrder || a.nodeOrder - b.nodeOrder
  );

  const skillBreakdown: PlacementSkillBreakdownItemDto[] = orderedNodes.map((node) => ({
    skillKey: node.skillKey.toLowerCase(),
    nodeId: node.nodeId,
    title: node.title,
    correctCount: 0,
    totalCount: 0,
    dontKnowCount: 0,
    scorePercent: 0,
    masteryThresholdPercent: node.masteryThresholdPercent || 70,
    isMastered: false,
  }));

  const { recommendedNodeId, recommendedCourseId } = selectRecommendedRoadmapNode(
    orderedNodes,
    new Set<string>()
  );

  return {
    gradedAnswers: [],
    overallScorePercent: 0,
    determinedLevel: 'beginner',
    skillBreakdown,
    recommendedNodeId,
    recommendedCourseId,
    correctAnswersCount: 0,
    dontKnowCount: 0,
  };
}

// =============================================================================
// 4. Live Personalized Roadmap Sync Engine
// =============================================================================

export interface SyncRoadmapInputPhase {
  phaseId: string;
  title: string;
  description: string;
  order: number;
  nodes: Array<{
    nodeId: string;
    skillKey: string;
    title: string;
    description: string;
    statusType: 'course' | 'coming_soon';
    courseId: string | null;
    isOptional: boolean;
    estimatedHours: number;
    masteryThresholdPercent: number;
    outcomes: string[];
    order: number;
  }>;
}

export interface SyncRoadmapOutput {
  phases: RoadmapPhaseSyncedDto[];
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
  recommendedStartNode: {
    nodeId: string;
    skillKey: string;
    title: string;
    courseSlug: string | null;
    courseTitle: string | null;
    isEnrolled: boolean;
  } | null;
}

export function computeSyncedRoadmap(params: {
  phases: SyncRoadmapInputPhase[];
  coursesById: Map<string, RoadmapLinkedCourseSummaryDto>;
  activeEnrolledCourseIds: Set<string>;
  progressByCourseId: Map<string, number>;
  placementScoreBySkillKey: Map<string, { scorePercent: number; isMastered: boolean }>;
}): SyncRoadmapOutput {
  const sortedPhases = [...params.phases].sort((a, b) => a.order - b.order);

  // First pass: evaluate raw node states without assigning `recommended_start` yet
  type InterimNode = {
    phaseIndex: number;
    node: SyncRoadmapInputPhase['nodes'][number];
    course: RoadmapLinkedCourseSummaryDto | null;
    isEnrolled: boolean;
    courseProgressPercent: number;
    placementScorePercent: number | null;
    baseStatus: RoadmapUserNodeStatus;
  };

  const interimNodesByPhase: InterimNode[][] = [];

  for (let pIdx = 0; pIdx < sortedPhases.length; pIdx++) {
    const phase = sortedPhases[pIdx];
    const sortedNodes = [...phase.nodes].sort((a, b) => a.order - b.order);
    const list: InterimNode[] = [];

    for (const node of sortedNodes) {
      const course = node.courseId ? params.coursesById.get(node.courseId) ?? null : null;
      const isEnrolled = Boolean(node.courseId && params.activeEnrolledCourseIds.has(node.courseId));
      const courseProgressPercent = node.courseId
        ? roundPercent(params.progressByCourseId.get(node.courseId) ?? 0)
        : 0;
      const placementEntry = params.placementScoreBySkillKey.get(node.skillKey.toLowerCase());
      const placementScorePercent = placementEntry ? placementEntry.scorePercent : null;

      let baseStatus: RoadmapUserNodeStatus = 'upcoming';

      if (node.statusType === 'coming_soon' || !course) {
        baseStatus = 'coming_soon';
      } else {
        const masteredByCourse = courseProgressPercent >= COURSE_MASTERY_PROGRESS_THRESHOLD;
        const masteredByPlacement = Boolean(
          placementEntry &&
            (placementEntry.isMastered ||
              placementEntry.scorePercent >= (node.masteryThresholdPercent || 70))
        );

        if (masteredByCourse || masteredByPlacement) {
          baseStatus = 'mastered';
        } else if (isEnrolled || courseProgressPercent > 0) {
          baseStatus = 'in_progress';
        } else {
          baseStatus = 'upcoming';
        }
      }

      list.push({
        phaseIndex: pIdx,
        node,
        course,
        isEnrolled,
        courseProgressPercent,
        placementScorePercent,
        baseStatus,
      });
    }

    interimNodesByPhase.push(list);
  }

  // Pick single `recommended_start` node:
  // First non-mastered, non-coming_soon mandatory node (or any course node if all mandatory mastered/in-progress).
  // If user already has an `in_progress` node, keep it `in_progress` and point recommendedStartNode to it;
  // otherwise upgrade the first `upcoming` course node to `recommended_start`.
  const flatInterim = interimNodesByPhase.flat();
  const firstInProgress = flatInterim.find(
    (item) => item.baseStatus === 'in_progress' && !item.node.isOptional
  ) || flatInterim.find((item) => item.baseStatus === 'in_progress');

  const firstUpcomingMandatory = flatInterim.find(
    (item) => item.baseStatus === 'upcoming' && !item.node.isOptional
  );
  const firstUpcomingAny = flatInterim.find((item) => item.baseStatus === 'upcoming');

  let recommendedItem: InterimNode | null = null;
  if (firstUpcomingMandatory && !firstInProgress) {
    firstUpcomingMandatory.baseStatus = 'recommended_start';
    recommendedItem = firstUpcomingMandatory;
  } else if (firstInProgress) {
    recommendedItem = firstInProgress;
  } else if (firstUpcomingAny) {
    firstUpcomingAny.baseStatus = 'recommended_start';
    recommendedItem = firstUpcomingAny;
  }

  let totalNodesCount = 0;
  let totalCoursesCount = 0;
  let masteredNodesCount = 0;
  let inProgressNodesCount = 0;
  let remainingEstimatedHours = 0;
  let remainingPaidCoursesCount = 0;
  let remainingPaidCoursesTotalToman = 0;
  const countedUnownedPaidCourseIds = new Set<string>();

  const syncedPhases: RoadmapPhaseSyncedDto[] = sortedPhases.map((phase, pIdx) => {
    const phaseNodes = interimNodesByPhase[pIdx].map((item) => {
      totalNodesCount += 1;
      if (item.node.statusType === 'course' && item.course) {
        totalCoursesCount += 1;
      }
      if (item.baseStatus === 'mastered') {
        masteredNodesCount += 1;
      } else {
        if (item.baseStatus === 'in_progress') {
          inProgressNodesCount += 1;
        }
        if (item.baseStatus !== 'coming_soon') {
          const hours =
            item.node.estimatedHours > 0
              ? item.node.estimatedHours
              : item.course
                ? Math.max(1, Math.round(item.course.estimatedReadingTimeMinutes / 60))
                : 0;
          const remainingFraction =
            item.courseProgressPercent > 0 ? Math.max(0, 1 - item.courseProgressPercent / 100) : 1;
          remainingEstimatedHours += Math.round(hours * remainingFraction * 10) / 10;

          if (
            item.course &&
            !item.course.isFree &&
            item.course.effectivePrice > 0 &&
            !item.isEnrolled &&
            !countedUnownedPaidCourseIds.has(item.course.id)
          ) {
            countedUnownedPaidCourseIds.add(item.course.id);
            remainingPaidCoursesCount += 1;
            remainingPaidCoursesTotalToman += item.course.effectivePrice;
          }
        }
      }

      return {
        nodeId: item.node.nodeId,
        skillKey: item.node.skillKey,
        title: item.node.title,
        description: item.node.description,
        statusType: item.node.statusType,
        courseId: item.node.courseId,
        isOptional: item.node.isOptional,
        estimatedHours: item.node.estimatedHours,
        masteryThresholdPercent: item.node.masteryThresholdPercent,
        outcomes: item.node.outcomes,
        order: item.node.order,
        userStatus: item.baseStatus,
        isEnrolled: item.isEnrolled,
        courseProgressPercent: item.courseProgressPercent,
        placementScorePercent: item.placementScorePercent,
        course: item.course,
      };
    });

    return {
      phaseId: phase.phaseId,
      title: phase.title,
      description: phase.description,
      order: phase.order,
      nodes: phaseNodes,
    };
  });

  const activeTrackableCount = flatInterim.filter((i) => i.baseStatus !== 'coming_soon').length;
  const overallProgressPercent =
    activeTrackableCount > 0
      ? roundPercent((masteredNodesCount / activeTrackableCount) * 100)
      : 0;

  return {
    phases: syncedPhases,
    stats: {
      totalNodesCount,
      totalCoursesCount,
      masteredNodesCount,
      inProgressNodesCount,
      overallProgressPercent,
      remainingEstimatedHours: Math.round(remainingEstimatedHours),
      remainingPaidCoursesCount,
      remainingPaidCoursesTotalToman,
    },
    recommendedStartNode: recommendedItem
      ? {
          nodeId: recommendedItem.node.nodeId,
          skillKey: recommendedItem.node.skillKey,
          title: recommendedItem.node.title,
          courseSlug: recommendedItem.course?.slug ?? null,
          courseTitle: recommendedItem.course?.title ?? null,
          isEnrolled: recommendedItem.isEnrolled,
        }
      : null,
  };
}
