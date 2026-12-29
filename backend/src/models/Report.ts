import mongoose, { Document, Schema } from 'mongoose';
import {
  MODERATION_STATUSES,
  ModerationStatus,
  REPORT_CATEGORIES,
  ReportCategory,
  URGENCY_LEVELS,
  UrgencyLevel
} from '../utils/transitions';
import { GeoPoint } from '../utils/geo';

export interface IPhotoMeta {
  filename: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface IReport extends Document {
  _id: mongoose.Types.ObjectId;
  reportCode?: string;
  reporterId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  category: ReportCategory;
  subcategory?: string;
  urgency: UrgencyLevel;
  approximateLocation: string;
  publicAreaLabel: string;
  isSensitiveLocation: boolean;
  approximateRadiusMeters: number;
  privateLocation: GeoPoint;
  publicLocation: GeoPoint;
  photo?: IPhotoMeta;
  moderationStatus: ModerationStatus;
  moderationRemarks?: string;
  moderatedBy?: mongoose.Types.ObjectId;
  moderatedAt?: Date;
  linkedIssueId?: mongoose.Types.ObjectId;
  duplicateOfIssueId?: mongoose.Types.ObjectId;
  isFlagged: boolean;
  flagReason?: string;
  aiSummary?: string;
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

const photoMetaSchema = new Schema<IPhotoMeta>(
  {
    filename: { type: String, required: true },
    originalName: { type: String, required: true, maxlength: 200 },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true }
  },
  { _id: false }
);

const reportSchema = new Schema<IReport>(
  {
    reportCode: {
      type: String,
      unique: true,
      sparse: true,
      index: true
    },
    reporterId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 140
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 15,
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
      default: 'Medium',
      required: true,
      index: true
    },
    approximateLocation: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 200
    },
    publicAreaLabel: {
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
    // Precise coordinates are NEVER selected by default to avoid accidental leakage
    privateLocation: {
      type: geoPointSchema,
      required: true,
      select: false
    },
    publicLocation: {
      type: geoPointSchema,
      required: true
    },
    photo: {
      type: photoMetaSchema,
      required: false
    },
    moderationStatus: {
      type: String,
      enum: MODERATION_STATUSES,
      default: 'Pending',
      required: true,
      index: true
    },
    moderationRemarks: {
      type: String,
      trim: true,
      maxlength: 1000
    },
    moderatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User'
    },
    moderatedAt: {
      type: Date
    },
    linkedIssueId: {
      type: Schema.Types.ObjectId,
      ref: 'Issue',
      index: true
    },
    duplicateOfIssueId: {
      type: Schema.Types.ObjectId,
      ref: 'Issue'
    },
    isFlagged: {
      type: Boolean,
      default: false,
      index: true
    },
    flagReason: {
      type: String,
      trim: true,
      maxlength: 500
    },
    aiSummary: {
      type: String,
      trim: true,
      maxlength: 400
    }
  },
  {
    timestamps: true
  }
);

reportSchema.index({ publicLocation: '2dsphere' });
reportSchema.index({ privateLocation: '2dsphere' });
reportSchema.index({ reporterId: 1, createdAt: -1 });
reportSchema.index({ moderationStatus: 1, createdAt: -1 });
reportSchema.index({ title: 'text', description: 'text', approximateLocation: 'text' });

export const Report = mongoose.model<IReport>('Report', reportSchema);
