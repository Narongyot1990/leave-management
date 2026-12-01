'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import { useAccountLanguage } from '@/components/LanguageProvider';
import BottomNav from '@/components/BottomNav';
import Sidebar from '@/components/Sidebar';
import UserAvatar from '@/components/UserAvatar';

interface DriverUser {
  id: string;
  lineDisplayName: string;
  lineProfileImage?: string;
  performanceTier?: string;
  name?: string;
  surname?: string;
  phone?: string;
}

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<DriverUser | null>(null);
  const [name, setName] = useState('');
  const [surname, setSurname] = useState('');
  const english = useAccountLanguage()?.language === 'en';
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const storedUser = localStorage.getItem('driverUser');
    if (!storedUser) {
      router.push('/login');
      return;
    }
    const userData = JSON.parse(storedUser);
    setUser(userData);
    setName(userData.name || '');
    setSurname(userData.surname || '');
    setPhone(userData.phone || '');
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || loading) return;
    setError('');
    setSuccess(false);
    setLoading(true);

    try {
      const response = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: user.id,
          name: name.trim(),
          surname: surname.trim(),
          phone: phone.trim(),
        }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        const updatedUser = { ...user, ...data.user };
        localStorage.setItem('driverUser', JSON.stringify(updatedUser));
        setUser(updatedUser);
        setSuccess(true);
      } else {
        setError(english ? 'Could not save your profile.' : 'บันทึกข้อมูลไม่สำเร็จ');
      }
    } catch {
      setError(english ? 'Could not save your profile.' : 'บันทึกข้อมูลไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    return null;
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-base)' }}>
      <Sidebar role="driver" />

      <div className="lg:pl-[240px] pb-[72px] lg:pb-6">
        <PageHeader title={english ? 'Edit profile' : 'ตั้งค่าข้อมูลส่วนตัว'} backHref="/profile" />

        <div className="px-4 lg:px-8 py-3">
          <div className="max-w-2xl mx-auto space-y-4">
            <AnimatePresence>
              {success && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="card p-4 flex items-center gap-3"
                >
                  <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ background: 'var(--success-light)' }}>
                    <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--success)' }} />
                  </div>
                  <span className="text-fluid-sm font-medium" style={{ color: 'var(--success)' }}>{english ? 'Profile saved' : 'บันทึกข้อมูลสำเร็จ'}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {error && (
              <div className="flex items-center gap-2 p-3 rounded-[var(--radius-md)] text-fluid-sm" style={{ background: 'var(--danger-light)', color: 'var(--danger)' }}>
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            {/* Profile Card */}
            <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="card p-3.5">
              <div className="flex items-center gap-4">
                <UserAvatar imageUrl={user.lineProfileImage} displayName={user.lineDisplayName} tier={user.performanceTier} size="md" />
                <div>
                  <h2 className="text-fluid-lg font-bold" style={{ color: 'var(--text-primary)' }}>{user.lineDisplayName}</h2>
                  <p className="text-fluid-xs" style={{ color: 'var(--text-muted)' }}>{english ? 'Driver' : 'พนักงานขับรถ'}</p>
                </div>
              </div>
            </motion.div>

            <motion.form onSubmit={handleSubmit} initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 }} className="card p-3.5 space-y-4">
              <div>
                <label htmlFor="settings-first-name" className="block text-fluid-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>{english ? 'First name' : 'ชื่อ'}</label>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="input" autoComplete="given-name" id="settings-first-name" />
              </div>
              <div>
                <label htmlFor="settings-last-name" className="block text-fluid-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>{english ? 'Last name' : 'นามสกุล'}</label>
                <input id="settings-last-name" type="text" autoComplete="family-name" value={surname} onChange={event => setSurname(event.target.value)} className="input" />
              </div>
              <div>
                <label htmlFor="settings-phone" className="block text-fluid-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>{english ? 'Phone' : 'เบอร์โทรศัพท์'}</label>
                <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="input" autoComplete="tel" id="settings-phone" />
              </div>
              <button type="submit" disabled={loading} className="btn btn-primary w-full">
                {loading ? (
                  <span className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                    {english ? 'Saving…' : 'กำลังบันทึก…'}
                  </span>
                ) : (english ? 'Save profile' : 'บันทึกข้อมูล')}
              </button>
            </motion.form>
          </div>
        </div>
      </div>

      <BottomNav role="driver" />
    </div>
  );
}



