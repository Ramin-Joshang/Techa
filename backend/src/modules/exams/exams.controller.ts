import { Request, Response } from 'express';
import { z } from 'zod';
import {
  AccountExamsQuerySchema,
  AdminBulkImportQuestionsDtoSchema,
  AdminCreateExamDtoSchema,
  AdminCreateExamQuestionDtoSchema,
  AdminExamAnalyticsQuerySchema,
  AdminExamListQuerySchema,
  AdminGrantExtraAttemptDtoSchema,
  AdminUpdateExamDtoSchema,
  AdminUpdateExamQuestionDtoSchema,
  ExamAttemptIdParamSchema,
  ExamIdParamSchema,
  ExamQuestionIdParamSchema,
  SaveExamAnswerRequestSchema,
  UserRole,
} from '@techa/shared';
import { sendSuccess } from '../../core/utils/api-response';
import { hashIpAddress } from '../auth/auth.security';
import { extractAdminActor } from '../admin/authz/permissions.middleware';
import { RequestAuditContext } from '../admin/media/media.service';
import { studentExamsService } from './student-exams.service';
import { adminExamsService } from './admin-exams.service';

const CourseSlugParamSchema = z.object({
  courseSlug: z.string().trim().min(1).max(160),
});

function getAuditContext(req: Request): RequestAuditContext {
  return {
    requestId: req.id ? String(req.id) : 'unknown',
    ipHash: hashIpAddress(req.ip),
    userAgent: req.get('user-agent') || null,
  };
}

export class ExamsController {
  // -------------------------------------------------------------------------
  // 1. Public / Student Exam Endpoints
  // -------------------------------------------------------------------------

  public getCourseExamsSummary = async (req: Request, res: Response): Promise<void> => {
    const { courseSlug } = CourseSlugParamSchema.parse({
      courseSlug: req.params.courseSlug || req.params.slug,
    });
    const userId = req.user?._id ? req.user._id.toString() : undefined;
    const data = await studentExamsService.getCourseExamsSummary(courseSlug, userId);
    sendSuccess(res, data, 200);
  };

  public getExamBriefing = async (req: Request, res: Response): Promise<void> => {
    const { examId } = ExamIdParamSchema.parse(req.params);
    const data = await studentExamsService.getExamBriefing(req.user._id.toString(), examId);
    sendSuccess(res, data, 200);
  };

  public startExamAttempt = async (req: Request, res: Response): Promise<void> => {
    const { examId } = ExamIdParamSchema.parse(req.params);
    const data = await studentExamsService.startExamAttempt(req.user._id.toString(), examId);
    sendSuccess(res, data, 201);
  };

  public getExamAttempt = async (req: Request, res: Response): Promise<void> => {
    const { attemptId } = ExamAttemptIdParamSchema.parse(req.params);
    const roles: UserRole[] = Array.isArray(req.user?.roles) ? req.user.roles : [];
    const data = await studentExamsService.getExamAttempt(
      req.user._id.toString(),
      roles,
      attemptId
    );
    sendSuccess(res, data, 200);
  };

  public saveAttemptAnswer = async (req: Request, res: Response): Promise<void> => {
    const { attemptId } = ExamAttemptIdParamSchema.parse(req.params);
    const dto = SaveExamAnswerRequestSchema.parse(req.body);
    const data = await studentExamsService.saveAttemptAnswer(
      req.user._id.toString(),
      attemptId,
      dto
    );
    sendSuccess(res, data, 200);
  };

  public submitExamAttempt = async (req: Request, res: Response): Promise<void> => {
    const { attemptId } = ExamAttemptIdParamSchema.parse(req.params);
    const data = await studentExamsService.submitExamAttempt(req.user._id.toString(), attemptId);
    sendSuccess(res, data, 200);
  };

  public getAccountExams = async (req: Request, res: Response): Promise<void> => {
    const query = AccountExamsQuerySchema.parse(req.query);
    const data = await studentExamsService.getAccountExams(req.user._id.toString(), query);
    sendSuccess(res, data, 200);
  };

  // -------------------------------------------------------------------------
  // 2. Admin Exam, Question Bank, Bulk Import & Analytics Endpoints
  // -------------------------------------------------------------------------

  public listAdminExams = async (req: Request, res: Response): Promise<void> => {
    const query = AdminExamListQuerySchema.parse(req.query);
    const data = await adminExamsService.listExams(query);
    sendSuccess(res, data, 200);
  };

  public getAdminExam = async (req: Request, res: Response): Promise<void> => {
    const { examId } = ExamIdParamSchema.parse({ examId: req.params.examId || req.params.id });
    const data = await adminExamsService.getExam(examId);
    sendSuccess(res, data, 200);
  };

  public createAdminExam = async (req: Request, res: Response): Promise<void> => {
    const dto = AdminCreateExamDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const data = await adminExamsService.createExam(dto, actor, getAuditContext(req));
    sendSuccess(res, data, 201);
  };

  public updateAdminExam = async (req: Request, res: Response): Promise<void> => {
    const { examId } = ExamIdParamSchema.parse({ examId: req.params.examId || req.params.id });
    const dto = AdminUpdateExamDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const data = await adminExamsService.updateExam(examId, dto, actor, getAuditContext(req));
    sendSuccess(res, data, 200);
  };

  public deleteAdminExam = async (req: Request, res: Response): Promise<void> => {
    const { examId } = ExamIdParamSchema.parse({ examId: req.params.examId || req.params.id });
    const actor = extractAdminActor(req);
    const data = await adminExamsService.deleteExam(examId, actor, getAuditContext(req));
    sendSuccess(res, data, 200);
  };

  public listAdminExamQuestions = async (req: Request, res: Response): Promise<void> => {
    const { examId } = ExamIdParamSchema.parse(req.params);
    const data = await adminExamsService.listQuestions(examId);
    sendSuccess(res, data, 200);
  };

  public createAdminExamQuestion = async (req: Request, res: Response): Promise<void> => {
    const { examId } = ExamIdParamSchema.parse(req.params);
    const dto = AdminCreateExamQuestionDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const data = await adminExamsService.createQuestion(examId, dto, actor, getAuditContext(req));
    sendSuccess(res, data, 201);
  };

  public updateAdminExamQuestion = async (req: Request, res: Response): Promise<void> => {
    const { questionId } = ExamQuestionIdParamSchema.parse(req.params);
    const dto = AdminUpdateExamQuestionDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const data = await adminExamsService.updateQuestion(
      questionId,
      dto,
      actor,
      getAuditContext(req)
    );
    sendSuccess(res, data, 200);
  };

  public deleteAdminExamQuestion = async (req: Request, res: Response): Promise<void> => {
    const { questionId } = ExamQuestionIdParamSchema.parse(req.params);
    const actor = extractAdminActor(req);
    const data = await adminExamsService.deleteQuestion(questionId, actor, getAuditContext(req));
    sendSuccess(res, data, 200);
  };

  public bulkImportAdminExamQuestions = async (req: Request, res: Response): Promise<void> => {
    const { examId } = ExamIdParamSchema.parse(req.params);
    const dto = AdminBulkImportQuestionsDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const data = await adminExamsService.bulkImportQuestions(
      examId,
      dto.questions,
      actor,
      getAuditContext(req)
    );
    sendSuccess(res, data, 201);
  };

  public getAdminExamAnalytics = async (req: Request, res: Response): Promise<void> => {
    const { examId } = ExamIdParamSchema.parse(req.params);
    const query = AdminExamAnalyticsQuerySchema.parse(req.query);
    const data = await adminExamsService.getExamAnalytics(examId, query);
    sendSuccess(res, data, 200);
  };

  public grantAdminExamAttempt = async (req: Request, res: Response): Promise<void> => {
    const { examId } = ExamIdParamSchema.parse(req.params);
    const dto = AdminGrantExtraAttemptDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const data = await adminExamsService.grantExtraAttempt(examId, dto, actor, getAuditContext(req));
    sendSuccess(res, data, 200);
  };
}

export const examsController = new ExamsController();
