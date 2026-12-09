import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../../core/utils/async-handler';
import { requireAuth, validateCsrf } from '../auth/auth.middleware';
import { env } from '../../core/config/env';
import { exercisesController } from './exercises.controller';

const quizCheckRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.NODE_ENV === 'production' ? 60 : 500,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'تعداد درخواست‌های بررسی کوییز بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.',
    },
  },
});

const exerciseSubmitRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'production' ? 30 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'تعداد ارسال تمرین بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.',
    },
  },
});

// 1. Quiz Routes (mounted at /api/v1/quizzes and /api/quizzes)
export const quizRoutes = Router();
quizRoutes.use(requireAuth, validateCsrf);

quizRoutes.post('/check', quizCheckRateLimiter, asyncHandler(exercisesController.checkQuizAnswer));

// 2. Student Exercise Routes (mounted at /api/v1/exercises and /api/exercises)
export const exerciseRoutes = Router();
exerciseRoutes.use(requireAuth, validateCsrf);

exerciseRoutes.get('/:exerciseId', asyncHandler(exercisesController.getExerciseWorkspace));
exerciseRoutes.post(
  '/:exerciseId/hints/:hintIndex/unlock',
  asyncHandler(exercisesController.unlockHint)
);
exerciseRoutes.put('/:exerciseId/draft', asyncHandler(exercisesController.saveDraft));
exerciseRoutes.post('/:exerciseId/reset-draft', asyncHandler(exercisesController.resetDraft));
exerciseRoutes.post('/:exerciseId/complete', asyncHandler(exercisesController.completeSelfGuided));
exerciseRoutes.post(
  '/:exerciseId/submit',
  exerciseSubmitRateLimiter,
  asyncHandler(exercisesController.submitForMentorReview)
);
exerciseRoutes.get('/:exerciseId/solution', asyncHandler(exercisesController.getSolution));
