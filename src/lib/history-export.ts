import { downloadCsv } from '@/lib/csv-export';
import { getLeaveTypeMeta, getStatusBadge } from '@/lib/leave-types';
import { getIncomeClaimTypeMeta } from '@/lib/ot-types';
import { getWorkDurationLabel } from '@/lib/ot-duration';
import { formatDate, getLeaveDays } from '@/lib/date-utils';

interface PersonLike {
  name?: string;
  surname?: string;
  lineDisplayName?: string;
  employeeId?: string;
  branch?: string;
}

function personName(p?: PersonLike) {
  if (!p) return '';
  return `${p.name || ''} ${p.surname || ''}`.trim() || p.lineDisplayName || '';
}

export interface LeaveCsvRecord {
  userId?: PersonLike;
  leaveType: string;
  startDate: string;
  endDate: string;
  status: string;
  rejectedReason?: string;
  approvedBy?: PersonLike;
  approvedAt?: string;
}

export function exportLeaveHistoryCsv(records: LeaveCsvRecord[], filename: string, language: 'th' | 'en' = 'th'): boolean {
  if (records.length === 0) return false;

  const headers = language === 'en'
    ? ['Employee ID', 'Employee name', 'Branch', 'Leave type', 'Start date', 'End date', 'Days', 'Status', 'Rejection reason', 'Approved by', 'Approval date']
    : ['รหัสพนักงาน', 'ชื่อ-นามสกุล', 'สาขา', 'ประเภทการลา', 'วันที่เริ่ม', 'วันที่สิ้นสุด', 'จำนวนวัน', 'สถานะ', 'เหตุผลไม่อนุมัติ', 'ผู้อนุมัติ', 'วันที่อนุมัติ'];
  const rows = records.map((r) => [
    r.userId?.employeeId || '',
    personName(r.userId),
    r.userId?.branch || '',
    getLeaveTypeMeta(r.leaveType, language).label,
    formatDate(r.startDate, language),
    formatDate(r.endDate, language),
    getLeaveDays(r.startDate, r.endDate),
    getStatusBadge(r.status, language).label,
    r.rejectedReason || '',
    personName(r.approvedBy),
    r.approvedAt ? formatDate(r.approvedAt, language) : '',
  ]);

  downloadCsv(filename, headers, rows);
  return true;
}

export interface OtCsvRecord {
  userId?: PersonLike;
  claimType: string;
  date: string;
  startTime?: string;
  endTime?: string;
  reason: string;
  status: string;
  rejectedReason?: string;
  approvedBy?: PersonLike;
  approvedAt?: string;
}

export function exportOtHistoryCsv(records: OtCsvRecord[], filename: string, language: 'th' | 'en' = 'th'): boolean {
  if (records.length === 0) return false;

  const headers = language === 'en'
    ? ['Employee ID', 'Employee name', 'Branch', 'Extra income type', 'Work date', 'Start time', 'End time', 'Work duration', 'Reason', 'Status', 'Rejection reason', 'Approved by', 'Approval date']
    : ['รหัสพนักงาน', 'ชื่อ-นามสกุล', 'สาขา', 'ประเภทรายได้พิเศษ', 'วันที่', 'เวลาเริ่ม', 'เวลาจบ', 'รวมเวลาทำงาน', 'เหตุผล', 'สถานะ', 'เหตุผลไม่อนุมัติ', 'ผู้อนุมัติ', 'วันที่อนุมัติ'];
  const rows = records.map((r) => [
    r.userId?.employeeId || '',
    personName(r.userId),
    r.userId?.branch || '',
    getIncomeClaimTypeMeta(r.claimType, language).label,
    formatDate(r.date, language),
    r.startTime || '',
    r.endTime || '',
    getWorkDurationLabel(r.startTime, r.endTime, language) || '',
    r.reason,
    getStatusBadge(r.status, language).label,
    r.rejectedReason || '',
    personName(r.approvedBy),
    r.approvedAt ? formatDate(r.approvedAt, language) : '',
  ]);

  downloadCsv(filename, headers, rows);
  return true;
}
