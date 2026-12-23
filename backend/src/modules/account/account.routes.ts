import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../../core/utils/async-handler';
import { requireAuth, validateCsrf, authRateLimiter } from '../auth/auth.middleware';
import { accountController } from './account.controller';
import { commerceController } from '../commerce/commerce.controller';
import { exercisesController } from '../exercises/exercises.controller';
import { examsController } from '../exams/exams.controller';
import { roadmapsPlacementController } from '../roadmaps-placement/roadmaps-placement.controller';
import { qaController } from '../qa/qa.controller';
import { interviewController } from '../interviews/interview.controller';

const avatarUploadRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'تعداد دفعات بارگذاری تصویر پروفایل بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.',
    },
  },
});

export const accountRoutes = Router();

// All student account routes require valid authentication + CSRF protection on mutations
accountRoutes.use(requireAuth, validateCsrf);

// Dashboard overview & enrolled courses
accountRoutes.get('/overview', asyncHandler(accountController.getOverview));
accountRoutes.get('/courses', asyncHandler(accountController.getMyCourses));

// Profile & Avatar
accountRoutes.get('/profile', asyncHandler(accountController.getProfile));
accountRoutes.patch('/profile', asyncHandler(accountController.updateProfile));
accountRoutes.post('/avatar', avatarUploadRateLimiter, asyncHandler(accountController.uploadAvatar));

// Security & Active Sessions
accountRoutes.post('/change-password', authRateLimiter, asyncHandler(accountController.changePassword));
accountRoutes.get('/sessions', asyncHandler(accountController.listSessions));
accountRoutes.delete('/sessions/:sessionId', asyncHandler(accountController.revokeSession));
accountRoutes.delete('/sessions', asyncHandler(accountController.revokeOtherSessions));

// Orders & Receipts (Anti-IDOR protected)
accountRoutes.get('/orders', asyncHandler(commerceController.listStudentOrders));
accountRoutes.get('/orders/:orderId', asyncHandler(commerceController.getStudentOrderDetail));

// Student Exercises & Mentor Feedback
accountRoutes.get('/exercises', asyncHandler(exercisesController.getAccountExercises));

// Student Paid Exams & Analytical Scorecards
accountRoutes.get('/exams', asyncHandler(examsController.getAccountExams));

// Student Personalized Roadmaps & Placement History
accountRoutes.get('/roadmap', asyncHandler(roadmapsPlacementController.getAccountRoadmap));

// Student Q&A Questions, Answers & Upvote Stats
accountRoutes.get('/qa', asyncHandler(qaController.getAccountQa));

// Student Interview Readiness Dashboard & Mock History
accountRoutes.get('/interviews', asyncHandler(interviewController.getAccountInterviews));
