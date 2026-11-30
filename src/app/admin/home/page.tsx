'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, LogOut } from 'lucide-react';
import BottomNav from '@/components/BottomNav';
import PageHeader from '@/components/PageHeader';
import Sidebar from '@/components/Sidebar';
import ThemeToggle from '@/components/ThemeToggle';
import { useAdminSession } from '@/hooks/useAdminSession';
import { usePusherMulti } from '@/hooks/usePusher';
import { performLogout } from '@/lib/logout';

interface PendingCounts {
  pendingLeaves?: number;
  pendingOt?: number;
  pendingDrivers?: number;
  pendingCorrections?: number;
}

export default function AdminHomePage() {
  const router = useRouter();
  const { user } = useAdminSession();
  const userId = user?.id;
  const [counts, setCounts] = useState<PendingCounts | null>(null);
  const [countsError, setCountsError] = useState(false);

  const fetchCounts = useCallback(() => {
    return fetch('/api/counts?type=all')
      .then(async response => {
        const data = await response.json();
        if (!response.ok || !data.success || !data.counts) {
          setCountsError(true);
          return;
        }
        setCounts(data.counts);
        setCountsError(false);
      })
      .catch(() => setCountsError(true));
  }, []);

  useEffect(() => {
    if (userId) void fetchCounts();
  }, [userId, fetchCounts]);

  usePusherMulti([
    { channel: 'leave-requests', bindings: [
      { event: 'new-leave-request', callback: fetchCounts },
      { event: 'leave-status-changed', callback: fetchCounts },
    ]},
    { channel: 'ot-requests', bindings: [
      { event: 'new-ot-request', callback: fetchCounts },
      { event: 'ot-status-changed', callback: fetchCounts },
    ]},
    { channel: 'users', bindings: [
      { event: 'new-driver', callback: fetchCounts },
      { event: 'driver-activated', callback: fetchCounts },
      { event: 'new-correction-request', callback: fetchCounts },
    ]},
  ], !!user);

  const handleLogout = async () => {
    if (!confirm('Sign out?')) return;
    router.push(await performLogout('admin'));
  };

  if (!user) return null;

  const pendingWork = [
    { label: 'Leave requests', count: counts?.pendingLeaves ?? 0, href: '/admin/approve' },
    { label: 'Extra income requests', count: counts?.pendingOt ?? 0, href: '/admin/approve-ot' },
    { label: 'Time corrections', count: counts?.pendingCorrections ?? 0, href: '/admin/attendance/corrections' },
    { label: 'Staff accounts awaiting approval', count: counts?.pendingDrivers ?? 0, href: '/admin/drivers?status=pending' },
  ].filter(item => item.count > 0);

  return (
    <div className="min-h-dvh bg-[var(--bg-base)]">
      <Sidebar role="admin" />
      <div className="lg:pl-[240px] pb-[calc(3.5rem+env(safe-area-inset-bottom)+1rem)] lg:pb-6">
        <PageHeader
          title="Home"
          rightContent={
            <div className="flex items-center gap-2 lg:hidden">
              <ThemeToggle />
              <button type="button" onClick={handleLogout} aria-label="Sign out" className="btn-ghost flex size-11 items-center justify-center rounded-lg">
                <LogOut size={19} aria-hidden="true" />
              </button>
            </div>
          }
        />
        <main className="mx-auto max-w-3xl px-4 py-4 lg:px-6">
          <section aria-labelledby="pending-work-title">
            <h2 id="pending-work-title" className="mb-2 text-sm font-semibold">Needs Attention</h2>
            {countsError ? (
              <div className="flex items-center gap-3 text-sm text-[var(--text-muted)]">
                <p>Unable to load pending work.</p>
                <button type="button" onClick={fetchCounts} className="btn btn-ghost">Retry</button>
              </div>
            ) : !counts ? (
              <p role="status" className="text-sm text-[var(--text-muted)]">Loading pending work…</p>
            ) : pendingWork.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">No items need attention.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)]">
                {pendingWork.map(item => (
                  <li key={item.href}>
                    <Link href={item.href} className="flex min-h-12 items-center gap-3 px-3 py-2 text-sm hover:bg-[var(--bg-inset)]">
                      <span className="min-w-0 flex-1 font-medium">{item.label}</span>
                      <span className="badge badge-warning">{item.count}</span>
                      <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      </div>
      <BottomNav role="admin" />
    </div>
  );
}
