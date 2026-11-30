'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Ellipsis } from 'lucide-react';
import { useRef } from 'react';
import { adminNavigation, isAdminNavigationActive } from '@/lib/admin-navigation';

const primary = adminNavigation.slice(0, 3);
const additional = adminNavigation.slice(3);
const tabClass = 'flex min-h-11 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium';

export default function AdminBottomNav() {
  const pathname = usePathname();
  const moreRef = useRef<HTMLDetailsElement>(null);
  const moreIsActive = additional.some(item => isAdminNavigationActive(pathname, item.href));

  function closeMenu() {
    if (moreRef.current) moreRef.current.open = false;
  }

  return (
    <nav aria-label="Admin navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--bg-surface)] pb-safe lg:hidden">
      <div className="mx-auto grid h-14 max-w-lg grid-cols-4 items-center px-2">
        {primary.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            onClick={closeMenu}
            aria-current={isAdminNavigationActive(pathname, href) ? 'page' : undefined}
            className={`${tabClass} text-[var(--text-secondary)] aria-[current=page]:text-[var(--accent)]`}
          >
            <Icon size={19} aria-hidden="true" />
            {label}
          </Link>
        ))}
        <details
          ref={moreRef}
          onKeyDown={event => {
            if (event.key === 'Escape' && moreRef.current?.open) {
              closeMenu();
              moreRef.current.querySelector('summary')?.focus();
            }
          }}
        >
          <summary className={`${tabClass} cursor-pointer list-none [&::-webkit-details-marker]:hidden ${moreIsActive ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'}`}>
            <Ellipsis size={19} aria-hidden="true" />
            More
          </summary>
          <div className="absolute inset-x-2 bottom-full mb-2 max-h-[60dvh] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-1.5 shadow-lg">
            {additional.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={closeMenu}
                aria-current={isAdminNavigationActive(pathname, href) ? 'page' : undefined}
                className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-[var(--text-secondary)] aria-[current=page]:bg-[var(--accent-light)] aria-[current=page]:text-[var(--accent)]"
              >
                <Icon size={17} aria-hidden="true" />
                {label}
              </Link>
            ))}
          </div>
        </details>
      </div>
    </nav>
  );
}
