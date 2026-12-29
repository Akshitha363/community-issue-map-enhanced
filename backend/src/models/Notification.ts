import mongoose, { Document, Schema } from 'mongoose';

export type NotificationType =
  | 'REPORT_SUBMITTED'
  | 'REPORT_APPROVED'
  | 'REPORT_REJECTED'
  | 'REPORT_DUPLICATE'
  | 'ISSUE_ASSIGNED'
  | 'ISSUE_STATUS_CHANGED'
  | 'ISSUE_RESOLVED'
  | 'NEW_PENDING_REPORT'
  | 'FEEDBACK_RECEIVED'
  | 'AREA_ALERT';

export interface INotification extends Document {
  _id: mongoose.Types.ObjectId;
  recipientId: mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  relatedReportId?: mongoose.Types.ObjectId;
  relatedIssueId?: mongoose.Types.ObjectId;
  link?: string;
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    recipientId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    type: {
      type: String,
      enum: [
        'REPORT_SUBMITTED',
        'REPORT_APPROVED',
        'REPORT_REJECTED',
        'REPORT_DUPLICATE',
        'ISSUE_ASSIGNED',
        'ISSUE_STATUS_CHANGED',
        'ISSUE_RESOLVED',
        'NEW_PENDING_REPORT',
        'FEEDBACK_RECEIVED',
        'AREA_ALERT'
      ],
      required: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500
    },
    relatedReportId: {
      type: Schema.Types.ObjectId,
      ref: 'Report'
    },
    relatedIssueId: {
      type: Schema.Types.ObjectId,
      ref: 'Issue'
    },
    link: {
      type: String,
      trim: true,
      maxlength: 200
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true
    },
    readAt: {
      type: Date
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false }
  }
);

notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);
