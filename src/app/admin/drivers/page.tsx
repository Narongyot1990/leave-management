'use client';

import { useEffect, useState, useCallback, Suspense } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Users, Trash2, X, CheckCircle2, AlertCircle, PhoneCall, MessageCircle, Shield, ChevronRight, MapPin, User, CalendarDays, Search } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import BottomNav from '@/components/BottomNav';
import Sidebar from '@/components/Sidebar';
import AdminBranchFilter from '@/components/AdminBranchFilter';
import AdminTabChips from '@/components/AdminTabChips';
import AdminCardShell from '@/components/AdminCardShell';
import AdminModalShell from '@/components/AdminModalShell';
import { AdminEmptyState, AdminLoadingState } from '@/components/AdminPageStates';
import ProfileModal, { type ProfileUser } from '@/components/ProfileModal';
import UserAvatar from '@/components/UserAvatar';
import ImageViewerModal, { getProxiedImageUrl } from '@/components/ImageViewerModal';
import { PERFORMANCE_TIERS, PERFORMANCE_TIER_CONFIG } from '@/lib/profile-tier';
import { formatRelativeTime, isUserOnline } from '@/lib/date-utils';
import { usePusher } from '@/hooks/usePusher';
import { useBranches } from '@/hooks/useBranches';
import { useAdminSession } from '@/hooks/useAdminSession';
import { useAdminBranchScope } from '@/hooks/useAdminBranchScope';
import { useToast } from '@/components/Toast';

// Rename the internal role state to avoid confusion with the Personnel interface role

interface Personnel {
  _id: string;
  lineUserId: string;
  linePublicId?: string;
  lineDisplayName: string;
  lineProfileImage?: string;
  performanceTier?: string;
  performancePoints?: number;
  performanceLevel?: number;
  name?: string;
  surname?: string;
  phone?: string;
  employeeId?: string;
  startDate?: string;
  branch?: string;
  role: 'driver' | 'leader' | 'admin';
  status: 'pending' | 'active';
  vacationDays?: number;
  sickDays?: number;
  personalDays?: number;
  unpaidDays?: number;
  lastSeen?: string;
  isOnline?: boolean;
  createdAt?: string;
  idCardImageUrl?: string;
  idCardNumber?: string;
  idCardTitleTh?: string;
  idCardFirstNameTh?: string;
  idCardLastNameTh?: string;
  idCardFirstNameEn?: string;
  idCardLastNameEn?: string;
  idCardDob?: string;
  idCardAddress?: string;
  idCardIssueDate?: string;
  idCardExpiryDate?: string;
  driverLicenseImageUrl?: string;
  licenseNumber?: string;
  licenseType?: string;
  licenseIssueDate?: string;
  licenseExpiryDate?: string;
  selfieImageUrl?: string;
}
function DriverManagementContent() {
  const { branches, loading: branchesLoading } = useBranches();
  const { user } = useAdminSession();
  const role: Personnel['role'] = 'admin';
  const [allPersonnel, setAllPersonnel] = useState<Personnel[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const status = searchParams.get('status');
  const activeTab = status === 'pending' || status === 'active' ? status : 'all';

  function changeStatus(nextStatus: 'all' | 'pending' | 'active') {
    const params = new URLSearchParams(searchParams.toString());
    if (nextStatus === 'all') params.delete('status');
    else params.set('status', nextStatus);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }
  const [selectedPersonnel, setSelectedPersonnel] = useState<Personnel | null>(null);
  const [viewDocImage, setViewDocImage] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [profileUser, setProfileUser] = useState<ProfileUser | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const { selectedBranch, setSelectedBranch, appendBranchToParams } = useAdminBranchScope();

  const openPersonnelDetails = useCallback((personnel: Personnel) => {
    setSelectedPersonnel(personnel);
  }, []);

  const closePersonnelDetails = useCallback(() => {
    setSelectedPersonnel(null);
  }, []);

  const openDeleteModal = useCallback((personnelId: string) => {
    setDeletingId(personnelId);
    setShowDeleteModal(true);
  }, []);

  const closeDeleteModal = useCallback(() => {
    setShowDeleteModal(false);
    setDeletingId(null);
  }, []);

  const openProfile = useCallback((personnel: Personnel) => {
    setProfileUser(personnel as unknown as ProfileUser);
    setShowProfile(true);
  }, []);

  const closeProfile = useCallback(() => {
    setShowProfile(false);
  }, []);

  const patchSelectedPersonnel = useCallback((patch: Partial<Personnel>) => {
    setSelectedPersonnel((previous) => (previous ? { ...previous, ...patch } : previous));
  }, []);

  const setSelectedRole = useCallback((nextRole: Personnel['role']) => {
    patchSelectedPersonnel({ role: nextRole });
  }, [patchSelectedPersonnel]);

  const setSelectedBranchValue = useCallback((branchValue?: string) => {
    patchSelectedPersonnel({ branch: branchValue });
  }, [patchSelectedPersonnel]);

  const setSelectedTier = useCallback((tier: Personnel['performanceTier']) => {
    patchSelectedPersonnel({ performanceTier: tier });
  }, [patchSelectedPersonnel]);

  const setSelectedTextField = useCallback(
    (field: 'name' | 'surname' | 'employeeId' | 'phone' | 'startDate', value: string) => {
      patchSelectedPersonnel({ [field]: value });
    },
    [patchSelectedPersonnel],
  );

  const setSelectedQuotaField = useCallback(
    (field: 'vacationDays' | 'sickDays' | 'personalDays' | 'unpaidDays', value: number) => {
      patchSelectedPersonnel({ [field]: value });
    },
    [patchSelectedPersonnel],
  );

  const personnelList = (activeTab === 'all' 
    ? allPersonnel 
    : allPersonnel.filter(d => d.status === activeTab));

  const fetchDrivers = useCallback(async () => {
    try {
      const params = appendBranchToParams(new URLSearchParams());
      const response = await fetch(`/api/users?${params.toString()}`);
      const data = await response.json();
      if (data.success) {
        setAllPersonnel(data.users);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [appendBranchToParams]);

  useEffect(() => {
    if (!user) return;
    fetchDrivers();
    
    // Refresh every 30 seconds to update online status
    const interval = setInterval(fetchDrivers, 30000);
    return () => clearInterval(interval);
  }, [user, fetchDrivers]);

  const { showToast } = useToast();

  // Pusher realtime — driver list auto-refresh
  const handleDriverChanged = useCallback(() => {
    fetchDrivers();
  }, [fetchDrivers]);

  const handleNewDriver = useCallback((data: { displayName?: string }) => {
    fetchDrivers();
    showToast('notification', `New employee registration: ${data?.displayName || 'Employee'}`);
  }, [fetchDrivers, showToast]);

  usePusher('users', [
    { event: 'new-driver', callback: handleNewDriver },
    { event: 'driver-activated', callback: handleDriverChanged },
    { event: 'driver-updated', callback: handleDriverChanged },
    { event: 'driver-deleted', callback: handleDriverChanged },
  ], !!user);

  const handleActivate = async (driverId: string, additionalData: Partial<Personnel> = {}) => {
    setActionLoading(driverId);
    try {
      const response = await fetch('/api/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: driverId, status: 'active', ...additionalData }),
      });
      const data = await response.json();
      if (data.success) {
        setAllPersonnel(prev => prev.map(d => d._id === driverId ? { ...d, status: 'active', ...additionalData } : d));
        // Instead of closing, update selectedPersonnel to transition to Step 2
        setSelectedPersonnel(prev => prev ? { ...prev, status: 'active', ...additionalData } : null);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeactivate = async (driverId: string) => {
    setActionLoading(driverId);
    try {
      const response = await fetch('/api/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: driverId, status: 'pending' }),
      });
      const data = await response.json();
      if (data.success) {
        setAllPersonnel(prev => prev.map(d => d._id === driverId ? { ...d, status: 'pending' } : d));
        setSelectedPersonnel(null);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleUpdateDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPersonnel) return;
    
    setActionLoading(selectedPersonnel._id);
    try {
      const response = await fetch('/api/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: selectedPersonnel._id,
          name: selectedPersonnel.name,
          surname: selectedPersonnel.surname,
          phone: selectedPersonnel.phone,
          linePublicId: selectedPersonnel.linePublicId,
          employeeId: selectedPersonnel.employeeId,
          startDate: selectedPersonnel.startDate,
          vacationDays: selectedPersonnel.vacationDays,
          sickDays: selectedPersonnel.sickDays,
          personalDays: selectedPersonnel.personalDays,
          unpaidDays: selectedPersonnel.unpaidDays,
          performanceTier: selectedPersonnel.performanceTier,
          branch: selectedPersonnel.branch,
          role: selectedPersonnel.role,
        }),
      });
      const data = await response.json();
      if (data.success) {
        setAllPersonnel(prev => prev.map(d => d._id === selectedPersonnel._id ? { ...d, ...data.user } : d));
        // If it was Step 2 (null branch), update selectedPersonnel to transition to Step 3
        // If it was Step 3, we can keep it open for further edits or close it. 
        // Let's update it so the UI reflects the saved state.
        setSelectedPersonnel((previous) => (previous ? { ...previous, ...data.user } : previous));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteDriver = async () => {
    if (!deletingId) return;
    setActionLoading(deletingId);
    try {
      const response = await fetch(`/api/users?id=${deletingId}`, { method: 'DELETE' });
      const data = await response.json();
      if (data.success) {
        setAllPersonnel(prev => prev.filter(d => d._id !== deletingId));
        closeDeleteModal();
        closePersonnelDetails();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  if (!user) return null;

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-base)' }}>
      <Sidebar role={role} />

      <div className="lg:pl-[240px] pb-[72px] lg:pb-6">
        <PageHeader title="Staff" backHref="/admin/home" />

        <div className="px-4 lg:px-8 py-3">
          <div className="max-w-3xl mx-auto flex flex-col gap-4">

        {/* Branch Filter for Admin */}
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
          <AdminBranchFilter
            selectedBranch={selectedBranch}
            onSelectBranch={setSelectedBranch}
            branchCodes={(branchesLoading ? [] : branches).map((b) => b.code)}
          />
        </motion.div>

        <AdminTabChips
          compact
          activeKey={activeTab}
          onChange={changeStatus}
          options={[
            { key: 'all', label: `All (${allPersonnel.length})` },
            { key: 'pending', label: `Pending (${allPersonnel.filter(person => person.status === 'pending').length})` },
            { key: 'active', label: `Active (${allPersonnel.filter(person => person.status === 'active').length})` },
          ]}
        />

        <div>
          {loading ? (
            <AdminLoadingState className="py-12" />
          ) : personnelList.length === 0 ? (
            <AdminEmptyState icon={Users} message="No employees found" />
          ) : (
            <div className="space-y-3">
              {personnelList.map((driver) => (
                <AdminCardShell
                  key={driver._id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  onClick={() => openPersonnelDetails(driver)}
                  className="p-4 flex items-center gap-4 cursor-pointer group shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                    <UserAvatar
                      imageUrl={driver.lineProfileImage}
                      displayName={driver.name || driver.lineDisplayName}
                      tier={driver.performanceTier}
                      size="sm"
                      onClick={() => openProfile(driver)}
                    />
                    <span
                      className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2"
                      style={{
                        background: isUserOnline(driver.lastSeen) ? 'var(--success)' : 'var(--text-muted)',
                        borderColor: 'var(--bg-surface)',
                      }}
                    />
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                       <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-widest ${driver.status === 'active' ? 'bg-[var(--success-light)] text-[var(--success)]' : 'bg-[var(--warning-light)] text-[var(--warning)]'}`}>
                        {driver.status === 'active' ? 'Active' : 'Pending'}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-widest ${driver.role === 'leader' ? 'bg-indigo-500/10 text-indigo-500' : 'bg-slate-500/10 text-slate-500'}`}>
                        {driver.role || 'Driver'}
                      </span>
                      {driver.branch && (
                        <span className="text-[9px] font-black text-[var(--text-muted)] uppercase tracking-widest leading-none">
                          {driver.branch}
                        </span>
                      )}
                    </div>
                    <h3 className="text-fluid-sm font-black truncate" style={{ color: 'var(--text-primary)' }}>
                      {driver.name && driver.surname ? `${driver.name} ${driver.surname}` : driver.lineDisplayName}
                    </h3>
                    <p className="text-[10px] font-medium" style={{ color: isUserOnline(driver.lastSeen) ? 'var(--success)' : 'var(--text-muted)' }}>
                      {isUserOnline(driver.lastSeen) ? 'Online' : formatRelativeTime(driver.lastSeen, 'en')}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-[var(--bg-inset)] border border-[var(--border)] group-hover:border-[var(--accent)] transition-colors">
                    {driver.linePublicId && (
                      <a
                        href={`https://line.me/R/ti/p/~${encodeURIComponent(driver.linePublicId)}`}
                        onClick={(e) => e.stopPropagation()}
                        className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/50 dark:bg-black/20 hover:scale-110 active:scale-95 transition-all"
                        style={{ color: '#00C300' }}
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                    )}
                    {driver.phone && (
                      <a
                        href={`tel:${driver.phone}`}
                        onClick={(e) => e.stopPropagation()}
                        className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/50 dark:bg-black/20 hover:scale-110 active:scale-95 transition-all text-[var(--success)]"
                      >
                        <PhoneCall className="w-4 h-4" />
                      </a>
                    )}
                    <ChevronRight className="w-4 h-4 opacity-20 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                  </div>
                </AdminCardShell>
              ))}
            </div>
          )}
        </div>

          </div>
        </div>
      </div>

      {/* Edit Modal */}
      <AnimatePresence>
        {selectedPersonnel && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
            style={{ background: 'rgba(0,0,0,0.5)' }}
            onClick={closePersonnelDetails}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              className="card-neo w-full sm:max-w-md rounded-t-[var(--radius-xl)] sm:rounded-[var(--radius-xl)] p-4 max-h-[80vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-lg ${
                    selectedPersonnel.status === 'pending' ? 'bg-amber-500 text-white' : 
                    !selectedPersonnel.branch ? 'bg-blue-500 text-white' : 'bg-[var(--accent)] text-white'
                  }`}>
                    {selectedPersonnel.status === 'pending' ? <CheckCircle2 className="w-5 h-5" /> : 
                     !selectedPersonnel.branch ? <MapPin className="w-5 h-5" /> : <User className="w-5 h-5" />}
                  </div>
                  <div>
                    <h2 className="text-fluid-lg font-black uppercase tracking-tight" style={{ color: 'var(--text-primary)' }}>
                      {selectedPersonnel.status === 'pending' ? 'Step 1: Approve employee' :
                       !selectedPersonnel.branch ? 'Step 2: Assign a branch' : 'Step 3: Employee details'}
                    </h2>
                    <p className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-tighter">
                      {selectedPersonnel.status === 'pending' ? 'Activate New Employee' : 
                       !selectedPersonnel.branch ? 'Assign Branch' : 'Manage Employee Details'}
                    </p>
                  </div>
                </div>
                <button onClick={closePersonnelDetails} className="btn-ghost w-8 h-8 p-0 rounded-full flex items-center justify-center">
                  <X className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
                </button>
              </div>

              <form onSubmit={handleUpdateDriver} className="space-y-3">
                {/* STEP 1: PENDING STATE */}
                {selectedPersonnel.status === 'pending' ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 p-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-inset)]">
                      <UserAvatar
                        imageUrl={selectedPersonnel.lineProfileImage}
                        displayName={selectedPersonnel.name || selectedPersonnel.lineDisplayName}
                        tier={selectedPersonnel.performanceTier}
                        size="md"
                        showTierBadge
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-black truncate">{selectedPersonnel.name ? `${selectedPersonnel.name} ${selectedPersonnel.surname ?? ''}`.trim() : (selectedPersonnel.lineDisplayName || 'New Driver')}</p>
                        <p className="text-[9px] font-bold uppercase tracking-widest text-amber-500">Pending verification</p>
                      </div>
                    </div>

                    {(selectedPersonnel.driverLicenseImageUrl || selectedPersonnel.licenseNumber || selectedPersonnel.idCardFirstNameTh) && (
                      <div className="p-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] space-y-2.5">
                        <p className="text-[9px] font-black uppercase tracking-widest text-[var(--text-muted)]">Submitted driver license</p>

                        {selectedPersonnel.driverLicenseImageUrl ? (
                          <button
                            type="button"
                            onClick={() => setViewDocImage(selectedPersonnel.driverLicenseImageUrl!)}
                            className="w-full h-24 rounded-lg overflow-hidden relative border border-[var(--border)] group"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={getProxiedImageUrl(selectedPersonnel.driverLicenseImageUrl)} alt="Driver license" className="absolute inset-0 w-full h-full object-cover" />
                            <span className="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/0 group-hover:bg-black/40 opacity-0 group-hover:opacity-100 transition-all text-white text-[10px] font-bold uppercase tracking-widest">
                              <Search className="w-3.5 h-3.5" /> Tap to preview
                            </span>
                          </button>
                        ) : (
                          <div className="w-full h-24 rounded-lg flex items-center justify-center text-center text-[9px] text-[var(--text-muted)] border border-dashed border-[var(--border)]">
                            No photo
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                          {selectedPersonnel.idCardNumber && <DocField label="ID No." value={selectedPersonnel.idCardNumber} />}
                          {selectedPersonnel.licenseType && <DocField label="Type" value={selectedPersonnel.licenseType} />}
                          {(selectedPersonnel.idCardTitleTh || selectedPersonnel.idCardFirstNameTh) && (
                            <DocField label="Name (TH)" value={`${selectedPersonnel.idCardTitleTh ?? ''}${selectedPersonnel.idCardFirstNameTh ?? ''} ${selectedPersonnel.idCardLastNameTh ?? ''}`.trim()} />
                          )}
                          {selectedPersonnel.licenseNumber && <DocField label="License No." value={selectedPersonnel.licenseNumber} />}
                          {selectedPersonnel.idCardFirstNameEn && (
                            <DocField label="Name (EN)" value={`${selectedPersonnel.idCardFirstNameEn} ${selectedPersonnel.idCardLastNameEn ?? ''}`.trim()} />
                          )}
                          {selectedPersonnel.licenseExpiryDate && <DocField label="Expiry" value={selectedPersonnel.licenseExpiryDate} />}
                          {selectedPersonnel.idCardDob && <DocField label="DOB" value={selectedPersonnel.idCardDob} />}
                        </div>

                        {selectedPersonnel.idCardAddress && (
                          <div className="pt-1.5 border-t border-[var(--border)]">
                            <DocField label="Address" value={selectedPersonnel.idCardAddress} />
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-fluid-xs mb-1" style={{ color: 'var(--text-muted)' }}>FLS ID</label>
                        <input type="text" value={selectedPersonnel.employeeId || ''} onChange={(e) => setSelectedTextField('employeeId', e.target.value)} className="input" placeholder="Enter FLS ID" />
                      </div>
                      <div>
                        <label className="block text-fluid-xs mb-1" style={{ color: 'var(--text-muted)' }}>Start date</label>
                        <input type="date" value={selectedPersonnel.startDate || ''} onChange={(e) => setSelectedTextField('startDate', e.target.value)} className="input" />
                      </div>
                    </div>

                    {role === 'admin' && (
                      <div>
                        <label className="block text-fluid-xs mb-1" style={{ color: 'var(--text-muted)' }}>Role</label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedRole('driver')}
                            className={`py-2 rounded-lg text-xs font-black transition-all ${(selectedPersonnel.role ?? 'driver') === 'driver' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-inset)] text-[var(--text-muted)] border border-[var(--border)]'}`}
                          >
                            DRIVER
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedRole('leader')}
                            className={`py-2 rounded-lg text-xs font-black transition-all ${selectedPersonnel.role === 'leader' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-inset)] text-[var(--text-muted)] border border-[var(--border)]'}`}
                          >
                            LEADER
                          </button>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-fluid-xs mb-1" style={{ color: 'var(--text-muted)' }}>Branch</label>
                      {role === 'admin' ? (
                        <select
                          value={selectedPersonnel.branch || ''}
                          onChange={(e) => setSelectedBranchValue(e.target.value || undefined)}
                          className="input"
                          required
                        >
                          <option value="">-- Select a branch --</option>
                          {(branchesLoading ? [] : branches).map(b => (
                            <option key={b.code} value={b.code}>{b.code} - {b.name}</option>
                          ))}
                        </select>
                      ) : (
                        <div className="input flex items-center px-3 text-sm font-bold">
                          Branch {user?.branch} (based on your access)
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-[var(--border)] overflow-hidden">
                      <div className="flex items-center gap-2 px-3 py-2 bg-[var(--bg-inset)]">
                        <CalendarDays className="w-3.5 h-3.5 text-[var(--accent)]" />
                        <span className="text-[10px] font-black uppercase tracking-widest opacity-60">Leave balances</span>
                      </div>
                      <div className="grid grid-cols-4 gap-0 divide-x divide-[var(--border)]">
                        <div className="p-3">
                          <label className="block text-[8px] font-black uppercase tracking-widest text-emerald-500 mb-1.5">Annual leave</label>
                          <input type="number" min="0" max="365" value={selectedPersonnel.vacationDays ?? 10} onChange={(e) => setSelectedQuotaField('vacationDays', Number(e.target.value))} className="w-full text-center text-lg font-black bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-emerald-500 rounded-lg p-1" />
                          <p className="text-[8px] text-center opacity-30 uppercase tracking-widest">days</p>
                        </div>
                        <div className="p-3">
                          <label className="block text-[8px] font-black uppercase tracking-widest text-rose-500 mb-1.5">Sick leave</label>
                          <input type="number" min="0" max="365" value={selectedPersonnel.sickDays ?? 10} onChange={(e) => setSelectedQuotaField('sickDays', Number(e.target.value))} className="w-full text-center text-lg font-black bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-rose-500 rounded-lg p-1" />
                          <p className="text-[8px] text-center opacity-30 uppercase tracking-widest">days</p>
                        </div>
                        <div className="p-3">
                          <label className="block text-[8px] font-black uppercase tracking-widest text-amber-500 mb-1.5">Personal leave</label>
                          <input type="number" min="0" max="365" value={selectedPersonnel.personalDays ?? 5} onChange={(e) => setSelectedQuotaField('personalDays', Number(e.target.value))} className="w-full text-center text-lg font-black bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-amber-500 rounded-lg p-1" />
                          <p className="text-[8px] text-center opacity-30 uppercase tracking-widest">days</p>
                        </div>
                        <div className="p-3">
                          <label className="block text-[8px] font-black uppercase tracking-widest text-slate-400 mb-1.5">Unpaid leave</label>
                          <input type="number" min="0" max="365" value={selectedPersonnel.unpaidDays ?? 3} onChange={(e) => setSelectedQuotaField('unpaidDays', Number(e.target.value))} className="w-full text-center text-lg font-black bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-slate-400 rounded-lg p-1" />
                          <p className="text-[8px] text-center opacity-30 uppercase tracking-widest">days</p>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const updateData: Partial<Personnel> = {
                            status: 'active',
                            employeeId: selectedPersonnel.employeeId,
                            startDate: selectedPersonnel.startDate,
                            branch: selectedPersonnel.branch,
                            vacationDays: selectedPersonnel.vacationDays,
                            sickDays: selectedPersonnel.sickDays,
                            personalDays: selectedPersonnel.personalDays,
                            unpaidDays: selectedPersonnel.unpaidDays,
                          };
                          if (role === 'admin') {
                            updateData.role = selectedPersonnel.role ?? 'driver';
                          } else {
                            updateData.role = 'driver';
                            updateData.branch = user?.branch;
                          }
                          handleActivate(selectedPersonnel._id, updateData);
                        }}
                        disabled={!selectedPersonnel.branch || actionLoading === selectedPersonnel._id}
                        className="btn flex-1 h-12 text-xs font-black uppercase tracking-widest disabled:opacity-50 shadow-lg shadow-emerald-500/10"
                        style={{ background: 'var(--success)', color: 'white' }}
                      >
                        {actionLoading === selectedPersonnel._id ? 'Processing...' : 'Confirm & activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openDeleteModal(selectedPersonnel._id)}
                        disabled={actionLoading === selectedPersonnel._id}
                        className="btn px-3 h-12 text-sm font-bold disabled:opacity-50"
                        style={{ background: 'var(--danger)', color: 'white' }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3 p-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] mb-3">
                      <UserAvatar
                        imageUrl={selectedPersonnel.lineProfileImage}
                        displayName={selectedPersonnel.name || selectedPersonnel.lineDisplayName}
                        tier={selectedPersonnel.performanceTier}
                        size="md"
                        showTierBadge
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-black truncate">{selectedPersonnel.name ? `${selectedPersonnel.name} ${selectedPersonnel.surname ?? ''}`.trim() : (selectedPersonnel.lineDisplayName || 'New Driver')}</p>
                        <p className="text-[9px] font-bold uppercase tracking-widest text-[var(--text-muted)]">{selectedPersonnel.employeeId ? `ID ${selectedPersonnel.employeeId}` : selectedPersonnel.branch || 'No branch yet'}</p>
                      </div>
                    </div>

                    {/* STEP 2: ASSIGN BRANCH & ROLE */}
                    {!selectedPersonnel.branch ? (
                      <div className="space-y-4">
                        <div className="p-4 rounded-xl border border-blue-500/20 bg-blue-500/5 space-y-3">
                          {role === 'admin' ? (
                            <div>
                              <label className="block text-fluid-xs font-black uppercase tracking-widest mb-1 text-blue-500">2. Select a role</label>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedRole('driver')}
                                  className={`py-2 rounded-lg text-xs font-black transition-all ${selectedPersonnel.role === 'driver' ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/20' : 'bg-white/50 text-blue-500 border border-blue-500/20'}`}
                                >
                                  DRIVER
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedRole('leader')}
                                  className={`py-2 rounded-lg text-xs font-black transition-all ${selectedPersonnel.role === 'leader' ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/20' : 'bg-white/50 text-blue-500 border border-blue-500/20'}`}
                                >
                                  LEADER
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="bg-blue-500/10 p-3 rounded-lg border border-blue-500/20">
                              <p className="text-[10px] font-black text-blue-500 uppercase">Role: Driver</p>
                              <p className="text-[9px] text-blue-500/70">Leaders can only activate driver accounts.</p>
                            </div>
                          )}
                          <div>
                            <label className="block text-fluid-xs font-black uppercase tracking-widest mb-1 text-blue-500">3. Assign a branch</label>
                            {role === 'admin' ? (
                              <select
                                value={selectedPersonnel.branch || ''}
                                onChange={(e) => setSelectedBranchValue(e.target.value || undefined)}
                                className="input border-blue-500/30 bg-blue-500/5 focus:border-blue-500"
                                required
                              >
                                <option value="">-- Select a branch --</option>
                                {(branchesLoading ? [] : branches).map(b => (
                                  <option key={b.code} value={b.code}>{b.code} - {b.name}</option>
                                ))}
                              </select>
                            ) : (
                              <div className="input border-blue-500/30 bg-blue-500/20 flex items-center px-3 text-sm font-bold text-blue-600">
                                Branch {user?.branch} (based on your access)
                              </div>
                            )}
                          </div>
                        </div>
                        <button 
                          type="submit" 
                          disabled={!selectedPersonnel.branch || actionLoading === selectedPersonnel._id} 
                          className="btn btn-primary w-full h-14 text-sm font-black uppercase tracking-widest shadow-xl shadow-blue-500/10"
                        >
                          {actionLoading === selectedPersonnel._id ? 'Processing...' : 'Save and activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeactivate(selectedPersonnel._id)}
                          className="btn btn-ghost w-full text-[10px] uppercase font-black tracking-widest opacity-50"
                        >
                          Return to pending
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {role === 'admin' && (
                          <div className="pt-1">
                            <label className="block text-fluid-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
                              Role
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedRole('driver')}
                                className={`py-2 rounded-lg text-xs font-black transition-all ${selectedPersonnel.role === 'driver' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-inset)] text-[var(--text-muted)] border border-[var(--border)]'}`}
                              >
                                DRIVER
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedRole('leader')}
                                className={`py-2 rounded-lg text-xs font-black transition-all ${selectedPersonnel.role === 'leader' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-inset)] text-[var(--text-muted)] border border-[var(--border)]'}`}
                              >
                                LEADER
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Tier selector */}
                        <div className="pt-1">
                          <label className="flex items-center gap-1.5 text-fluid-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
                            <Shield className="w-3.5 h-3.5" />
                            Avatar Frame
                          </label>
                          <div className="grid grid-cols-5 gap-2">
                            {PERFORMANCE_TIERS.map((tier) => {
                              const cfg = PERFORMANCE_TIER_CONFIG[tier];
                              const isSelected = (selectedPersonnel.performanceTier ?? 'standard') === tier;
                              return (
                                <button
                                  key={tier}
                                  type="button"
                                  onClick={() => setSelectedTier(tier)}
                                  className="flex flex-col items-center gap-1 py-2 px-1 rounded-[var(--radius-md)] transition-all"
                                  style={{
                                    background: isSelected ? 'var(--bg-inset)' : 'transparent',
                                    border: isSelected ? '2px solid var(--accent)' : '2px solid transparent',
                                  }}
                                >
                                  <UserAvatar
                                    imageUrl={selectedPersonnel.lineProfileImage}
                                    displayName={selectedPersonnel.name || selectedPersonnel.lineDisplayName}
                                    tier={tier}
                                    size="xs"
                                  />
                                  <span className="text-[10px] font-medium leading-none" style={{ color: isSelected ? 'var(--accent)' : 'var(--text-muted)' }}>
                                    {cfg.label.split(' ')[0]}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-fluid-xs mb-1" style={{ color: 'var(--text-muted)' }}>First name</label>
                            <input type="text" value={selectedPersonnel.name || ''} onChange={(e) => setSelectedTextField('name', e.target.value)} className="input" placeholder="Enter first name" required />
                          </div>
                          <div>
                            <label className="block text-fluid-xs mb-1" style={{ color: 'var(--text-muted)' }}>Last name</label>
                            <input type="text" value={selectedPersonnel.surname || ''} onChange={(e) => setSelectedTextField('surname', e.target.value)} className="input" placeholder="Enter last name" required />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-fluid-xs mb-1" style={{ color: 'var(--text-muted)' }}>Employee ID</label>
                            <input type="text" value={selectedPersonnel.employeeId || ''} onChange={(e) => setSelectedTextField('employeeId', e.target.value)} className="input" placeholder="Enter employee ID" />
                          </div>
                          <div>
                            <label className="block text-fluid-xs mb-1" style={{ color: 'var(--text-muted)' }}>Phone number</label>
                            <input type="tel" value={selectedPersonnel.phone || ''} onChange={(e) => setSelectedTextField('phone', e.target.value)} className="input" placeholder="08x-xxxxxxx" />
                          </div>
                        </div>

                        <div>
                          <label className="block text-fluid-xs mb-1" style={{ color: 'var(--text-muted)' }}>Start date</label>
                          <input type="date" value={selectedPersonnel.startDate || ''} onChange={(e) => setSelectedTextField('startDate', e.target.value)} className="input" />
                        </div>

                        <div>
                          <label className="block text-fluid-xs mb-1" style={{ color: 'var(--text-muted)' }}>Change branch</label>
                          <select
                            value={selectedPersonnel.branch || ''}
                            onChange={(e) => setSelectedBranchValue(e.target.value)}
                            className="input"
                            required
                          >
                            {(branchesLoading ? [] : branches).map(b => (
                              <option key={b.code} value={b.code}>{b.code}</option>
                            ))}
                          </select>
                        </div>

                        {/* Leave Days Input */}
                        <div className="rounded-2xl border border-[var(--border)] overflow-hidden">
                          <div className="flex items-center gap-2 px-3 py-2 bg-[var(--bg-inset)]">
                            <CalendarDays className="w-3.5 h-3.5 text-[var(--accent)]" />
                            <span className="text-[10px] font-black uppercase tracking-widest opacity-60">Leave balances</span>
                          </div>
                          <div className="grid grid-cols-4 gap-0 divide-x divide-[var(--border)]">
                            <div className="p-3">
                              <label className="block text-[8px] font-black uppercase tracking-widest text-emerald-500 mb-1.5">Annual leave</label>
                              <input
                                type="number"
                                min="0"
                                max="365"
                                value={selectedPersonnel.vacationDays ?? 10}
                                onChange={(e) => setSelectedQuotaField('vacationDays', Number(e.target.value))}
                                className="w-full text-center text-lg font-black bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-emerald-500 rounded-lg p-1"
                              />
                              <p className="text-[8px] text-center opacity-30 uppercase tracking-widest">days</p>
                            </div>
                            <div className="p-3">
                              <label className="block text-[8px] font-black uppercase tracking-widest text-rose-500 mb-1.5">Sick leave</label>
                              <input
                                type="number"
                                min="0"
                                max="365"
                                value={selectedPersonnel.sickDays ?? 10}
                                onChange={(e) => setSelectedQuotaField('sickDays', Number(e.target.value))}
                                className="w-full text-center text-lg font-black bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-rose-500 rounded-lg p-1"
                              />
                              <p className="text-[8px] text-center opacity-30 uppercase tracking-widest">days</p>
                            </div>
                            <div className="p-3">
                              <label className="block text-[8px] font-black uppercase tracking-widest text-amber-500 mb-1.5">Personal leave</label>
                              <input
                                type="number"
                                min="0"
                                max="365"
                                value={selectedPersonnel.personalDays ?? 5}
                                onChange={(e) => setSelectedQuotaField('personalDays', Number(e.target.value))}
                                className="w-full text-center text-lg font-black bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-amber-500 rounded-lg p-1"
                              />
                              <p className="text-[8px] text-center opacity-30 uppercase tracking-widest">days</p>
                            </div>
                            <div className="p-3">
                              <label className="block text-[8px] font-black uppercase tracking-widest text-slate-400 mb-1.5">Unpaid leave</label>
                              <input
                                type="number"
                                min="0"
                                max="365"
                                value={selectedPersonnel.unpaidDays ?? 3}
                                onChange={(e) => setSelectedQuotaField('unpaidDays', Number(e.target.value))}
                                className="w-full text-center text-lg font-black bg-transparent border-0 focus:outline-none focus:ring-1 focus:ring-slate-400 rounded-lg p-1"
                              />
                              <p className="text-[8px] text-center opacity-30 uppercase tracking-widest">days</p>
                            </div>
                          </div>
                        </div>

                        <div className="flex gap-3 pt-2">
                        <button type="button" onClick={closePersonnelDetails} className="btn btn-secondary flex-1">Cancel</button>
                          <button type="submit" disabled={actionLoading === selectedPersonnel._id} className="btn btn-primary flex-1 h-12 shadow-lg shadow-[var(--accent)]/10">
                            {actionLoading === selectedPersonnel._id ? 'Processing...' : '3. Save changes'}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeactivate(selectedPersonnel._id)}
                          disabled={actionLoading === selectedPersonnel._id}
                          className="btn btn-ghost w-full text-[10px] uppercase font-black tracking-widest mt-2"
                          style={{ color: 'var(--warning)' }}
                        >
                          <AlertCircle className="w-3.5 h-3.5" />
                          Deactivate employee
                        </button>
                      </div>
                    )}
                  </>
                )}
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Confirm Modal */}
      <AnimatePresence>
        {showDeleteModal && (
          <AdminModalShell
            onClose={closeDeleteModal}
            contentClassName="card-neo w-full sm:max-w-sm rounded-t-[var(--radius-xl)] sm:rounded-[var(--radius-xl)] p-4"
          >
              <div className="text-center">
                <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: 'rgba(239,68,68,0.1)' }}>
                  <Trash2 className="w-7 h-7" style={{ color: 'var(--danger)' }} />
                </div>
                <h3 className="text-fluid-lg font-bold mb-2" style={{ color: 'var(--text-primary)' }}>Delete employee</h3>
                <p className="text-fluid-sm mb-3" style={{ color: 'var(--text-muted)' }}>
                  Delete this employee?<br/>
                  Their leave requests and records submitted on their behalf will also be deleted.
                </p>
                <div className="flex gap-3">
                  <button 
                    onClick={closeDeleteModal} 
                    className="btn btn-secondary flex-1"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={handleDeleteDriver} 
                    disabled={actionLoading !== null}
                    className="btn flex-1"
                    style={{ background: 'var(--danger)', color: 'white' }}
                  >
                    {actionLoading ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </div>
          </AdminModalShell>
        )}
      </AnimatePresence>

      <ProfileModal canViewHistory language="en" user={profileUser} open={showProfile} onClose={closeProfile} />
      <ImageViewerModal language="en" imageUrl={viewDocImage} onClose={() => setViewDocImage(null)} />
      <BottomNav role={role} />
    </div>
  );
}

function DocField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-2 text-[10px]">
      <span className="text-[var(--text-muted)] shrink-0">{label}</span>
      <span className="text-right text-[var(--text-primary)]">{value}</span>
    </div>
  );
}

function Loading() {
  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg-base)' }}>
      <AdminLoadingState className="py-0" />
    </div>
  );
}

export default function DriverManagementPage() {
  return (
    <Suspense fallback={<Loading />}>
      <DriverManagementContent />
    </Suspense>
  );
}




