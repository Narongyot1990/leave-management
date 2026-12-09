'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { AlertCircle, Clock, CheckCircle2, Camera, Loader2, RefreshCw, X, Check } from 'lucide-react';
import { resizeImage } from '@/lib/image-resize';
import { getProxiedImageUrl } from '@/components/ImageViewerModal';
import UserAvatar from '@/components/UserAvatar';
import { usePusher } from '@/hooks/usePusher';

interface DriverUser {
  id: string;
  lineUserId: string;
  lineDisplayName: string;
  lineProfileImage?: string;
  performanceTier?: string;
  name?: string;
  surname?: string;
  phone?: string;
  employeeId?: string;
  status: string;
}

interface LicenseFields {
  idCardNumber: string;
  idCardTitleTh: string;
  idCardFirstNameTh: string;
  idCardLastNameTh: string;
  idCardFirstNameEn: string;
  idCardLastNameEn: string;
  idCardDob: string;
  idCardAddress: string;
  licenseNumber: string;
  licenseType: string;
  licenseIssueDate: string;
  licenseExpiryDate: string;
}

const EMPTY_FIELDS: LicenseFields = {
  idCardNumber: '', idCardTitleTh: '', idCardFirstNameTh: '', idCardLastNameTh: '',
  idCardFirstNameEn: '', idCardLastNameEn: '', idCardDob: '', idCardAddress: '',
  licenseNumber: '', licenseType: '', licenseIssueDate: '', licenseExpiryDate: '',
};

const LICENSE_TYPES = ['T1', 'T2', 'T3', 'T4'];

const STEPS = [
  { step: 1, label: 'เบอร์โทร' },
  { step: 2, label: 'เพิ่มภาพ' },
  { step: 3, label: 'ตรวจข้อมูล' },
  { step: 4, label: 'เสร็จสิ้น' },
] as const;

function LabeledField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-[10px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>{label}</label>
      {children}
    </div>
  );
}

function StepProgress({ current, editable, onJump }: { current: number; editable: boolean; onJump: (step: number) => void }) {
  return (
    <div className="flex items-center">
      {STEPS.map((s, i) => {
        const reached = s.step <= current;
        const jumpable = editable && s.step < 4;
        const dotStyle = {
          background: reached ? 'var(--accent)' : 'var(--bg-inset)',
          color: reached ? 'white' : 'var(--text-muted)',
          border: reached ? 'none' : '1px solid var(--border)',
        };
        return (
          <div key={s.step} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center gap-1">
              {jumpable ? (
                <button
                  type="button"
                  onClick={() => onJump(s.step)}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 cursor-pointer"
                  style={dotStyle}
                >
                  {s.step < current ? <Check className="w-3 h-3" /> : s.step}
                </button>
              ) : (
                <div className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0" style={dotStyle}>
                  {s.step < current ? <Check className="w-3 h-3" /> : s.step}
                </div>
              )}
              <span className="text-[9px] whitespace-nowrap" style={{ color: reached ? 'var(--text-primary)' : 'var(--text-muted)' }}>{s.label}</span>
            </div>
            {i < STEPS.length - 1 && (
              <div className="flex-1 h-[2px] mx-1 mb-4" style={{ background: s.step < current ? 'var(--accent)' : 'var(--border)' }} />
            )}
          </div>
        );
      })}
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  if (!value.trim()) return null;
  return (
    <div className="flex items-start justify-between gap-3 text-[11px]">
      <span style={{ color: 'var(--text-muted)' }}>{label}</span>
      <span className="text-right" style={{ color: 'var(--text-secondary)' }}>{value}</span>
    </div>
  );
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Read error'));
    reader.readAsDataURL(blob);
  });
}

export default function ProfileSetupPage() {
  const router = useRouter();
  const [user, setUser] = useState<DriverUser | null>(null);
  const [step, setStep] = useState(1);
  const [hasExistingData, setHasExistingData] = useState(false);
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [licenseFile, setLicenseFile] = useState<File | null>(null);
  const [licensePreview, setLicensePreview] = useState<string | null>(null);
  const [existingLicenseUrl, setExistingLicenseUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [docError, setDocError] = useState('');
  const [confirmedAccurate, setConfirmedAccurate] = useState(false);
  const [fields, setFields] = useState<LicenseFields>(EMPTY_FIELDS);
  const fileInput = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const storedUser = localStorage.getItem('driverUser');
    if (!storedUser) {
      router.push('/login');
      return;
    }
    const userData = JSON.parse(storedUser);
    setUser(userData);
    setPhone(userData.phone || '');
    const alreadyRegistered = Boolean(userData.name && userData.surname && userData.phone);
    setHasExistingData(alreadyRegistered);
    setStep(alreadyRegistered ? 4 : 1);

    fetch(`/api/users?id=${userData.id}`)
      .then((r) => r.json())
      .then((data) => {
        const existing = data?.users?.[0];
        if (!existing) return;
        setFields((prev) => ({
          ...prev,
          ...Object.fromEntries(
            Object.entries(EMPTY_FIELDS).map(([key]) => [key, existing[key] ?? prev[key as keyof LicenseFields]]),
          ),
        }));
        if (existing.driverLicenseImageUrl) setExistingLicenseUrl(existing.driverLicenseImageUrl);
      })
      .catch(() => { /* prefill is best-effort */ });
  }, [router]);

  useEffect(() => {
    return () => {
      if (licensePreview) URL.revokeObjectURL(licensePreview);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // While waiting on the pending screen, leave the moment HR/the site leader activates the account.
  const waitingForActivation = step === 4 && user?.status === 'pending';

  usePusher('users', [
    { event: 'driver-activated', callback: (data: { userId: string }) => {
      if (data.userId !== user?.id) return;
      // The session cookie still carries the "pending" status from login;
      // hit /api/auth/me first so it reissues it as "active" before we
      // navigate, otherwise middleware bounces us straight back here.
      fetch('/api/auth/me').finally(() => router.push('/home'));
    } },
  ], waitingForActivation);

  useEffect(() => {
    if (!waitingForActivation || !user) return;
    const interval = setInterval(() => {
      fetch('/api/auth/me').then((r) => r.json()).then((data) => {
        if (data.success && data.user?.status === 'active') router.push('/home');
      }).catch(() => { /* keep waiting */ });
    }, 20000);
    return () => clearInterval(interval);
  }, [waitingForActivation, user, router]);

  const handleLicenseSelect = async (file: File) => {
    setDocError('');
    try {
      const resizedBlob = await resizeImage(file);
      const resizedFile = new File([resizedBlob], file.name, { type: resizedBlob.type });

      setLicenseFile(resizedFile);
      setExistingLicenseUrl(null);
      setLicensePreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(resizedFile);
      });

      setScanning(true);
      const dataUrl = await blobToDataUrl(resizedFile);
      const response = await fetch('/api/documents/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: dataUrl }),
      });
      const data = await response.json();
      if (data.success) {
        setFields((prev) => ({
          ...prev,
          ...Object.fromEntries(
            Object.entries(data.fields).filter(([, value]) => value !== null && value !== undefined),
          ),
        }));
        setConfirmedAccurate(false);
      } else {
        setDocError('อ่านข้อมูลจากภาพไม่สำเร็จ กรุณากรอกข้อมูลเองด้านล่าง');
      }
    } catch {
      setDocError('เกิดข้อผิดพลาดระหว่างประมวลผลภาพ');
    } finally {
      setScanning(false);
    }
  };

  const handleRemoveLicense = () => {
    setLicenseFile(null);
    setExistingLicenseUrl(null);
    setLicensePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setFields(EMPTY_FIELDS);
    setConfirmedAccurate(false);
  };

  const updateField = (key: keyof LicenseFields, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
    setConfirmedAccurate(false);
  };

  const validatePhone = () => {
    if (!phone.trim()) {
      setError('กรุณากรอกเบอร์โทรศัพท์');
      return false;
    }
    if (!/^\d{10}$/.test(phone.trim().replace(/[-\s]/g, ''))) {
      setError('กรุณากรอกเบอร์โทรศัพท์ 10 หลัก');
      return false;
    }
    setError('');
    return true;
  };

  const handleSubmit = async () => {
    setError('');
    if (!validatePhone()) return;

    const name = fields.idCardFirstNameTh.trim() || fields.idCardFirstNameEn.trim() || user?.name || '';
    const surname = fields.idCardLastNameTh.trim() || fields.idCardLastNameEn.trim() || user?.surname || '';

    setLoading(true);

    try {
      const response = await fetch('/api/users', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: user?.id,
          phone: phone.trim(),
          ...(name ? { name } : {}),
          ...(surname ? { surname } : {}),
        }),
      });

      const data = await response.json();

      if (!data.success) {
        setError(data.error || 'เกิดข้อผิดพลาด');
        return;
      }

      const hasDocData = licenseFile || Object.values(fields).some((v) => v.trim());
      if (hasDocData) {
        try {
          const formData = new FormData();
          formData.append('userId', user!.id);
          if (licenseFile) formData.append('driverLicenseImage', licenseFile);
          Object.entries(fields).forEach(([key, value]) => {
            if (value.trim()) formData.append(key, value.trim());
          });

          const docResponse = await fetch('/api/users/documents', { method: 'PATCH', body: formData });
          const docData = await docResponse.json();
          if (!docData.success) {
            setDocError('บันทึกเอกสารไม่สำเร็จ สามารถแนบใหม่ได้ภายหลัง');
          }
        } catch {
          setDocError('บันทึกเอกสารไม่สำเร็จ สามารถแนบใหม่ได้ภายหลัง');
        }
      }

      const updatedUser: DriverUser = {
        ...(user as DriverUser),
        ...(name ? { name } : {}),
        ...(surname ? { surname } : {}),
        phone: phone.trim(),
        status: user?.status === 'active' ? 'active' : 'pending',
      };
      localStorage.setItem('driverUser', JSON.stringify(updatedUser));
      setUser(updatedUser);
      setStep(4);
    } catch {
      setError('เกิดข้อผิดพลาด');
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    return null;
  }

  const licenseImageSrc = licensePreview || (existingLicenseUrl ? getProxiedImageUrl(existingLicenseUrl) : null);

  return (
    <div className="h-[100dvh] flex flex-col items-center p-4 overflow-hidden" style={{ background: 'var(--bg-base)' }}>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-[400px] flex flex-col h-full min-h-0">
        <div className="shrink-0 space-y-3 pb-3">
          {step < 4 && (
            <div className="flex items-center gap-3 p-3 rounded-[var(--radius-md)]" style={{ background: 'var(--warning-light)' }}>
              <Clock className="w-4 h-4 shrink-0" style={{ color: 'var(--warning)' }} />
              <div>
                <p className="text-fluid-sm font-medium" style={{ color: 'var(--warning)' }}>สถานะ: {user.status === 'active' ? 'ใช้งานอยู่' : 'รอยืนยัน'}</p>
                <p className="text-fluid-xs" style={{ color: 'var(--text-muted)' }}>กรอกข้อมูลให้ครบเพื่อใช้งานระบบ</p>
              </div>
            </div>
          )}

          <StepProgress current={step} editable={hasExistingData} onJump={setStep} />

          {error && step < 4 && (
            <div className="flex items-center gap-2 p-3 rounded-[var(--radius-md)] text-fluid-sm" style={{ background: 'var(--danger-light)', color: 'var(--danger)' }}>
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}
        </div>

        <div className="card-neo flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="p-3 overflow-y-auto flex-1 min-h-0">
            <AnimatePresence mode="wait">
              {step === 1 && (
                <motion.div key="step1" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }}>
                  <LabeledField label="เบอร์โทรศัพท์">
                    <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="input" placeholder="กรอกเบอร์โทรศัพท์ 10 หลัก" required autoFocus />
                  </LabeledField>
                </motion.div>
              )}

              {step === 2 && (
                <motion.div key="step2" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }}>
                  <p className="text-fluid-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>ใบขับขี่</p>
                  <p className="text-[11px] mb-3" style={{ color: 'var(--text-muted)' }}>เพิ่มรูปใบขับขี่เพื่อให้ระบบกรอกชื่อ-นามสกุลและข้อมูลอื่นให้อัตโนมัติ</p>

                  {docError && (
                    <div className="flex items-center gap-2 p-2.5 mb-3 rounded-[var(--radius-md)] text-[11px]" style={{ background: 'var(--danger-light)', color: 'var(--danger)' }}>
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {docError}
                    </div>
                  )}

                  <div
                    className="aspect-[16/10] rounded-[var(--radius-md)] flex flex-col items-center justify-center gap-1 relative overflow-hidden"
                    style={{ background: 'var(--bg-inset)', border: '1px solid var(--border)' }}
                  >
                    {licenseImageSrc ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={licenseImageSrc} alt="ใบขับขี่" className="absolute inset-0 w-full h-full object-cover" />
                        <div className="absolute top-1.5 right-1.5 flex gap-1">
                          <button
                            type="button"
                            onClick={() => fileInput.current?.click()}
                            aria-label="เปลี่ยนรูป"
                            className="w-6 h-6 rounded-full flex items-center justify-center"
                            style={{ background: 'rgba(0,0,0,0.6)' }}
                          >
                            <RefreshCw className="w-3 h-3 text-white" />
                          </button>
                          <button
                            type="button"
                            onClick={handleRemoveLicense}
                            aria-label="ลบรูป"
                            className="w-6 h-6 rounded-full flex items-center justify-center"
                            style={{ background: 'rgba(0,0,0,0.6)' }}
                          >
                            <X className="w-3 h-3 text-white" />
                          </button>
                        </div>
                        {scanning && (
                          <div className="absolute inset-0 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.5)' }}>
                            <Loader2 className="w-5 h-5 text-white animate-spin" />
                          </div>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInput.current?.click()}
                        className="absolute inset-0 w-full h-full flex flex-col items-center justify-center gap-1.5"
                      >
                        <Camera className="w-6 h-6" style={{ color: 'var(--text-muted)' }} />
                        <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>เพิ่มรูปใบขับขี่</span>
                      </button>
                    )}
                    <input
                      ref={fileInput}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) void handleLicenseSelect(file);
                      }}
                    />
                  </div>
                </motion.div>
              )}

              {step === 3 && (
                <motion.div key="step3" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} className="space-y-2">
                  <p className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>ตรวจสอบข้อมูลจากใบขับขี่ (แก้ไขได้)</p>
                  <div className="grid grid-cols-2 gap-2">
                    <LabeledField label="คำนำหน้า">
                      <input className="input text-xs" value={fields.idCardTitleTh} onChange={(e) => updateField('idCardTitleTh', e.target.value)} />
                    </LabeledField>
                    <LabeledField label="เลขบัตรประชาชน">
                      <input className="input text-xs" value={fields.idCardNumber} onChange={(e) => updateField('idCardNumber', e.target.value)} />
                    </LabeledField>
                    <LabeledField label="ชื่อ (ไทย)">
                      <input className="input text-xs" value={fields.idCardFirstNameTh} onChange={(e) => updateField('idCardFirstNameTh', e.target.value)} />
                    </LabeledField>
                    <LabeledField label="นามสกุล (ไทย)">
                      <input className="input text-xs" value={fields.idCardLastNameTh} onChange={(e) => updateField('idCardLastNameTh', e.target.value)} />
                    </LabeledField>
                    <LabeledField label="ชื่อ (อังกฤษ)">
                      <input className="input text-xs" value={fields.idCardFirstNameEn} onChange={(e) => updateField('idCardFirstNameEn', e.target.value)} />
                    </LabeledField>
                    <LabeledField label="นามสกุล (อังกฤษ)">
                      <input className="input text-xs" value={fields.idCardLastNameEn} onChange={(e) => updateField('idCardLastNameEn', e.target.value)} />
                    </LabeledField>
                    <LabeledField label="วันเกิด">
                      <input type="date" className="input text-xs" value={fields.idCardDob} onChange={(e) => updateField('idCardDob', e.target.value)} />
                    </LabeledField>
                    <LabeledField label="เลขที่ใบขับขี่">
                      <input className="input text-xs" value={fields.licenseNumber} onChange={(e) => updateField('licenseNumber', e.target.value)} />
                    </LabeledField>
                    <LabeledField label="ประเภทใบขับขี่">
                      <select className="input text-xs" value={fields.licenseType} onChange={(e) => updateField('licenseType', e.target.value)}>
                        <option value="">ไม่ระบุ</option>
                        {LICENSE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </LabeledField>
                    <LabeledField label="วันที่ออกบัตร">
                      <input type="date" className="input text-xs" value={fields.licenseIssueDate} onChange={(e) => updateField('licenseIssueDate', e.target.value)} />
                    </LabeledField>
                    <LabeledField label="วันหมดอายุ">
                      <input type="date" className="input text-xs" value={fields.licenseExpiryDate} onChange={(e) => updateField('licenseExpiryDate', e.target.value)} />
                    </LabeledField>
                    <div className="col-span-2">
                      <LabeledField label="ที่อยู่">
                        <input className="input text-xs" value={fields.idCardAddress} onChange={(e) => updateField('idCardAddress', e.target.value)} />
                      </LabeledField>
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 p-3 rounded-[var(--radius-md)] cursor-pointer" style={{ background: 'var(--bg-inset)', border: '1px solid var(--border)' }}>
                    <input
                      type="checkbox"
                      checked={confirmedAccurate}
                      onChange={(e) => setConfirmedAccurate(e.target.checked)}
                      className="mt-0.5 w-4 h-4 shrink-0 accent-[var(--accent)]"
                    />
                    <span>
                      <span className="block text-fluid-xs font-medium" style={{ color: 'var(--text-primary)' }}>ข้าพเจ้ายืนยันว่าข้อมูลข้างต้นถูกต้อง</span>
                      <span className="block text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>โดยข้าพเจ้าได้ตรวจสอบข้อมูลแล้ว และยืนยันว่าเป็นข้อมูลของตนเอง</span>
                    </span>
                  </label>
                </motion.div>
              )}

              {step === 4 && (
                <motion.div key="step4" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="h-full flex flex-col items-center justify-center text-center gap-4 py-6">
                  <div className="relative">
                    <UserAvatar imageUrl={user.lineProfileImage} displayName={user.name || user.lineDisplayName} tier={user.performanceTier} size="2xl" showTierBadge />
                    <span
                      className="absolute bottom-0 right-0 w-9 h-9 rounded-full flex items-center justify-center border-[3px]"
                      style={{ background: user.status === 'active' ? 'var(--success)' : 'var(--warning)', borderColor: 'var(--bg-base)' }}
                    >
                      {user.status === 'active' ? <CheckCircle2 className="w-5 h-5 text-white" /> : <Clock className="w-5 h-5 text-white" />}
                    </span>
                  </div>
                  <div>
                    <p className="text-fluid-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                      {user.name ? `${user.name} ${user.surname || ''}`.trim() : user.lineDisplayName}
                    </p>
                    <div
                      className="inline-flex items-center gap-2 mt-3 px-4 py-2 rounded-full"
                      style={{ background: user.status === 'active' ? 'var(--success-light)' : 'var(--warning-light)' }}
                    >
                      {user.status === 'active' ? <CheckCircle2 className="w-5 h-5" style={{ color: 'var(--success)' }} /> : <Clock className="w-5 h-5" style={{ color: 'var(--warning)' }} />}
                      <span className="text-fluid-base font-extrabold" style={{ color: user.status === 'active' ? 'var(--success)' : 'var(--warning)' }}>
                        {user.status === 'active' ? 'บันทึกข้อมูลแล้ว' : 'ส่งข้อมูลแล้ว: รอยืนยัน'}
                      </span>
                    </div>
                    <p className="text-fluid-xs mt-3" style={{ color: 'var(--text-muted)' }}>
                      {user.status === 'active' ? 'แก้ไขข้อมูลเอกสารเรียบร้อย' : 'กรุณารอหัวหน้างานยืนยัน ระบบจะพาไปหน้าหลักให้อัตโนมัติ'}
                    </p>
                  </div>
                  {waitingForActivation && (
                    <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      กำลังรอการยืนยัน...
                    </div>
                  )}

                  <div className="w-full text-left rounded-[var(--radius-md)] p-3 space-y-1.5" style={{ background: 'var(--bg-inset)' }}>
                    <SummaryRow label="เบอร์โทรศัพท์" value={phone} />
                    <SummaryRow label="เลขบัตรประชาชน" value={fields.idCardNumber} />
                    <SummaryRow label="วันเกิด" value={fields.idCardDob} />
                    <SummaryRow label="เลขที่ใบขับขี่" value={fields.licenseNumber} />
                    <SummaryRow label="ประเภทใบขับขี่" value={fields.licenseType} />
                    <SummaryRow label="วันหมดอายุใบขับขี่" value={fields.licenseExpiryDate} />
                    <SummaryRow label="ที่อยู่" value={fields.idCardAddress} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="p-3 pt-2 flex gap-2 shrink-0" style={{ borderTop: '1px solid var(--border)' }}>
            {step === 1 && (
              <button type="button" onClick={() => validatePhone() && setStep(2)} className="btn btn-primary w-full">ถัดไป</button>
            )}
            {step === 2 && (
              <>
                <button type="button" onClick={() => setStep(1)} className="btn btn-ghost">ย้อนกลับ</button>
                <button type="button" onClick={() => setStep(3)} className="btn btn-primary flex-1">ถัดไป</button>
              </>
            )}
            {step === 3 && (
              <>
                <button type="button" onClick={() => setStep(2)} className="btn btn-ghost">ย้อนกลับ</button>
                <button type="button" onClick={handleSubmit} disabled={loading || !confirmedAccurate} className="btn btn-primary flex-1">
                  {loading ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
                </button>
              </>
            )}
            {step === 4 && (
              <>
                <button type="button" onClick={() => setStep(1)} className="btn btn-ghost flex-1">แก้ไขข้อมูล</button>
                {user.status === 'active' && (
                  <button type="button" onClick={() => router.push('/home')} className="btn btn-primary flex-1">ไปหน้าหลัก</button>
                )}
              </>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
