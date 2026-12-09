import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../../core/utils/async-handler';
import { sendError } from '../../core/utils/api-response';
import { optionalAuth } from '../auth/auth.middleware';
import { contentReportsController } from './content-reports.controller';

export const contentReportRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // max 10 content reports per 15 minutes per user or IP
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  keyGenerator: (req: Request) => {
    if (req.user?._id) {
      return `user:${req.user._id.toString()}`;
    }
    return `ip:${req.ip || 'unknown'}`;
  },
  handler: (req: Request, res: Response) => {
    sendError(
      res,
      429,
      'TOO_MANY_REQUESTS',
      'تعداد گزارش‌های ارسال‌شده شما به سقف مجاز رسید (حداکثر ۱۰ گزارش در ۱۵ دقیقه). لطفاً کمی بعد تلاش کنید.',
      undefined,
      req.id ? String(req.id) : undefined
    );
  },
});

export const contentReportsRoutes = Router();

contentReportsRoutes.post(
  '/',
  optionalAuth,
  contentReportRateLimiter,
  asyncHandler(contentReportsController.createPublicReport)
);
