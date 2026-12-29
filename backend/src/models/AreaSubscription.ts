import mongoose, { Document, Schema } from 'mongoose';

export interface IAreaSubscription extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  areaName: string;
  normalizedArea: string;
  createdAt: Date;
}

const areaSubscriptionSchema = new Schema<IAreaSubscription>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    areaName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120
    },
    normalizedArea: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false }
  }
);

areaSubscriptionSchema.index({ userId: 1, normalizedArea: 1 }, { unique: true });
areaSubscriptionSchema.index({ normalizedArea: 1 });

export const AreaSubscription = mongoose.model<IAreaSubscription>(
  'AreaSubscription',
  areaSubscriptionSchema
);
