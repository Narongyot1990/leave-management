'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function AdminSectionTabs({ views }: {
  views: readonly { href: string; label: string }[];
}) {
  const pathname = usePathname();

  return (
    <nav aria-label="Section views" className="shrink-0 border-b border-[var(--border)] px-4 lg:px-6">
      <div className="mx-auto flex max-w-5xl gap-4">
        {views.map(view => (
          <Link
            key={view.href}
            href={view.href}
            aria-current={pathname === view.href ? 'page' : undefined}
            className="inline-flex min-h-11 items-center border-b-2 border-transparent text-[var(--text-secondary)] text-sm font-medium aria-[current=page]:border-[var(--accent)] aria-[current=page]:text-[var(--accent)]"
          >
            {view.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
