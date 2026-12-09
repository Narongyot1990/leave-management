'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

const options = [
  { state: 'new', label: 'Driver ใหม่ (ยังไม่กรอกข้อมูล)', desc: 'จะเจอหน้า /profile-setup' },
  { state: 'pending', label: 'Driver รอยืนยัน (pending)', desc: 'กรอกข้อมูลแล้ว รอหัวหน้างานอนุมัติ' },
  { state: 'active', label: 'Driver ใช้งานได้ (active)', desc: 'เห็นโควต้าลาครบ' },
] as const;

export default function DevLoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState<string | null>(null);

  const login = async (state: string) => {
    setLoading(state);
    try {
      const res = await fetch('/api/auth/dev-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state }),
      });
      const data = await res.json();
      if (data.success) {
        localStorage.setItem('driverUser', JSON.stringify(data.user));
        router.push('/home');
      } else {
        alert(data.error || 'ไม่สามารถใช้งานได้ (น่าจะเพราะรันบน production)');
      }
    } finally {
      setLoading(null);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f1f5f9' }}>
      <div style={{ width: '100%', maxWidth: 420, padding: 24 }}>
        <h1 style={{ fontSize: 20, fontWeight: 800, marginBottom: 4 }}>Dev Login (เฉพาะโหมดพัฒนา)</h1>
        <p style={{ fontSize: 13, color: '#64748b', marginBottom: 20 }}>เลือกสถานะ driver เพื่อดู UI โดยไม่ต้อง login ด้วย LINE จริง</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {options.map((o) => (
            <button
              key={o.state}
              onClick={() => login(o.state)}
              disabled={loading !== null}
              style={{
                textAlign: 'left',
                padding: 16,
                borderRadius: 12,
                border: '1px solid #e2e8f0',
                background: '#fff',
                cursor: 'pointer',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 14 }}>{o.label}</div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{o.desc}</div>
              {loading === o.state && <div style={{ fontSize: 12, marginTop: 6 }}>กำลังเข้าสู่ระบบ...</div>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
