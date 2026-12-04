import { Request, Response } from 'express';
import {
  ToggleLessonProgressRequestSchema,
  ContinueLearningQuerySchema,
  BookmarksQuerySchema,
  NotesQuerySchema,
  UpsertLessonNoteRequestSchema,
} from '@techa/shared';
import { sendSuccess } from '../../core/utils/api-response';
import { progressService } from './progress.service';
import { bookmarksService } from './bookmarks.service';
import { notesService } from './notes.service';
import { lessonUserStateService } from './lesson-user-state.service';

export class LearningController {
  // -------------------------------------------------------------------------
  // Progress Endpoints (Enrolled/Purchased Users ONLY)
  // -------------------------------------------------------------------------

  public getCourseProgress = async (req: Request, res: Response): Promise<void> => {
    const courseId = String(req.params.courseId || '');
    const data = await progressService.getCourseProgress(req.user._id.toString(), courseId);
    sendSuccess(res, data, 200);
  };

  public toggleLessonProgress = async (req: Request, res: Response): Promise<void> => {
    const lessonId = String(req.params.lessonId || '');
    const body = ToggleLessonProgressRequestSchema.parse(req.body || {});
    const data = await progressService.toggleLessonCompletion(
      req.user._id.toString(),
      lessonId,
      body.completed
    );
    sendSuccess(
      res,
      data,
      200,
      data.isCompleted ? 'درس به عنوان تکمیل‌شده ثبت شد' : 'تکمیل درس لغو شد'
    );
  };

  public recordLessonVisit = async (req: Request, res: Response): Promise<void> => {
    const lessonId = String(req.params.lessonId || '');
    const data = await progressService.recordLessonVisit(req.user._id.toString(), lessonId);
    sendSuccess(res, data, 200);
  };

  public getMyProgressSummary = async (req: Request, res: Response): Promise<void> => {
    const summary = await progressService.getMyProgressSummary(req.user._id.toString());
    sendSuccess(res, summary, 200);
  };

  public getContinueLearning = async (req: Request, res: Response): Promise<void> => {
    const query = ContinueLearningQuerySchema.parse(req.query);
    const items = await progressService.getContinueLearning(
      req.user._id.toString(),
      query.limit
    );
    sendSuccess(res, { items }, 200);
  };

  // -------------------------------------------------------------------------
  // Bookmarks Endpoints (FREE for ALL Authenticated Users)
  // -------------------------------------------------------------------------

  public toggleBookmark = async (req: Request, res: Response): Promise<void> => {
    const lessonId = String(req.params.lessonId || '');
    const result = await bookmarksService.toggleBookmark(req.user._id.toString(), lessonId);
    sendSuccess(
      res,
      result,
      200,
      result.bookmarked ? 'درس به نشان‌شده‌ها اضافه شد' : 'درس از نشان‌شده‌ها حذف شد'
    );
  };

  public listBookmarks = async (req: Request, res: Response): Promise<void> => {
    const query = BookmarksQuerySchema.parse(req.query);
    const items = await bookmarksService.listBookmarks(req.user._id.toString(), query);
    sendSuccess(res, { items, total: items.length }, 200);
  };

  // -------------------------------------------------------------------------
  // Personal Notes Endpoints (FREE for ALL Authenticated Users)
  // -------------------------------------------------------------------------

  public getLessonNote = async (req: Request, res: Response): Promise<void> => {
    const lessonId = String(req.params.lessonId || '');
    const note = await notesService.getLessonNote(req.user._id.toString(), lessonId);
    sendSuccess(res, { note }, 200);
  };

  public upsertLessonNote = async (req: Request, res: Response): Promise<void> => {
    const lessonId = String(req.params.lessonId || '');
    const body = UpsertLessonNoteRequestSchema.parse(req.body);
    const result = await notesService.upsertLessonNote(
      req.user._id.toString(),
      lessonId,
      body
    );
    sendSuccess(
      res,
      result,
      200,
      result.deleted ? 'یادداشت حذف شد' : 'یادداشت با موفقیت ذخیره شد'
    );
  };

  public deleteLessonNote = async (req: Request, res: Response): Promise<void> => {
    const lessonId = String(req.params.lessonId || '');
    const result = await notesService.deleteLessonNote(req.user._id.toString(), lessonId);
    sendSuccess(res, result, 200, 'یادداشت با موفقیت حذف شد');
  };

  public deleteNoteById = async (req: Request, res: Response): Promise<void> => {
    const noteId = String(req.params.noteId || '');
    const result = await notesService.deleteNoteById(req.user._id.toString(), noteId);
    sendSuccess(res, result, 200, 'یادداشت با موفقیت حذف شد');
  };

  public listNotes = async (req: Request, res: Response): Promise<void> => {
    const query = NotesQuerySchema.parse(req.query);
    const items = await notesService.listNotes(req.user._id.toString(), query);
    sendSuccess(res, { items, total: items.length }, 200);
  };

  // -------------------------------------------------------------------------
  // Combined Lesson User State Endpoint
  // -------------------------------------------------------------------------

  public getLessonUserState = async (req: Request, res: Response): Promise<void> => {
    const lessonId = String(req.params.lessonId || '');
    const state = await lessonUserStateService.getLessonUserState(
      req.user._id.toString(),
      lessonId
    );
    sendSuccess(res, state, 200);
  };
}

export const learningController = new LearningController();
