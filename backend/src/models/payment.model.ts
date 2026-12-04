import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';
import {
  PAYMENT_GATEWAYS,
  PAYMENT_STATUSES,
  PaymentGateway,
  PaymentStatus,
} from '@techa/shared';

export interface PaymentRaw {
  _id: Types.ObjectId;
  orderId: Types.ObjectId;
  userId: Types.ObjectId;
  gateway: PaymentGateway;
  amountToman: number;
  amountRial: number;
  resNum: string;
  token?: string | null;
  gatewayUrl?: string | null;
  refNum?: string;
  rrn?: string | null;
  traceNo?: string | null;
  maskedCardPan?: string | null;
  hashedCardPan?: string | null;
  status: PaymentStatus;
  gatewayStatusCode?: string | null;
  gatewayState?: string | null;
  gatewayMessage?: string | null;
  rawCallbackPayload?: Record<string, unknown> | null;
  rawVerifyResponse?: Record<string, unknown> | null;
  rawReverseResponse?: Record<string, unknown> | null;
  verifiedAt?: Date | null;
  reversedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type PaymentDocument = HydratedDocument<PaymentRaw>;

const PaymentSchema = new Schema<PaymentRaw>(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    gateway: {
      type: String,
      enum: PAYMENT_GATEWAYS,
      required: true,
      default: 'sep',
    },
    amountToman: {
      type: Number,
      required: true,
      min: 0,
    },
    amountRial: {
      type: Number,
      required: true,
      min: 0,
    },
    resNum: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 64,
    },
    token: {
      type: String,
      trim: true,
      maxlength: 200,
      default: null,
    },
    gatewayUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    // IMPORTANT: Keep undefined when absent so unique partial index prevents RefNum double-spending
    refNum: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    rrn: {
      type: String,
      trim: true,
      maxlength: 64,
      default: null,
    },
    traceNo: {
      type: String,
      trim: true,
      maxlength: 64,
      default: null,
    },
    maskedCardPan: {
      type: String,
      trim: true,
      maxlength: 64,
      default: null,
    },
    hashedCardPan: {
      type: String,
      trim: true,
      maxlength: 128,
      default: null,
    },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      required: true,
      default: 'pending',
      index: true,
    },
    gatewayStatusCode: {
      type: String,
      trim: true,
      maxlength: 64,
      default: null,
    },
    gatewayState: {
      type: String,
      trim: true,
      maxlength: 80,
      default: null,
    },
    gatewayMessage: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    rawCallbackPayload: {
      type: Schema.Types.Mixed,
      default: null,
    },
    rawVerifyResponse: {
      type: Schema.Types.Mixed,
      default: null,
    },
    rawReverseResponse: {
      type: Schema.Types.Mixed,
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    reversedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'payments',
    timestamps: true,
  }
);

// Anti-Double-Spending: Strict uniqueness on non-empty RefNum (SEP digital receipt)
PaymentSchema.index(
  { refNum: 1 },
  {
    unique: true,
    partialFilterExpression: { refNum: { $type: 'string', $gt: '' } },
  }
);
PaymentSchema.index({ orderId: 1, createdAt: -1 });
PaymentSchema.index({ status: 1, createdAt: -1 });

export const PaymentModel: Model<PaymentRaw> =
  (mongoose.models?.Payment as Model<PaymentRaw>) || model<PaymentRaw>('Payment', PaymentSchema);
