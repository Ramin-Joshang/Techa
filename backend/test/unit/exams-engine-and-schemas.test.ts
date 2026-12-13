import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import {
  AdminCreateExamDtoSchema,
  AdminCreateExamQuestionDtoSchema,
  AdminGrantExtraAttemptDtoSchema,
} from '@techa/shared';
import {
  buildQuestionSnapshot,
  evaluateExamEligibility,
  evaluateReviewVisibility,
  gradeExamAttemptSnapshot,
} from '../../src/modules/exams/exam-engine';
import { ExamQuestionRaw } from '../../src/models/exam-question.model';

describe('Paid Exams Zod Schemas', () => {
  const courseId = new Types.ObjectId().toString();
  const chapterId = new Types.ObjectId().toString();

  it('requires chapterId for chapter exams and allows null for final exams', () => {
    const missingChapter = AdminCreateExamDtoSchema.safeParse({
      courseId,
      examType: 'chapter',
      title: 'آزمون فصل اول',
      durationMinutes: 20,
    });
    expect(missingChapter.success).toBe(false);

    const validChapter = AdminCreateExamDtoSchema.safeParse({
      courseId,
      chapterId,
      examType: 'chapter',
      title: 'آزمون فصل اول',
      durationMinutes: 20,
      negativeMarkingRatio: 0.25,
    });
    expect(validChapter.success).toBe(true);

    const validFinal = AdminCreateExamDtoSchema.safeParse({
      courseId,
      examType: 'final',
      title: 'آزمون جامع پایانی',
      durationMinutes: 60,
      maxAttempts: 0,
      reviewPolicy: 'after_pass_or_exhausted',
    });
    expect(validFinal.success).toBe(true);
  });

  it('rejects invalid question integrity (wrong correctOptionIds, duplicate options, true_false != 2)', () => {
    const badTrueFalse = AdminCreateExamQuestionDtoSchema.safeParse({
      type: 'true_false',
      prompt: 'آیا جاوااسکریپت تک‌رشته‌ای است؟',
      options: [
        { id: 'a', text: 'صحیح' },
        { id: 'b', text: 'غلط' },
        { id: 'c', text: 'نامشخص' },
      ],
      correctOptionIds: ['a'],
    });
    expect(badTrueFalse.success).toBe(false);

    const badSingleMultipleCorrect = AdminCreateExamQuestionDtoSchema.safeParse({
      type: 'single_choice',
      prompt: 'کدام گزینه صحیح است؟',
      options: [
        { id: 'a', text: 'گزینه ۱' },
        { id: 'b', text: 'گزینه ۲' },
      ],
      correctOptionIds: ['a', 'b'],
    });
    expect(badSingleMultipleCorrect.success).toBe(false);

    const invalidCorrectId = AdminCreateExamQuestionDtoSchema.safeParse({
      type: 'multiple_choice',
      prompt: 'کدام موارد صحیح هستند؟',
      options: [
        { id: 'a', text: 'گزینه ۱' },
        { id: 'b', text: 'گزینه ۲' },
      ],
      correctOptionIds: ['a', 'z'],
    });
    expect(invalidCorrectId.success).toBe(false);

    const validMulti = AdminCreateExamQuestionDtoSchema.safeParse({
      type: 'multiple_choice',
      prompt: 'کدام موارد صحیح هستند؟',
      options: [
        { id: 'a', text: 'let' },
        { id: 'b', text: 'const' },
        { id: 'c', text: 'integer' },
      ],
      correctOptionIds: ['a', 'b'],
      points: 2,
    });
    expect(validMulti.success).toBe(true);
  });

  it('requires at least extraAttempts > 0 or resetCooldown on grant-attempt', () => {
    const userId = new Types.ObjectId().toString();
    expect(
      AdminGrantExtraAttemptDtoSchema.safeParse({
        userId,
        extraAttempts: 0,
        resetCooldown: false,
      }).success
    ).toBe(false);

    expect(
      AdminGrantExtraAttemptDtoSchema.safeParse({
        userId,
        extraAttempts: 0,
        resetCooldown: true,
        note: 'حذف زمان انتظار به درخواست دانشجو',
      }).success
    ).toBe(true);
  });
});

describe('Paid Exams Engine — Snapshot, Grading, Eligibility & Review Policy', () => {
  const courseId = new Types.ObjectId();
  const examId = new Types.ObjectId();
  const lessonA = new Types.ObjectId();
  const lessonB = new Types.ObjectId();

  function makeBankQuestion(overrides: Partial<ExamQuestionRaw>): ExamQuestionRaw {
    return {
      _id: new Types.ObjectId(),
      examId,
      courseId,
      lessonId: lessonA,
      order: 1,
      isActive: true,
      type: 'single_choice',
      prompt: 'سوال نمونه',
      codeSnippet: null,
      options: [
        { id: 'a', text: 'الف' },
        { id: 'b', text: 'ب' },
        { id: 'c', text: 'ج' },
      ],
      correctOptionIds: ['a'],
      points: 2,
      explanation: 'توضیح پاسخ',
      difficulty: 'medium',
      createdAt: new Date(),
      updatedAt: new Date(),
      ...overrides,
    };
  }

  it('draws drawCount questions into immutable snapshot with lesson metadata', () => {
    const bank = [
      makeBankQuestion({ order: 1, lessonId: lessonA }),
      makeBankQuestion({ order: 2, lessonId: lessonB }),
      makeBankQuestion({ order: 3, lessonId: lessonA }),
      makeBankQuestion({ order: 4, lessonId: lessonB }),
    ];

    const lessonMetaMap = new Map([
      [lessonA.toString(), { id: lessonA.toString(), title: 'درس هوک‌ها', slug: 'hooks' }],
      [lessonB.toString(), { id: lessonB.toString(), title: 'درس کانتکست', slug: 'context' }],
    ]);

    const snapshot = buildQuestionSnapshot({
      bankQuestions: bank,
      drawCount: 2,
      shuffleQuestions: true,
      shuffleOptions: true,
      lessonMetaMap,
    });

    expect(snapshot).toHaveLength(2);
    expect(snapshot[0].order).toBe(1);
    expect(snapshot[1].order).toBe(2);
    expect(snapshot.every((q) => q.lessonTitle === 'درس هوک‌ها' || q.lessonTitle === 'درس کانتکست')).toBe(
      true
    );
  });

  it('grades single/multi/true_false accurately, applies negative marking only on wrong answers, clamps >= 0, and sorts lessonBreakdown weakest-first', () => {
    const q1 = makeBankQuestion({
      order: 1,
      lessonId: lessonA,
      type: 'single_choice',
      correctOptionIds: ['a'],
      points: 2,
    });
    const q2 = makeBankQuestion({
      order: 2,
      lessonId: lessonB,
      type: 'multiple_choice',
      correctOptionIds: ['a', 'b'],
      points: 4,
    });
    const q3 = makeBankQuestion({
      order: 3,
      lessonId: lessonB,
      type: 'true_false',
      options: [
        { id: 't', text: 'صحیح' },
        { id: 'f', text: 'غلط' },
      ],
      correctOptionIds: ['t'],
      points: 2,
    });

    const lessonMetaMap = new Map([
      [lessonA.toString(), { id: lessonA.toString(), title: 'درس قوی', slug: 'strong-lesson' }],
      [lessonB.toString(), { id: lessonB.toString(), title: 'درس ضعیف', slug: 'weak-lesson' }],
    ]);

    const snapshot = buildQuestionSnapshot({
      bankQuestions: [q1, q2, q3],
      shuffleQuestions: false,
      shuffleOptions: false,
      lessonMetaMap,
    });

    // q1 correct (+2), q2 partial selection => wrong (-4 * 0.25 = -1), q3 unanswered (0 penalty)
    const graded = gradeExamAttemptSnapshot({
      questionSnapshot: snapshot,
      answers: [
        { questionId: q1._id, selectedOptionIds: ['a'], flagged: false, updatedAt: new Date() },
        { questionId: q2._id, selectedOptionIds: ['a'], flagged: true, updatedAt: new Date() },
      ],
      passingScorePercent: 50,
      negativeMarkingRatio: 0.25,
    });

    expect(graded.totalPoints).toBe(8);
    expect(graded.earnedPoints).toBe(1); // 2 - 1 + 0 = 1
    expect(graded.scorePercent).toBe(12.5);
    expect(graded.passed).toBe(false);
    expect(graded.correctCount).toBe(1);
    expect(graded.wrongCount).toBe(1);
    expect(graded.unansweredCount).toBe(1);
    expect(graded.lessonBreakdown[0].lessonTitle).toBe('درس ضعیف');
    expect(graded.lessonBreakdown[0].accuracyPercent).toBe(0);
    expect(graded.lessonBreakdown[1].lessonTitle).toBe('درس قوی');
    expect(graded.lessonBreakdown[1].accuracyPercent).toBe(100);

    // Verify floor clamping at 0 when all wrong with 0.5 penalty
    const allWrong = gradeExamAttemptSnapshot({
      questionSnapshot: snapshot,
      answers: [
        { questionId: q1._id, selectedOptionIds: ['b'], flagged: false, updatedAt: new Date() },
        { questionId: q2._id, selectedOptionIds: ['c'], flagged: false, updatedAt: new Date() },
        { questionId: q3._id, selectedOptionIds: ['f'], flagged: false, updatedAt: new Date() },
      ],
      passingScorePercent: 70,
      negativeMarkingRatio: 0.5,
    });
    expect(allWrong.earnedPoints).toBe(0);
    expect(allWrong.scorePercent).toBe(0);
  });

  it('enforces progress threshold, maxAttempts, cooldown, and admin overrides accurately', () => {
    const now = new Date('2026-12-13T12:00:00.000Z');
    const exam = {
      isPublished: true,
      maxAttempts: 2,
      cooldownHours: 12,
      minCourseProgressPercent: 50,
    };

    // Blocked by course progress
    const progressLocked = evaluateExamEligibility({
      exam,
      activeQuestionsCount: 10,
      currentCourseProgressPercent: 30,
      attempts: [],
      now,
    });
    expect(progressLocked.canStart).toBe(false);
    expect(progressLocked.blockReason).toBe('INSUFFICIENT_COURSE_PROGRESS');

    // Blocked by cooldown after recent failed attempt
    const twoHoursAgo = new Date(now.getTime() - 2 * 3600_000);
    const failedAttempt = {
      _id: new Types.ObjectId(),
      status: 'submitted' as const,
      scorePercent: 40,
      passed: false,
      startedAt: twoHoursAgo,
      submittedAt: twoHoursAgo,
      expiresAt: twoHoursAgo,
    };

    const cooldownBlocked = evaluateExamEligibility({
      exam,
      activeQuestionsCount: 10,
      currentCourseProgressPercent: 80,
      attempts: [failedAttempt],
      now,
    });
    expect(cooldownBlocked.canStart).toBe(false);
    expect(cooldownBlocked.blockReason).toBe('COOLDOWN_ACTIVE');
    expect(cooldownBlocked.cooldownEndsAt).not.toBeNull();

    // Admin override clears cooldown & grants extra attempt even after 2 failed attempts
    const twoFailedAttempts = [failedAttempt, { ...failedAttempt, _id: new Types.ObjectId() }];
    const maxReached = evaluateExamEligibility({
      exam,
      activeQuestionsCount: 10,
      currentCourseProgressPercent: 80,
      attempts: twoFailedAttempts,
      now,
    });
    expect(maxReached.canStart).toBe(false);
    expect(maxReached.blockReason).toBe('MAX_ATTEMPTS_REACHED');

    const overridden = evaluateExamEligibility({
      exam,
      activeQuestionsCount: 10,
      currentCourseProgressPercent: 80,
      attempts: twoFailedAttempts,
      override: {
        extraAttempts: 1,
        bypassCooldownUntil: new Date(now.getTime() + 3600_000),
      },
      now,
    });
    expect(overridden.canStart).toBe(true);
    expect(overridden.effectiveMaxAttempts).toBe(3);
    expect(overridden.remainingAttempts).toBe(1);
  });

  it('enforces exam reviewPolicy for students while always allowing admins', () => {
    expect(
      evaluateReviewVisibility({
        reviewPolicy: 'score_only',
        isAdminViewer: false,
        userHasPassedExam: true,
        attemptsUsed: 3,
        effectiveMaxAttempts: 3,
      }).reviewVisible
    ).toBe(false);

    expect(
      evaluateReviewVisibility({
        reviewPolicy: 'score_only',
        isAdminViewer: true,
        userHasPassedExam: false,
        attemptsUsed: 1,
        effectiveMaxAttempts: 3,
      }).reviewVisible
    ).toBe(true);

    expect(
      evaluateReviewVisibility({
        reviewPolicy: 'after_pass_or_exhausted',
        isAdminViewer: false,
        userHasPassedExam: false,
        attemptsUsed: 1,
        effectiveMaxAttempts: 3,
      }).reviewVisible
    ).toBe(false);

    expect(
      evaluateReviewVisibility({
        reviewPolicy: 'after_pass_or_exhausted',
        isAdminViewer: false,
        userHasPassedExam: false,
        attemptsUsed: 3,
        effectiveMaxAttempts: 3,
      }).reviewVisible
    ).toBe(true);

    expect(
      evaluateReviewVisibility({
        reviewPolicy: 'after_pass_or_exhausted',
        isAdminViewer: false,
        userHasPassedExam: true,
        attemptsUsed: 1,
        effectiveMaxAttempts: 3,
      }).reviewVisible
    ).toBe(true);
  });
});
