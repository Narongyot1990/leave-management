import mongoose, { Schema, type Model } from 'mongoose';
import type { DriverGroup, DriverGroups } from '@/lib/shift-planner';

interface IShiftPlannerDriverGroups extends DriverGroups { _id: string }

const groupSchema = new Schema<DriverGroup>({
  id: { type: String, required: true },
  name: { type: String, required: true },
  driverIds: { type: [String], default: [] },
}, { _id: false });

const schema = new Schema<IShiftPlannerDriverGroups>({
  _id: { type: String, required: true },
  version: { type: Number, required: true },
  groups: { type: [groupSchema], default: [] },
}, { versionKey: false });

export const ShiftPlannerDriverGroups: Model<IShiftPlannerDriverGroups> =
  mongoose.models.ShiftPlannerDriverGroups || mongoose.model('ShiftPlannerDriverGroups', schema);
