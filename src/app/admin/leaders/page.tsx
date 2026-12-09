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
import { formatDateThai } from '@/lib/date-utils';

interface LeaderRow {
  id: string;
  email: string;
  name: string;
  branch?: string;
  role?: 'leader' | 'admin';
  permissionMode?: 'default' | 'custom';
  permissions?: Partial<LeaderPermissions>;
}

interface AuditLogEntry {
  _id: string;
  changedByEmail?: string;
  before: { permissionMode: 'default' | 'custom' };
  after: { permissionMode: 'default' | 'custom' };
  createdAt: string;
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
      const res = await fetch('/api/leaders');
      const data = await res.json();
      if (data.success) {
        setLeaders(
          data.leaders.map((l: Record<string, unknown>) => ({
            id: String(l._id ?? l.id),
            email: l.email,
            name: l.name,
            branch: l.branch,
            role: l.role,
            permissionMode: l.permissionMode,
            permissions: l.permissions,
          })),
        );
      }
    } catch {
      showToast('error', 'โหลดรายชื่อ site leader ไม่สำเร็จ');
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

  const handleDeleteLeader = async (leader: LeaderRow) => {
    if (!window.confirm(`ลบบัญชี ${leader.name} (${leader.email}) ใช่หรือไม่?`)) return;
    try {
      const res = await fetch(`/api/leaders?leaderId=${encodeURIComponent(leader.id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        showToast('success', 'ลบบัญชีเรียบร้อย');
        setEditingId(null);
        fetchLeaders();
      } else {
        showToast('error', data.error || 'เกิดข้อผิดพลาด');
      }
    } catch {
      showToast('error', 'เชื่อมต่อไม่สำเร็จ');
    }
  };

  const handleSave = async () => {
    if (!editingId) return;
    setSaving(true);
    try {
      const res = await fetch('/api/leaders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leaderId: editingId,
          permissionMode: mode,
          permissions: mode === 'custom' ? checks : DEFAULT_LEADER_PERMISSIONS,
        }),
      });
      const data = await res.json();
      if (data.success) {
        showToast('success', 'บันทึกสิทธิ์เรียบร้อย');
        setEditingId(null);
        fetchLeaders();
      } else {
        showToast('error', data.error || 'เกิดข้อผิดพลาด');
      }
    } catch {
      showToast('error', 'เชื่อมต่อไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const filtered = leaders.filter(
    (l) =>
      l.role !== 'admin' &&
      (l.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        l.email?.toLowerCase().includes(searchTerm.toLowerCase())),
  );

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-base)' }}>
      <Sidebar role="admin" />
      <div className="lg:pl-[240px] pb-[calc(3.5rem+env(safe-area-inset-bottom)+1rem)] lg:pb-6">
        <PageHeader title="สิทธิ์ของ Site Leader" backHref="/admin/home" />

        <div className="px-4 lg:px-8 py-3">
          <div className="max-w-3xl mx-auto space-y-4">
            <AdminToolbarSearch
              label="ค้นหา leader"
              placeholder="ค้นหาชื่อหรืออีเมล"
              value={searchTerm}
              onChange={setSearchTerm}
            />

            <p className="text-fluid-xs text-muted">
              Site leader ทุกคนใช้ <b>ค่าเริ่มต้น</b> (ทำได้ทุกอย่างเหมือนปัจจุบัน) จนกว่าจะเปลี่ยนเป็น
              <b> กำหนดเอง</b> แล้วปรับเฉพาะคนนั้น — admin ทำได้ทุกอย่างเสมอ ไม่ถูกจำกัดด้วยหน้านี้
            </p>

            {loading ? (
              <div className="flex justify-center py-12">
                <div className="w-8 h-8 rounded-full border-2 border-border border-t-accent animate-spin" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="card p-12 text-center opacity-60">
                <ShieldCheck className="w-10 h-10 mx-auto mb-3" />
                <p className="font-bold text-sm">ไม่พบ site leader</p>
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
                            {leader.email}
                            {leader.branch ? ` · ${leader.branch}` : ''}
                          </p>
                        </div>
                        <span className={`badge ${isCustom ? 'badge-warning' : 'badge-info'}`}>
                          {isCustom ? 'กำหนดเอง' : 'ค่าเริ่มต้น'}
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
                                  ใช้ค่าเริ่มต้น
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setMode('custom')}
                                  className={`px-4 py-1.5 rounded-full text-fluid-xs font-bold ${
                                    mode === 'custom' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-inset)]'
                                  }`}
                                >
                                  กำหนดเอง
                                </button>
                                <button
                                  type="button"
                                  onClick={applyHrPreset}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-fluid-xs font-medium"
                                  style={{ background: 'var(--accent-light)', color: 'var(--accent)' }}
                                >
                                  <UserCog className="w-3 h-3" /> ใช้ preset: HR (รับพนักงานอย่างเดียว)
                                </button>
                                {mode === 'custom' && (
                                  <button
                                    type="button"
                                    onClick={resetToDefault}
                                    className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-fluid-xs font-medium text-muted hover:text-[var(--text-primary)]"
                                  >
                                    <RotateCcw className="w-3 h-3" /> รีเซ็ตเป็นค่าเริ่มต้น
                                  </button>
                                )}
                              </div>

                              {mode === 'custom' && (
                                <div className="grid sm:grid-cols-2 gap-4">
                                  {LEADER_PERMISSION_GROUPS.map((group) => (
                                    <div key={group.category} className="space-y-1.5">
                                      <p className="text-fluid-xs font-bold text-muted uppercase tracking-wider">
                                        {group.category}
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
                                          {item.label}
                                        </label>
                                      ))}
                                    </div>
                                  ))}
                                </div>
                              )}

                              <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                                <p className="flex items-center gap-1.5 text-fluid-xs font-bold text-muted uppercase tracking-wider">
                                  <History className="w-3.5 h-3.5" /> ประวัติการเปลี่ยนสิทธิ์
                                </p>
                                {auditLoading ? (
                                  <p className="text-fluid-xs text-muted">กำลังโหลด...</p>
                                ) : auditLog.length === 0 ? (
                                  <p className="text-fluid-xs text-muted">ยังไม่มีการเปลี่ยนสิทธิ์</p>
                                ) : (
                                  <ul className="space-y-1">
                                    {auditLog.map((log) => (
                                      <li key={log._id} className="text-fluid-xs text-muted">
                                        {formatDateThai(log.createdAt)} · {log.changedByEmail || 'admin'} เปลี่ยนจาก
                                        {log.before.permissionMode === 'custom' ? ' กำหนดเอง' : ' ค่าเริ่มต้น'} เป็น
                                        {log.after.permissionMode === 'custom' ? ' กำหนดเอง' : ' ค่าเริ่มต้น'}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>

                              <div className="flex gap-2 justify-between pt-2">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLeader(leader)}
                                  className="btn px-4 py-1.5 text-fluid-xs"
                                  style={{ background: 'var(--danger-light)', color: 'var(--danger)' }}
                                >
                                  ลบบัญชีนี้
                                </button>
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={cancelEdit}
                                    className="btn px-4 py-1.5 text-fluid-xs"
                                    style={{ background: 'var(--bg-inset)' }}
                                  >
                                    ยกเลิก
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleSave}
                                    disabled={saving}
                                    className="btn btn-primary px-4 py-1.5 text-fluid-xs"
                                  >
                                    {saving ? 'กำลังบันทึก...' : 'บันทึก'}
                                  </button>
                                </div>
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
