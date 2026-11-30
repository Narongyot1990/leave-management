import { Search } from 'lucide-react';

export const adminToolbarField = 'h-11 min-w-0 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-sm text-[var(--text-primary)]';

export function AdminToolbarSearch({ label, placeholder, value, onChange }: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative min-w-0 flex-1">
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)]" />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={event => onChange(event.target.value)}
        className={`${adminToolbarField} w-full pl-9`}
      />
    </div>
  );
}
