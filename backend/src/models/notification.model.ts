import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import { NOTIFICATION_TYPES, NotificationType } from '@techa/shared';
import { NotificationMetadataRaw } from './notification-broadcast.model';

export interface NotificationRaw {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl?: string | null;
  actionLabel?: string | null;
  metadata?: NotificationMetadataRaw | null;
  isRead: boolean;
  readAt?: Date | null;
  broadcastId?: Types.ObjectId | null;
  createdAt: Date;
}

export type NotificationDocument = HydratedDocument<NotificationRaw>;

const NotificationMetadataSchema = new Schema<NotificationMetadataRaw>(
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

export const NotificationSchema = new Schema<NotificationRaw>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
      default: 'system',
    },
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
      type: NotificationMetadataSchema,
      default: null,
    },
    isRead: {
      type: Boolean,
      required: true,
      default: false,
    },
    readAt: {
      type: Date,
      default: null,
    },
    broadcastId: {
      type: Schema.Types.ObjectId,
      ref: 'NotificationBroadcast',
      default: null,
      index: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'notifications',
    timestamps: false,
  }
);

NotificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
NotificationSchema.index({ userId: 1, createdAt: -1 });
NotificationSchema.index({ broadcastId: 1, isRead: 1 });

export const NotificationModel: Model<NotificationRaw> =
  (mongoose.models?.Notification as Model<NotificationRaw>) ||
  model<NotificationRaw>('Notification', NotificationSchema);
