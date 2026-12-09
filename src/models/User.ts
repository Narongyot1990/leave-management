import mongoose, { Schema, Document, Model } from 'mongoose';
import { PERFORMANCE_TIERS, type PerformanceTier } from '@/lib/profile-tier';
import type { LeaderPermissionKey } from '@/lib/leader-permissions';

export type DriverStatus = 'pending' | 'active';

export interface IUser extends Document {
  lineUserId: string;
  linePublicId?: string;
  lineDisplayName: string;
  lineProfileImage?: string;
  performanceTier: PerformanceTier;
  performancePoints: number;
  performanceLevel: number;
  name?: string;
  surname?: string;
  phone?: string;
  employeeId?: string;
  startDate?: string;
  branch?: string;
  role: 'driver' | 'leader' | 'admin';
  status: DriverStatus;
  vacationDays: number;
  sickDays: number;
  personalDays: number;
  unpaidDays: number;
  lastSeen?: Date;
  isOnline?: boolean;
  idCardImageUrl?: string;
  idCardNumber?: string;
  idCardTitleTh?: string;
  idCardFirstNameTh?: string;
  idCardLastNameTh?: string;
  idCardFirstNameEn?: string;
  idCardLastNameEn?: string;
  idCardDob?: string;
  idCardAddress?: string;
  idCardIssueDate?: string;
  idCardExpiryDate?: string;
  driverLicenseImageUrl?: string;
  licenseNumber?: string;
  licenseType?: string;
  licenseIssueDate?: string;
  licenseExpiryDate?: string;
  selfieImageUrl?: string;
  documentsUpdatedAt?: Date;
  /** Only meaningful when role === 'leader'. See src/lib/leader-permissions.ts. */
  permissionMode?: 'default' | 'custom';
  permissions?: Partial<Record<LeaderPermissionKey, boolean>>;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    lineUserId: { type: String, required: true, unique: true },
    linePublicId: { type: String },
    lineDisplayName: { type: String, required: true },
    lineProfileImage: { type: String },
    performanceTier: { type: String, enum: PERFORMANCE_TIERS, default: 'standard' },
    performancePoints: { type: Number, default: 0 },
    performanceLevel: { type: Number, default: 1 },
    name: { type: String },
    surname: { type: String },
    phone: { type: String },
    employeeId: { type: String },
    startDate: { type: String },
    branch: { type: String, default: undefined },
    role: { type: String, enum: ['driver', 'leader', 'admin'], default: 'driver' },
    status: { type: String, enum: ['pending', 'active'], default: 'pending' },
    vacationDays: { type: Number, default: 10 },
    sickDays: { type: Number, default: 10 },
    personalDays: { type: Number, default: 5 },
    unpaidDays: { type: Number, default: 3 },
    lastSeen: { type: Date },
    isOnline: { type: Boolean, default: false },
    idCardImageUrl: { type: String },
    idCardNumber: { type: String },
    idCardTitleTh: { type: String },
    idCardFirstNameTh: { type: String },
    idCardLastNameTh: { type: String },
    idCardFirstNameEn: { type: String },
    idCardLastNameEn: { type: String },
    idCardDob: { type: String },
    idCardAddress: { type: String },
    idCardIssueDate: { type: String },
    idCardExpiryDate: { type: String },
    driverLicenseImageUrl: { type: String },
    licenseNumber: { type: String },
    licenseType: { type: String },
    licenseIssueDate: { type: String },
    licenseExpiryDate: { type: String },
    selfieImageUrl: { type: String },
    documentsUpdatedAt: { type: Date },
    permissionMode: { type: String, enum: ['default', 'custom'], default: 'default' },
    permissions: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

export const User: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
