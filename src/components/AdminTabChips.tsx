'use client';

interface AdminTabOption<Key extends string> {
  key: Key;
  label: string;
}

interface AdminTabChipsProps<Key extends string> {
  activeKey: Key;
  onChange: (key: Key) => void;
  options: AdminTabOption<Key>[];
  compact?: boolean;
}

export default function AdminTabChips<Key extends string>({
  activeKey,
  onChange,
  options,
  compact = false,
}: AdminTabChipsProps<Key>) {
  return (
    <div className={compact ? "flex gap-1.5 overflow-x-auto" : "flex gap-2"}>
      {options.map((tab) => (
        <button
          key={tab.key}
          type="button"
          aria-pressed={activeKey === tab.key}
          onClick={() => onChange(tab.key)}
          className={compact
            ? "inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-medium"
            : "btn text-fluid-sm"}
          style={{
            background: activeKey === tab.key ? 'var(--accent)' : 'var(--bg-surface)',
            color: activeKey === tab.key ? 'white' : 'var(--text-secondary)',
            border: activeKey === tab.key ? 'none' : '1px solid var(--border)',
            boxShadow: activeKey === tab.key && !compact ? 'var(--shadow-accent)' : 'none',
          }}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
