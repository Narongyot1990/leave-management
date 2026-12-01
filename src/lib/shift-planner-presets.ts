import type { PlannerTemplate } from './shift-planner';

const common = { startMinute: 0, endMinute: 0, roles: ['driver', 'leader'], editable: false, version: '' } satisfies Pick<
  PlannerTemplate, 'startMinute' | 'endMinute' | 'roles' | 'editable' | 'version'
>;

export const standardShiftTemplates: readonly PlannerTemplate[] = [
  { ...common, id: 'standard-ds', name: 'DS', startHour: 7, endHour: 19, color: '#0f766e' },
  { ...common, id: 'standard-1ns', name: '1NS', startHour: 9, endHour: 7, color: '#7c3aed' },
];
