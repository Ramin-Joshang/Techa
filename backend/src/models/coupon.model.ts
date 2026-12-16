import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import { COUPON_TYPES, CouponType } from '@techa/shared';

export interface CouponRaw {
  _id: Types.ObjectId;
  code: string;
  description: string;
  type: CouponType;
  value: number;
  maxDiscountAmount?: number | null;
  minOrderAmount: number;
  usageLimit?: number | null;
  usedCount: number;
  perUserLimit: number;
  applicableCourseIds: Types.ObjectId[];
  restrictedUserId?: Types.ObjectId | null;
  startsAt?: Date | null;
  expiresAt?: Date | null;
  isActive: boolean;
  createdBy?: Types.ObjectId | null;
  updatedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export type CouponDocument = HydratedDocument<CouponRaw>;

const CouponSchema = new Schema<CouponRaw>(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      minlength: 3,
      maxlength: 40,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    type: {
      type: String,
      enum: COUPON_TYPES,
      required: true,
    },
    value: {
      type: Number,
      required: true,
      min: 1,
    },
    maxDiscountAmount: {
      type: Number,
      default: null,
      min: 0,
    },
    minOrderAmount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    usageLimit: {
      type: Number,
      default: null,
      min: 1,
    },
    usedCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    perUserLimit: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },
    applicableCourseIds: {
      type: [Schema.Types.ObjectId],
      ref: 'Course',
      default: [],
    },
    restrictedUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    startsAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    collection: 'coupons',
    timestamps: true,
  }
);

CouponSchema.index({ isActive: 1, expiresAt: 1 });

export const CouponModel: Model<CouponRaw> =
  (mongoose.models?.Coupon as Model<CouponRaw>) || model<CouponRaw>('Coupon', CouponSchema);
