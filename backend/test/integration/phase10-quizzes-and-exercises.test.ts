import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Types } from 'mongoose';
import {
  ContentBlock,
  ContentBlockSchema,
  QuizCheckRequestSchema,
  SaveExerciseDraftRequestSchema,
  SubmitExerciseRequestSchema,
  AdminCreateExerciseDtoSchema,
  AdminSubmitExerciseReviewDtoSchema,
  EXERCISE_DIFFICULTIES,
} from '@techa/shared';
import {
  normalizeContentBlocks,
  stripQuizAnswersFromBlocks,
} from '../../src/core/utils/dto-normalizer';
import { LessonModel } from '../../src/models/lesson.model';
import { CourseModel } from '../../src/models/course.model';
import { QuizAttemptModel } from '../../src/models/quiz-attempt.model';
import { ExerciseModel } from '../../src/models/exercise.model';
import { ExerciseSubmissionModel } from '../../src/models/exercise-submission.model';
import { enrollmentService } from '../../src/modules/learning/enrollment.service';
import { quizService } from '../../src/modules/exercises/quiz.service';
import { studentExercisesService } from '../../src/modules/exercises/student-exercises.service';

function makeLeanChain<T>(value: T) {
  return {
    select: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(value),
  } as any;
}

describe('Phase 10 — Secure Quiz Block & Hybrid 4-Level Exercises Backend', () => {
  const userId = new Types.ObjectId().toString();
  const courseId = new Types.ObjectId();
  const lessonId = new Types.ObjectId();
  const exerciseId = new Types.ObjectId();

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('1. Zero Answer Leak & Quiz Block Validation', () => {
    it('strips correctOptionIndex, correctOptionIds, and explanation from public quiz blocks while keeping valid ContentBlockSchema', () => {
      const adminBlocks: ContentBlock[] = normalizeContentBlocks([
        {
          id: 'blk_quiz12345678',
          version: 1,
          type: 'quiz',
          data: {
            question: 'کدام تگ HTML برای تیتر اصلی صفحه استفاده می‌شود؟',
            options: ['<h1>', '<p>', '<div>', '<span>'],
            multipleChoice: false,
            correctOptionIndex: 0,
            explanation: 'تگ h1 بالاترین سطح عنوان معنایی در HTML است.',
          },
        },
      ]);

      // Admin payload keeps answer key
      const adminQuiz = adminBlocks[0];
      expect(adminQuiz.type).toBe('quiz');
      if (adminQuiz.type === 'quiz') {
        expect(adminQuiz.data.correctOptionIndex).toBe(0);
        expect(adminQuiz.data.explanation).toContain('h1');
      }

      // Public payload strictly strips all answer fields
      const publicBlocks = stripQuizAnswersFromBlocks(adminBlocks);
      const serialized = JSON.stringify(publicBlocks);
      expect(serialized).not.toContain('correctOptionIndex');
      expect(serialized).not.toContain('correctOptionIds');
      expect(serialized).not.toContain('explanation');

      // Stripped block still satisfies shared ContentBlockSchema
      const parsed = ContentBlockSchema.safeParse(publicBlocks[0]);
      expect(parsed.success).toBe(true);
    });

    it('blocks unpurchased users from submitting quizzes on paid courses (403 COURSE_NOT_PURCHASED)', async () => {
      vi.spyOn(LessonModel, 'findOne').mockReturnValue(
        makeLeanChain({
          _id: lessonId,
          courseId,
          contentBlocks: [
            {
              id: 'blk_quizpaid0001',
              version: 1,
              type: 'quiz',
              data: {
                question: 'سوال دوره پولی',
                options: ['الف', 'ب'],
                multipleChoice: false,
                correctOptionIndex: 1,
                explanation: 'توضیح پاسخ',
              },
            },
          ],
        })
      );
      vi.spyOn(CourseModel, 'findOne').mockReturnValue(
        makeLeanChain({
          _id: courseId,
          price: 990000,
          discountPrice: null,
          isFree: false,
        })
      );
      vi.spyOn(enrollmentService, 'hasActiveCoursePurchase').mockResolvedValue(false);

      await expect(
        quizService.checkQuizAnswer(userId, {
          lessonId: lessonId.toString(),
          blockId: 'blk_quizpaid0001',
          selectedOptionIndex: 1,
        })
      ).rejects.toMatchObject({
        statusCode: 403,
        code: 'COURSE_NOT_PURCHASED',
      });
    });

    it('grades free-course quiz server-side for any authenticated user and returns explanation', async () => {
      vi.spyOn(LessonModel, 'findOne').mockReturnValue(
        makeLeanChain({
          _id: lessonId,
          courseId,
          contentBlocks: [
            {
              id: 'blk_quizfree0001',
              version: 1,
              type: 'quiz',
              data: {
                question: 'سوال دوره رایگان',
                options: ['گزینه ۱', 'گزینه ۲'],
                multipleChoice: false,
                correctOptionIndex: 1,
                explanation: 'گزینه ۲ پاسخ دقیق است.',
              },
            },
          ],
        })
      );
      vi.spyOn(CourseModel, 'findOne').mockReturnValue(
        makeLeanChain({
          _id: courseId,
          price: 0,
          discountPrice: null,
          isFree: true,
        })
      );
      const upsertSpy = vi.spyOn(QuizAttemptModel, 'findOneAndUpdate').mockReturnValue(
        makeLeanChain({
          attemptsCount: 2,
          answeredAt: new Date('2026-12-09T10:00:00.000Z'),
        })
      );

      const result = await quizService.checkQuizAnswer(userId, {
        lessonId: lessonId.toString(),
        blockId: 'blk_quizfree0001',
        selectedOptionIndex: 1,
      });

      expect(upsertSpy).toHaveBeenCalledTimes(1);
      expect(result.isCorrect).toBe(true);
      expect(result.correctOptionIndex).toBe(1);
      expect(result.explanation).toBe('گزینه ۲ پاسخ دقیق است.');
      expect(result.attemptsCount).toBe(2);
    });
  });

  describe('2. Four-Level Exercises Validation & Security Rules', () => {
    it('supports all 4 required difficulty levels and blocks javascript: URLs in drafts and submissions', () => {
      expect(EXERCISE_DIFFICULTIES).toEqual(['easy', 'medium', 'hard', 'challenge']);

      for (const difficulty of EXERCISE_DIFFICULTIES) {
        const valid = AdminCreateExerciseDtoSchema.safeParse({
          title: `تمرین سطح ${difficulty}`,
          summary: 'خلاصه تمرین',
          description: 'شرح کامل الزامات تمرین عملی برای دانشجو',
          difficulty,
          reviewMode: 'mentor_review',
          submissionType: 'both',
        });
        expect(valid.success).toBe(true);
      }

      expect(
        SaveExerciseDraftRequestSchema.safeParse({
          draftLink: 'javascript:alert(1)',
        }).success
      ).toBe(false);

      expect(
        SubmitExerciseRequestSchema.safeParse({
          externalLink: 'https://github.com/techa-ir/demo',
          checkedRubricItems: ['تست موبایل'],
        }).success
      ).toBe(true);

      expect(
        QuizCheckRequestSchema.safeParse({
          lessonId: lessonId.toString(),
          blockId: 'blk_quiz12345678',
          selectedOptionIndex: 0,
        }).success
      ).toBe(true);

      expect(
        AdminSubmitExerciseReviewDtoSchema.safeParse({
          verdict: 'approved',
          score: 95,
          rating: 5,
          feedback: 'کد بسیار تمیز و استاندارد بود.',
          quickTags: ['کد تمیز'],
        }).success
      ).toBe(true);
    });

    it('returns locked safe teaser metadata without starterCode or solutionCode for guests', async () => {
      vi.spyOn(LessonModel, 'findOne').mockReturnValue(
        makeLeanChain({ _id: lessonId, courseId })
      );
      vi.spyOn(CourseModel, 'findOne').mockReturnValue(
        makeLeanChain({ _id: courseId, slug: 'html' })
      );
      vi.spyOn(ExerciseModel, 'find').mockReturnValue(
        makeLeanChain([
          {
            _id: exerciseId,
            courseId,
            lessonId,
            order: 1,
            title: 'ساخت کارت محصول ریسپانسیو',
            summary: 'یک کارت محصول با Flexbox پیاده‌سازی کنید.',
            difficulty: 'challenge',
            reviewMode: 'mentor_review',
            submissionType: 'sandbox',
            isFreePreview: false,
            hints: [{ order: 1, title: 'نکته ۱', content: 'محتوای مخفی' }],
            checklist: ['در موبایل تست کردم'],
          },
        ])
      );

      const res = await studentExercisesService.getLessonExercises(lessonId.toString(), undefined);
      expect(res.isAuthenticated).toBe(false);
      expect(res.isPurchased).toBe(false);
      expect(res.exercises).toHaveLength(1);
      expect(res.exercises[0].locked).toBe(true);
      expect(res.exercises[0].difficulty).toBe('challenge');
      expect(JSON.stringify(res)).not.toContain('محتوای مخفی');
      expect(JSON.stringify(res)).not.toContain('solutionCode');
      expect(JSON.stringify(res)).not.toContain('starterCode');
    });

    it('enforces sequential hint unlocking and locks mentor_review solution until first submission', async () => {
      const mentorExercise = {
        _id: exerciseId,
        courseId,
        lessonId,
        order: 1,
        isPublished: true,
        title: 'تمرین بازبینی استاد',
        summary: 'خلاصه',
        description: 'شرح کامل تمرین',
        difficulty: 'hard' as const,
        reviewMode: 'mentor_review' as const,
        submissionType: 'sandbox' as const,
        isFreePreview: false,
        starterCode: { html: '<div></div>', css: '', js: '' },
        hints: [
          { order: 1, title: 'راهنمای ۱', content: 'متن ۱' },
          { order: 2, title: 'راهنمای ۲', content: 'متن ۲' },
        ],
        checklist: ['خطای کنسول ندارد'],
        solutionCode: { html: '<main>Solution</main>', css: '', js: '' },
        solutionExplanation: 'توضیح راه‌حل استاندارد',
      };

      vi.spyOn(ExerciseModel, 'findOne').mockReturnValue(makeLeanChain(mentorExercise));
      vi.spyOn(LessonModel, 'findOne').mockReturnValue(
        makeLeanChain({ _id: lessonId, courseId, slug: 'lesson-1', title: 'درس ۱' })
      );
      vi.spyOn(CourseModel, 'findOne').mockReturnValue(
        makeLeanChain({ _id: courseId, slug: 'course-1', title: 'دوره ۱' })
      );
      vi.spyOn(enrollmentService, 'hasActiveCoursePurchase').mockResolvedValue(true);
      vi.spyOn(ExerciseSubmissionModel, 'findOne').mockReturnValue(makeLeanChain(null));

      // Cannot skip hint 0 and jump straight to hint 1
      await expect(
        studentExercisesService.unlockHint(userId, exerciseId.toString(), 1)
      ).rejects.toMatchObject({ statusCode: 400 });

      // Solution is locked before first submission on mentor_review exercise
      await expect(
        studentExercisesService.getSolution(userId, exerciseId.toString())
      ).rejects.toMatchObject({ statusCode: 403, code: 'SOLUTION_LOCKED' });

      // Submitting without required checklist item is rejected
      await expect(
        studentExercisesService.submitForMentorReview(userId, exerciseId.toString(), {
          code: { html: '<main>My code</main>', css: '', js: '' },
          checkedRubricItems: [],
        })
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });
});
