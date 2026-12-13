import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../../core/utils/async-handler';
import { requireAuth, validateCsrf } from '../auth/auth.middleware';
import { env } from '../../core/config/env';
import { examsController } from './exams.controller';

const examStartRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'production' ? 30 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'تعداد درخواست‌های شروع آزمون بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.',
    },
  },
});

const examAnswerRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.NODE_ENV === 'production' ? 180 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'تعداد درخواست‌های ذخیره پاسخ بیش از حد مجاز است.',
    },
  },
});

// Student Exam Routes (mounted at /api/v1/exams and /api/exams)
export const examRoutes = Router();
examRoutes.use(requireAuth, validateCsrf);

// Static attempt routes MUST be registered before /:examId param routes
examRoutes.get('/attempts/:attemptId', asyncHandler(examsController.getExamAttempt));
examRoutes.put(
  '/attempts/:attemptId/answer',
  examAnswerRateLimiter,
  asyncHandler(examsController.saveAttemptAnswer)
);
examRoutes.post('/attempts/:attemptId/submit', asyncHandler(examsController.submitExamAttempt));

examRoutes.get('/:examId/briefing', asyncHandler(examsController.getExamBriefing));
examRoutes.post(
  '/:examId/start',
  examStartRateLimiter,
  asyncHandler(examsController.startExamAttempt)
);
