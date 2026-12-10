'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldCheck, RotateCcw, History, UserCog } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import Sidebar from '@/components/Sidebar';
import BottomNav from '@/components/BottomNav';
import { AdminToolbarSearch } from '@/components/AdminToolbar';
import { useToast } from '@/components/Toast';
import {
  LEADER_PERMISSION_GROUPS,
  DEFAULT_LEADER_PERMISSIONS,
  HR_ONLY_PERMISSIONS_PRESET,
  type LeaderPermissionKey,
  type LeaderPermissions,
} from '@/lib/leader-permissions';
import { formatDate } from '@/lib/date-utils';

interface LeaderRow {
  id: string;
  name: string;
  lineDisplayName?: string;
  phone?: string;
  branch?: string;
  status?: string;
  permissionMode?: 'default' | 'custom';
  permissions?: Partial<LeaderPermissions>;
}

interface AuditLogEntry {
  _id: string;
  changedByEmail?: string;
  before: { permissionMode: 'default' | 'custom'; permissions?: Partial<LeaderPermissions> };
  after: { permissionMode: 'default' | 'custom'; permissions?: Partial<LeaderPermissions> };
  createdAt: string;
}

const PERMISSION_LABELS_EN: Record<LeaderPermissionKey, string> = Object.fromEntries(
  LEADER_PERMISSION_GROUPS.flatMap((group) => group.items.map((item) => [item.key, item.labelEn])),
) as Record<LeaderPermissionKey, string>;

function resolveEffective(entry: { permissionMode: 'default' | 'custom'; permissions?: Partial<LeaderPermissions> }) {
  if (entry.permissionMode !== 'custom' || !entry.permissions) return DEFAULT_LEADER_PERMISSIONS;
  return { ...DEFAULT_LEADER_PERMISSIONS, ...entry.permissions };
}

function describeChange(log: AuditLogEntry): string {
  if (log.before.permissionMode !== log.after.permissionMode) {
    return `switched from ${log.before.permissionMode} to ${log.after.permissionMode}`;
  }
  const before = resolveEffective(log.before);
  const after = resolveEffective(log.after);
  const changed = (Object.keys(after) as LeaderPermissionKey[]).filter((key) => before[key] !== after[key]);
  if (changed.length === 0) return 'no effective change';
  return changed
    .map((key) => `${PERMISSION_LABELS_EN[key]}: ${before[key] ? 'on' : 'off'} → ${after[key] ? 'on' : 'off'}`)
    .join(', ');
}

export default function AdminLeadersPage() {
  const { showToast } = useToast();
  const [leaders, setLeaders] = useState<LeaderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [mode, setMode] = useState<'default' | 'custom'>('default');
  const [checks, setChecks] = useState<LeaderPermissions>(DEFAULT_LEADER_PERMISSIONS);
  const [saving, setSaving] = useState(false);
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const fetchLeaders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/users?role=leader');
      const data = await res.json();
      if (data.success) {
        setLeaders(
          data.users.map((u: Record<string, unknown>) => ({
            id: String(u._id),
            name: (u.name && u.surname ? `${u.name} ${u.surname}` : u.lineDisplayName) || 'Unnamed leader',
            lineDisplayName: u.lineDisplayName,
            phone: u.phone,
            branch: u.branch,
            status: u.status,
            permissionMode: u.permissionMode,
            permissions: u.permissions,
          })),
        );
      } else {
        showToast('error', data.error || 'Failed to load site leaders');
      }
    } catch {
      showToast('error', 'Failed to load site leaders');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchLeaders();
  }, [fetchLeaders]);

  const startEdit = (leader: LeaderRow) => {
    setEditingId(leader.id);
    setMode(leader.permissionMode === 'custom' ? 'custom' : 'default');
    setChecks({ ...DEFAULT_LEADER_PERMISSIONS, ...(leader.permissions || {}) });
    setAuditLog([]);
    setAuditLoading(true);
    fetch(`/api/leaders/audit-log?leaderId=${encodeURIComponent(leader.id)}`)
      .then((r) => r.json())
      .then((data) => setAuditLog(data.success ? data.logs : []))
      .catch(() => setAuditLog([]))
      .finally(() => setAuditLoading(false));
  };

  const cancelEdit = () => setEditingId(null);

  const resetToDefault = () => {
    setMode('default');
    setChecks(DEFAULT_LEADER_PERMISSIONS);
  };

  const applyHrPreset = () => {
    setMode('custom');
    setChecks(HR_ONLY_PERMISSIONS_PRESET);
  };

  const handleSave = async () => {
    if (!editingId) return;
    setSaving(true);
    try {
      const res = await fetch('/api/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: editingId,
          permissionMode: mode,
          permissions: mode === 'custom' ? checks : DEFAULT_LEADER_PERMISSIONS,
        }),
      });
      const data = await res.json();
      if (data.success) {
        showToast('success', 'Permissions saved');
        setEditingId(null);
        fetchLeaders();
      } else {
        showToast('error', data.error || 'Something went wrong');
      }
    } catch {
      showToast('error', 'Connection failed');
    } finally {
      setSaving(false);
    }
  };

  const filtered = leaders.filter(
    (l) =>
      l.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.phone?.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-base)' }}>
      <Sidebar role="admin" />
      <div className="lg:pl-[240px] pb-[calc(3.5rem+env(safe-area-inset-bottom)+1rem)] lg:pb-6">
        <PageHeader title="Site Leader Permissions" backHref="/admin/home" />

        <div className="px-4 lg:px-8 py-3">
          <div className="max-w-3xl mx-auto space-y-4">
            <AdminToolbarSearch
              label="Search leaders"
              placeholder="Search by name or phone"
              value={searchTerm}
              onChange={setSearchTerm}
            />

            <p className="text-fluid-xs text-muted">
              Every site leader uses the <b>default</b> set (can do everything, same as today) until
              switched to <b>custom</b> and adjusted for that person only — admins are always
              unrestricted and never subject to this page.
            </p>

            {loading ? (
              <div className="flex justify-center py-12">
                <div className="w-8 h-8 rounded-full border-2 border-border border-t-accent animate-spin" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="card p-12 text-center opacity-60">
                <ShieldCheck className="w-10 h-10 mx-auto mb-3" />
                <p className="font-bold text-sm">No site leaders found</p>
              </div>
            ) : (
              <div className="space-y-2">
                {filtered.map((leader) => {
                  const isEditing = editingId === leader.id;
                  const isCustom = leader.permissionMode === 'custom';
                  return (
                    <div key={leader.id} className="card overflow-hidden">
                      <button
                        type="button"
                        onClick={() => (isEditing ? cancelEdit() : startEdit(leader))}
                        className="w-full flex items-center justify-between p-4 text-left"
                      >
                        <div>
                          <p className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                            {leader.name}
                          </p>
                          <p className="text-fluid-xs text-muted">
                            {leader.phone || leader.lineDisplayName}
                            {leader.branch ? ` · ${leader.branch}` : ''}
                          </p>
                        </div>
                        <span className={`badge ${isCustom ? 'badge-warning' : 'badge-info'}`}>
                          {isCustom ? 'Custom' : 'Default'}
                        </span>
                      </button>

                      <AnimatePresence>
                        {isEditing && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="border-t"
                            style={{ borderColor: 'var(--border)' }}
                          >
                            <div className="p-4 space-y-4">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setMode('default')}
                                  className={`px-4 py-1.5 rounded-full text-fluid-xs font-bold ${
                                    mode === 'default' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-inset)]'
                                  }`}
                                >
                                  Use default
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setMode('custom')}
                                  className={`px-4 py-1.5 rounded-full text-fluid-xs font-bold ${
                                    mode === 'custom' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-inset)]'
                                  }`}
                                >
                                  Custom
                                </button>
                                <button
                                  type="button"
                                  onClick={applyHrPreset}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-fluid-xs font-medium"
                                  style={{ background: 'var(--accent-light)', color: 'var(--accent)' }}
                                >
                                  <UserCog className="w-3 h-3" /> Apply HR preset (onboarding only)
                                </button>
                                {mode === 'custom' && (
                                  <button
                                    type="button"
                                    onClick={resetToDefault}
                                    className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-fluid-xs font-medium text-muted hover:text-[var(--text-primary)]"
                                  >
                                    <RotateCcw className="w-3 h-3" /> Reset to default
                                  </button>
                                )}
                              </div>

                              {mode === 'custom' && (
                                <div className="grid sm:grid-cols-2 gap-4">
                                  {LEADER_PERMISSION_GROUPS.map((group) => (
                                    <div key={group.category} className="space-y-1.5">
                                      <p className="text-fluid-xs font-bold text-muted uppercase tracking-wider">
                                        {group.categoryEn}
                                      </p>
                                      {group.items.map((item) => (
                                        <label
                                          key={item.key}
                                          className="flex items-center gap-2 text-fluid-sm cursor-pointer min-h-11"
                                        >
                                          <input
                                            type="checkbox"
                                            checked={checks[item.key as LeaderPermissionKey]}
                                            onChange={(e) =>
                                              setChecks((c) => ({ ...c, [item.key]: e.target.checked }))
                                            }
                                            className="w-4 h-4"
                                          />
                                          {item.labelEn}
                                        </label>
                                      ))}
                                    </div>
                                  ))}
                                </div>
                              )}

                              <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                                <p className="flex items-center gap-1.5 text-fluid-xs font-bold text-muted uppercase tracking-wider">
                                  <History className="w-3.5 h-3.5" /> Permission change history
                                </p>
                                {auditLoading ? (
                                  <p className="text-fluid-xs text-muted">Loading...</p>
                                ) : auditLog.length === 0 ? (
                                  <p className="text-fluid-xs text-muted">No changes yet</p>
                                ) : (
                                  <ul className="space-y-1">
                                    {auditLog.map((log) => (
                                      <li key={log._id} className="text-fluid-xs text-muted">
                                        <span className="font-medium">{formatDate(log.createdAt, 'en')}</span> ·{' '}
                                        {log.changedByEmail || 'admin'} — {describeChange(log)}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>

                              <div className="flex gap-2 justify-end pt-2">
                                <button
                                  type="button"
                                  onClick={cancelEdit}
                                  className="btn px-4 py-1.5 text-fluid-xs"
                                  style={{ background: 'var(--bg-inset)' }}
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={handleSave}
                                  disabled={saving}
                                  className="btn btn-primary px-4 py-1.5 text-fluid-xs"
                                >
                                  {saving ? 'Saving...' : 'Save'}
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
      <BottomNav role="admin" />
    </div>
  );
}
