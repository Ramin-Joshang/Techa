import { Types } from 'mongoose';
import {
  AdminContentReportListQuery,
  AdminContentReportStatsDto,
  AdminUpdateContentReportDto,
  CONTENT_REPORT_CATEGORIES,
  ContentReportCategory,
  ContentReportItemDto,
  CreateContentReportDto,
} from '@techa/shared';
import { ContentReportModel, ContentReportRaw } from '../../models/content-report.model';
import { CourseModel } from '../../models/course.model';
import { LessonModel } from '../../models/lesson.model';
import { UserModel } from '../../models/user.model';
import { BadRequestError, DatabaseUnavailableError, NotFoundError } from '../../core/errors/app-error';
import { isDatabaseConnected } from '../../core/database/database-status';
import { escapeRegex } from '../../core/utils/regex';
import { logger } from '../../core/logger/logger';
import { AuthenticatedAdminActor } from '../admin/authz/permissions.middleware';
import { RequestAuditContext } from '../admin/media/media.service';
import { adminAuditService } from '../admin/audit/audit.service';

export function sanitizeReportPageUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    throw new BadRequestError('آدرس صفحه نامعتبر است.');
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    throw new BadRequestError('آدرس صفحه مجاز نیست.');
  }
  if (trimmed.startsWith('/') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed.slice(0, 500);
  }
  throw new BadRequestError('آدرس صفحه باید با / یا http(s):// شروع شود.');
}

function maskPhone(phone?: string | null): string | null {
  if (!phone) return null;
  const clean = phone.trim();
  if (clean.length < 7) return clean;
  return `${clean.slice(0, 4)}***${clean.slice(-4)}`;
}

export class ContentReportsService {
  private ensureDb(): void {
    if (!isDatabaseConnected() && process.env.NODE_ENV === 'production') {
      throw new DatabaseUnavailableError('پایگاه داده در دسترس نیست.');
    }
  }

  private async safeRecordAudit(
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext,
    action: 'update' | 'delete',
    resourceId: string,
    changedFields: string[],
    changeSummary: string
  ): Promise<void> {
    try {
      await adminAuditService.record({
        actorUserId: actor.userId,
        actorRole: actor.primaryRole,
        action,
        resourceType: 'content_report',
        resourceId,
        requestId: auditCtx.requestId,
        changedFields,
        changeSummary,
        ipHash: auditCtx.ipHash,
        userAgent: auditCtx.userAgent,
      });
    } catch (err) {
      logger.warn({ err }, '[ContentReportsService] Failed to record audit log');
    }
  }

  private async enrichReports(docs: ContentReportRaw[]): Promise<ContentReportItemDto[]> {
    if (!docs || docs.length === 0) return [];

    const courseIds = new Set<string>();
    const lessonIds = new Set<string>();
    const userIds = new Set<string>();

    for (const d of docs) {
      if (d.courseId) courseIds.add(d.courseId.toString());
      if (d.lessonId) lessonIds.add(d.lessonId.toString());
      if (d.reporterUserId) userIds.add(d.reporterUserId.toString());
      if (d.resolvedBy) userIds.add(d.resolvedBy.toString());
    }

    const [courses, lessons, users] = await Promise.all([
      CourseModel.find(
        { _id: { $in: Array.from(courseIds).map((id) => new Types.ObjectId(id)) } },
        { _id: 1, title: 1, slug: 1 }
      ).lean(),
      LessonModel.find(
        { _id: { $in: Array.from(lessonIds).map((id) => new Types.ObjectId(id)) } },
        { _id: 1, title: 1, slug: 1 }
      ).lean(),
      userIds.size > 0
        ? UserModel.find(
            { _id: { $in: Array.from(userIds).map((id) => new Types.ObjectId(id)) } },
            { _id: 1, firstName: 1, lastName: 1, phoneNumber: 1, phoneE164: 1 }
          ).lean()
        : Promise.resolve([]),
    ]);

    const courseMap = new Map<string, { title: string; slug: string }>();
    for (const c of courses || []) {
      courseMap.set(c._id.toString(), { title: c.title, slug: c.slug });
    }

    const lessonMap = new Map<string, { title: string; slug: string }>();
    for (const l of lessons || []) {
      lessonMap.set(l._id.toString(), { title: l.title, slug: l.slug });
    }

    const userMap = new Map<string, { name: string | null; phoneMasked: string | null }>();
    for (const u of users as Array<{
      _id: Types.ObjectId;
      firstName?: string;
      lastName?: string;
      phoneNumber?: string;
      phoneE164?: string;
    }>) {
      const fullName = `${u.firstName || ''} ${u.lastName || ''}`.trim();
      userMap.set(u._id.toString(), {
        name: fullName || null,
        phoneMasked: maskPhone(u.phoneE164 || u.phoneNumber || null),
      });
    }

    return docs.map((d) => {
      const course = courseMap.get(d.courseId.toString());
      const lesson = lessonMap.get(d.lessonId.toString());
      const reporter = d.reporterUserId ? userMap.get(d.reporterUserId.toString()) : undefined;
      const resolver = d.resolvedBy ? userMap.get(d.resolvedBy.toString()) : undefined;

      return {
        id: d._id.toString(),
        courseId: d.courseId.toString(),
        courseTitle: course?.title || 'دوره حذف‌شده',
        courseSlug: course?.slug || '',
        lessonId: d.lessonId.toString(),
        lessonTitle: lesson?.title || 'درس حذف‌شده',
        lessonSlug: lesson?.slug || '',
        blockId: d.blockId || null,
        pageUrl: d.pageUrl,
        reporterUserId: d.reporterUserId ? d.reporterUserId.toString() : null,
        reporterName: reporter?.name || null,
        reporterPhoneMasked: reporter?.phoneMasked || null,
        category: d.category,
        description: d.description,
        selectedSnippet: d.selectedSnippet || null,
        status: d.status,
        adminNote: d.adminNote || null,
        resolvedBy: d.resolvedBy ? d.resolvedBy.toString() : null,
        resolvedByName: resolver?.name || null,
        resolvedAt: d.resolvedAt ? new Date(d.resolvedAt).toISOString() : null,
        createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : new Date().toISOString(),
        updatedAt: d.updatedAt ? new Date(d.updatedAt).toISOString() : new Date().toISOString(),
      };
    });
  }

  /**
   * Public endpoint: creates a new content error/improvement report for a lesson.
   */
  public async createReport(
    dto: CreateContentReportDto,
    reporterUserId?: string | null
  ): Promise<{ id: string; status: 'open'; createdAt: string }> {
    this.ensureDb();

    const safePageUrl = sanitizeReportPageUrl(dto.pageUrl);
    const courseObjectId = new Types.ObjectId(dto.courseId);
    const lessonObjectId = new Types.ObjectId(dto.lessonId);

    const lesson = await LessonModel.findOne(
      { _id: lessonObjectId, courseId: courseObjectId },
      { _id: 1, courseId: 1 }
    ).lean();

    if (!lesson) {
      throw new NotFoundError('درس یا دوره مورد نظر یافت نشد.');
    }

    const created = await ContentReportModel.create({
      courseId: courseObjectId,
      lessonId: lessonObjectId,
      blockId: dto.blockId?.trim() || null,
      pageUrl: safePageUrl,
      reporterUserId:
        reporterUserId && Types.ObjectId.isValid(reporterUserId)
          ? new Types.ObjectId(reporterUserId)
          : null,
      category: dto.category,
      description: dto.description.trim(),
      selectedSnippet: dto.selectedSnippet?.trim() || null,
      status: 'open',
      adminNote: null,
      resolvedBy: null,
      resolvedAt: null,
    });

    return {
      id: created._id.toString(),
      status: 'open',
      createdAt: created.createdAt ? created.createdAt.toISOString() : new Date().toISOString(),
    };
  }

  /**
   * Admin: KPI summary counters for content reports queue & sidebar badge.
   */
  public async getAdminStats(): Promise<AdminContentReportStatsDto> {
    this.ensureDb();

    const [statusAgg, categoryAgg] = await Promise.all([
      ContentReportModel.aggregate<{ _id: string; count: number }>([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      ContentReportModel.aggregate<{ _id: ContentReportCategory; count: number }>([
        { $group: { _id: '$category', count: { $sum: 1 } } },
      ]),
    ]);

    const statusCounts: Record<string, number> = {};
    let total = 0;
    for (const row of statusAgg || []) {
      statusCounts[row._id] = row.count;
      total += row.count;
    }

    const byCategory: Record<ContentReportCategory, number> = {
      typo: 0,
      outdated_code: 0,
      needs_simplification: 0,
      broken_example: 0,
      other: 0,
    };
    for (const row of categoryAgg || []) {
      if ((CONTENT_REPORT_CATEGORIES as readonly string[]).includes(row._id)) {
        byCategory[row._id] = row.count;
      }
    }

    return {
      total,
      openCount: statusCounts.open || 0,
      inProgressCount: statusCounts.in_progress || 0,
      resolvedCount: statusCounts.resolved || 0,
      dismissedCount: statusCounts.dismissed || 0,
      byCategory,
    };
  }

  /**
   * Admin: Paginated & filterable list of content reports.
   */
  public async listAdminReports(query: AdminContentReportListQuery): Promise<{
    items: ContentReportItemDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    this.ensureDb();

    const filter: Record<string, unknown> = {};
    if (query.status) filter.status = query.status;
    if (query.category) filter.category = query.category;
    if (query.courseId) filter.courseId = new Types.ObjectId(query.courseId);
    if (query.lessonId) filter.lessonId = new Types.ObjectId(query.lessonId);

    if (query.q && query.q.trim().length > 0) {
      const regex = new RegExp(escapeRegex(query.q.trim()), 'i');
      filter.$or = [
        { description: { $regex: regex } },
        { selectedSnippet: { $regex: regex } },
        { adminNote: { $regex: regex } },
        { pageUrl: { $regex: regex } },
      ];
    }

    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const [total, docs] = await Promise.all([
      ContentReportModel.countDocuments(filter),
      ContentReportModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean<ContentReportRaw[]>(),
    ]);

    const items = await this.enrichReports(docs || []);
    const totalPages = Math.ceil((total || 0) / limit) || 1;

    return {
      items,
      total: total || 0,
      page,
      limit,
      totalPages,
    };
  }

  /**
   * Admin: Update status and/or adminNote of a content report.
   */
  public async updateAdminReport(
    reportId: string,
    dto: AdminUpdateContentReportDto,
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext
  ): Promise<ContentReportItemDto> {
    this.ensureDb();

    const report = await ContentReportModel.findById(reportId);
    if (!report) {
      throw new NotFoundError('گزارش محتوا یافت نشد.');
    }

    const changedFields: string[] = [];

    if (dto.status !== undefined && dto.status !== report.status) {
      report.status = dto.status;
      changedFields.push('status');
      if (dto.status === 'resolved' || dto.status === 'dismissed') {
        report.resolvedBy = new Types.ObjectId(actor.userId);
        report.resolvedAt = new Date();
      } else {
        report.resolvedBy = null;
        report.resolvedAt = null;
      }
    }

    if (dto.adminNote !== undefined) {
      const nextNote = dto.adminNote ? dto.adminNote.trim() : null;
      if (nextNote !== (report.adminNote || null)) {
        report.adminNote = nextNote;
        changedFields.push('adminNote');
      }
    }

    await report.save();

    await this.safeRecordAudit(
      actor,
      auditCtx,
      'update',
      reportId,
      changedFields,
      `Updated content report ${reportId} (status=${report.status})`
    );

    const [enriched] = await this.enrichReports([report.toObject() as ContentReportRaw]);
    return enriched;
  }

  /**
   * Admin: Delete a content report.
   */
  public async deleteAdminReport(
    reportId: string,
    actor: AuthenticatedAdminActor,
    auditCtx: RequestAuditContext
  ): Promise<{ deleted: boolean; id: string }> {
    this.ensureDb();

    const deleted = await ContentReportModel.findByIdAndDelete(reportId).lean();
    if (!deleted) {
      throw new NotFoundError('گزارش محتوا یافت نشد.');
    }

    await this.safeRecordAudit(
      actor,
      auditCtx,
      'delete',
      reportId,
      ['id'],
      `Deleted content report ${reportId}`
    );

    return { deleted: true, id: reportId };
  }
}

export const contentReportsService = new ContentReportsService();
