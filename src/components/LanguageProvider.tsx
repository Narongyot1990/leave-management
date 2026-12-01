'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import type { AppLanguage } from '@/lib/language';

const endpoint = '/api/user/preferences/language';
const LanguageContext = createContext<{
  language?: AppLanguage;
  busy: boolean;
  saveError: boolean;
  save: (language: AppLanguage) => Promise<void>;
} | null>(null);

function AccountLanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<AppLanguage>();
  const [busy, setBusy] = useState(true);
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadLanguage() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted && (data.language === 'th' || data.language === 'en')) {
          setLanguage(data.language);
        }
      } catch {
        // Use the role default if the account preference is unavailable.
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void loadLanguage();
    return () => controller.abort();
  }, []);

  async function save(next: AppLanguage) {
    if (busy) return;
    setBusy(true);
    setSaveError(false);
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: next }),
      });
      if (!response.ok) throw new Error('Unable to save preference');
      setLanguage(next);
    } catch {
      setSaveError(true);
    } finally {
      setBusy(false);
    }
  }

  return <LanguageContext.Provider value={{ language, busy, saveError, save }}>{children}</LanguageContext.Provider>;
}

export default function LanguageProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === '/login' || pathname?.startsWith('/login/') || pathname === '/admin/login') return children;
  return <AccountLanguageProvider>{children}</AccountLanguageProvider>;
}

export function useAccountLanguage() {
  return useContext(LanguageContext);
}
