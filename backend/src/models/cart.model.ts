import mongoose, { Schema, model, Model, HydratedDocument, Types } from 'mongoose';

export interface CartItemRaw {
  courseId: Types.ObjectId;
  addedAt: Date;
}

export interface CartRaw {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  items: CartItemRaw[];
  createdAt: Date;
  updatedAt: Date;
}

export type CartDocument = HydratedDocument<CartRaw>;

const CartItemSchema = new Schema<CartItemRaw>(
  {
    courseId: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
    },
    addedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false }
);

const CartSchema = new Schema<CartRaw>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    items: {
      type: [CartItemSchema],
      default: [],
    },
  },
  {
    collection: 'carts',
    timestamps: true,
  }
);

export const CartModel: Model<CartRaw> =
  (mongoose.models?.Cart as Model<CartRaw>) || model<CartRaw>('Cart', CartSchema);
