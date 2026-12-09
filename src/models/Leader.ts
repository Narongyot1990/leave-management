import mongoose, { Schema, Document, Model } from 'mongoose';
import type { LeaderPermissionKey } from '@/lib/leader-permissions';

export interface ILeader extends Document {
  email: string;
  password: string;
  name: string;
  branch?: string;
  role?: 'leader' | 'admin';
  permissionMode?: 'default' | 'custom';
  permissions?: Partial<Record<LeaderPermissionKey, boolean>>;
  createdAt: Date;
  updatedAt: Date;
}

const LeaderSchema = new Schema<ILeader>(
  {
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    name: { type: String, required: true },
    branch: { type: String },
    role: { type: String, enum: ['leader', 'admin'], default: 'leader' },
    permissionMode: { type: String, enum: ['default', 'custom'], default: 'default' },
    permissions: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

export const Leader: Model<ILeader> =
  mongoose.models.Leader || mongoose.model<ILeader>('Leader', LeaderSchema);
