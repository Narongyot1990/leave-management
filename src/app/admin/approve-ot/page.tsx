'use client';
import { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, Inbox, CheckCheck } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import AdminSectionTabs from '@/components/AdminSectionTabs';
import { approvalViews } from '@/lib/admin-navigation';
import BottomNav from '@/components/BottomNav';
import Sidebar from '@/components/Sidebar';
import AdminBranchFilter from '@/components/AdminBranchFilter';
import OtApproveRequestCard, { type OtApproveRequest } from '@/components/OtApproveRequestCard';
import AdminRejectReasonForm from '@/components/AdminRejectReasonForm';
import AdminModalShell from '@/components/AdminModalShell';
import { AdminEmptyState, AdminLoadingState } from '@/components/AdminPageStates';
import ProfileModal, { type ProfileUser } from '@/components/ProfileModal';
import { usePusher } from '@/hooks/usePusher';
import { useBranches } from '@/hooks/useBranches';
import { useAdminSession } from '@/hooks/useAdminSession';
import { useAdminBranchScope } from '@/hooks/useAdminBranchScope';
import { useToast } from '@/components/Toast';

export default function AdminApproveOtPage() {
  const { branches, loading: branchesLoading } = useBranches();
  const { user } = useAdminSession();
  const role = 'admin' as const;
  const [requests, setRequests] = useState<OtApproveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [newRequestAlert, setNewRequestAlert] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [profileUser, setProfileUser] = useState<ProfileUser | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const { selectedBranch, setSelectedBranch, withBranchParam } = useAdminBranchScope();

  const closeRejectModal = useCallback(() => {
    setShowRejectModal(false);
    setRejectingId(null);
    setRejectReason('');
  }, []);

  const openProfile = useCallback((requestUser: OtApproveRequest['userId']) => {
    setProfileUser(requestUser as ProfileUser);
    setShowProfile(true);
  }, []);

  const closeProfile = useCallback(() => {
    setShowProfile(false);
  }, []);

  const fetchPending = useCallback(async () => {
    try {
      const url = withBranchParam('/api/ot?status=pending');
      const response = await fetch(url);
      const data = await response.json();
      if (data.success) {
        setRequests(data.requests);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [withBranchParam]);

  useEffect(() => {
    if (!user) return;
    fetchPending();
  }, [user, fetchPending]);

  const { showToast } = useToast();

  const handleNewOt = useCallback((data: { userName?: string }) => {
    setNewRequestAlert(true);
    fetchPending();
    showToast('notification', `New extra income request from ${data?.userName || 'Employee'}`);
    const audio = new Audio('/notification.mp3');
    audio.play().catch(() => {});
    setTimeout(() => setNewRequestAlert(false), 5000);
  }, [fetchPending, showToast]);

  const handleOtStatusChanged = useCallback(() => {
    fetchPending();
  }, [fetchPending]);

  usePusher('ot-requests', [
    { event: 'new-ot-request', callback: handleNewOt },
    { event: 'ot-status-changed', callback: handleOtStatusChanged },
    { event: 'ot-cancelled', callback: handleOtStatusChanged },
  ], !!user);

  const handleAction = async (id: string, status: 'approved' | 'rejected') => {
    if (!user) return;

    if (status === 'rejected') {
      setRejectingId(id);
      setRejectReason('');
      setShowRejectModal(true);
      return;
    }

    setActionLoading(id);

    try {
      const response = await fetch(`/api/ot/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });

      const data = await response.json();

      if (data.success) {
        setRequests((previous) => previous.filter((request) => request._id !== id));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!user || !rejectingId || !rejectReason.trim()) {
      return;
    }

    setActionLoading(rejectingId);

    try {
      const response = await fetch(`/api/ot/${rejectingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'rejected', rejectedReason: rejectReason.trim() }),
      });

      const data = await response.json();

      if (data.success) {
        setRequests((previous) => previous.filter((request) => request._id !== rejectingId));
        closeRejectModal();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleApproveAll = async () => {
    if (!user || requests.length === 0) return;
    if (!window.confirm(`Approve all ${requests.length} requests?`)) {
      return;
    }

    setBatchLoading(true);
    try {
      const response = await fetch('/api/ot/batch-approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: requests.map((request) => request._id) }),
      });

      const data = await response.json();
      if (data.success) {
        setRequests((previous) => previous.filter((request) => !data.approvedIds.includes(request._id)));
        showToast('success', `Approved ${data.approvedIds.length} requests`);
      }
    } catch (err) {
      console.error(err);
      showToast('error', 'Unable to approve all requests');
    } finally {
      setBatchLoading(false);
    }
  };

  if (!user) {
    return null;
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-base)' }}>
      <Sidebar role={role} />

      <AnimatePresence>
        {newRequestAlert && (
          <motion.div
            initial={{ y: -60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -60, opacity: 0 }}
            className="fixed top-0 left-0 right-0 z-50 flex items-center justify-center gap-2 px-4 py-3"
            style={{ background: 'var(--success)', color: 'white' }}
          >
            <Bell className="w-4 h-4" />
            <span className="text-fluid-sm font-semibold">New extra income request</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="lg:pl-[240px] pb-[72px] lg:pb-6">
        <PageHeader
          title="Approvals"
          backHref="/admin/home"
          rightContent={
            <span className="badge badge-accent">{requests.length} requests</span>
          }
        />
        <AdminSectionTabs views={approvalViews} />

        <div className="px-4 lg:px-8 py-3">
          <div className="max-w-3xl mx-auto space-y-4">
            <div className="flex min-w-0 items-center justify-between gap-1.5">
              <AdminBranchFilter
                selectedBranch={selectedBranch}
                onSelectBranch={setSelectedBranch}
                branchCodes={(branchesLoading ? [] : branches).map((b) => b.code)}
                className="w-28 shrink-0"
              />

              {requests.length > 0 && (
                <button
                  type="button"
                  onClick={handleApproveAll}
                  disabled={batchLoading}
                  className="inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--accent)] px-3 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-50"
                >
                  {batchLoading ? (
                    <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  ) : (
                    <>
                      <CheckCheck className="w-4 h-4" />
                      Approve all ({requests.length})
                    </>
                  )}
                </button>
              )}
            </div>

            {loading ? (
              <AdminLoadingState />
            ) : requests.length === 0 ? (
              <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                <AdminEmptyState
                  icon={Inbox}
                  message="No requests pending approval"
                  note="You will be notified when a new request arrives"
                />
              </motion.div>
            ) : (
              <div className="space-y-3">
                <AnimatePresence>
                  {requests.map((request, index) => (
                    <OtApproveRequestCard language="en"
                      key={request._id}
                      request={request}
                      index={index}
                      actionLoading={actionLoading}
                      onOpenProfile={openProfile}
                      onApprove={(id) => handleAction(id, 'approved')}
                      onReject={(id) => handleAction(id, 'rejected')}
                    />
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {showRejectModal && (
          <AdminModalShell
            onClose={closeRejectModal}
            contentClassName="card-neo w-full sm:max-w-sm rounded-t-[var(--radius-xl)] sm:rounded-[var(--radius-xl)] p-4"
          >
            <AdminRejectReasonForm language="en"
              rejectReason={rejectReason}
              isSubmitting={actionLoading === rejectingId}
              onRejectReasonChange={setRejectReason}
              onCancel={closeRejectModal}
              onConfirm={handleConfirmReject}
            />
          </AdminModalShell>
        )}
      </AnimatePresence>

      <ProfileModal canViewHistory language="en" user={profileUser} open={showProfile} onClose={closeProfile} />
      <BottomNav role={role} />
    </div>
  );
}
