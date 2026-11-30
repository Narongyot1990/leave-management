'use client';

import { adminToolbarField } from './AdminToolbar';

interface AdminBranchFilterProps {
  selectedBranch: string;
  onSelectBranch: (branch: string) => void;
  branchCodes: string[];
  allLabel?: string;
  className?: string;
}

export default function AdminBranchFilter({
  selectedBranch,
  onSelectBranch,
  branchCodes,
  allLabel = 'All branches',
  className = 'max-w-full',
}: AdminBranchFilterProps) {
  return (
    <select
      aria-label="Branch"
      value={selectedBranch}
      onChange={event => onSelectBranch(event.target.value)}
      className={`${adminToolbarField} ${className}`}
    >
      <option value="all">{allLabel}</option>
      {branchCodes.map(code => <option key={code} value={code}>{code}</option>)}
    </select>
  );
}
