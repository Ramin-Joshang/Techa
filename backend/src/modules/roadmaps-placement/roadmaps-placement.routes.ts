import { NextFunction, Request, Response, Router } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../../core/utils/async-handler';
import { optionalAuth, requireAuth, validateCsrf } from '../auth/auth.middleware';
import { roadmapsPlacementController } from './roadmaps-placement.controller';

const placementStartRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'تعداد دفعات شروع آزمون تعیین سطح بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.',
    },
  },
});

const placementActionRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'تعداد درخواست‌ها بیش از حد مجاز است. لطفاً دقایقی دیگر تلاش کنید.',
    },
  },
});

/**
 * Enforces CSRF protection for authenticated session mutations while allowing
 * unauthenticated guests (who rely on rate-limiting + SHA-256 guestToken) to start/submit placement tests.
 */
function validateCsrfIfAuthenticated(req: Request, res: Response, next: NextFunction): void {
  if (req.user) {
    validateCsrf(req, res, next);
    return;
  }
  next();
}

export const roadmapRoutes = Router();

roadmapRoutes.get('/', optionalAuth, asyncHandler(roadmapsPlacementController.listRoadmaps));
roadmapRoutes.get('/:slug', optionalAuth, asyncHandler(roadmapsPlacementController.getRoadmapBySlug));

export const placementRoutes = Router();

placementRoutes.get('/', optionalAuth, asyncHandler(roadmapsPlacementController.listPlacementTests));
placementRoutes.get(
  '/attempts/:attemptId',
  optionalAuth,
  asyncHandler(roadmapsPlacementController.getPlacementAttemptResult)
);
placementRoutes.post(
  '/attempts/:attemptId/submit',
  placementActionRateLimiter,
  optionalAuth,
  validateCsrfIfAuthenticated,
  asyncHandler(roadmapsPlacementController.submitPlacementAttempt)
);
placementRoutes.post(
  '/attempts/:attemptId/claim',
  placementActionRateLimiter,
  requireAuth,
  validateCsrf,
  asyncHandler(roadmapsPlacementController.claimPlacementAttempt)
);
placementRoutes.get(
  '/:slug',
  optionalAuth,
  asyncHandler(roadmapsPlacementController.getPlacementTestBySlug)
);
placementRoutes.post(
  '/:slug/start',
  placementStartRateLimiter,
  optionalAuth,
  validateCsrfIfAuthenticated,
  asyncHandler(roadmapsPlacementController.startPlacementAttempt)
);
