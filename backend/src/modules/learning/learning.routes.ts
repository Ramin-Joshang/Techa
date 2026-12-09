import { Router } from 'express';
import { asyncHandler } from '../../core/utils/async-handler';
import { requireAuth, optionalAuth, validateCsrf } from '../auth/auth.middleware';
import { learningController } from './learning.controller';
import { exercisesController } from '../exercises/exercises.controller';

// 1. Progress Routes (mounted at /api/v1/progress and /api/progress)
export const progressRoutes = Router();
progressRoutes.use(requireAuth, validateCsrf);

progressRoutes.get('/my-summary', asyncHandler(learningController.getMyProgressSummary));
progressRoutes.get('/continue-learning', asyncHandler(learningController.getContinueLearning));
progressRoutes.get('/courses/:courseId', asyncHandler(learningController.getCourseProgress));
progressRoutes.post('/lessons/:lessonId/toggle', asyncHandler(learningController.toggleLessonProgress));
progressRoutes.put('/lessons/:lessonId/toggle', asyncHandler(learningController.toggleLessonProgress));
progressRoutes.post('/lessons/:lessonId/visit', asyncHandler(learningController.recordLessonVisit));

// 2. Bookmarks Routes (mounted at /api/v1/bookmarks and /api/bookmarks)
export const bookmarksRoutes = Router();
bookmarksRoutes.use(requireAuth, validateCsrf);

bookmarksRoutes.get('/', asyncHandler(learningController.listBookmarks));
bookmarksRoutes.post('/lessons/:lessonId/toggle', asyncHandler(learningController.toggleBookmark));

// 3. Personal Notes Routes (mounted at /api/v1/notes and /api/notes)
export const notesRoutes = Router();
notesRoutes.use(requireAuth, validateCsrf);

notesRoutes.get('/', asyncHandler(learningController.listNotes));
notesRoutes.get('/lessons/:lessonId', asyncHandler(learningController.getLessonNote));
notesRoutes.put('/lessons/:lessonId', asyncHandler(learningController.upsertLessonNote));
notesRoutes.delete('/lessons/:lessonId', asyncHandler(learningController.deleteLessonNote));
notesRoutes.delete('/:noteId', asyncHandler(learningController.deleteNoteById));

// 4. Lesson User State, Quiz Attempts & Exercises Routes (mounted at /api/v1/lessons and /api/lessons)
export const lessonStateRoutes = Router();

// Safe teaser metadata for guests & full access status for authenticated/enrolled students
lessonStateRoutes.get(
  '/:lessonId/exercises',
  optionalAuth,
  asyncHandler(exercisesController.getLessonExercises)
);

// Authenticated lesson routes
lessonStateRoutes.get(
  '/:lessonId/quiz-attempts',
  requireAuth,
  asyncHandler(exercisesController.getLessonQuizAttempts)
);
lessonStateRoutes.get(
  '/:lessonId/user-state',
  requireAuth,
  asyncHandler(learningController.getLessonUserState)
);
