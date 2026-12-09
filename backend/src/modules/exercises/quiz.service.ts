import { Types } from 'mongoose';
import {
  QuizBlock,
  QuizCheckRequest,
  QuizCheckResultDto,
  QuizAttemptItemDto,
  computeCoursePricing,
} from '@techa/shared';
import { LessonModel, LessonRaw } from '../../models/lesson.model';
import { CourseModel, CourseRaw } from '../../models/course.model';
import { QuizAttemptModel, QuizAttemptRaw } from '../../models/quiz-attempt.model';
import { BadRequestError, NotFoundError } from '../../core/errors/app-error';
import { enrollmentService, CourseNotPurchasedError } from '../learning/enrollment.service';

function resolveQuizCorrectIndices(quizBlock: QuizBlock): {
  multipleChoice: boolean;
  correctOptionIndex: number | null;
  correctOptionIndices: number[];
} {
  const optLen = quizBlock.data.options.length;
  const multipleChoice = Boolean(quizBlock.data.multipleChoice);

  if (multipleChoice) {
    const rawIds = Array.isArray(quizBlock.data.correctOptionIds)
      ? quizBlock.data.correctOptionIds
      : typeof quizBlock.data.correctOptionIndex === 'number'
        ? [quizBlock.data.correctOptionIndex]
        : [];
    const normalized = Array.from(
      new Set(rawIds.filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < optLen))
    ).sort((a, b) => a - b);

    return {
      multipleChoice: true,
      correctOptionIndex: normalized.length > 0 ? normalized[0] : null,
      correctOptionIndices: normalized,
    };
  }

  const idx =
    typeof quizBlock.data.correctOptionIndex === 'number' &&
    Number.isInteger(quizBlock.data.correctOptionIndex) &&
    quizBlock.data.correctOptionIndex >= 0 &&
    quizBlock.data.correctOptionIndex < optLen
      ? quizBlock.data.correctOptionIndex
      : Array.isArray(quizBlock.data.correctOptionIds) && quizBlock.data.correctOptionIds.length > 0
        ? quizBlock.data.correctOptionIds[0]
        : null;

  return {
    multipleChoice: false,
    correctOptionIndex: idx,
    correctOptionIndices: idx !== null ? [idx] : [],
  };
}

export class QuizService {
  /**
   * POST /api/quizzes/check
   * - Free courses: any authenticated user may answer, get instant server-side grading & explanation.
   *   Does NOT mutate UserCourseProgress for unpurchased users.
   * - Paid courses: requires active course enrollment (403 COURSE_NOT_PURCHASED otherwise).
   */
  public async checkQuizAnswer(
    userId: string,
    dto: QuizCheckRequest
  ): Promise<QuizCheckResultDto> {
    if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(dto.lessonId)) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const lesson = await LessonModel.findOne({
      _id: new Types.ObjectId(dto.lessonId),
      status: 'published',
    })
      .select({ _id: 1, courseId: 1, contentBlocks: 1 })
      .lean<LessonRaw | null>();

    if (!lesson) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const course = await CourseModel.findOne({
      _id: lesson.courseId,
      status: 'published',
    })
      .select({ _id: 1, price: 1, discountPrice: 1, isFree: 1 })
      .lean<CourseRaw | null>();

    if (!course) {
      throw new NotFoundError('دوره مرتبط با این درس یافت نشد');
    }

    const pricing = computeCoursePricing({
      price: course.price,
      discountPrice: course.discountPrice,
      isFree: course.isFree,
    });

    if (!pricing.isFree) {
      const hasPurchase = await enrollmentService.hasActiveCoursePurchase(userId, course._id);
      if (!hasPurchase) {
        throw new CourseNotPurchasedError(
          'این درس متعلق به دوره پولی است. برای پاسخ‌دهی به آزمون‌های این درس ابتدا در دوره ثبت‌نام کنید.'
        );
      }
    }

    const quizBlock = (lesson.contentBlocks || []).find(
      (blk): blk is QuizBlock => blk && blk.type === 'quiz' && blk.id === dto.blockId
    );

    if (!quizBlock) {
      throw new NotFoundError('بلوک کوییز مورد نظر در این درس یافت نشد');
    }

    const optionsCount = quizBlock.data.options.length;
    const { multipleChoice, correctOptionIndex, correctOptionIndices } =
      resolveQuizCorrectIndices(quizBlock);

    if (correctOptionIndices.length === 0) {
      throw new BadRequestError('کلید پاسخ برای این سوال پیکربندی نشده است');
    }

    let selectedIndices: number[];
    if (multipleChoice) {
      const raw =
        Array.isArray(dto.selectedOptionIndices) && dto.selectedOptionIndices.length > 0
          ? dto.selectedOptionIndices
          : dto.selectedOptionIndex !== undefined
            ? [dto.selectedOptionIndex]
            : [];
      selectedIndices = Array.from(new Set(raw)).sort((a, b) => a - b);
    } else {
      const idx =
        dto.selectedOptionIndex !== undefined
          ? dto.selectedOptionIndex
          : Array.isArray(dto.selectedOptionIndices) && dto.selectedOptionIndices.length > 0
            ? dto.selectedOptionIndices[0]
            : -1;
      selectedIndices = idx >= 0 ? [idx] : [];
    }

    if (
      selectedIndices.length === 0 ||
      selectedIndices.some((idx) => !Number.isInteger(idx) || idx < 0 || idx >= optionsCount)
    ) {
      throw new BadRequestError('گزینه انتخاب‌شده نامعتبر است');
    }

    const isCorrect =
      selectedIndices.length === correctOptionIndices.length &&
      selectedIndices.every((val, i) => val === correctOptionIndices[i]);

    const now = new Date();
    const saved = await QuizAttemptModel.findOneAndUpdate(
      {
        userId: new Types.ObjectId(userId),
        lessonId: lesson._id,
        blockId: quizBlock.id,
      },
      {
        $set: {
          courseId: course._id,
          selectedOptionIndex: selectedIndices[0] ?? null,
          selectedOptionIndices: selectedIndices,
          isCorrect,
          answeredAt: now,
        },
        $inc: {
          attemptsCount: 1,
        },
      },
      {
        upsert: true,
        returnDocument: 'after',
        runValidators: true,
      }
    ).lean<QuizAttemptRaw>();

    return {
      blockId: quizBlock.id,
      isCorrect,
      selectedOptionIndex: selectedIndices[0] ?? null,
      selectedOptionIndices: selectedIndices,
      correctOptionIndex,
      correctOptionIndices,
      explanation: quizBlock.data.explanation || null,
      attemptsCount: saved?.attemptsCount ?? 1,
      answeredAt: (saved?.answeredAt ? new Date(saved.answeredAt) : now).toISOString(),
    };
  }

  /**
   * GET /api/lessons/:lessonId/quiz-attempts
   * Returns ONLY previously attempted quiz blocks for the authenticated user on this lesson,
   * including explanation & correct answer solely for blocks already answered.
   */
  public async getLessonQuizAttempts(
    userId: string,
    lessonId: string
  ): Promise<QuizAttemptItemDto[]> {
    if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(lessonId)) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const lesson = await LessonModel.findOne({
      _id: new Types.ObjectId(lessonId),
      status: 'published',
    })
      .select({ _id: 1, courseId: 1, contentBlocks: 1 })
      .lean<LessonRaw | null>();

    if (!lesson) {
      throw new NotFoundError('درس مورد نظر یافت نشد');
    }

    const course = await CourseModel.findOne({
      _id: lesson.courseId,
      status: 'published',
    })
      .select({ _id: 1, price: 1, discountPrice: 1, isFree: 1 })
      .lean<CourseRaw | null>();

    if (!course) {
      throw new NotFoundError('دوره مرتبط با این درس یافت نشد');
    }

    const pricing = computeCoursePricing({
      price: course.price,
      discountPrice: course.discountPrice,
      isFree: course.isFree,
    });

    if (!pricing.isFree) {
      const hasPurchase = await enrollmentService.hasActiveCoursePurchase(userId, course._id);
      if (!hasPurchase) {
        return [];
      }
    }

    const quizBlockMap = new Map<string, QuizBlock>();
    for (const blk of lesson.contentBlocks || []) {
      if (blk && blk.type === 'quiz') {
        quizBlockMap.set(blk.id, blk);
      }
    }

    if (quizBlockMap.size === 0) {
      return [];
    }

    const attempts = await QuizAttemptModel.find({
      userId: new Types.ObjectId(userId),
      lessonId: lesson._id,
      blockId: { $in: Array.from(quizBlockMap.keys()) },
    }).lean<QuizAttemptRaw[]>();

    return attempts.map((attempt) => {
      const blk = quizBlockMap.get(attempt.blockId)!;
      const { correctOptionIndex, correctOptionIndices } = resolveQuizCorrectIndices(blk);
      return {
        blockId: attempt.blockId,
        selectedOptionIndex: attempt.selectedOptionIndex ?? null,
        selectedOptionIndices: Array.isArray(attempt.selectedOptionIndices)
          ? attempt.selectedOptionIndices
          : attempt.selectedOptionIndex !== null && attempt.selectedOptionIndex !== undefined
            ? [attempt.selectedOptionIndex]
            : [],
        isCorrect: Boolean(attempt.isCorrect),
        correctOptionIndex,
        correctOptionIndices,
        explanation: blk.data.explanation || null,
        attemptsCount: attempt.attemptsCount ?? 1,
        answeredAt: new Date(attempt.answeredAt || attempt.updatedAt).toISOString(),
      };
    });
  }
}

export const quizService = new QuizService();
