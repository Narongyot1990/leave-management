'use client';

import { useId, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { Languages, Pencil, Phone } from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { useAccountLanguage } from '@/components/LanguageProvider';
import { IncentivePanel, LeavePanel, PerformancePanel } from '@/components/DriverProfilePanels';
import type { AppLanguage } from '@/lib/language';

export interface ProfileUserData {
  id?: string;
  _id?: string;
  name?: string;
  surname?: string;
  lineDisplayName?: string;
  lineProfileImage?: string;
  phone?: string;
  employeeId?: string;
  branch?: string;
  status?: string;
  performanceTier?: string;
  vacationDays?: number;
  sickDays?: number;
  personalDays?: number;
  unpaidDays?: number;
}

const tabKeys = ['profile', 'leave', 'incentive', 'performance'] as const;

export default function DriverProfile({ user, language: fallback = 'th', isMe = false, canViewHistory = isMe }: {
  user: ProfileUserData;
  language?: AppLanguage;
  isMe?: boolean;
  canViewHistory?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<typeof tabKeys[number]>('profile');
  const tabsId = useId();
  const preference = useAccountLanguage();
  const language = preference?.language ?? fallback;
  const english = language === 'en';
  const userId = user.id || user._id;
  const showTabs = Boolean(canViewHistory && userId);
  const name = [user.name, user.surname].filter(Boolean).join(' ') || user.lineDisplayName || (english ? 'Driver' : 'พนักงานขับรถ');
  const tab = showTabs ? activeTab : 'profile';
  const labels = english ? ['Profile', 'Leave', 'Incentive', 'Performance'] : ['โปรไฟล์', 'การลา', 'รายได้พิเศษ', 'ผลงาน'];
  const missing = english ? 'Not provided' : 'ไม่ระบุ';
  const statusLabels = {
    active: english ? 'Active' : 'เปิดใช้งาน',
    pending: english ? 'Pending approval' : 'รออนุมัติ',
  };

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const target = { ArrowLeft: (index + 3) % 4, ArrowRight: (index + 1) % 4, Home: 0, End: 3 }[event.key as 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End'];
    if (target === undefined) return;
    event.preventDefault();
    const key = tabKeys[target];
    setActiveTab(key);
    document.getElementById(tabsId + '-' + key)?.focus();
  }

  return (
    <div lang={language} className="mx-auto w-full max-w-4xl px-4 pb-4 text-[var(--text-primary)] sm:px-6">
      <header className="flex min-w-0 items-center gap-3 py-3">
        <UserAvatar displayName={name} imageUrl={user.lineProfileImage} tier={user.performanceTier} size={tab === 'profile' ? 'xl' : 'md'} />
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-lg font-semibold leading-tight">{name}</h1>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {[user.employeeId, user.branch].filter(Boolean).join(' · ')}
          </p>
        </div>
        {preference && (
          <button type="button" disabled={preference.busy} onClick={() => void preference.save(english ? 'th' : 'en')}
            aria-label={english ? 'Switch profile language to Thai' : 'เปลี่ยนภาษาโปรไฟล์เป็นภาษาอังกฤษ'}
            className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold hover:bg-[var(--bg-inset)] disabled:opacity-50">
            <Languages size={16} aria-hidden="true" /> {english ? 'EN' : 'TH'}
          </button>
        )}
      </header>
      {preference?.saveError && <p role="status" className="pb-2 text-xs text-[var(--danger)]">{english ? 'Could not save language. Try again.' : 'บันทึกภาษาไม่สำเร็จ กรุณาลองอีกครั้ง'}</p>}
      {showTabs && (
        <div role="tablist" aria-label={english ? 'Driver profile' : 'โปรไฟล์พนักงานขับรถ'} className="sticky top-0 z-10 grid grid-cols-4 border-b border-[var(--border)] bg-[var(--bg-base)]">
          {tabKeys.map((key, index) => (
            <button key={key} id={tabsId + '-' + key} role="tab" type="button" aria-selected={tab === key}
              aria-controls={tabsId + '-panel-' + key} tabIndex={tab === key ? 0 : -1}
              onClick={() => setActiveTab(key)} onKeyDown={event => handleTabKey(event, index)}
              className="min-h-11 border-b-2 border-transparent text-xs font-medium text-[var(--text-secondary)] aria-selected:border-[var(--accent)] aria-selected:text-[var(--accent)] sm:text-sm">
              {labels[index]}
            </button>
          ))}
        </div>
      )}

      <div key={tab} id={tabsId + '-panel-' + tab} role={showTabs ? 'tabpanel' : undefined}
        aria-labelledby={showTabs ? tabsId + '-' + tab : undefined} className="space-y-3 pt-3">
        {tab === 'profile' && (
          <>
            {isMe && (user.status === 'pending' || !user.branch) && (
              <p role="status" className="rounded-lg border border-[var(--border)] p-2 text-sm">
                {user.status === 'pending'
                  ? (english ? 'Your account is awaiting approval.' : 'บัญชีของคุณกำลังรออนุมัติ')
                  : (english ? 'Contact your supervisor to assign your branch.' : 'ติดต่อหัวหน้างานเพื่อระบุสาขาที่สังกัด')}
              </p>
            )}
            <div className="flex min-h-10 items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">{english ? 'Driver details' : 'ข้อมูลพนักงานขับรถ'}</h2>
              {isMe && <Link href="/settings" className="inline-flex min-h-11 items-center gap-1.5 px-2 text-xs font-medium text-[var(--accent)]">
                <Pencil size={14} aria-hidden="true" /> {english ? 'Edit profile' : 'แก้ไขข้อมูล'}
              </Link>}
            </div>
            <dl className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--bg-surface)]">
              {[
                [english ? 'Employee ID' : 'รหัสพนักงาน', user.employeeId],
                [english ? 'Branch' : 'สาขา', user.branch],
                [english ? 'LINE display name' : 'ชื่อใน LINE', user.lineDisplayName],
                [english ? 'Account status' : 'สถานะบัญชี', statusLabels[user.status as keyof typeof statusLabels] ?? user.status],
              ].map(([label, value]) => (
                <div key={label} className="grid min-h-11 grid-cols-[1fr_1.25fr] items-center gap-2 px-3 py-2 text-sm">
                  <dt className="text-[var(--text-muted)]">{label}</dt>
                  <dd className="min-w-0 break-words text-right font-medium">{value || missing}</dd>
                </div>
              ))}
              <div className="flex min-h-11 items-center justify-between gap-2 px-3 text-sm">
                <dt className="text-[var(--text-muted)]">{english ? 'Phone' : 'เบอร์โทรศัพท์'}</dt>
                <dd>{user.phone
                  ? <a href={'tel:' + user.phone} className="inline-flex min-h-11 items-center gap-2 text-[var(--accent)]"><Phone size={14} aria-hidden="true" />{user.phone}</a>
                  : missing}</dd>
              </div>
            </dl>
          </>
        )}
        {userId && tab === 'leave' && <LeavePanel userId={userId} language={language} balances={user} />}
        {userId && tab === 'incentive' && <IncentivePanel userId={userId} language={language} />}
        {userId && tab === 'performance' && <PerformancePanel userId={userId} language={language} />}
      </div>
    </div>
  );
}
