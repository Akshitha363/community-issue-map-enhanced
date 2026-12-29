import mongoose, { Document, Schema } from 'mongoose';

export type ResolutionVerdict = 'CONFIRMED_RESOLVED' | 'STILL_EXISTS';

export interface IResolutionFeedback extends Document {
  _id: mongoose.Types.ObjectId;
  issueId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  verdict: ResolutionVerdict;
  comment?: string;
  reopenRequested: boolean;
  reopenReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const resolutionFeedbackSchema = new Schema<IResolutionFeedback>(
  {
    issueId: {
      type: Schema.Types.ObjectId,
      ref: 'Issue',
      required: true,
      index: true
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    verdict: {
      type: String,
      enum: ['CONFIRMED_RESOLVED', 'STILL_EXISTS'],
      required: true
    },
    comment: {
      type: String,
      trim: true,
      maxlength: 600
    },
    reopenRequested: {
      type: Boolean,
      default: false,
      index: true
    },
    reopenReason: {
      type: String,
      trim: true,
      maxlength: 500
    }
  },
  {
    timestamps: true
  }
);

// One feedback record per resident per issue (can update their own verdict)
resolutionFeedbackSchema.index({ issueId: 1, userId: 1 }, { unique: true });

export const ResolutionFeedback = mongoose.model<IResolutionFeedback>(
  'ResolutionFeedback',
  resolutionFeedbackSchema
);
