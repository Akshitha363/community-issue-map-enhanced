import mongoose, { Document, Schema } from 'mongoose';
import bcrypt from 'bcrypt';
import { USER_ROLES, UserRole } from '../utils/transitions';

export interface INotificationPrefs {
  issueUpdates: boolean;
  areaAlerts: boolean;
  moderationAlerts: boolean;
}

export interface IUser extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  neighborhood?: string;
  phone?: string;
  isActive: boolean;
  notificationPrefs: INotificationPrefs;
  createdAt: Date;
  updatedAt: Date;
  comparePassword(candidate: string): Promise<boolean>;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 160,
      index: true
    },
    passwordHash: {
      type: String,
      required: true,
      select: false
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: 'resident',
      required: true,
      index: true
    },
    neighborhood: {
      type: String,
      trim: true,
      maxlength: 120
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30
    },
    isActive: {
      type: Boolean,
      default: true
    },
    notificationPrefs: {
      issueUpdates: { type: Boolean, default: true },
      areaAlerts: { type: Boolean, default: true },
      moderationAlerts: { type: Boolean, default: true }
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        return ret;
      }
    }
  }
);

userSchema.pre('validate', function normalizeEmail(next) {
  if (this.email) {
    this.email = this.email.trim().toLowerCase();
  }
  next();
});

userSchema.methods.comparePassword = async function comparePassword(
  candidate: string
): Promise<boolean> {
  return bcrypt.compare(candidate, this.passwordHash);
};

export async function hashPassword(plain: string): Promise<string> {
  const saltRounds = process.env.NODE_ENV === 'test' ? 6 : 10;
  return bcrypt.hash(plain, saltRounds);
}

export const User = mongoose.model<IUser>('User', userSchema);
