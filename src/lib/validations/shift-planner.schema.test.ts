import { expect, it } from 'vitest';
import { plannerDriverGroups } from './shift-planner.schema';

it('keeps group order and requires unique names and driver assignments', () => {
  const a = { id: '1bdfc9c8-8fa4-492b-bbe3-1a03b2f87a36', name: 'Arrival', driverIds: ['123456789012345678901234'] };
  const b = { id: '1bdfc9c8-8fa4-492b-bbe3-1a03b2f87a37', name: 'Departure', driverIds: [] };
  const input = { branch: 'CHO', version: 0, groups: [b, a] };
  expect(plannerDriverGroups.parse(input).groups).toEqual([b, a]);
  expect(plannerDriverGroups.safeParse({ ...input, groups: [{ ...b, name: ' ARRIVAL ' }, a] }).success).toBe(false);
  expect(plannerDriverGroups.safeParse({ ...input, groups: [{ ...b, driverIds: a.driverIds }, a] }).success).toBe(false);
});
