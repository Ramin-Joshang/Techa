import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../../core/utils/async-handler';
import { requireAuth, validateCsrf } from '../auth/auth.middleware';
import { commerceController } from './commerce.controller';

const checkoutRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'تعداد درخواست‌های تسویه حساب بیش از حد مجاز است. لطفاً کمی صبر کنید.',
    },
  },
});

const callbackRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'تعداد درخواست‌های بازگشت درگاه بیش از حد مجاز است.',
    },
  },
});

// 1. Cart Routes (/api/v1/cart & /api/cart)
export const cartRoutes = Router();
cartRoutes.use(requireAuth, validateCsrf);
cartRoutes.get('/', asyncHandler(commerceController.getCart));
cartRoutes.post('/items', asyncHandler(commerceController.addToCart));
cartRoutes.delete('/items/:courseId', asyncHandler(commerceController.removeFromCart));
cartRoutes.delete('/', asyncHandler(commerceController.clearCart));

// 2. Checkout Routes (/api/v1/checkout & /api/checkout)
export const checkoutRoutes = Router();
checkoutRoutes.use(requireAuth, validateCsrf);
checkoutRoutes.post('/preview', checkoutRateLimiter, asyncHandler(commerceController.previewCheckout));
checkoutRoutes.post('/create', checkoutRateLimiter, asyncHandler(commerceController.createCheckout));

// 3. Payment Gateway Callback Routes (/api/v1/payments & /api/payments)
// IMPORTANT: Callback endpoints MUST NOT require auth cookies or CSRF tokens because SEP posts directly from bank domain.
export const paymentRoutes = Router();
paymentRoutes.post('/callback', callbackRateLimiter, asyncHandler(commerceController.handleSepCallback));
paymentRoutes.get('/callback', callbackRateLimiter, asyncHandler(commerceController.handleSepCallback));
// Non-production local sandbox simulator (returns 404 in production or when disabled)
paymentRoutes.get('/sandbox/pay', asyncHandler(commerceController.renderSandboxSimulator));
paymentRoutes.post('/sandbox/pay', asyncHandler(commerceController.renderSandboxSimulator));

// 4. Student Order Retry Route (/api/v1/orders & /api/orders)
export const orderRoutes = Router();
orderRoutes.use(requireAuth, validateCsrf);
orderRoutes.post(
  '/:orderId/retry-payment',
  checkoutRateLimiter,
  asyncHandler(commerceController.retryOrderPayment)
);
