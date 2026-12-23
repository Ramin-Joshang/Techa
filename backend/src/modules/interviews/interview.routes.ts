import { Router, Request } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../../core/config/env';
import { asyncHandler } from '../../core/utils/async-handler';
import { optionalAuth, requireAuth, validateCsrf } from '../auth/auth.middleware';
import { interviewController } from './interview.controller';

function userOrIpKey(req: Request): string {
  if (req.user?._id) {
    return `user:${String(req.user._id)}`;
  }
  return `ip:${req.ip || req.socket.remoteAddress || 'unknown'}`;
}

export const mockStartRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'تعداد دفعات شروع شبیه‌ساز مصاحبه بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.',
    },
  },
  skip: () => env.NODE_ENV === 'test',
});

export const interviewProgressRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'درخواست‌های ثبت پیشرفت بیش از حد مجاز است. لطفاً چند لحظه صبر کنید.',
    },
  },
  skip: () => env.NODE_ENV === 'test',
});

export const interviewRoutes = Router();

// Mock Interview Simulator (register static /mock routes BEFORE /:slug)
interviewRoutes.get(
  '/mock/eligibility',
  requireAuth,
  asyncHandler(interviewController.getMockEligibility)
);
interviewRoutes.post(
  '/mock/start',
  requireAuth,
  validateCsrf,
  mockStartRateLimiter,
  asyncHandler(interviewController.startMockSession)
);
interviewRoutes.get(
  '/mock/:sessionId',
  requireAuth,
  asyncHandler(interviewController.getMockSession)
);
interviewRoutes.put(
  '/mock/:sessionId/rate',
  requireAuth,
  validateCsrf,
  interviewProgressRateLimiter,
  asyncHandler(interviewController.rateMockItem)
);
interviewRoutes.post(
  '/mock/:sessionId/complete',
  requireAuth,
  validateCsrf,
  asyncHandler(interviewController.completeMockSession)
);

// Public & Student Question Bank (optionalAuth enforces strict server-side paywall)
interviewRoutes.get(
  '/questions',
  optionalAuth,
  asyncHandler(interviewController.listQuestions)
);
interviewRoutes.get(
  '/questions/:slug',
  optionalAuth,
  asyncHandler(interviewController.getQuestionBySlug)
);
interviewRoutes.put(
  '/questions/:id/progress',
  requireAuth,
  validateCsrf,
  interviewProgressRateLimiter,
  asyncHandler(interviewController.updateQuestionProgress)
);
