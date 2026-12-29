import mongoose, { Document, Schema } from 'mongoose';

export interface IIssueFollow extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  issueId: mongoose.Types.ObjectId;
  createdAt: Date;
}

const issueFollowSchema = new Schema<IIssueFollow>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    issueId: {
      type: Schema.Types.ObjectId,
      ref: 'Issue',
      required: true,
      index: true
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false }
  }
);

issueFollowSchema.index({ userId: 1, issueId: 1 }, { unique: true });

export const IssueFollow = mongoose.model<IIssueFollow>('IssueFollow', issueFollowSchema);
