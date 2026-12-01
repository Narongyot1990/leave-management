'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Archive, Pencil, Plus, X } from 'lucide-react';
import { shiftTime, toShift, type PlannerRole, type PlannerTemplate } from '@/lib/shift-planner';
import { plannerRequest, type Translate } from './planner-client';
import styles from './ShiftPlanner.module.css';

const button = styles.button;
const primary = button + ' ' + styles.primary;
const colors = ['#308f70', '#8461b5', '#b87626', '#3182a8', '#af5572'];
const endpoint = '/api/shift-planner/templates';
type Template = Pick<PlannerTemplate, 'name' | 'color' | 'roles'> & {
  id?: string; version?: string; start: string; end: string;
};

export function PlannerDrawer({ title, t, close, footer, children }: {
  title: string; t: Translate; close: () => void; footer: ReactNode; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const label = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} className={styles.drawer} aria-labelledby={label} onCancel={event => { event.preventDefault(); close(); }}>
      <header className={styles.drawerHead}>
        <h2 id={label}>{title}</h2>
        <button className={button} type="button" aria-label={t('Close', 'ปิด')} onClick={close}><X size={17} /></button>
      </header>
      <div className={styles.drawerBody}>{children}</div>
      <footer className={styles.drawerFooter}>{footer}</footer>
    </dialog>
  );
}

function toInput(hour: number, minute: number) {
  return String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0');
}

export function TemplateEditor({ templates, branch, role, t, close, onSaved }: {
  templates: PlannerTemplate[]; branch: string; role: 'admin' | 'leader'; t: Translate; close: () => void;
  onSaved: (value?: PlannerTemplate, archived?: string) => void;
}) {
  const [form, setForm] = useState<Template>(() => ({ name: '', start: '08:00', end: '18:00', color: colors[0], roles: ['driver'] }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmArchive, setConfirmArchive] = useState(false);
  const formId = useId();
  const allowedRoles: PlannerRole[] = role === 'admin' ? ['driver', 'leader'] : ['driver'];

  function reset() {
    setForm({ name: '', start: '08:00', end: '18:00', color: colors[0], roles: ['driver'] });
    setError('');
    setConfirmArchive(false);
  }

  function edit(template: PlannerTemplate) {
    setForm({
      id: template.id, version: template.version, name: template.name, color: template.color, roles: template.roles,
      start: toInput(template.startHour, template.startMinute), end: toInput(template.endHour, template.endMinute),
    });
    setError('');
    setNotice('');
    setConfirmArchive(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (form.start === form.end) { setError(t('Start and end times must differ.', 'เวลาเริ่มและเวลาจบต้องต่างกัน')); return; }
    setBusy(true);
    setError('');
    setNotice('');
    const [startHour, startMinute] = form.start.split(':').map(Number);
    const [endHour, endMinute] = form.end.split(':').map(Number);
    try {
      const result = await plannerRequest<{ template: PlannerTemplate }>(endpoint, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branch, id: form.id, version: form.version, name: form.name, color: form.color, roles: form.roles, startHour, startMinute, endHour, endMinute }),
      });
      onSaved(result.template);
      edit(result.template);
      setNotice(t('Template saved', 'บันทึกแม่แบบแล้ว'));
    } catch (error) { setError(error instanceof Error ? error.message : t('Save failed', 'บันทึกไม่สำเร็จ')); }
    finally { setBusy(false); }
  }

  async function archive() {
    if (!form.id || busy) return;
    setBusy(true);
    setError('');
    try {
      await plannerRequest(endpoint, {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ branch, id: form.id, version: form.version }),
      });
      onSaved(undefined, form.id);
      reset();
      setNotice(t('Template archived', 'เก็บแม่แบบเข้าคลังแล้ว'));
    } catch (error) { setError(error instanceof Error ? error.message : t('Archive failed', 'เก็บเข้าคลังไม่สำเร็จ')); }
    finally { setBusy(false); }
  }

  return <PlannerDrawer title={t('Shift templates', 'แม่แบบกะ')} t={t} close={() => { if (!busy) close(); }} footer={<>
    <button className={button} onClick={close} disabled={busy}>{t('Done', 'เสร็จ')}</button>
    <button className={primary} type="submit" form={formId} disabled={busy || !form.name.trim() || !form.roles.length}>{t('Save template', 'บันทึกแม่แบบ')}</button>
  </>}>
    <div className={styles.group}>
      <h3>{t('Saved templates', 'แม่แบบที่บันทึก')} · {branch}</h3>
      <button className={button} onClick={() => { reset(); setNotice(''); }} disabled={busy}><Plus size={14} />{t('New', 'สร้างใหม่')}</button>
    </div>
    {!!templates.length && <ul className={styles.exceptionList}>
      {templates.map(template => <li key={template.id}>
        <span className={styles.group}><span className={styles.swatch} style={{ backgroundColor: template.color }} />
          <span><strong>{template.name}</strong><small>{shiftTime(toShift(template))}{template.branch ? '' : ' · ' + t('Shared', 'ใช้ร่วมกัน')}</small></span>
        </span>
        {template.editable && <button className={button} disabled={busy} aria-label={t('Edit ', 'แก้ไข ') + template.name} onClick={() => edit(template)}><Pencil size={14} /></button>}
      </li>)}
    </ul>}
    <form id={formId} onSubmit={save} className={styles.form}>
      <h3>{form.id ? t('Edit template', 'แก้ไขแม่แบบ') : t('New template', 'สร้างแม่แบบ')}</h3>
      <label className={styles.field}>{t('Name', 'ชื่อแม่แบบ')}
        <input value={form.name} required maxLength={60} placeholder={t('e.g. Day shift', 'เช่น กะกลางวัน')} onChange={event => setForm({ ...form, name: event.target.value })} />
      </label>
      <div className={styles.two}>
        <label className={styles.field}>{t('Start time', 'เวลาเริ่ม')}<input type="time" required value={form.start} onChange={event => setForm({ ...form, start: event.target.value })} /></label>
        <label className={styles.field}>{t('End time', 'เวลาจบ')}<input type="time" required value={form.end} onChange={event => setForm({ ...form, end: event.target.value })} /></label>
      </div>
      {form.end < form.start && <p className={styles.helper}>{t('Ends on the next day (+1).', 'กะจบในวันถัดไป (+1)')}</p>}
      <fieldset className={styles.field}>
        <legend>{t('Eligible roles', 'บทบาทที่ใช้แม่แบบได้')}</legend>
        <div className={styles.group}>{allowedRoles.map(item => <label key={item} className={styles.check}>
          <input type="checkbox" checked={form.roles.includes(item)} onChange={() => setForm({
            ...form, roles: form.roles.includes(item) ? form.roles.filter(value => value !== item) : [...form.roles, item],
          })} disabled={role === 'leader'} />
          {item === 'driver' ? t('Driver', 'คนขับ') : t('Leader', 'หัวหน้างาน')}
        </label>)}</div>
      </fieldset>
      <fieldset className={styles.field}><legend>{t('Color', 'สี')}</legend>
        <div className={styles.group}>{colors.map((color, index) => <button key={color} className={styles.color}
          type="button" style={{ backgroundColor: color }} aria-label={t('Color ', 'สี ') + (index + 1)} aria-pressed={form.color === color}
          onClick={() => setForm({ ...form, color })} />)}</div>
      </fieldset>
    </form>
    {form.id && (confirmArchive ? <div className={styles.form}>
      <p>{t('Archive this template? Existing shifts keep their times.', 'เก็บแม่แบบนี้เข้าคลังหรือไม่ กะเดิมจะยังคงเวลาไว้')}</p>
      <div className={styles.group}><button className={button} disabled={busy} onClick={() => setConfirmArchive(false)}>{t('Cancel', 'ยกเลิก')}</button>
        <button className={button} disabled={busy} onClick={() => void archive()}>{t('Confirm archive', 'ยืนยันเก็บเข้าคลัง')}</button></div>
    </div> : <button className={button} disabled={busy} onClick={() => setConfirmArchive(true)}><Archive size={14} />{t('Archive template', 'เก็บแม่แบบเข้าคลัง')}</button>)}
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </PlannerDrawer>;
}
