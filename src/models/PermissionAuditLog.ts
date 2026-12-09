import mongoose, { Schema, type Model } from 'mongoose';
import type { LeaderPermissionKey, LeaderPermissions } from '@/lib/leader-permissions';

export interface IPermissionAuditLog {
  leaderId: string;
  leaderEmail: string;
  changedBy: string;
  changedByEmail?: string;
  before: { permissionMode: 'default' | 'custom'; permissions?: Partial<Record<LeaderPermissionKey, boolean>> };
  after: { permissionMode: 'default' | 'custom'; permissions?: Partial<LeaderPermissions> };
  createdAt: Date;
}

const PermissionAuditLogSchema = new Schema<IPermissionAuditLog>({
  leaderId: { type: String, required: true },
  leaderEmail: { type: String, required: true },
  changedBy: { type: String, required: true },
  changedByEmail: { type: String },
  before: { type: Schema.Types.Mixed, required: true },
  after: { type: Schema.Types.Mixed, required: true },
  createdAt: { type: Date, default: Date.now },
});

PermissionAuditLogSchema.index({ leaderId: 1, createdAt: -1 });

export const PermissionAuditLog: Model<IPermissionAuditLog> =
  mongoose.models.PermissionAuditLog || mongoose.model('PermissionAuditLog', PermissionAuditLogSchema);
