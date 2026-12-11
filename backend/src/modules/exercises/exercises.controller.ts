import { Request, Response } from 'express';
import {
  ObjectIdSchema,
  QuizCheckRequestSchema,
  ExerciseIdParamSchema,
  HintIndexParamSchema,
  SaveExerciseDraftRequestSchema,
  SubmitExerciseRequestSchema,
  AccountExercisesQuerySchema,
  AdminCreateExerciseDtoSchema,
  AdminCreateStandaloneExerciseDtoSchema,
  AdminUpdateExerciseDtoSchema,
  AdminExerciseListQuerySchema,
  AdminReorderExercisesDtoSchema,
  AdminExerciseReviewListQuerySchema,
  SubmissionIdParamSchema,
  AdminSubmitExerciseReviewDtoSchema,
} from '@techa/shared';
import { z } from 'zod';
import { sendSuccess } from '../../core/utils/api-response';
import { hashIpAddress } from '../auth/auth.security';
import { extractAdminActor } from '../admin/authz/permissions.middleware';
import { RequestAuditContext } from '../admin/media/media.service';
import { quizService } from './quiz.service';
import { studentExercisesService } from './student-exercises.service';
import { adminExercisesService } from './admin-exercises.service';

const LessonIdParamSchema = z.object({
  lessonId: ObjectIdSchema,
});

const CourseSlugParamSchema = z.object({
  courseSlug: z.string().trim().min(1).max(160),
});

const CompleteSelfGuidedBodySchema = z
  .object({
    completed: z.boolean().optional().default(true),
  })
  .strict();

function getAuditContext(req: Request): RequestAuditContext {
  return {
    requestId: req.id ? String(req.id) : 'unknown',
    ipHash: hashIpAddress(req.ip),
    userAgent: req.get('user-agent') || null,
  };
}

export class ExercisesController {
  // -------------------------------------------------------------------------
  // 1. Quiz Endpoints
  // -------------------------------------------------------------------------

  public checkQuizAnswer = async (req: Request, res: Response): Promise<void> => {
    const dto = QuizCheckRequestSchema.parse(req.body);
    const result = await quizService.checkQuizAnswer(req.user._id.toString(), dto);
    sendSuccess(res, result, 200);
  };

  public getLessonQuizAttempts = async (req: Request, res: Response): Promise<void> => {
    const { lessonId } = LessonIdParamSchema.parse(req.params);
    const attempts = await quizService.getLessonQuizAttempts(req.user._id.toString(), lessonId);
    sendSuccess(res, { lessonId, attempts }, 200);
  };

  // -------------------------------------------------------------------------
  // 2. Student Exercise Endpoints
  // -------------------------------------------------------------------------

  public getLessonExercises = async (req: Request, res: Response): Promise<void> => {
    const { lessonId } = LessonIdParamSchema.parse(req.params);
    const userId = req.user?._id ? req.user._id.toString() : undefined;
    const data = await studentExercisesService.getLessonExercises(lessonId, userId);
    sendSuccess(res, data, 200);
  };

  public getCourseExercisesSummary = async (req: Request, res: Response): Promise<void> => {
    const { courseSlug } = CourseSlugParamSchema.parse({
      courseSlug: req.params.courseSlug || req.params.slug,
    });
    const userId = req.user?._id ? req.user._id.toString() : undefined;
    const data = await studentExercisesService.getCourseExercisesSummary(courseSlug, userId);
    sendSuccess(res, data, 200);
  };

  public getExerciseWorkspace = async (req: Request, res: Response): Promise<void> => {
    const { exerciseId } = ExerciseIdParamSchema.parse(req.params);
    const workspace = await studentExercisesService.getExerciseWorkspace(
      req.user._id.toString(),
      exerciseId
    );
    sendSuccess(res, workspace, 200);
  };

  public unlockHint = async (req: Request, res: Response): Promise<void> => {
    const { exerciseId, hintIndex } = HintIndexParamSchema.parse(req.params);
    const result = await studentExercisesService.unlockHint(
      req.user._id.toString(),
      exerciseId,
      hintIndex
    );
    sendSuccess(res, result, 200);
  };

  public saveDraft = async (req: Request, res: Response): Promise<void> => {
    const { exerciseId } = ExerciseIdParamSchema.parse(req.params);
    const dto = SaveExerciseDraftRequestSchema.parse(req.body);
    const result = await studentExercisesService.saveDraft(
      req.user._id.toString(),
      exerciseId,
      dto
    );
    sendSuccess(res, result, 200);
  };

  public resetDraft = async (req: Request, res: Response): Promise<void> => {
    const { exerciseId } = ExerciseIdParamSchema.parse(req.params);
    const result = await studentExercisesService.resetDraft(
      req.user._id.toString(),
      exerciseId
    );
    sendSuccess(res, result, 200, 'کد تمرین به حالت اولیه بازگردانده شد');
  };

  public completeSelfGuided = async (req: Request, res: Response): Promise<void> => {
    const { exerciseId } = ExerciseIdParamSchema.parse(req.params);
    const body = CompleteSelfGuidedBodySchema.parse(req.body || {});
    const result = await studentExercisesService.completeSelfGuided(
      req.user._id.toString(),
      exerciseId,
      body.completed
    );
    sendSuccess(
      res,
      result,
      200,
      result.status === 'completed' ? 'تمرین با موفقیت تکمیل شد' : 'وضعیت تمرین به در حال حل تغییر یافت'
    );
  };

  public submitForMentorReview = async (req: Request, res: Response): Promise<void> => {
    const { exerciseId } = ExerciseIdParamSchema.parse(req.params);
    const dto = SubmitExerciseRequestSchema.parse(req.body || {});
    const result = await studentExercisesService.submitForMentorReview(
      req.user._id.toString(),
      exerciseId,
      dto
    );
    sendSuccess(res, result, 201, 'پاسخ تمرین با موفقیت برای بازبینی استاد ارسال شد');
  };

  public getSolution = async (req: Request, res: Response): Promise<void> => {
    const { exerciseId } = ExerciseIdParamSchema.parse(req.params);
    const solution = await studentExercisesService.getSolution(
      req.user._id.toString(),
      exerciseId
    );
    sendSuccess(res, solution, 200);
  };

  public getAccountExercises = async (req: Request, res: Response): Promise<void> => {
    const query = AccountExercisesQuerySchema.parse(req.query);
    const data = await studentExercisesService.getAccountExercises(
      req.user._id.toString(),
      query
    );
    sendSuccess(res, data, 200);
  };

  // -------------------------------------------------------------------------
  // 3. Admin Exercise CRUD Endpoints
  // -------------------------------------------------------------------------

  public listAdminExercises = async (req: Request, res: Response): Promise<void> => {
    const query = AdminExerciseListQuerySchema.parse(req.query);
    const result = await adminExercisesService.listAllExercises(query);
    sendSuccess(res, result.items, 200, undefined, {
      page: result.page,
      limit: result.limit,
      total: result.total,
      pagination: {
        page: result.page,
        limit: result.limit,
        totalItems: result.total,
        totalPages: result.totalPages,
        hasNextPage: result.page < result.totalPages,
        hasPreviousPage: result.page > 1,
      },
    });
  };

  public createAdminStandaloneExercise = async (req: Request, res: Response): Promise<void> => {
    const dto = AdminCreateStandaloneExerciseDtoSchema.parse(req.body);
    const { lessonId, courseId: _ignoredCourseId, ...exercisePayload } = dto;
    const actor = extractAdminActor(req);
    const created = await adminExercisesService.createExercise(
      lessonId,
      exercisePayload,
      actor,
      getAuditContext(req)
    );
    const enriched = await adminExercisesService.getExerciseById(created.id);
    sendSuccess(res, enriched, 201, 'تمرین جدید با موفقیت ایجاد شد');
  };

  public listAdminLessonExercises = async (req: Request, res: Response): Promise<void> => {
    const { lessonId } = LessonIdParamSchema.parse(req.params);
    const exercises = await adminExercisesService.listLessonExercises(lessonId);
    sendSuccess(res, exercises, 200);
  };

  public getAdminExercise = async (req: Request, res: Response): Promise<void> => {
    const { exerciseId } = ExerciseIdParamSchema.parse(req.params);
    const exercise = await adminExercisesService.getExerciseById(exerciseId);
    sendSuccess(res, exercise, 200);
  };

  public createAdminExercise = async (req: Request, res: Response): Promise<void> => {
    const { lessonId } = LessonIdParamSchema.parse(req.params);
    const dto = AdminCreateExerciseDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const created = await adminExercisesService.createExercise(
      lessonId,
      dto,
      actor,
      getAuditContext(req)
    );
    sendSuccess(res, created, 201, 'تمرین جدید با موفقیت ایجاد شد');
  };

  public updateAdminExercise = async (req: Request, res: Response): Promise<void> => {
    const { exerciseId } = ExerciseIdParamSchema.parse(req.params);
    const dto = AdminUpdateExerciseDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const updated = await adminExercisesService.updateExercise(
      exerciseId,
      dto,
      actor,
      getAuditContext(req)
    );
    sendSuccess(res, updated, 200, 'تمرین با موفقیت بروزرسانی شد');
  };

  public reorderAdminLessonExercises = async (req: Request, res: Response): Promise<void> => {
    const { lessonId } = LessonIdParamSchema.parse(req.params);
    const dto = AdminReorderExercisesDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const reordered = await adminExercisesService.reorderLessonExercises(
      lessonId,
      dto,
      actor,
      getAuditContext(req)
    );
    sendSuccess(res, reordered, 200, 'ترتیب تمرین‌ها با موفقیت ذخیره شد');
  };

  public deleteAdminExercise = async (req: Request, res: Response): Promise<void> => {
    const { exerciseId } = ExerciseIdParamSchema.parse(req.params);
    const actor = extractAdminActor(req);
    const result = await adminExercisesService.deleteExercise(
      exerciseId,
      actor,
      getAuditContext(req)
    );
    sendSuccess(res, result, 200, 'تمرین با موفقیت حذف شد');
  };

  // -------------------------------------------------------------------------
  // 4. Admin Exercise Review Queue Endpoints
  // -------------------------------------------------------------------------

  public getAdminReviewStats = async (_req: Request, res: Response): Promise<void> => {
    const stats = await adminExercisesService.getReviewStats();
    sendSuccess(res, stats, 200);
  };

  public listAdminReviewQueue = async (req: Request, res: Response): Promise<void> => {
    const query = AdminExerciseReviewListQuerySchema.parse(req.query);
    const result = await adminExercisesService.listReviewQueue(query);
    sendSuccess(res, result.items, 200, undefined, {
      page: result.page,
      limit: result.limit,
      total: result.total,
      pagination: {
        page: result.page,
        limit: result.limit,
        totalItems: result.total,
        totalPages: result.totalPages,
        hasNextPage: result.page < result.totalPages,
        hasPreviousPage: result.page > 1,
      },
    });
  };

  public getAdminReviewDetail = async (req: Request, res: Response): Promise<void> => {
    const { submissionId } = SubmissionIdParamSchema.parse(req.params);
    const detail = await adminExercisesService.getReviewDetail(submissionId);
    sendSuccess(res, detail, 200);
  };

  public submitAdminReview = async (req: Request, res: Response): Promise<void> => {
    const { submissionId } = SubmissionIdParamSchema.parse(req.params);
    const dto = AdminSubmitExerciseReviewDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const updated = await adminExercisesService.submitReview(
      submissionId,
      dto,
      actor,
      getAuditContext(req)
    );
    sendSuccess(res, updated, 200, 'بازبینی و بازخورد با موفقیت ثبت شد');
  };
}

export const exercisesController = new ExercisesController();
