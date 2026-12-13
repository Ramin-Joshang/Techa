import crypto from 'crypto';
import {
  ExamBlockReason,
  ExamNegativeMarkingRatio,
  ExamQuestionOption,
  ExamQuestionType,
  ExamReviewPolicy,
} from '@techa/shared';
import { ExamRaw } from '../../models/exam.model';
import { ExamQuestionRaw } from '../../models/exam-question.model';
import {
  ExamAttemptAnswerRaw,
  ExamAttemptRaw,
  ExamLessonBreakdownRaw,
  ExamSnapshotQuestionRaw,
} from '../../models/exam-attempt.model';
import { ExamAttemptOverrideRaw } from '../../models/exam-attempt-override.model';

export const EXAM_ANSWER_GRACE_MS = 10_000;

/**
 * Cryptographically unbiased Fisher-Yates shuffle.
 */
export function shuffleArrayCrypto<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export interface LessonMetaLookup {
  id: string;
  title: string;
  slug: string;
}

/**
 * Builds an immutable attempt question snapshot from active bank questions.
 * - Randomly draws `drawCount` questions if configured and smaller than bank size.
 * - Shuffles question order when `shuffleQuestions` is true.
 * - Shuffles each question's options when `shuffleOptions` is true.
 */
export function buildQuestionSnapshot(params: {
  bankQuestions: ExamQuestionRaw[];
  drawCount?: number | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  lessonMetaMap: Map<string, LessonMetaLookup>;
}): ExamSnapshotQuestionRaw[] {
  const { bankQuestions, drawCount, shuffleQuestions, shuffleOptions, lessonMetaMap } = params;

  const sortedBank = [...bankQuestions].sort((a, b) => {
    if ((a.order ?? 0) !== (b.order ?? 0)) return (a.order ?? 0) - (b.order ?? 0);
    return a._id.toString().localeCompare(b._id.toString());
  });

  let pool: ExamQuestionRaw[];
  if (shuffleQuestions) {
    pool = shuffleArrayCrypto(sortedBank);
  } else {
    pool = sortedBank;
  }

  const targetCount =
    typeof drawCount === 'number' && drawCount > 0 && drawCount < pool.length
      ? drawCount
      : pool.length;

  const selected = pool.slice(0, targetCount);

  return selected.map((q, index): ExamSnapshotQuestionRaw => {
    const baseOptions: ExamQuestionOption[] = Array.isArray(q.options)
      ? q.options.map((opt) => ({ id: opt.id, text: opt.text }))
      : [];
    const finalOptions = shuffleOptions ? shuffleArrayCrypto(baseOptions) : baseOptions;
    const lessonIdStr = q.lessonId ? q.lessonId.toString() : null;
    const lessonMeta = lessonIdStr ? lessonMetaMap.get(lessonIdStr) || null : null;

    return {
      questionId: q._id,
      lessonId: q.lessonId ?? null,
      lessonTitle: lessonMeta?.title ?? null,
      lessonSlug: lessonMeta?.slug ?? null,
      order: index + 1,
      type: q.type,
      prompt: q.prompt,
      codeSnippet: q.codeSnippet
        ? { language: q.codeSnippet.language, code: q.codeSnippet.code }
        : null,
      options: finalOptions,
      correctOptionIds: Array.isArray(q.correctOptionIds) ? [...q.correctOptionIds] : [],
      points: typeof q.points === 'number' && q.points > 0 ? q.points : 1,
      explanation: q.explanation ?? null,
    };
  });
}

export interface EvaluatedQuestionResult {
  questionId: string;
  selectedOptionIds: string[];
  correctOptionIds: string[];
  isCorrect: boolean;
  isUnanswered: boolean;
  earnedPoints: number;
  maxPoints: number;
  flagged: boolean;
}

export function evaluateQuestionAnswer(params: {
  type: ExamQuestionType;
  validOptionIds: Set<string>;
  correctOptionIds: string[];
  selectedOptionIds: string[];
  points: number;
  negativeMarkingRatio: ExamNegativeMarkingRatio;
  flagged: boolean;
  questionId: string;
}): EvaluatedQuestionResult {
  const {
    type,
    validOptionIds,
    correctOptionIds,
    selectedOptionIds,
    points,
    negativeMarkingRatio,
    flagged,
    questionId,
  } = params;

  const dedupedSelected = Array.from(
    new Set(selectedOptionIds.filter((id) => typeof id === 'string' && validOptionIds.has(id)))
  );
  const dedupedCorrect = Array.from(new Set(correctOptionIds.filter((id) => typeof id === 'string')));
  const maxPoints = typeof points === 'number' && points > 0 ? points : 1;

  if (dedupedSelected.length === 0) {
    return {
      questionId,
      selectedOptionIds: [],
      correctOptionIds: dedupedCorrect,
      isCorrect: false,
      isUnanswered: true,
      earnedPoints: 0,
      maxPoints,
      flagged,
    };
  }

  let isCorrect = false;
  if (type === 'single_choice' || type === 'true_false') {
    isCorrect =
      dedupedSelected.length === 1 &&
      dedupedCorrect.length === 1 &&
      dedupedSelected[0] === dedupedCorrect[0];
  } else {
    // multiple_choice: exact set equality
    const correctSet = new Set(dedupedCorrect);
    isCorrect =
      dedupedSelected.length === correctSet.size &&
      dedupedSelected.every((id) => correctSet.has(id));
  }

  const ratio = Number.isFinite(negativeMarkingRatio) ? negativeMarkingRatio : 0;
  const earnedPoints = isCorrect
    ? maxPoints
    : ratio > 0
      ? -roundTwoDecimals(maxPoints * ratio)
      : 0;

  return {
    questionId,
    selectedOptionIds: dedupedSelected,
    correctOptionIds: dedupedCorrect,
    isCorrect,
    isUnanswered: false,
    earnedPoints,
    maxPoints,
    flagged,
  };
}

export function roundTwoDecimals(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export interface GradeAttemptResult {
  earnedPoints: number;
  totalPoints: number;
  scorePercent: number;
  passed: boolean;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  lessonBreakdown: ExamLessonBreakdownRaw[];
  evaluatedQuestions: EvaluatedQuestionResult[];
}

export function gradeExamAttemptSnapshot(params: {
  questionSnapshot: ExamSnapshotQuestionRaw[];
  answers: ExamAttemptAnswerRaw[];
  passingScorePercent: number;
  negativeMarkingRatio: ExamNegativeMarkingRatio;
}): GradeAttemptResult {
  const { questionSnapshot, answers, passingScorePercent, negativeMarkingRatio } = params;

  const answerMap = new Map<string, ExamAttemptAnswerRaw>();
  for (const ans of answers || []) {
    if (ans?.questionId) {
      answerMap.set(ans.questionId.toString(), ans);
    }
  }

  let rawEarnedPoints = 0;
  let totalPoints = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;

  const lessonBuckets = new Map<
    string,
    {
      lessonId: ExamSnapshotQuestionRaw['lessonId'];
      lessonTitle: string;
      lessonSlug: string | null;
      totalQuestions: number;
      correctQuestions: number;
    }
  >();

  const evaluatedQuestions: EvaluatedQuestionResult[] = [];

  for (const q of questionSnapshot) {
    const qId = q.questionId.toString();
    const ans = answerMap.get(qId);
    const validOptionIds = new Set((q.options || []).map((o) => o.id));

    const evaluated = evaluateQuestionAnswer({
      questionId: qId,
      type: q.type,
      validOptionIds,
      correctOptionIds: q.correctOptionIds || [],
      selectedOptionIds: ans?.selectedOptionIds || [],
      points: q.points,
      negativeMarkingRatio,
      flagged: Boolean(ans?.flagged),
    });

    evaluatedQuestions.push(evaluated);
    totalPoints += evaluated.maxPoints;
    rawEarnedPoints += evaluated.earnedPoints;

    if (evaluated.isUnanswered) {
      unansweredCount += 1;
    } else if (evaluated.isCorrect) {
      correctCount += 1;
    } else {
      wrongCount += 1;
    }

    const bucketKey = q.lessonId ? q.lessonId.toString() : '__general__';
    const existing = lessonBuckets.get(bucketKey);
    if (existing) {
      existing.totalQuestions += 1;
      if (evaluated.isCorrect) existing.correctQuestions += 1;
    } else {
      lessonBuckets.set(bucketKey, {
        lessonId: q.lessonId ?? null,
        lessonTitle: q.lessonTitle?.trim() || 'مفاهیم عمومی آزمون',
        lessonSlug: q.lessonSlug ?? null,
        totalQuestions: 1,
        correctQuestions: evaluated.isCorrect ? 1 : 0,
      });
    }
  }

  const clampedEarnedPoints = roundTwoDecimals(Math.max(0, rawEarnedPoints));
  const roundedTotalPoints = roundTwoDecimals(totalPoints);
  const scorePercent =
    roundedTotalPoints > 0
      ? roundTwoDecimals(Math.max(0, Math.min(100, (clampedEarnedPoints / roundedTotalPoints) * 100)))
      : 0;
  const passed = scorePercent >= passingScorePercent;

  const lessonBreakdown: ExamLessonBreakdownRaw[] = Array.from(lessonBuckets.values())
    .map((bucket) => ({
      lessonId: bucket.lessonId ?? null,
      lessonTitle: bucket.lessonTitle,
      lessonSlug: bucket.lessonSlug ?? null,
      totalQuestions: bucket.totalQuestions,
      correctQuestions: bucket.correctQuestions,
      accuracyPercent:
        bucket.totalQuestions > 0
          ? Math.round((bucket.correctQuestions / bucket.totalQuestions) * 100)
          : 0,
    }))
    .sort((a, b) => {
      if (a.accuracyPercent !== b.accuracyPercent) return a.accuracyPercent - b.accuracyPercent;
      return b.totalQuestions - a.totalQuestions;
    });

  return {
    earnedPoints: clampedEarnedPoints,
    totalPoints: roundedTotalPoints,
    scorePercent,
    passed,
    correctCount,
    wrongCount,
    unansweredCount,
    lessonBreakdown,
    evaluatedQuestions,
  };
}

export interface ExamEligibilityEvaluation {
  canStart: boolean;
  blockReason: ExamBlockReason | null;
  blockMessage: string | null;
  attemptsUsed: number;
  effectiveMaxAttempts: number;
  extraAttemptsGranted: number;
  remainingAttempts: number | null;
  cooldownEndsAt: Date | null;
  bestScorePercent: number | null;
  passed: boolean;
  inProgressAttemptId: string | null;
}

export function evaluateExamEligibility(params: {
  exam: Pick<
    ExamRaw,
    'isPublished' | 'maxAttempts' | 'cooldownHours' | 'minCourseProgressPercent'
  >;
  activeQuestionsCount: number;
  currentCourseProgressPercent: number;
  attempts: Array<
    Pick<
      ExamAttemptRaw,
      '_id' | 'status' | 'scorePercent' | 'passed' | 'submittedAt' | 'expiresAt' | 'startedAt'
    >
  >;
  override?: Pick<ExamAttemptOverrideRaw, 'extraAttempts' | 'bypassCooldownUntil'> | null;
  now?: Date;
}): ExamEligibilityEvaluation {
  const {
    exam,
    activeQuestionsCount,
    currentCourseProgressPercent,
    attempts,
    override,
    now = new Date(),
  } = params;

  const extraAttemptsGranted = Math.max(0, Math.floor(override?.extraAttempts ?? 0));
  const effectiveMaxAttempts =
    exam.maxAttempts === 0 ? 0 : exam.maxAttempts + extraAttemptsGranted;

  const inProgressAttempt = attempts.find(
    (a) => a.status === 'in_progress' && new Date(a.expiresAt).getTime() > now.getTime()
  );

  const finalizedAttempts = attempts.filter(
    (a) => a.status === 'submitted' || a.status === 'timed_out'
  );

  const attemptsUsed = finalizedAttempts.length;
  const remainingAttempts =
    effectiveMaxAttempts === 0 ? null : Math.max(0, effectiveMaxAttempts - attemptsUsed);

  let bestScorePercent: number | null = null;
  let passed = false;
  let latestFinalized: (typeof finalizedAttempts)[number] | null = null;

  for (const att of finalizedAttempts) {
    if (bestScorePercent === null || att.scorePercent > bestScorePercent) {
      bestScorePercent = att.scorePercent;
    }
    if (att.passed) {
      passed = true;
    }
    const attTime = new Date(att.submittedAt || att.startedAt).getTime();
    const latestTime = latestFinalized
      ? new Date(latestFinalized.submittedAt || latestFinalized.startedAt).getTime()
      : -1;
    if (attTime >= latestTime) {
      latestFinalized = att;
    }
  }

  // Compute cooldown after latest failed attempt (unless bypassed by admin override)
  let cooldownEndsAt: Date | null = null;
  if (
    exam.cooldownHours > 0 &&
    latestFinalized &&
    !latestFinalized.passed &&
    latestFinalized.submittedAt
  ) {
    const submittedMs = new Date(latestFinalized.submittedAt).getTime();
    const rawCooldownEndMs = submittedMs + exam.cooldownHours * 3600_000;
    const bypassUntilMs = override?.bypassCooldownUntil
      ? new Date(override.bypassCooldownUntil).getTime()
      : 0;
    const isBypassed = bypassUntilMs >= now.getTime() || bypassUntilMs >= submittedMs;
    if (!isBypassed && rawCooldownEndMs > now.getTime()) {
      cooldownEndsAt = new Date(rawCooldownEndMs);
    }
  }

  // If there is an active in-progress attempt, the student can resume it immediately
  if (inProgressAttempt) {
    return {
      canStart: true,
      blockReason: null,
      blockMessage: null,
      attemptsUsed,
      effectiveMaxAttempts,
      extraAttemptsGranted,
      remainingAttempts,
      cooldownEndsAt: null,
      bestScorePercent,
      passed,
      inProgressAttemptId: inProgressAttempt._id.toString(),
    };
  }

  if (!exam.isPublished) {
    return {
      canStart: false,
      blockReason: 'NOT_PUBLISHED',
      blockMessage: 'این آزمون در حال حاضر منتشر نشده است.',
      attemptsUsed,
      effectiveMaxAttempts,
      extraAttemptsGranted,
      remainingAttempts,
      cooldownEndsAt,
      bestScorePercent,
      passed,
      inProgressAttemptId: null,
    };
  }

  if (activeQuestionsCount <= 0) {
    return {
      canStart: false,
      blockReason: 'NO_ACTIVE_QUESTIONS',
      blockMessage: 'هنوز سوالی برای این آزمون ثبت نشده است.',
      attemptsUsed,
      effectiveMaxAttempts,
      extraAttemptsGranted,
      remainingAttempts,
      cooldownEndsAt,
      bestScorePercent,
      passed,
      inProgressAttemptId: null,
    };
  }

  if (currentCourseProgressPercent < exam.minCourseProgressPercent) {
    return {
      canStart: false,
      blockReason: 'INSUFFICIENT_COURSE_PROGRESS',
      blockMessage: `برای شرکت در این آزمون باید حداقل ${exam.minCourseProgressPercent}٪ از دروس دوره را تکمیل کرده باشید (پیشرفت فعلی شما: ${currentCourseProgressPercent}٪).`,
      attemptsUsed,
      effectiveMaxAttempts,
      extraAttemptsGranted,
      remainingAttempts,
      cooldownEndsAt,
      bestScorePercent,
      passed,
      inProgressAttemptId: null,
    };
  }

  if (effectiveMaxAttempts > 0 && attemptsUsed >= effectiveMaxAttempts) {
    return {
      canStart: false,
      blockReason: 'MAX_ATTEMPTS_REACHED',
      blockMessage: `سقف مجاز شرکت در این آزمون (${effectiveMaxAttempts} بار) به پایان رسیده است.`,
      attemptsUsed,
      effectiveMaxAttempts,
      extraAttemptsGranted,
      remainingAttempts: 0,
      cooldownEndsAt,
      bestScorePercent,
      passed,
      inProgressAttemptId: null,
    };
  }

  if (cooldownEndsAt) {
    return {
      canStart: false,
      blockReason: 'COOLDOWN_ACTIVE',
      blockMessage: 'بازه انتظار برای شرکت مجدد در این آزمون هنوز به پایان نرسیده است.',
      attemptsUsed,
      effectiveMaxAttempts,
      extraAttemptsGranted,
      remainingAttempts,
      cooldownEndsAt,
      bestScorePercent,
      passed,
      inProgressAttemptId: null,
    };
  }

  return {
    canStart: true,
    blockReason: null,
    blockMessage: null,
    attemptsUsed,
    effectiveMaxAttempts,
    extraAttemptsGranted,
    remainingAttempts,
    cooldownEndsAt: null,
    bestScorePercent,
    passed,
    inProgressAttemptId: null,
  };
}

export function evaluateReviewVisibility(params: {
  reviewPolicy: ExamReviewPolicy;
  isAdminViewer: boolean;
  userHasPassedExam: boolean;
  attemptsUsed: number;
  effectiveMaxAttempts: number;
}): { reviewVisible: boolean; reviewLockedReason: string | null } {
  const {
    reviewPolicy,
    isAdminViewer,
    userHasPassedExam,
    attemptsUsed,
    effectiveMaxAttempts,
  } = params;

  if (isAdminViewer || reviewPolicy === 'always') {
    return { reviewVisible: true, reviewLockedReason: null };
  }

  if (reviewPolicy === 'score_only') {
    return {
      reviewVisible: false,
      reviewLockedReason:
        'طبق سیاست این آزمون، تنها نمره نهایی و تحلیل درس‌ها نمایش داده می‌شود و مرور جزئیات پاسخ‌ها غیرفعال است.',
    };
  }

  // after_pass_or_exhausted
  const isExhausted = effectiveMaxAttempts > 0 && attemptsUsed >= effectiveMaxAttempts;
  if (userHasPassedExam || isExhausted) {
    return { reviewVisible: true, reviewLockedReason: null };
  }

  return {
    reviewVisible: false,
    reviewLockedReason:
      'مرور پاسخ‌های صحیح و توضیحات تشریحی پس از قبولی در آزمون یا اتمام تمام فرصت‌های مجاز فعال می‌شود.',
  };
}
