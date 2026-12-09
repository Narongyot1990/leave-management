'use client';

import { useState } from 'react';
import { CheckCircle2, XCircle, Clock, Phone, ImageIcon, History, ShieldAlert } from 'lucide-react';
import AdminCardShell from '@/components/AdminCardShell';
import UserAvatar from '@/components/UserAvatar';
import ImageViewerModal from '@/components/ImageViewerModal';
import OtPersonHistoryModal from '@/components/OtPersonHistoryModal';
import { getStatusBadge } from '@/lib/leave-types';
import { formatDate } from '@/lib/date-utils';
import { getIncomeClaimTypeMeta } from '@/lib/ot-types';
import { getWorkDurationLabel } from '@/lib/ot-duration';

export interface OtApproveRequest {
  _id: string;
  userId: {
    _id: string;
    lineDisplayName: string;
    lineProfileImage?: string;
    performanceTier?: string;
    name?: string;
    surname?: string;
    employeeId?: string;
    phone?: string;
  };
  date: string;
  claimType: string;
  startTime?: string;
  endTime?: string;
  reason: string;
  photoUrl?: string;
  status: string;
  createdAt: string;
}

interface OtApproveRequestCardProps {
  language?: 'th' | 'en';
  request: OtApproveRequest;
  index: number;
  actionLoading: string | null;
  canApprove?: boolean;
  onOpenProfile: (requestUser: OtApproveRequest['userId']) => void;
  onApprove: (requestId: string) => void;
  onReject: (requestId: string) => void;
}

export default function OtApproveRequestCard({
  request,
  index,
  actionLoading,
  canApprove = true,
  language = 'th',
  onOpenProfile,
  onApprove,
  onReject,
}: OtApproveRequestCardProps) {
  const [showPhoto, setShowPhoto] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  return (
    <AdminCardShell
      key={request._id}
      initial={{ y: 15, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ x: 20, opacity: 0 }}
      transition={{ delay: index * 0.05 }}
      className="overflow-hidden"
    >
      <div className="p-4 flex items-start gap-3" style={{ borderBottom: '1px solid var(--border)' }}>
        <UserAvatar
          imageUrl={request.userId?.lineProfileImage}
          displayName={request.userId?.name || request.userId?.lineDisplayName}
          tier={request.userId?.performanceTier}
          size="md"
          onClick={() => onOpenProfile(request.userId)}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-fluid-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
              {request.userId?.name && request.userId?.surname
                ? `${request.userId.name} ${request.userId.surname}`
                : request.userId?.lineDisplayName || 'Unknown'}
              {request.userId?.employeeId && (
                <span className="text-fluid-xs font-normal" style={{ color: 'var(--text-muted)' }}>({request.userId.employeeId})</span>
              )}
            </h3>
            <span className="badge badge-warning shrink-0">{getStatusBadge('pending', language).label}</span>
          </div>
          <div className="flex items-center justify-between gap-2 mt-0.5">
            <p className="text-fluid-xs truncate" style={{ color: 'var(--text-muted)' }}>
              @{request.userId?.lineDisplayName}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowHistory(true)}
                className="flex items-center gap-1 text-fluid-xs"
                style={{ color: 'var(--accent)' }}
              >
                <History className="w-3.5 h-3.5" />
                {language === 'en' ? 'View history' : 'ดูประวัติ'}
              </button>
              {request.userId?.phone && (
                <a href={`tel:${request.userId.phone}`} className="shrink-0">
                  <Phone className="w-3.5 h-3.5" style={{ color: '#00C853' }} strokeWidth={2} />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="p-4" style={{ background: 'var(--bg-inset)' }}>
        <div className="flex items-center gap-2 mb-2">
          {(() => {
            const typeMeta = getIncomeClaimTypeMeta(request.claimType, language);
            const TypeIcon = typeMeta.icon;
            return (
              <>
                <TypeIcon className="w-4 h-4" style={{ color: typeMeta.color }} strokeWidth={1.8} />
                <span className="text-fluid-sm font-medium" style={{ color: typeMeta.color }}>{typeMeta.label}</span>
              </>
            );
          })()}
        </div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} strokeWidth={1.8} />
            <span className="text-fluid-xs" style={{ color: 'var(--text-muted)' }}>{formatDate(request.date, language)}</span>
          </div>
          {(() => {
            const durationLabel = getWorkDurationLabel(request.startTime, request.endTime, language);
            return durationLabel ? (
              <span className="badge badge-accent shrink-0">
                {request.startTime}–{request.endTime} ({durationLabel})
              </span>
            ) : null;
          })()}
          {request.photoUrl && (
            <button
              type="button"
              onClick={() => setShowPhoto(true)}
              className="btn btn-ghost px-2.5 py-1 min-h-0 text-fluid-xs shrink-0"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              {language === 'en' ? 'View photo' : 'ดูภาพ'}
            </button>
          )}
        </div>
        <p className="text-fluid-xs mt-2" style={{ color: 'var(--text-secondary)' }}>{request.reason}</p>
      </div>

      {canApprove ? (
        <div className="p-3 flex gap-2">
          <button
            onClick={() => onApprove(request._id)}
            disabled={actionLoading === request._id}
            className="btn flex-1 text-fluid-sm font-semibold disabled:opacity-50"
            style={{ background: 'var(--success)', color: 'white', boxShadow: '0 4px 12px rgba(5,150,105,0.2)' }}
          >
            {actionLoading === request._id ? (
              <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                {language === 'en' ? 'Approve' : 'อนุมัติ'}
              </>
            )}
          </button>
          <button
            onClick={() => onReject(request._id)}
            disabled={actionLoading === request._id}
            className="btn btn-danger flex-1 text-fluid-sm font-semibold disabled:opacity-50"
          >
            <XCircle className="w-4 h-4" />
            {language === 'en' ? 'Reject' : 'ไม่อนุมัติ'}
          </button>
        </div>
      ) : (
        <div
          className="flex items-center gap-2 p-3 text-fluid-xs"
          style={{ background: 'var(--bg-inset)', color: 'var(--text-muted)' }}
        >
          <ShieldAlert className="w-4 h-4 shrink-0" />
          {language === 'en' ? "You don't have permission to approve this." : 'คุณไม่มีสิทธิ์อนุมัติรายการนี้'}
        </div>
      )}

      <ImageViewerModal language={language} imageUrl={showPhoto ? request.photoUrl ?? null : null} onClose={() => setShowPhoto(false)} />
      <OtPersonHistoryModal language={language}
        userId={showHistory ? request.userId._id : null}
        displayName={
          request.userId?.name && request.userId?.surname
            ? `${request.userId.name} ${request.userId.surname}`
            : request.userId?.lineDisplayName
        }
        onClose={() => setShowHistory(false)}
      />
    </AdminCardShell>
  );
}
