import { NextResponse } from "next/server";

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED_DOC_KEYWORDS = new Set(['exercises', 'questions', 'ask', 'quiz']);

function isAllowedPublicRoute(pathname) {
  // Normalize trailing slash (e.g., /docs/ -> /docs, / -> /)
  let normalized = pathname;
  if (normalized.length > 1 && normalized.endsWith('/')) {
    normalized = normalized.slice(0, -1);
  }

  // 1. Homepage: /
  if (normalized === '' || normalized === '/') {
    return true;
  }

  // 2. Documentation listing: /docs
  if (normalized === '/docs') {
    return true;
  }

  // 3. Documentation course and lesson pages: /docs/:courseSlug and /docs/:courseSlug/:lessonSlug
  if (normalized.startsWith('/docs/')) {
    const subPath = normalized.slice('/docs/'.length);
    // Disallow trailing slashes or empty segments inside subpath (e.g. /docs//)
    if (subPath.startsWith('/') || subPath.endsWith('/') || subPath.includes('//')) {
      return false;
    }

    const segments = subPath.split('/');

    // Route 3: /docs/[courseSlug]
    if (segments.length === 1) {
      const courseSlug = segments[0];
      return (
        courseSlug.length >= 1 &&
        courseSlug.length <= 100 &&
        !RESERVED_DOC_KEYWORDS.has(courseSlug) &&
        SLUG_REGEX.test(courseSlug)
      );
    }

    // Route 4: /docs/[courseSlug]/[lessonSlug]
    if (segments.length === 2) {
      const [courseSlug, lessonSlug] = segments;
      return (
        courseSlug.length >= 1 &&
        courseSlug.length <= 100 &&
        lessonSlug.length >= 1 &&
        lessonSlug.length <= 100 &&
        !RESERVED_DOC_KEYWORDS.has(courseSlug) &&
        !RESERVED_DOC_KEYWORDS.has(lessonSlug) &&
        SLUG_REGEX.test(courseSlug) &&
        SLUG_REGEX.test(lessonSlug)
      );
    }

    // Anything deeper (e.g. /docs/a/b/c) is strictly forbidden in Phase 1
    return false;
  }

  // 4. Dedicated Public Informational Pages
  if (
    normalized === '/about' ||
    normalized === '/contact' ||
    normalized === '/roadmap' ||
    normalized === '/faq'
  ) {
    return true;
  }

  // 5. Phase 4 & Phase 5 Auth pages
  if (
    normalized === '/login' ||
    normalized === '/register' ||
    normalized === '/verify-otp' ||
    normalized === '/forgot-password' ||
    normalized === '/reset-password'
  ) {
    return true;
  }

  // 6. Interactive Code Sandbox Standalone Preview Route
  if (normalized === '/sandbox' || normalized === '/sandbox/preview') {
    return true;
  }

  // 7. Interactive Learning Roadmaps: /roadmaps and /roadmaps/:slug
  if (normalized === '/roadmaps') {
    return true;
  }
  if (normalized.startsWith('/roadmaps/')) {
    const subPath = normalized.slice('/roadmaps/'.length);
    if (!subPath.includes('/') && subPath.length >= 1 && subPath.length <= 120 && SLUG_REGEX.test(subPath)) {
      return true;
    }
  }

  // 8. Smart Placement Tests: /placement, /placement/:slug, and /placement/result/:attemptId
  if (normalized === '/placement') {
    return true;
  }
  if (normalized.startsWith('/placement/')) {
    const subPath = normalized.slice('/placement/'.length);
    const segments = subPath.split('/');
    if (segments.length === 1 && segments[0].length >= 1 && segments[0].length <= 120 && SLUG_REGEX.test(segments[0])) {
      return true;
    }
    if (segments.length === 2 && segments[0] === 'result' && OBJECT_ID_REGEX.test(segments[1])) {
      return true;
    }
  }

  // 9. Unified Hybrid Q&A Hub & Detail: /qa and /qa/:slugOrId
  if (normalized === '/qa') {
    return true;
  }
  if (normalized.startsWith('/qa/')) {
    const subPath = normalized.slice('/qa/'.length);
    if (
      !subPath.includes('/') &&
      subPath.length >= 1 &&
      subPath.length <= 140 &&
      (SLUG_REGEX.test(subPath) || OBJECT_ID_REGEX.test(subPath))
    ) {
      return true;
    }
  }

  // 10. 4-Phase Technical Interview Bank: /interview-bank, /interview-bank/mock, /interview-bank/:slugOrId
  if (normalized === '/interview-bank' || normalized === '/interview-bank/mock') {
    return true;
  }
  if (normalized.startsWith('/interview-bank/')) {
    const subPath = normalized.slice('/interview-bank/'.length);
    if (
      !subPath.includes('/') &&
      subPath.length >= 1 &&
      subPath.length <= 140 &&
      (SLUG_REGEX.test(subPath) || OBJECT_ID_REGEX.test(subPath))
    ) {
      return true;
    }
  }

  return false;
}

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

function isAllowedAdminRoute(pathname) {
  let normalized = pathname;
  if (normalized.length > 1 && normalized.endsWith('/')) {
    normalized = normalized.slice(0, -1);
  }

  if (
    normalized === '/admin' ||
    normalized === '/admin/login' ||
    normalized === '/admin/courses' ||
    normalized === '/admin/courses/new' ||
    normalized === '/admin/exercises' ||
    normalized === '/admin/exercise-reviews' ||
    normalized === '/admin/exams' ||
    normalized === '/admin/roadmaps' ||
    normalized === '/admin/roadmaps/new' ||
    normalized === '/admin/placement-tests' ||
    normalized === '/admin/content-reports' ||
    normalized === '/admin/qa' ||
    normalized === '/admin/interviews' ||
    normalized === '/admin/sms' ||
    normalized === '/admin/notifications' ||
    normalized === '/admin/coupons' ||
    normalized === '/admin/orders' ||
    normalized === '/admin/media' ||
    normalized === '/admin/pages' ||
    normalized === '/admin/pages/new' ||
    normalized === '/admin/settings' ||
    normalized === '/admin/users' ||
    normalized === '/admin/revisions' ||
    normalized === '/admin/audit-logs'
  ) {
    return true;
  }

  if (!normalized.startsWith('/admin/')) {
    return false;
  }

  const subPath = normalized.slice('/admin/'.length);
  if (subPath.startsWith('/') || subPath.endsWith('/') || subPath.includes('//')) {
    return false;
  }
  const segments = subPath.split('/');

  // /admin/courses/:courseId or /admin/courses/:courseId/chapters
  if (segments[0] === 'courses') {
    if (segments.length === 2 && OBJECT_ID_REGEX.test(segments[1])) {
      return true;
    }
    if (segments.length === 3 && OBJECT_ID_REGEX.test(segments[1]) && segments[2] === 'chapters') {
      return true;
    }
    return false;
  }

  // /admin/chapters/:chapterId
  if (segments[0] === 'chapters' && segments.length === 2 && OBJECT_ID_REGEX.test(segments[1])) {
    return true;
  }

  // /admin/lessons/:lessonId
  if (segments[0] === 'lessons' && segments.length === 2 && OBJECT_ID_REGEX.test(segments[1])) {
    return true;
  }

  // /admin/pages/:pageId
  if (segments[0] === 'pages' && segments.length === 2 && OBJECT_ID_REGEX.test(segments[1])) {
    return true;
  }

  // /admin/users/:userId
  if (segments[0] === 'users' && segments.length === 2 && OBJECT_ID_REGEX.test(segments[1])) {
    return true;
  }

  // /admin/orders/:orderId
  if (segments[0] === 'orders' && segments.length === 2 && OBJECT_ID_REGEX.test(segments[1])) {
    return true;
  }

  // /admin/exercise-reviews/:submissionId
  if (
    segments[0] === 'exercise-reviews' &&
    segments.length === 2 &&
    OBJECT_ID_REGEX.test(segments[1])
  ) {
    return true;
  }

  // /admin/exams/:examId/questions and /admin/exams/:examId/analytics
  if (
    segments[0] === 'exams' &&
    segments.length === 3 &&
    OBJECT_ID_REGEX.test(segments[1]) &&
    (segments[2] === 'questions' || segments[2] === 'analytics')
  ) {
    return true;
  }

  // /admin/roadmaps/:id
  if (
    segments[0] === 'roadmaps' &&
    segments.length === 2 &&
    OBJECT_ID_REGEX.test(segments[1])
  ) {
    return true;
  }

  // /admin/placement-tests/:testId/questions and /admin/placement-tests/:testId/analytics
  if (
    segments[0] === 'placement-tests' &&
    segments.length === 3 &&
    OBJECT_ID_REGEX.test(segments[1]) &&
    (segments[2] === 'questions' || segments[2] === 'analytics')
  ) {
    return true;
  }

  return false;
}

function isAllowedAccountRoute(pathname) {
  let normalized = pathname;
  if (normalized.length > 1 && normalized.endsWith('/')) {
    normalized = normalized.slice(0, -1);
  }

  if (
    normalized === '/account' ||
    normalized === '/account/courses' ||
    normalized === '/account/roadmap' ||
    normalized === '/account/exercises' ||
    normalized === '/account/exams' ||
    normalized === '/account/orders' ||
    normalized === '/account/bookmarks' ||
    normalized === '/account/notes' ||
    normalized === '/account/qa' ||
    normalized === '/account/interviews' ||
    normalized === '/account/notifications' ||
    normalized === '/account/profile' ||
    normalized === '/account/security'
  ) {
    return true;
  }

  // /account/orders/:orderId
  if (normalized.startsWith('/account/orders/')) {
    const subPath = normalized.slice('/account/orders/'.length);
    if (!subPath.includes('/') && OBJECT_ID_REGEX.test(subPath)) {
      return true;
    }
  }

  // Dedicated full-page student Exercise IDE workspace: /exercises/:exerciseId
  if (normalized.startsWith('/exercises/')) {
    const subPath = normalized.slice('/exercises/'.length);
    if (!subPath.includes('/') && OBJECT_ID_REGEX.test(subPath)) {
      return true;
    }
  }

  // Dedicated student Exam Briefing (/exams/:examId) and Attempt/Scorecard (/exams/attempts/:attemptId)
  if (normalized.startsWith('/exams/')) {
    const subPath = normalized.slice('/exams/'.length);
    const segments = subPath.split('/');
    if (segments.length === 1 && OBJECT_ID_REGEX.test(segments[0])) {
      return true;
    }
    if (segments.length === 2 && segments[0] === 'attempts' && OBJECT_ID_REGEX.test(segments[1])) {
      return true;
    }
  }

  return false;
}

function isAllowedCommerceRoute(pathname) {
  let normalized = pathname;
  if (normalized.length > 1 && normalized.endsWith('/')) {
    normalized = normalized.slice(0, -1);
  }

  return (
    normalized === '/cart' ||
    normalized === '/checkout' ||
    normalized === '/payment/result'
  );
}

export function proxy(request) {
  const { pathname } = request.nextUrl;

  // 1. Always allow Next.js internal assets, prefetch, chunks, images, fonts, and backend routes
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/images/') ||
    pathname.startsWith('/fonts/') ||
    pathname === '/favicon.ico' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    pathname.startsWith('/api/v1/public') ||
    pathname.startsWith('/api/v1/auth') ||
    pathname.startsWith('/api/v1/admin') ||
    pathname.startsWith('/api/v1/health') ||
    pathname.startsWith('/api/v1/account') ||
    pathname.startsWith('/api/v1/progress') ||
    pathname.startsWith('/api/v1/bookmarks') ||
    pathname.startsWith('/api/v1/notes') ||
    pathname.startsWith('/api/v1/lessons') ||
    pathname.startsWith('/api/v1/cart') ||
    pathname.startsWith('/api/v1/checkout') ||
    pathname.startsWith('/api/v1/payments') ||
    pathname.startsWith('/api/v1/orders') ||
    pathname.startsWith('/api/v1/quizzes') ||
    pathname.startsWith('/api/v1/exercises') ||
    pathname.startsWith('/api/v1/exams') ||
    pathname.startsWith('/api/v1/roadmaps') ||
    pathname.startsWith('/api/v1/placement') ||
    pathname.startsWith('/api/v1/courses') ||
    pathname.startsWith('/api/v1/content-reports') ||
    pathname.startsWith('/api/v1/notifications') ||
    pathname.startsWith('/api/v1/search') ||
    pathname.startsWith('/api/v1/qa') ||
    pathname.startsWith('/api/v1/interviews') ||
    pathname.startsWith('/api/v1/landing') ||
    pathname.startsWith('/api/admin') ||
    pathname.startsWith('/api/account') ||
    pathname.startsWith('/api/progress') ||
    pathname.startsWith('/api/bookmarks') ||
    pathname.startsWith('/api/notes') ||
    pathname.startsWith('/api/lessons') ||
    pathname.startsWith('/api/cart') ||
    pathname.startsWith('/api/checkout') ||
    pathname.startsWith('/api/payments') ||
    pathname.startsWith('/api/orders') ||
    pathname.startsWith('/api/quizzes') ||
    pathname.startsWith('/api/exercises') ||
    pathname.startsWith('/api/exams') ||
    pathname.startsWith('/api/roadmaps') ||
    pathname.startsWith('/api/placement') ||
    pathname.startsWith('/api/courses') ||
    pathname.startsWith('/api/content-reports') ||
    pathname.startsWith('/api/notifications') ||
    pathname.startsWith('/api/search') ||
    pathname.startsWith('/api/qa') ||
    pathname.startsWith('/api/interviews') ||
    pathname.startsWith('/api/landing') ||
    pathname === '/api/internal/revalidate' ||
    pathname.startsWith('/api-docs') ||
    pathname === '/backend' ||
    pathname.startsWith('/backend/') ||
    /\.(svg|png|jpg|jpeg|gif|webp|ico|css|js|woff|woff2|ttf|eot)$/i.test(pathname)
  ) {
    return NextResponse.next();
  }

  // 2. Enforce Phase 7 Admin Route Allowlist (marked noindex)
  if (isAllowedAdminRoute(pathname)) {
    const response = NextResponse.next();
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return response;
  }

  // 3. Enforce Phase 8 & 9 Student Account Route Allowlist (marked noindex)
  if (isAllowedAccountRoute(pathname)) {
    const response = NextResponse.next();
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return response;
  }

  // 4. Enforce Phase 9 Commerce & Payment Result Allowlist (marked noindex)
  if (isAllowedCommerceRoute(pathname)) {
    const response = NextResponse.next();
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return response;
  }

  // 5. Enforce Phase 1 Public Route Allowlist
  if (isAllowedPublicRoute(pathname)) {
    return NextResponse.next();
  }

  // 6. For any unapproved route, rewrite to /_not-found which emits HTTP 404
  return NextResponse.rewrite(new URL('/_not-found', request.url));
}

// Export both proxy and middleware for maximum framework compatibility
export const middleware = proxy;
export default proxy;

export const config = {
  matcher: [
    /*
     * Match all request paths except static assets
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
