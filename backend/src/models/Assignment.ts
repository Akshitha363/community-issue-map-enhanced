import mongoose, { Document, Schema } from 'mongoose';

export type AssignmentStatus = 'Active' | 'Reassigned' | 'Completed';

export interface IAssignment extends Document {
  _id: mongoose.Types.ObjectId;
  issueId: mongoose.Types.ObjectId;
  assignedTo: mongoose.Types.ObjectId;
  assignedBy: mongoose.Types.ObjectId;
  notes?: string;
  assignmentStatus: AssignmentStatus;
  createdAt: Date;
  updatedAt: Date;
}

const assignmentSchema = new Schema<IAssignment>(
  {
    issueId: {
      type: Schema.Types.ObjectId,
      ref: 'Issue',
      required: true,
      index: true
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    assignedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000
    },
    assignmentStatus: {
      type: String,
      enum: ['Active', 'Reassigned', 'Completed'],
      default: 'Active',
      required: true,
      index: true
    }
  },
  {
    timestamps: true
  }
);

assignmentSchema.index({ issueId: 1, createdAt: -1 });

export const Assignment = mongoose.model<IAssignment>('Assignment', assignmentSchema);
