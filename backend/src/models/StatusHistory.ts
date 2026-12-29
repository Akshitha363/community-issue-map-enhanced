import mongoose, { Document, Schema } from 'mongoose';

export type HistoryEntityType = 'Report' | 'Issue';

export interface IStatusHistory extends Document {
  _id: mongoose.Types.ObjectId;
  entityType: HistoryEntityType;
  entityId: mongoose.Types.ObjectId;
  action: string;
  previousStatus?: string;
  newStatus: string;
  actorId: mongoose.Types.ObjectId;
  actorRole: string;
  remarks?: string;
  previousAssigneeId?: mongoose.Types.ObjectId;
  newAssigneeId?: mongoose.Types.ObjectId;
  relatedIssueId?: mongoose.Types.ObjectId;
  relatedReportId?: mongoose.Types.ObjectId;
  createdAt: Date;
}

const statusHistorySchema = new Schema<IStatusHistory>(
  {
    entityType: {
      type: String,
      enum: ['Report', 'Issue'],
      required: true,
      index: true
    },
    entityId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80
    },
    previousStatus: {
      type: String,
      trim: true,
      maxlength: 40
    },
    newStatus: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    actorRole: {
      type: String,
      required: true,
      maxlength: 30
    },
    remarks: {
      type: String,
      trim: true,
      maxlength: 1000
    },
    previousAssigneeId: {
      type: Schema.Types.ObjectId,
      ref: 'User'
    },
    newAssigneeId: {
      type: Schema.Types.ObjectId,
      ref: 'User'
    },
    relatedIssueId: {
      type: Schema.Types.ObjectId,
      ref: 'Issue'
    },
    relatedReportId: {
      type: Schema.Types.ObjectId,
      ref: 'Report'
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false }
  }
);

statusHistorySchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
statusHistorySchema.index({ actorId: 1, createdAt: -1 });

export const StatusHistory = mongoose.model<IStatusHistory>('StatusHistory', statusHistorySchema);
