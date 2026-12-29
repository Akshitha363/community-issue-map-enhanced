import mongoose, { Document, Schema } from 'mongoose';
import {
  DEPARTMENTS,
  Department,
  ISSUE_STATUSES,
  IssueStatus,
  REPORT_CATEGORIES,
  ReportCategory,
  URGENCY_LEVELS,
  UrgencyLevel
} from '../utils/transitions';
import { GeoPoint } from '../utils/geo';

export interface IIssue extends Document {
  _id: mongoose.Types.ObjectId;
  issueCode: string;
  sourceReportId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  category: ReportCategory;
  subcategory?: string;
  urgency: UrgencyLevel;
  status: IssueStatus;
  department?: Department;
  isEscalated: boolean;
  escalatedAt?: Date;
  escalationReason?: string;
  reopenRequestedCount: number;
  areaLabel: string;
  isSensitiveLocation: boolean;
  approximateRadiusMeters: number;
  location: GeoPoint;
  hasPhoto: boolean;
  photoFilename?: string;
  photoMimeType?: string;
  hasResolutionPhoto: boolean;
  resolutionPhotoFilename?: string;
  resolutionPhotoMimeType?: string;
  estimatedCompletionDate?: Date;
  aiSummary?: string;
  approvedBy: mongoose.Types.ObjectId;
  approvedAt: Date;
  assignedTo?: mongoose.Types.ObjectId;
  assignedBy?: mongoose.Types.ObjectId;
  assignedAt?: Date;
  latestRemarks?: string;
  resolutionNotes?: string;
  resolvedAt?: Date;
  duplicateCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const geoPointSchema = new Schema<GeoPoint>(
  {
    type: {
      type: String,
      enum: ['Point'],
      required: true,
      default: 'Point'
    },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator(coords: number[]) {
          return (
            Array.isArray(coords) &&
            coords.length === 2 &&
            coords[0] >= -180 &&
            coords[0] <= 180 &&
            coords[1] >= -90 &&
            coords[1] <= 90
          );
        },
        message: 'Coordinates must be [longitude, latitude] within valid WGS84 bounds.'
      }
    }
  },
  { _id: false }
);

const issueSchema = new Schema<IIssue>(
  {
    issueCode: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    // UNIQUE index enforces exactly-once issue creation per approved report
    sourceReportId: {
      type: Schema.Types.ObjectId,
      ref: 'Report',
      required: true,
      unique: true,
      index: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2500
    },
    category: {
      type: String,
      enum: REPORT_CATEGORIES,
      required: true,
      index: true
    },
    subcategory: {
      type: String,
      trim: true,
      maxlength: 80
    },
    urgency: {
      type: String,
      enum: URGENCY_LEVELS,
      required: true,
      index: true
    },
    status: {
      type: String,
      enum: ISSUE_STATUSES,
      default: 'Open',
      required: true,
      index: true
    },
    department: {
      type: String,
      enum: DEPARTMENTS,
      index: true
    },
    isEscalated: {
      type: Boolean,
      default: false,
      index: true
    },
    escalatedAt: {
      type: Date
    },
    escalationReason: {
      type: String,
      trim: true,
      maxlength: 500
    },
    reopenRequestedCount: {
      type: Number,
      default: 0,
      min: 0
    },
    areaLabel: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },
    isSensitiveLocation: {
      type: Boolean,
      default: false
    },
    approximateRadiusMeters: {
      type: Number,
      default: 250,
      min: 100,
      max: 1000
    },
    // Only generalized/approximate coordinates are ever stored on Issue
    location: {
      type: geoPointSchema,
      required: true
    },
    hasPhoto: {
      type: Boolean,
      default: false
    },
    photoFilename: {
      type: String,
      select: false
    },
    photoMimeType: {
      type: String,
      select: false
    },
    hasResolutionPhoto: {
      type: Boolean,
      default: false
    },
    resolutionPhotoFilename: {
      type: String,
      select: false
    },
    resolutionPhotoMimeType: {
      type: String,
      select: false
    },
    estimatedCompletionDate: {
      type: Date
    },
    aiSummary: {
      type: String,
      trim: true,
      maxlength: 400
    },
    approvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    approvedAt: {
      type: Date,
      required: true,
      default: Date.now
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true
    },
    assignedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User'
    },
    assignedAt: {
      type: Date
    },
    latestRemarks: {
      type: String,
      trim: true,
      maxlength: 1000
    },
    resolutionNotes: {
      type: String,
      trim: true,
      maxlength: 1500
    },
    resolvedAt: {
      type: Date
    },
    duplicateCount: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  {
    timestamps: true
  }
);

issueSchema.index({ location: '2dsphere' });
issueSchema.index({ status: 1, category: 1, createdAt: -1 });
issueSchema.index({ urgency: 1, status: 1 });
issueSchema.index({ title: 'text', description: 'text', areaLabel: 'text', issueCode: 'text' });

export const Issue = mongoose.model<IIssue>('Issue', issueSchema);
