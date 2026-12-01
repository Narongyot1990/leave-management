'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import DriverProfile from '@/components/DriverProfile';
import { useAccountLanguage } from '@/components/LanguageProvider';
import type { AppLanguage } from '@/lib/language';

export interface ProfileUser {
  id: string;
  _id?: string;
  lineDisplayName: string;
  linePublicId?: string;
  lineProfileImage?: string;
  performanceTier?: string;
  performancePoints?: number;
  performanceLevel?: number;
  name?: string;
  surname?: string;
  phone?: string;
  employeeId?: string;
  branch?: string;
  status?: 'active' | 'pending';
  approvedCount?: number;
  lastSeen?: string;
  isOnline?: boolean;
}

interface ProfileModalProps {
  language?: AppLanguage;
  canViewHistory?: boolean;
  user: ProfileUser | null;
  open: boolean;
  onClose: () => void;
}

export default function ProfileModal({ user, open, onClose, language: fallback = 'th', canViewHistory = false }: ProfileModalProps) {
  const language = useAccountLanguage()?.language ?? fallback;
  if (!open || !user) return null;
  return <ProfileScreen key={user.id || user._id} user={user} onClose={onClose} language={language} canViewHistory={canViewHistory} />;
}

function ProfileScreen({ user, onClose, language, canViewHistory }: {
  user: ProfileUser; onClose: () => void; language: AppLanguage; canViewHistory: boolean;
}) {
  const userId = user.id || user._id;
  const [loaded, setLoaded] = useState<{ user?: ProfileUser } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const english = language === 'en';
  const title = english ? 'Driver profile' : 'โปรไฟล์พนักงานขับรถ';

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const previousOverflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    fetch('/api/users/' + encodeURIComponent(userId), { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        const data = await response.json();
        if (!controller.signal.aborted) {
          setLoaded(response.ok && data.success && data.user ? { user: { ...data.user, id: userId } } : {});
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoaded({});
      });
    return () => controller.abort();
  }, [userId]);

  return (
    <dialog ref={dialog} aria-label={title} lang={language}
      onCancel={event => { event.preventDefault(); onClose(); }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-[var(--bg-base)] p-0 text-[var(--text-primary)]">
      <div className="flex h-full flex-col">
        <div className="shrink-0 border-b border-[var(--border)] bg-[var(--bg-surface)] pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex min-h-12 w-full max-w-4xl items-center gap-2 px-4 sm:px-6">
            <button type="button" onClick={onClose} className="inline-flex min-h-11 items-center gap-1.5 pr-2 text-sm font-medium text-[var(--accent)]">
              <ArrowLeft size={18} aria-hidden="true" /> {english ? 'Back' : 'กลับ'}
            </button>
            <span className="text-sm font-semibold">{title}</span>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
          {userId && !loaded
            ? <p role="status" className="p-4 text-center text-sm text-[var(--text-muted)]">{english ? 'Loading…' : 'กำลังโหลด…'}</p>
            : <DriverProfile user={loaded?.user ?? user} language={language} canViewHistory={canViewHistory} />}
        </div>
      </div>
    </dialog>
  );
}
