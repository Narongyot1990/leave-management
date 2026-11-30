'use client';

interface AdminRejectReasonFormProps {
  language?: 'th' | 'en';
  rejectReason: string;
  isSubmitting: boolean;
  onRejectReasonChange: (value: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function AdminRejectReasonForm({
  rejectReason,
  isSubmitting,
  language = 'th',
  onRejectReasonChange,
  onCancel,
  onConfirm,
}: AdminRejectReasonFormProps) {
  return (
    <>
      <h3 className="text-fluid-lg font-bold mb-4" style={{ color: 'var(--text-primary)' }}>{language === 'en' ? 'Reason for rejection' : 'เหตุผลที่ไม่อนุมัติ'}</h3>
      <textarea
        value={rejectReason}
        onChange={(event) => onRejectReasonChange(event.target.value)}
        rows={4}
        className="input resize-none"
        placeholder={language === 'en' ? 'Enter a reason...' : 'กรุณาระบุเหตุผล...'}
        autoFocus
      />
      <div className="flex gap-3 mt-4">
        <button onClick={onCancel} className="btn btn-secondary flex-1">
          {language === 'en' ? 'Cancel' : 'ยกเลิก'}
        </button>
        <button
          onClick={onConfirm}
          disabled={isSubmitting || !rejectReason.trim()}
          className="btn btn-danger flex-1"
        >
          {language === 'en'
            ? (isSubmitting ? 'Rejecting...' : 'Confirm rejection')
            : (isSubmitting ? 'กำลัง...' : 'ยืนยัน')}
        </button>
      </div>
    </>
  );
}
