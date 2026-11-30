'use client';

import { X } from 'lucide-react';
import { adminToolbarField } from './AdminToolbar';

interface DriverOption {
  _id: string;
  lineDisplayName: string;
  name?: string;
  surname?: string;
}

interface AdminCarWashFiltersPanelProps {
  open: boolean;
  drivers: DriverOption[];
  selectedDriver: string;
  startDate: string;
  endDate: string;
  hasFilters: boolean;
  onSelectedDriverChange: (value: string) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onClearFilters: () => void;
}

export default function AdminCarWashFiltersPanel({
  open,
  drivers,
  selectedDriver,
  startDate,
  endDate,
  hasFilters,
  onSelectedDriverChange,
  onStartDateChange,
  onEndDateChange,
  onClearFilters,
}: AdminCarWashFiltersPanelProps) {
  return (
    <div
      id="activity-filters"
      hidden={!open}
      className="absolute right-0 top-full z-40 mt-1 w-full max-w-sm space-y-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] p-2 shadow-lg"
    >
      <div className="flex items-center gap-1.5">
        <select aria-label="Employee" value={selectedDriver} onChange={event => onSelectedDriverChange(event.target.value)} className={`${adminToolbarField} flex-1`}>
          <option value="">All employees</option>
          {drivers.map(driver => (
            <option key={driver._id} value={driver._id}>
              {driver.name && driver.surname ? `${driver.name} ${driver.surname}` : driver.lineDisplayName}
            </option>
          ))}
        </select>
        {hasFilters && (
          <button type="button" onClick={onClearFilters} aria-label="Clear filters" title="Clear filters" className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)]">
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <input aria-label="From date" type="date" value={startDate} onChange={event => onStartDateChange(event.target.value)} className={`${adminToolbarField} w-full`} />
        <input aria-label="To date" type="date" value={endDate} onChange={event => onEndDateChange(event.target.value)} className={`${adminToolbarField} w-full`} />
      </div>
    </div>
  );
}
