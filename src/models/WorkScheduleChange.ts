import mongoose, { Schema, type Model } from 'mongoose';
import type { ShiftCell } from '@/lib/shift-planner';

interface IWorkScheduleChange {
  userId: string;
  date: string;
  before: ShiftCell;
  after: ShiftCell;
  publishedAt: Date;
  publishedBy: string;
  seenAt?: Date;
}

const WorkScheduleChangeSchema = new Schema<IWorkScheduleChange>({
  userId: { type: String, required: true },
  date: { type: String, required: true },
  before: { type: Schema.Types.Mixed, default: null },
  after: { type: Schema.Types.Mixed, default: null },
  publishedAt: { type: Date, required: true },
  publishedBy: { type: String, required: true },
  seenAt: Date,
});

WorkScheduleChangeSchema.index({ userId: 1, date: 1, publishedAt: -1 });

export const WorkScheduleChange: Model<IWorkScheduleChange> =
  mongoose.models.WorkScheduleChange || mongoose.model('WorkScheduleChange', WorkScheduleChangeSchema);
