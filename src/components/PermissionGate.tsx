'use client';

import type { ReactNode } from 'react';
import { ShieldAlert } from 'lucide-react';
import { canUseLeaderFeature, type LeaderPermissionKey, type LeaderPermissions } from '@/lib/leader-permissions';

/**
 * Wraps an action (approve buttons, an "activate" button, etc.) that a
 * restricted leader shouldn't be able to use. Shows a muted explanation
 * instead of the action — the backend is the real gate, this just avoids
 * showing a button that would 403.
 */
export default function PermissionGate({
  user,
  permission,
  message = 'คุณไม่มีสิทธิ์ทำรายการนี้',
  children,
}: {
  user: { role?: string; permissions?: Partial<LeaderPermissions> } | null | undefined;
  permission: LeaderPermissionKey;
  message?: string;
  children: ReactNode;
}) {
  if (canUseLeaderFeature(user, permission)) {
    return <>{children}</>;
  }

  return (
    <div
      className="flex items-center gap-2 p-3 rounded-[var(--radius-md)] text-fluid-xs"
      style={{ background: 'var(--bg-inset)', color: 'var(--text-muted)' }}
    >
      <ShieldAlert className="w-4 h-4 shrink-0" />
      {message}
    </div>
  );
}
