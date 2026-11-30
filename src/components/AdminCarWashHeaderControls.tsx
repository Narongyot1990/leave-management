'use client';

import { Filter } from 'lucide-react';
import { adminToolbarField } from './AdminToolbar';

const ACTIVITY_TYPE_OPTIONS = [
  { key: '', label: 'All activities' },
  { key: 'car-wash', label: 'Car wash' },
];

export function AdminCarWashFilterToggleButton({ hasFilters, open, onToggle }: {
  hasFilters: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls="activity-filters"
      className={`${adminToolbarField} inline-flex shrink-0 items-center gap-1.5 font-medium`}
      style={hasFilters || open ? { background: 'var(--accent-light)', color: 'var(--accent)', borderColor: 'var(--accent)' } : {}}
    >
      <Filter className="size-4" aria-hidden="true" />
      Filters
      {hasFilters && <span className="size-1.5 rounded-full bg-[var(--accent)]" aria-label="Filters active" />}
    </button>
  );
}

export function AdminCarWashActivityTypeFilter({ filterActivityType, onChangeFilterActivityType }: {
  filterActivityType: string;
  onChangeFilterActivityType: (value: string) => void;
}) {
  return (
    <select
      aria-label="Activity type"
      value={filterActivityType}
      onChange={event => onChangeFilterActivityType(event.target.value)}
      className={adminToolbarField}
    >
      {ACTIVITY_TYPE_OPTIONS.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
    </select>
  );
}
