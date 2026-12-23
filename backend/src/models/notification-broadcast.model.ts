import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  NOTIFICATION_TARGET_TYPES,
  NOTIFICATION_TYPES,
  NotificationTargetType,
  NotificationType,
  RoadmapNodeLevel,
  ROADMAP_NODE_LEVELS,
  USER_ROLES,
  UserRole,
} from '@techa/shared';

export interface NotificationTargetMetaRaw {
  userIds?: Types.ObjectId[];
  courseId?: Types.ObjectId | null;
  courseTitle?: string | null;
  role?: UserRole | null;
  placementLevel?: RoadmapNodeLevel | null;
}

export interface NotificationMetadataRaw {
  couponCode?: string | null;
  discountPercent?: number | null;
  expiresAt?: Date | null;
  courseId?: Types.ObjectId | null;
  courseSlug?: string | null;
  attemptId?: Types.ObjectId | null;
  orderId?: Types.ObjectId | null;
  exerciseId?: Types.ObjectId | null;
}

export interface NotificationBroadcastRaw {
  _id: Types.ObjectId;
  title: string;
  message: string;
  type: NotificationType;
  actionUrl?: string | null;
  actionLabel?: string | null;
  metadata?: NotificationMetadataRaw | null;
  targetType: NotificationTargetType;
  targetMeta: NotificationTargetMetaRaw;
  recipientCount: number;
  createdBy: Types.ObjectId;
  createdAt: Date;
}

export type NotificationBroadcastDocument = HydratedDocument<NotificationBroadcastRaw>;

const NotificationBroadcastMetadataSchema = new Schema<NotificationMetadataRaw>(
  {
    couponCode: { type: String, trim: true, uppercase: true, maxlength: 40, default: null },
    discountPercent: { type: Number, min: 1, max: 100, default: null },
    expiresAt: { type: Date, default: null },
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', default: null },
    courseSlug: { type: String, trim: true, maxlength: 140, default: null },
    attemptId: { type: Schema.Types.ObjectId, ref: 'PlacementAttempt', default: null },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', default: null },
    exerciseId: { type: Schema.Types.ObjectId, ref: 'Exercise', default: null },
  },
  { _id: false }
);

const NotificationTargetMetaSchema = new Schema<NotificationTargetMetaRaw>(
  {
    userIds: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', default: null },
    courseTitle: { type: String, trim: true, maxlength: 200, default: null },
    role: { type: String, enum: [...USER_ROLES, null], default: null },
    placementLevel: { type: String, enum: [...ROADMAP_NODE_LEVELS, null], default: null },
  },
  { _id: false }
);

export const NotificationBroadcastSchema = new Schema<NotificationBroadcastRaw>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
      default: 'announcement',
    },
    actionUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    actionLabel: {
      type: String,
      trim: true,
      maxlength: 80,
      default: null,
    },
    metadata: {
      type: NotificationBroadcastMetadataSchema,
      default: null,
    },
    targetType: {
      type: String,
      enum: NOTIFICATION_TARGET_TYPES,
      required: true,
    },
    targetMeta: {
      type: NotificationTargetMetaSchema,
      required: true,
      default: () => ({}),
    },
    recipientCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'notification_broadcasts',
    timestamps: false,
  }
);

NotificationBroadcastSchema.index({ createdAt: -1 });

export const NotificationBroadcastModel: Model<NotificationBroadcastRaw> =
  (mongoose.models?.NotificationBroadcast as Model<NotificationBroadcastRaw>) ||
  model<NotificationBroadcastRaw>('NotificationBroadcast', NotificationBroadcastSchema);
