import express, { Express, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { env } from './core/config/env';
import { requestIdMiddleware } from './core/middleware/request-id';
import { requestLogger } from './core/middleware/request-logger';
import { createSecurityMiddlewares } from './core/middleware/security';
import { globalRateLimiter } from './core/middleware/rate-limiter';
import { notFoundHandler } from './core/middleware/not-found';
import { errorHandler } from './core/errors/error-handler';
import { healthRoutes } from './modules/health/health.routes';
import { publicRoutes } from './modules/public/public.routes';
import authRoutes from './modules/auth/auth.routes';
import { adminRoutes } from './modules/admin/admin.routes';
import { accountRoutes } from './modules/account/account.routes';
import {
  progressRoutes,
  bookmarksRoutes,
  notesRoutes,
  lessonStateRoutes,
} from './modules/learning/learning.routes';
import {
  cartRoutes,
  checkoutRoutes,
  paymentRoutes,
  orderRoutes,
} from './modules/commerce/commerce.routes';
import {
  quizRoutes,
  exerciseRoutes,
} from './modules/exercises/exercises.routes';
import { exercisesController } from './modules/exercises/exercises.controller';
import { examRoutes } from './modules/exams/exams.routes';
import { examsController } from './modules/exams/exams.controller';
import {
  roadmapRoutes,
  placementRoutes,
} from './modules/roadmaps-placement/roadmaps-placement.routes';
import { optionalAuth } from './modules/auth/auth.middleware';
import { asyncHandler } from './core/utils/async-handler';
import { contentReportsRoutes } from './modules/content-reports/content-reports.routes';
import { quickSearchRoutes } from './modules/search/quick-search.routes';
import { notificationRoutes } from './modules/notifications/notifications.routes';
import { qaRoutes } from './modules/qa/qa.routes';
import { interviewRoutes } from './modules/interviews/interview.routes';
import { interviewController } from './modules/interviews/interview.controller';
import { landingRoutes } from './modules/landing/landing.routes';
import { openApiDocument } from './core/docs/openapi';
import { getLandingPageHtml } from './core/docs/landing-page';

export function createApp(): Express {
  const app = express();

  // Reverse proxy support: trust loopback or configured hops behind IIS ARR
  app.set('trust proxy', env.TRUST_PROXY_HOPS === 1 ? 'loopback' : env.TRUST_PROXY_HOPS);
  app.disable('x-powered-by');

  // Request correlation & logging
  app.use(requestIdMiddleware);
  app.use(requestLogger);

  // Security headers & CORS
  const securityMiddlewares = createSecurityMiddlewares();
  securityMiddlewares.forEach((mw) => app.use(mw));

  // Rate limiting
  app.use(globalRateLimiter);

  // Body parsers & Cookie parser
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(cookieParser());

  // 1. Root & Backend Landing Page (GET / and GET /backend)
  const landingHandler = (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(getLandingPageHtml());
  };
  app.get('/', landingHandler);
  app.get('/backend', landingHandler);

  // 2. OpenAPI & Swagger UI Documentation
  if (env.SWAGGER_ENABLED) {
    app.get('/api-docs.json', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/json');
      res.status(200).json(openApiDocument);
    });

    app.use(
      '/api-docs',
      swaggerUi.serve,
      swaggerUi.setup(openApiDocument, {
        customSiteTitle: 'TECHA API Documentation',
        swaggerOptions: {
          persistAuthorization: true,
          displayRequestDuration: true,
          docExpansion: 'list',
          defaultModelsExpandDepth: 1,
        },
      })
    );
  }

  // 3. Health & Observability Probes
  app.get('/health', healthRoutes);
  app.use('/api/v1/health', healthRoutes);

  // 4. API v1 Public, Auth, Admin, Student Account & Learning Routes
  app.use('/api/v1/public', publicRoutes);
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/account', accountRoutes);
  app.use('/api/v1/progress', progressRoutes);
  app.use('/api/v1/bookmarks', bookmarksRoutes);
  app.use('/api/v1/notes', notesRoutes);
  app.get(
    '/api/v1/lessons/:lessonId/interviews',
    optionalAuth,
    asyncHandler(interviewController.getLessonInterviews)
  );
  app.use('/api/v1/lessons', lessonStateRoutes);
  app.use('/api/v1/cart', cartRoutes);
  app.use('/api/v1/checkout', checkoutRoutes);
  app.use('/api/v1/payments', paymentRoutes);
  app.use('/api/v1/orders', orderRoutes);
  app.use('/api/v1/quizzes', quizRoutes);
  app.use('/api/v1/exercises', exerciseRoutes);
  app.use('/api/v1/exams', examRoutes);
  app.use('/api/v1/roadmaps', roadmapRoutes);
  app.use('/api/v1/placement', placementRoutes);
  app.get(
    '/api/v1/courses/:courseSlug/exercises-summary',
    optionalAuth,
    asyncHandler(exercisesController.getCourseExercisesSummary)
  );
  app.get(
    '/api/v1/courses/:courseSlug/exams-summary',
    optionalAuth,
    asyncHandler(examsController.getCourseExamsSummary)
  );
  app.get(
    '/api/v1/courses/:courseSlug/interviews-summary',
    optionalAuth,
    asyncHandler(interviewController.getCourseInterviewsSummary)
  );
  app.use('/api/v1/content-reports', contentReportsRoutes);
  app.use('/api/v1/search', quickSearchRoutes);
  app.use('/api/v1/notifications', notificationRoutes);
  app.use('/api/v1/qa', qaRoutes);
  app.use('/api/v1/interviews', interviewRoutes);
  app.use('/api/v1/landing', landingRoutes);

  // Compatibility aliases under /api/* for direct account/learning/commerce/exercise/admin calls
  app.use('/api/admin', adminRoutes);
  app.use('/api/account', accountRoutes);
  app.use('/api/progress', progressRoutes);
  app.use('/api/bookmarks', bookmarksRoutes);
  app.use('/api/notes', notesRoutes);
  app.get(
    '/api/lessons/:lessonId/interviews',
    optionalAuth,
    asyncHandler(interviewController.getLessonInterviews)
  );
  app.use('/api/lessons', lessonStateRoutes);
  app.use('/api/cart', cartRoutes);
  app.use('/api/checkout', checkoutRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/quizzes', quizRoutes);
  app.use('/api/exercises', exerciseRoutes);
  app.use('/api/exams', examRoutes);
  app.use('/api/roadmaps', roadmapRoutes);
  app.use('/api/placement', placementRoutes);
  app.get(
    '/api/courses/:courseSlug/exercises-summary',
    optionalAuth,
    asyncHandler(exercisesController.getCourseExercisesSummary)
  );
  app.get(
    '/api/courses/:courseSlug/exams-summary',
    optionalAuth,
    asyncHandler(examsController.getCourseExamsSummary)
  );
  app.get(
    '/api/courses/:courseSlug/interviews-summary',
    optionalAuth,
    asyncHandler(interviewController.getCourseInterviewsSummary)
  );
  app.use('/api/content-reports', contentReportsRoutes);
  app.use('/api/search', quickSearchRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/qa', qaRoutes);
  app.use('/api/interviews', interviewRoutes);
  app.use('/api/landing', landingRoutes);

  // 4. 404 Fallback
  app.use(notFoundHandler);

  // 5. Global Centralized Error Handler
  app.use(errorHandler);

  return app;
}

export const app = createApp();
