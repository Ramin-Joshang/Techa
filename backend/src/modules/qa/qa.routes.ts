import { Router, Request } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../../core/config/env';
import { asyncHandler } from '../../core/utils/async-handler';
import { optionalAuth, requireAuth, validateCsrf } from '../auth/auth.middleware';
import { qaController } from './qa.controller';

function userOrIpKey(req: Request): string {
  if (req.user?._id) {
    return `user:${String(req.user._id)}`;
  }
  return `ip:${req.ip || req.socket.remoteAddress || 'unknown'}`;
}

export const qaCreateQuestionRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'تعداد سوالات ثبت‌شده شما در ۱۵ دقیقه اخیر بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.',
    },
  },
  skip: () => env.NODE_ENV === 'test',
});

export const qaCreateAnswerRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'تعداد پاسخ‌های ثبت‌شده شما در ۱۵ دقیقه اخیر بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.',
    },
  },
  skip: () => env.NODE_ENV === 'test',
});

export const qaUploadImageRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'تعداد تصاویر بارگذاری‌شده بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.',
    },
  },
  skip: () => env.NODE_ENV === 'test',
});

export const qaRoutes = Router();

// Public & Contextual Reads (optionalAuth enforces enrolled_only access strictly)
qaRoutes.get('/questions', optionalAuth, asyncHandler(qaController.listQuestions));
qaRoutes.get('/questions/similar', optionalAuth, asyncHandler(qaController.findSimilarQuestions));
qaRoutes.get('/questions/:idOrSlug', optionalAuth, asyncHandler(qaController.getQuestionDetail));

// Authenticated Mutations (CSRF protected + dedicated rate limiters)
qaRoutes.post(
  '/questions',
  requireAuth,
  validateCsrf,
  qaCreateQuestionRateLimiter,
  asyncHandler(qaController.createQuestion)
);
qaRoutes.patch(
  '/questions/:id',
  requireAuth,
  validateCsrf,
  asyncHandler(qaController.updateQuestion)
);
qaRoutes.delete(
  '/questions/:id',
  requireAuth,
  validateCsrf,
  asyncHandler(qaController.deleteQuestion)
);
qaRoutes.post(
  '/questions/:id/answers',
  requireAuth,
  validateCsrf,
  qaCreateAnswerRateLimiter,
  asyncHandler(qaController.createAnswer)
);
qaRoutes.post(
  '/questions/:questionId/accept/:answerId',
  requireAuth,
  validateCsrf,
  asyncHandler(qaController.toggleAcceptAnswer)
);
qaRoutes.post(
  '/votes/toggle',
  requireAuth,
  validateCsrf,
  asyncHandler(qaController.toggleVote)
);
qaRoutes.post(
  '/upload-image',
  requireAuth,
  validateCsrf,
  qaUploadImageRateLimiter,
  asyncHandler(qaController.uploadImage)
);
