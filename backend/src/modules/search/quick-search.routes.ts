import { Router } from 'express';
import { asyncHandler } from '../../core/utils/async-handler';
import { searchRateLimiter } from '../../core/middleware/rate-limiter';
import { quickSearchController } from './quick-search.controller';

export const quickSearchRoutes = Router();

quickSearchRoutes.get('/quick', searchRateLimiter, asyncHandler(quickSearchController.quickSearch));
