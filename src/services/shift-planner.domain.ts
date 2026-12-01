import mongoose, { type ClientSession } from 'mongoose';
import { z } from 'zod';
import { badRequest, conflict, forbidden, notFound } from '@/lib/api-errors';
import type { TokenPayload } from '@/lib/jwt-auth';
import {
  cellKey, equalCell, isShift, leaveOn, moveDate, plannerRange, scheduleConflict, toShift,
  type DriverGroups, type PersonalScheduleData, type PlannerLeave, type PlannerPeriod, type PlannerPerson, type PlannerShift, type PlannerTemplate, type PlannerWeek, type ShiftCell,
} from '@/lib/shift-planner';
import { standardShiftTemplates } from '@/lib/shift-planner-presets';
import type { plannerDriverGroups, plannerPublish, plannerTemplate } from '@/lib/validations/shift-planner.schema';
import { ShiftPlannerDriverGroups } from '@/models/ShiftPlannerDriverGroups';
import { Leader } from '@/models/Leader';
import { LeaveRequest } from '@/models/LeaveRequest';
import { User } from '@/models/User';
import { ShiftTemplate, type IShiftTemplate } from '@/models/ShiftTemplate';
import { WorkSchedule, type IWorkSchedule, type IWorkScheduleEntry } from '@/models/WorkSchedule';

import { WorkScheduleChange } from '@/models/WorkScheduleChange';

type Actor = Pick<TokenPayload, 'userId' | 'role'>;
const allRoles = ['driver', 'leader'] as const;
const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok' });
const collator = new Intl.Collator(['th', 'en'], { numeric: true });
const normalizeBranch = (value?: string) => value?.trim().toUpperCase() ?? '';
const branchFilter = (value: string) => new RegExp('^' + value.replace(/[^a-zA-Z0-9_ -]/g, '\\$&') + '$', 'i');

async function resolveBranch(actor: Actor, requested?: string, session?: ClientSession) {
  if (actor.role === 'admin') return normalizeBranch(requested);
  if (actor.role !== 'leader') throw forbidden();
  if (!mongoose.isValidObjectId(actor.userId)) throw forbidden();

  const leader = await Leader.findById(actor.userId).select('role branch').session(session ?? null).lean();
  const profile = leader ?? await User.findOne({ _id: actor.userId, status: 'active', role: 'leader' })
    .select('role branch').session(session ?? null).lean();
  const own = normalizeBranch(profile?.branch);
  if (!own || (leader && leader.role === 'admin')) throw forbidden('Your leader account needs an assigned branch.');
  if (requested && normalizeBranch(requested) !== own) throw forbidden('You can only plan shifts for your branch.');
  return own;
}

async function roster(actor: Actor, branch: string, session?: ClientSession) {
  const people = await User.find({
    status: 'active',
    branch: branchFilter(branch),
    role: actor.role === 'admin' ? { $in: allRoles } : 'driver',
  }).select('name surname lineDisplayName lineProfileImage employeeId branch role').session(session ?? null).lean();
  const rows: PlannerPerson[] = people.map(person => ({
    id: String(person._id),
    name: [person.name, person.surname].filter(Boolean).join(' ') || person.lineDisplayName,
    employeeId: person.employeeId, lineProfileImage: person.lineProfileImage, role: person.role === 'leader' ? 'leader' : 'driver', branch,
  }));

  if (actor.role === 'admin') {
    const leaders = await Leader.find({ role: { $ne: 'admin' }, branch: branchFilter(branch) })
      .select('name branch').session(session ?? null).lean();
    const known = new Set(rows.map(row => row.id));
    for (const leader of leaders) {
      const id = String(leader._id);
      if (!known.has(id)) rows.push({ id, name: leader.name, role: 'leader', branch });
    }
  }
  return rows.sort((a, b) => a.role.localeCompare(b.role) || collator.compare(a.name, b.name));
}

async function branchesForAdmin() {
  const [users, leaders] = await Promise.all([
    User.distinct('branch', { status: 'active', role: { $in: allRoles } }),
    Leader.distinct('branch', { role: { $ne: 'admin' } }),
  ]);
  return [...new Set([...users, ...leaders].map(normalizeBranch).filter(Boolean))].sort(collator.compare);
}

function templateRoles(template: Pick<IShiftTemplate, 'roles'>) {
  return template.roles?.length ? template.roles : [...allRoles];
}

function canEditTemplate(actor: Actor, branch: string, template: Pick<IShiftTemplate, 'branch' | 'roles'>) {
  return actor.role === 'admin' || (actor.role === 'leader'
    && normalizeBranch(template.branch) === branch
    && templateRoles(template).every(role => role === 'driver'));
}

function serializeTemplate(actor: Actor, branch: string, record: Pick<IShiftTemplate, 'name' | 'color' | 'startHour' | 'startMinute' | 'endHour' | 'endMinute' | 'branch' | 'roles' | 'updatedAt'> & { _id?: unknown }): PlannerTemplate {
  const { _id, name, startHour, endHour, startMinute = 0, endMinute = 0, color } = record;
  return {
    id: String(_id), name, startHour, endHour, startMinute, endMinute, color,
    branch: record.branch, version: record.updatedAt.toISOString(), roles: templateRoles(record), editable: canEditTemplate(actor, branch, record),
  };
}

function snapshot(entry: IWorkScheduleEntry): ShiftCell {
  const { shiftTemplateId, shiftName, startHour, startMinute = 0, endHour, endMinute = 0, color } = entry;
  return { shiftTemplateId, shiftName, startHour, startMinute, endHour, endMinute, color };
}

function readShifts(schedules: Pick<IWorkSchedule, 'userId' | 'entries' | 'daysOff'>[], start: string, end: string) {
  const shifts: PlannerShift[] = [];
  for (const { userId, entries, daysOff } of schedules) {
    const assigned = new Set(entries.map(entry => entry.date));
    for (const entry of entries) {
      if (entry.date >= start && entry.date <= end) {
        shifts.push({ userId, date: entry.date, value: snapshot(entry)! });
      }
    }
    for (const date of daysOff ?? []) {
      if (date >= start && date <= end && !assigned.has(date)) shifts.push({ userId, date, value: { dayOff: true } });
    }
  }
  return shifts;
}

type ScheduleWindow = Pick<IWorkSchedule, 'userId' | 'entries' | 'daysOff'>;

function scheduleWindow(userIds: string[], start: string, end: string) {
  return WorkSchedule.aggregate<ScheduleWindow>([
    { $match: { userId: { $in: userIds } } },
    { $project: {
      userId: 1,
      entries: { $filter: {
        input: { $ifNull: ['$entries', []] }, as: 'entry',
        cond: { $and: [{ $gte: ['$$entry.date', start] }, { $lte: ['$$entry.date', end] }] },
      } },
      daysOff: { $filter: {
        input: { $ifNull: ['$daysOff', []] }, as: 'date',
        cond: { $and: [{ $gte: ['$$date', start] }, { $lte: ['$$date', end] }] },
      } },
    } },
  ]);
}

async function approvedLeave(userIds: string[], start: string, end: string, session?: ClientSession): Promise<PlannerLeave[]> {
  // Leave records historically used both ObjectIds and string IDs.
  const references = userIds.flatMap(id => [id, new mongoose.Types.ObjectId(id)]);
  const records = await LeaveRequest.find({
    userId: { $in: references },
    status: 'approved',
    startDate: { $lt: new Date(moveDate(end, 1) + 'T00:00:00+07:00') },
    endDate: { $gte: new Date(start + 'T00:00:00+07:00') },
  }).select('userId startDate endDate').session(session ?? null).lean();
  return records.map(record => ({
    userId: String(record.userId),
    start: dateFormat.format(record.startDate),
    end: dateFormat.format(record.endDate),
  }));
}

async function readDriverGroups(branch: string, people: PlannerPerson[]): Promise<DriverGroups> {
  const config = branch ? await ShiftPlannerDriverGroups.findById(branch).lean() : null;
  const drivers = new Set(people.filter(person => person.role === 'driver').map(person => person.id));
  return {
    version: config?.version ?? 0,
    groups: (config?.groups ?? []).map(({ id, name, driverIds }) => ({
      id, name, driverIds: driverIds.filter(driver => drivers.has(driver)),
    })),
  };
}

export class ShiftPlannerService {
  static async week(actor: Actor, date: string, requested?: string, period: PlannerPeriod = 'week'): Promise<PlannerWeek> {
    const { start, end } = plannerRange(date, period);
    const actorBranch = await resolveBranch(actor, requested);
    const branches = actor.role === 'admin' ? await branchesForAdmin() : [actorBranch];
    const branch = branches.includes(actorBranch) ? actorBranch : branches[0] ?? '';
    const people = branch ? await roster(actor, branch) : [];
    const ids = people.map(person => person.id);
    const from = moveDate(start, -1);
    const through = moveDate(end, 1);
    const [schedules, leave, templates, driverGroups] = await Promise.all([
      scheduleWindow(ids, from, through),
      approvedLeave(ids, from, through),
      ShiftTemplate.find({ archived: { $ne: true }, $or: [{ branch: branchFilter(branch) }, { branch: null }] })
        .sort({ createdAt: 1 }).lean(),
      readDriverGroups(branch, people),
    ]);
    return {
      actorId: actor.userId, branch, branches, people, leave, driverGroups,
      shifts: readShifts(schedules, from, through),
      templates: [...standardShiftTemplates, ...templates
        .filter(template => actor.role === 'admin' || templateRoles(template).includes('driver'))
        .map(template => serializeTemplate(actor, branch, template))],
    };
  }

  static async personal(actor: Actor, date: string, period: PlannerPeriod = 'week'): Promise<PersonalScheduleData> {
    const { start, end } = plannerRange(date, period);
    const [schedules, leave, changes] = await Promise.all([
      scheduleWindow([actor.userId], start, end),
      mongoose.isValidObjectId(actor.userId) ? approvedLeave([actor.userId], start, end) : [],
      WorkScheduleChange.find({ userId: actor.userId, date: { $gte: start, $lte: end } })
        .sort({ publishedAt: -1, _id: -1 }).lean(),
    ]);
    return {
      shifts: readShifts(schedules, start, end),
      leave,
      actorId: actor.userId,
      history: changes.map(({ _id, date, before, after, publishedAt, seenAt }) => ({
        id: String(_id), date, before, after, publishedAt: publishedAt.toISOString(), seen: Boolean(seenAt),
      })),
    };
  }

  static async markPersonalHistorySeen(actor: Actor, throughIds: string[]) {
    const ids = [...new Set(throughIds)];
    const cursors = await WorkScheduleChange.find({ _id: { $in: ids }, userId: actor.userId })
      .select('date publishedAt').lean();
    if (cursors.length !== ids.length) throw notFound('Shift history not found.');

    await WorkScheduleChange.updateMany({
      userId: actor.userId,
      seenAt: null,
      $or: cursors.map(({ date, publishedAt, _id }) => ({
        date,
        $or: [
          { publishedAt: { $lt: publishedAt } },
          { publishedAt, _id: { $lte: _id } },
        ],
      })),
    }, { $set: { seenAt: new Date() } });
  }

  static async getDriverGroups(actor: Actor, requested: string) {
    const branch = await resolveBranch(actor, requested);
    return readDriverGroups(branch, await roster(actor, branch));
  }

  static async saveDriverGroups(actor: Actor, input: z.infer<typeof plannerDriverGroups>): Promise<DriverGroups> {
    const branch = await resolveBranch(actor, input.branch);
    const drivers = new Set((await roster(actor, branch)).filter(person => person.role === 'driver').map(person => person.id));
    if (input.groups.some(group => group.driverIds.some(id => !drivers.has(id)))) {
      throw badRequest('Some drivers are no longer active in this branch. Refresh the planner and try again.');
    }

    try {
      // The branch ID is unique and the version prevents overwriting concurrent edits.
      const saved = await ShiftPlannerDriverGroups.findOneAndUpdate(
        { _id: branch, version: input.version },
        { $set: { groups: input.groups }, $inc: { version: 1 } },
        { upsert: input.version === 0, returnDocument: 'after' },
      ).lean();
      if (saved) return { version: saved.version, groups: saved.groups };
    } catch (error) {
      if (!(error instanceof mongoose.mongo.MongoServerError) || error.code !== 11000) throw error;
    }
    throw conflict('Driver groups changed. Reload the saved groups and try again.');
  }

  static async saveTemplate(actor: Actor, input: z.infer<typeof plannerTemplate>) {
    const { id, version, branch: requested, roles, ...value } = input;
    const branch = await resolveBranch(actor, requested);
    if (actor.role === 'leader' && roles.includes('leader')) throw forbidden('Leaders can create templates for drivers only.');
    if (id) {
      const existing = await ShiftTemplate.findById(id).lean();
      if (!existing || existing.archived) throw notFound('Template not found.');
      if (!canEditTemplate(actor, branch, existing)) throw forbidden('You cannot edit this template.');
      const updated = await ShiftTemplate.findOneAndUpdate({ _id: id, updatedAt: new Date(version!), archived: { $ne: true } },
        { $set: { ...value, roles: [...new Set(roles)] } }, { new: true, runValidators: true }).lean();
      if (!updated) throw conflict('The template was changed. Reload and try again.');
      return serializeTemplate(actor, branch, updated);
    }
    const record = await ShiftTemplate.create({ ...value, roles: [...new Set(roles)], branch, createdBy: actor.userId });
    return serializeTemplate(actor, branch, record);
  }

  static async archive(actor: Actor, id: string, requested: string, version: string) {
    const branch = await resolveBranch(actor, requested);
    const existing = await ShiftTemplate.findById(id).lean();
    if (!existing || existing.archived) throw notFound('Template not found.');
    if (!canEditTemplate(actor, branch, existing)) throw forbidden('You cannot archive this template.');
    const updated = await ShiftTemplate.updateOne({ _id: id, updatedAt: new Date(version) }, { $set: { archived: true } });
    if (!updated.modifiedCount) throw conflict('The template was changed. Reload and try again.');
  }

  static async publish(actor: Actor, input: z.infer<typeof plannerPublish>) {
    const { start, end } = plannerRange(input.week, input.period);
    const keys = new Set<string>();
    for (const change of input.changes) {
      const key = cellKey(change);
      if (keys.has(key) || change.date < start || change.date > end) throw badRequest('Invalid or duplicate date in this period.');
      keys.add(key);
    }
    const ids = [...new Set(input.changes.map(change => change.userId))];
    return mongoose.connection.transaction(async session => {
      const branch = await resolveBranch(actor, input.branch, session);
      const people = await roster(actor, branch, session);
      const targets = new Map(people.map(person => [person.id, person]));
      if (ids.some(id => !targets.has(id))) throw forbidden('The selection includes somebody outside your assignment scope.');

      const schedules = await WorkSchedule.find({ userId: { $in: ids } }).session(session).lean();
      const from = moveDate(start, -1);
      const through = moveDate(end, 1);
      const leave = await approvedLeave(ids, from, through, session);
      const current = new Map<string, ShiftCell>(readShifts(schedules, from, through).map(shift => [cellKey(shift), shift.value]));
      const proposed = new Map(current);
      const problems: { userId: string; date: string; reason: string }[] = [];
      const changesByPerson = new Map<string, typeof input.changes>();
      for (const change of input.changes) {
        const key = cellKey(change);
        const before = current.get(key) ?? null;
        if (!equalCell(before, change.before) && !equalCell(before, change.after)) {
          problems.push({ userId: change.userId, date: change.date, reason: 'changed' });
        }
        if (equalCell(before, change.after)) continue;
        proposed.set(key, change.after);
        const changes = changesByPerson.get(change.userId) ?? [];
        changes.push(change);
        changesByPerson.set(change.userId, changes);
      }

      // Existing assignments retain their snapshot even if a template is later edited or archived.
      const proposedIds = new Set<string>();
      for (const changes of changesByPerson.values()) {
        for (const change of changes) {
          if (isShift(change.after) && mongoose.isValidObjectId(change.after.shiftTemplateId)) proposedIds.add(change.after.shiftTemplateId);
        }
      }
      const templates = await ShiftTemplate.find({ _id: { $in: [...proposedIds] } }).session(session).lean();
      const byId = new Map(templates.map(template => [String(template._id), template]));
      const standardById = new Map(standardShiftTemplates.map(template => [template.id, toShift(template)]));
      for (const changes of changesByPerson.values()) {
        for (const change of changes) {
          let reason: string | undefined = leaveOn(leave, change) && change.after ? 'approvedLeave'
            : scheduleConflict(change, change.after, cell => proposed.get(cellKey(cell)) ?? null, leave);
          if (!reason && isShift(change.after)) {
            const standard = standardById.get(change.after.shiftTemplateId);
            if (standard && !equalCell(standard, change.after)) reason = 'templateScope';
            const template = byId.get(change.after.shiftTemplateId);
            if (template && ((!templateRoles(template).includes(targets.get(change.userId)!.role))
              || (template.branch && normalizeBranch(template.branch) !== branch))) reason = 'templateScope';
          }
          if (reason) problems.push({ userId: change.userId, date: change.date, reason });
        }
      }
      if (problems.length) throw conflict('Some cells can no longer be published. Review conflicts and retry.', problems);

      const byUser = new Map(schedules.map(schedule => [schedule.userId, schedule]));
      const operations = [...changesByPerson].map(([userId, changes]) => {
        const dates = new Set(changes.map(change => change.date));
        const record = byUser.get(userId);
        const entries = (record?.entries ?? []).filter(entry => !dates.has(entry.date));
        const daysOff = (record?.daysOff ?? []).filter(date => !dates.has(date));
        for (const { date, after } of changes) {
          if (isShift(after)) entries.push({ ...after, date });
          else if (after && 'dayOff' in after) daysOff.push(date);
        }
        return { updateOne: { filter: { userId }, update: { $set: { entries, daysOff, updatedBy: actor.userId } }, upsert: true } };
      });
      const publishedAt = new Date();
      const history = [...changesByPerson.values()].flat().map(change => ({
        userId: change.userId,
        date: change.date,
        before: current.get(cellKey(change)) ?? null,
        after: change.after,
        publishedAt,
        publishedBy: actor.userId,
      }));
      if (operations.length) {
        await WorkSchedule.bulkWrite(operations, { session, ordered: true });
        await WorkScheduleChange.insertMany(history, { session, ordered: true });
      }
      return { published: history.length };
    });
  }
}
