import { z } from 'zod';
import { plannerPeriods } from '../shift-planner';
import { WorkScheduleEntrySchema } from './ops.schema';

export const plannerDate = z.iso.date();
const objectId = z.string().regex(/^[0-9a-f]{24}$/);
const branch = z.string().trim().min(1).max(40);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const timesDiffer = (shift: { startHour: number; startMinute: number; endHour: number; endMinute: number }) =>
  shift.startHour !== shift.endHour || shift.startMinute !== shift.endMinute;
const shift = WorkScheduleEntrySchema.omit({ date: true }).extend({ color: hex });
const savedCell = z.union([WorkScheduleEntrySchema.omit({ date: true }), z.object({ dayOff: z.literal(true) }), z.null()]);
const newCell = z.union([
  shift.refine(timesDiffer, 'Start and end times must differ'),
  z.object({ dayOff: z.literal(true) }),
  z.null(),
]);

const period = z.enum(plannerPeriods).default('week');
export const plannerQuery = z.object({ week: plannerDate, branch: branch.optional(), period });
export const plannerPublish = z.object({
  week: plannerDate,
  period,
  branch,
  changes: z.array(z.object({ userId: objectId, date: plannerDate, before: savedCell, after: newCell })).min(1).max(3500),
});

export const plannerTemplate = shift.omit({ shiftName: true, shiftTemplateId: true }).extend({
  id: objectId.optional(),
  version: z.iso.datetime().optional(),
  branch,
  name: z.string().trim().min(1).max(60),
  roles: z.array(z.enum(['driver', 'leader'])).min(1).max(2),
}).refine(timesDiffer, 'Start and end times must differ')
  .refine(input => !input.id || Boolean(input.version), 'Editing a template requires its version');

export const archiveTemplate = z.object({ id: objectId, version: z.iso.datetime(), branch });

export const driverGroupQuery = z.object({ branch });
export const plannerDriverGroups = driverGroupQuery.extend({
  version: z.number().int().nonnegative(),
  groups: z.array(z.object({
    id: z.uuid(),
    name: z.string().trim().min(1).max(60),
    driverIds: z.array(objectId),
  })).max(100),
}).superRefine(({ groups }, ctx) => {
  const ids = new Set<string>();
  const names = new Set<string>();
  const drivers = new Set<string>();
  for (const [index, group] of groups.entries()) {
    const name = group.name.toLowerCase();
    if (ids.has(group.id)) ctx.addIssue({ code: 'custom', path: ['groups', index, 'id'], message: 'Duplicate group ID.' });
    if (names.has(name)) ctx.addIssue({ code: 'custom', path: ['groups', index, 'name'], message: 'Group names must be unique.' });
    ids.add(group.id);
    names.add(name);
    for (const driver of group.driverIds) {
      if (drivers.has(driver)) ctx.addIssue({ code: 'custom', path: ['groups', index, 'driverIds'], message: 'A driver can only belong to one group.' });
      drivers.add(driver);
    }
  }
});
