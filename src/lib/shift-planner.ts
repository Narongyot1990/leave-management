import type { IWorkScheduleEntry } from '@/models/WorkSchedule';

export const plannerPeriods = ['week', 'twoWeeks', 'month'] as const;
export type PlannerPeriod = typeof plannerPeriods[number];

export type PlannerRole = 'driver' | 'leader';
export type ShiftCell = Omit<IWorkScheduleEntry, 'date'> | { dayOff: true } | null;
export type CellLocation = { userId: string; date: string };
export type ShiftChange = CellLocation & { before: ShiftCell; after: ShiftCell };
export type PublishedShiftChange = Omit<ShiftChange, 'userId'> & { id: string; publishedAt: string; seen: boolean };
export type PersonalScheduleData = {
  actorId: string;
  shifts: PlannerShift[];
  leave: PlannerLeave[];
  history: PublishedShiftChange[];
};
export type PlannerPerson = { id: string; name: string; branch: string; employeeId?: string; lineProfileImage?: string; role: PlannerRole };
export type PlannerLeave = { userId: string; start: string; end: string };
export type PlannerShift = CellLocation & { value: Exclude<ShiftCell, null> };
export type PlannerTemplate = Omit<IWorkScheduleEntry, 'date' | 'shiftName' | 'shiftTemplateId'> & {
  id: string; name: string; branch?: string; roles: PlannerRole[]; editable: boolean; version: string;
};
export type DriverGroup = { id: string; name: string; driverIds: string[] };
export type DriverGroups = { version: number; groups: DriverGroup[] };
export type PlannerWeek = {
  actorId: string; branch: string; branches: string[]; people: PlannerPerson[];
  shifts: PlannerShift[]; leave: PlannerLeave[]; templates: PlannerTemplate[];
  driverGroups: DriverGroups;
};
export type ShiftConflict = 'approvedLeave' | 'existingShift' | 'overlap' | 'templateScope';

const dayMs = 86_400_000;
const minuteMs = 60_000;

export function moveDate(date: string, days: number) {
  return new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10);
}

export function mondayOf(date: string) {
  return moveDate(date, -((new Date(date).getUTCDay() + 6) % 7));
}

export function plannerRange(date: string, period: PlannerPeriod) {
  if (period === 'month') {
    const start = date.slice(0, 7) + '-01';
    const next = new Date(start);
    next.setUTCMonth(next.getUTCMonth() + 1);
    const days = (next.getTime() - Date.parse(start)) / dayMs;
    return { start, end: moveDate(start, days - 1), days };
  }
  const start = mondayOf(date);
  const days = period === 'twoWeeks' ? 14 : 7;
  return { start, end: moveDate(start, days - 1), days };
}

export function adjacentPlannerPeriod(start: string, period: PlannerPeriod, direction: -1 | 1) {
  if (period !== 'month') return moveDate(start, direction * (period === 'twoWeeks' ? 14 : 7));
  const date = new Date(start);
  date.setUTCMonth(date.getUTCMonth() + direction);
  return date.toISOString().slice(0, 10);
}

export function bangkokToday() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok' }).format(new Date());
}

export function cellKey({ userId, date }: CellLocation) {
  return userId + '/' + date;
}

export function isShift(value: ShiftCell): value is Omit<IWorkScheduleEntry, 'date'> {
  return Boolean(value && !('dayOff' in value));
}

export function toShift(template: PlannerTemplate): Omit<IWorkScheduleEntry, 'date'> {
  const { id, name, startHour, startMinute, endHour, endMinute, color } = template;
  return { shiftTemplateId: id, shiftName: name, startHour, startMinute, endHour, endMinute, color };
}

export function equalCell(left: ShiftCell, right: ShiftCell) {
  if (isShift(left) && isShift(right)) {
    return left.shiftTemplateId === right.shiftTemplateId && left.shiftName === right.shiftName
      && left.color === right.color && left.startHour === right.startHour && left.startMinute === right.startMinute
      && left.endHour === right.endHour && left.endMinute === right.endMinute;
  }
  return (!left && !right) || (Boolean(left && 'dayOff' in left) && Boolean(right && 'dayOff' in right));
}

export function shiftInterval(date: string, value: Pick<IWorkScheduleEntry, 'startHour' | 'startMinute' | 'endHour' | 'endMinute'>) {
  const start = value.startHour * 60 + value.startMinute;
  const end = value.endHour * 60 + value.endMinute;
  const base = Date.parse(date);
  return { from: base + start * minuteMs, to: base + (end < start ? end + 1440 : end) * minuteMs, overnight: end < start };
}

export function leaveOn(leave: PlannerLeave[], cell: CellLocation) {
  return leave.some(item => item.userId === cell.userId && item.start <= cell.date && cell.date <= item.end);
}

export function scheduleConflict(cell: CellLocation, value: ShiftCell, lookup: (cell: CellLocation) => ShiftCell, leave: PlannerLeave[]): ShiftConflict | undefined {
  if (!isShift(value)) return;
  const span = shiftInterval(cell.date, value);
  // A shift ending at midnight does not occupy any part of the next day.
  const lastDay = new Date(span.to - 1).toISOString().slice(0, 10);
  if (leave.some(item => item.userId === cell.userId && item.start <= lastDay && item.end >= cell.date)) {
    return 'approvedLeave';
  }
  for (const offset of [-1, 1]) {
    const date = moveDate(cell.date, offset);
    const neighbor = lookup({ userId: cell.userId, date });
    if (!isShift(neighbor)) continue;
    const other = shiftInterval(date, neighbor);
    if (span.from < other.to && other.from < span.to) return 'overlap';
  }
}

export function previewAssignments(candidates: { cell: CellLocation; value: NonNullable<ShiftCell> }[], current: Map<string, ShiftCell>, leave: PlannerLeave[]) {
  const accepted = new Map(current);
  return candidates.map(({ cell, value }) => {
    const key = cellKey(cell);
    const reason = leaveOn(leave, cell) ? 'approvedLeave'
      : accepted.get(key) ? 'existingShift' : scheduleConflict(cell, value, target => accepted.get(cellKey(target)) ?? null, leave);
    if (!reason) accepted.set(key, value);
    return { cell, value, reason };
  });
}

export function shiftTime(value: Omit<IWorkScheduleEntry, 'date'>) {
  const { startHour, startMinute, endHour, endMinute } = value;
  const time = (hour: number, minute: number) => String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0');
  return time(startHour, startMinute) + '–' + time(endHour, endMinute)
    + (endHour * 60 + endMinute < startHour * 60 + startMinute ? ' +1' : '');
}
