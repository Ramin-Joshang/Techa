import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import { ORDER_STATUSES, OrderStatus } from '@techa/shared';

export interface OrderItemSnapshotRaw {
  courseId: Types.ObjectId;
  courseSlug: string;
  courseTitle: string;
  originalPrice: number;
  paidPrice: number;
}

export interface OrderRaw {
  _id: Types.ObjectId;
  orderNumber: string;
  userId: Types.ObjectId;
  items: OrderItemSnapshotRaw[];
  subtotalAmount: number;
  courseDiscountAmount: number;
  couponId?: Types.ObjectId | null;
  couponCode?: string | null;
  couponDiscountAmount: number;
  finalAmount: number;
  status: OrderStatus;
  paidAt?: Date | null;
  cancelledAt?: Date | null;
  refundedAt?: Date | null;
  adminNote?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type OrderDocument = HydratedDocument<OrderRaw>;

const OrderItemSnapshotSchema = new Schema<OrderItemSnapshotRaw>(
  {
    courseId: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
    },
    courseSlug: {
      type: String,
      required: true,
      trim: true,
    },
    courseTitle: {
      type: String,
      required: true,
      trim: true,
    },
    originalPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    paidPrice: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const OrderSchema = new Schema<OrderRaw>(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    items: {
      type: [OrderItemSnapshotSchema],
      required: true,
      validate: {
        validator: (items: OrderItemSnapshotRaw[]) => Array.isArray(items) && items.length > 0,
        message: 'Order must contain at least one course item',
      },
    },
    subtotalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    courseDiscountAmount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    couponId: {
      type: Schema.Types.ObjectId,
      ref: 'Coupon',
      default: null,
    },
    couponCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: null,
    },
    couponDiscountAmount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    finalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      required: true,
      default: 'pending',
      index: true,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    refundedAt: {
      type: Date,
      default: null,
    },
    adminNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null,
    },
  },
  {
    collection: 'orders',
    timestamps: true,
  }
);

OrderSchema.index({ userId: 1, createdAt: -1 });
OrderSchema.index({ status: 1, createdAt: -1 });
OrderSchema.index({ userId: 1, couponId: 1, status: 1 });

export const OrderModel: Model<OrderRaw> =
  (mongoose.models?.Order as Model<OrderRaw>) || model<OrderRaw>('Order', OrderSchema);
