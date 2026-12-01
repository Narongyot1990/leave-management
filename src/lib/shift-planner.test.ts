import { standardShiftTemplates } from './shift-planner-presets';
import { describe, expect, it } from 'vitest';
import { adjacentPlannerPeriod, cellKey, mondayOf, plannerRange, previewAssignments, scheduleConflict, shiftInterval, shiftTime, toShift, type ShiftCell } from './shift-planner';

const userId = 'driver-1';
const night = {
  shiftTemplateId: 'night', shiftName: 'Night', startHour: 19, startMinute: 0, endHour: 7, endMinute: 0, color: '#8461b5',
};
const day = { ...night, shiftTemplateId: 'day', shiftName: 'Day', startHour: 8, endHour: 18 };

describe('Shift Planner', () => {
  it('anchors a week to Monday across month boundaries', () => {
    expect(mondayOf('2027-01-01')).toBe('2026-12-28');
  });

  it('supports two-week ranges and full calendar months', () => {
    expect(plannerRange('2027-01-01', 'twoWeeks')).toEqual({ start: '2026-12-28', end: '2027-01-10', days: 14 });
    expect(plannerRange('2028-02-16', 'month')).toEqual({ start: '2028-02-01', end: '2028-02-29', days: 29 });
    expect(adjacentPlannerPeriod('2026-12-01', 'month', 1)).toBe('2027-01-01');
    expect(adjacentPlannerPeriod('2026-12-28', 'twoWeeks', -1)).toBe('2026-12-14');
  });

  it('provides different colors and preserves the requested overnight duration', () => {
    const [ds, ns] = standardShiftTemplates.map(toShift);
    expect(shiftTime(ds)).toBe('07:00–19:00');
    expect(shiftTime(ns)).toBe('09:00–07:00 +1');
    expect(ns.color).not.toBe(ds.color);
    const { from, to } = shiftInterval('2026-12-31', ns);
    expect((to - from) / 3_600_000).toBe(22);
  });

  it('skips approved leave and existing assignments when applying a range', () => {
    const cells = ['2026-12-07', '2026-12-08', '2026-12-09'].map(date => ({ userId, date }));
    const current = new Map<string, ShiftCell>([[cellKey(cells[1]), { dayOff: true }]]);
    const result = previewAssignments(
      cells.map(cell => ({ cell, value: day })), current, [{ userId, start: cells[2].date, end: cells[2].date }],
    );
    expect(result.map(item => item.reason)).toEqual([undefined, 'existingShift', 'approvedLeave']);
    expect(current.size).toBe(1);
  });

  it('detects time overlapping either side of an overnight shift', () => {
    const cells = [
      { userId, date: '2026-12-07' }, { userId, date: '2026-12-08' },
    ];
    const early = { ...day, startHour: 6, endHour: 14 };
    const shifts = new Map<string, ShiftCell>([[cellKey(cells[0]), night], [cellKey(cells[1]), early]]);
    const lookup = (cell: typeof cells[number]) => shifts.get(cellKey(cell)) ?? null;
    expect(scheduleConflict(cells[0], night, lookup, [])).toBe('overlap');
    expect(scheduleConflict(cells[1], early, lookup, [])).toBe('overlap');
    expect(scheduleConflict(cells[1], day, lookup, [])).toBeUndefined();
    expect(shiftTime(night)).toBe('19:00–07:00 +1');
  });

  it('protects leave the day an overnight shift ends, except when it ends at midnight', () => {
    const cell = { userId, date: '2026-12-07' };
    const leave = [{ userId, start: '2026-12-08', end: '2026-12-09' }];
    expect(scheduleConflict(cell, night, () => null, leave)).toBe('approvedLeave');
    expect(scheduleConflict(cell, { ...night, endHour: 0 }, () => null, leave)).toBeUndefined();
  });
});
