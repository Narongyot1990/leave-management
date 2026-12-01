'use client';

import { useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from 'lucide-react';
import type { DriverGroup, DriverGroups, PlannerPerson } from '@/lib/shift-planner';
import { PlannerDrawer } from './ShiftPlannerDialogs';
import { plannerRequest, type Translate } from './planner-client';
import styles from './ShiftPlanner.module.css';

const endpoint = '/api/shift-planner/groups';
const button = styles.button;

function GroupRow({ group, index, count, t, busy, onName, onMove, onRemove }: {
  group: DriverGroup; index: number; count: number; t: Translate; busy: boolean;
  onName: (name: string) => void; onMove: (offset: -1 | 1) => void; onRemove: () => void;
}) {
  const drag = useDragControls();
  return <Reorder.Item value={group} dragListener={false} dragControls={drag} className={styles.groupRow}>
    <span className={styles.dragHandle} onPointerDown={event => { if (!busy) drag.start(event); }} aria-hidden="true"><GripVertical size={15} /></span>
    <span className={styles.groupOrder}>{index + 1}</span>
    <div className={styles.groupNameInput}>
      <input type="text" maxLength={60} placeholder={t('Group name', 'ชื่อกลุ่ม')} value={group.name} disabled={busy}
        aria-label={t('Group name', 'ชื่อกลุ่ม') + ' ' + (index + 1)} onChange={event => onName(event.target.value)} />
      <small>{group.driverIds.length} {t('drivers', 'คนขับ')}</small>
    </div>
    <button type="button" className={button} disabled={busy || index === 0} onClick={() => onMove(-1)}
      aria-label={t('Move group up', 'ย้ายกลุ่มขึ้น') + ' · ' + (group.name || (index + 1))}><ArrowUp size={14} /></button>
    <button type="button" className={button} disabled={busy || index === count - 1} onClick={() => onMove(1)}
      aria-label={t('Move group down', 'ย้ายกลุ่มลง') + ' · ' + (group.name || (index + 1))}><ArrowDown size={14} /></button>
    <button type="button" className={button} disabled={busy} onClick={onRemove}
      aria-label={t('Remove group', 'ลบกลุ่ม') + ' · ' + (group.name || (index + 1))}><Trash2 size={14} /></button>
  </Reorder.Item>;
}

export default function DriverGroupEditor({ config, branch, drivers, t, close, onSaved }: {
  config: DriverGroups; branch: string; drivers: PlannerPerson[]; t: Translate;
  close: () => void; onSaved: (value: DriverGroups) => void;
}) {
  const [draft, setDraft] = useState(config);
  const [section, setSection] = useState<'order' | 'assign'>('order');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { groups } = draft;
  const changed = JSON.stringify(groups) !== JSON.stringify(config.groups);
  const update = (groups: DriverGroup[]) => setDraft(current => ({ ...current, groups }));
  const names = groups.map(group => group.name.trim().toLowerCase());
  const nameMissing = names.some(name => !name);
  const duplicate = new Set(names).size !== names.length;
  const membership = new Map(groups.flatMap(group => group.driverIds.map(id => [id, group.id] as const)));
  const filtered = drivers.filter(driver => (driver.name + ' ' + (driver.employeeId ?? '')).toLowerCase().includes(search.trim().toLowerCase()));

  function addGroup() {
    update([...groups, { id: crypto.randomUUID(), name: '', driverIds: [] }]);
  }

  function move(index: number, offset: -1 | 1) {
    const next = [...groups];
    const [group] = next.splice(index, 1);
    next.splice(index + offset, 0, group);
    update(next);
  }

  function assign(driverId: string, groupId: string) {
    update(groups.map(group => {
      if (group.id === groupId) return { ...group, driverIds: [...group.driverIds, driverId] };
      if (group.driverIds.includes(driverId)) return { ...group, driverIds: group.driverIds.filter(id => id !== driverId) };
      return group;
    }));
  }

  async function save() {
    setBusy(true);
    setError('');
    try {
      const saved = await plannerRequest<DriverGroups>(endpoint, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ branch, ...draft }),
      });
      onSaved(saved);
      close();
    } catch (error) {
      setError(error instanceof Error ? error.message : t('Could not save driver groups.', 'บันทึกกลุ่มคนขับไม่สำเร็จ'));
    } finally {
      setBusy(false);
    }
  }

  async function reload() {
    setBusy(true);
    try {
      const saved = await plannerRequest<DriverGroups>(endpoint + '?' + new URLSearchParams({ branch }));
      setDraft(saved);
      onSaved(saved);
      setError('');
    } catch {
      setError(t('Could not reload driver groups.', 'โหลดกลุ่มคนขับใหม่ไม่สำเร็จ'));
    } finally {
      setBusy(false);
    }
  }

  return <PlannerDrawer title={t('Driver groups', 'กลุ่มคนขับ')} t={t} close={() => { if (!busy) close(); }} footer={<>
    <button className={button} onClick={close} disabled={busy}>{t('Cancel', 'ยกเลิก')}</button>
    <button className={button + ' ' + styles.primary} onClick={() => void save()} disabled={busy || !changed || nameMissing || duplicate}>
      {t('Save groups', 'บันทึกกลุ่ม')}
    </button>
  </>}>
    <div className={styles.group}>
      <button type="button" className={button} aria-pressed={section === 'order'} onClick={() => setSection('order')}>{t('Names & order', 'ชื่อและลำดับ')}</button>
      <button type="button" className={button} aria-pressed={section === 'assign'} onClick={() => setSection('assign')}>{t('Assign drivers', 'จัดคนเข้ากลุ่ม')}</button>
      <span className={styles.groupBranch}>{branch}</span>
    </div>
    {section === 'order' ? <>
      <div className={styles.groupActions}>
        <span>{t('Drag groups to reorder them.', 'ลากกลุ่มเพื่อสลับลำดับ')}</span>
        <button type="button" className={button} disabled={busy || groups.length >= 100} onClick={addGroup}><Plus size={15} />{t('Add group', 'เพิ่มกลุ่ม')}</button>
      </div>
      <Reorder.Group axis="y" values={groups} onReorder={next => { if (!busy) update(next); }} className={styles.groupOrderList}>
        {groups.map((group, index) => <GroupRow key={group.id} group={group} index={index} count={groups.length} t={t} busy={busy}
          onName={name => update(groups.map(item => item.id === group.id ? { ...item, name } : item))}
          onMove={offset => move(index, offset)} onRemove={() => update(groups.filter(item => item.id !== group.id))} />)}
      </Reorder.Group>
      {duplicate && <p className={styles.error} role="alert">{t('Group names must be unique.', 'ชื่อกลุ่มต้องไม่ซ้ำกัน')}</p>}
    </> : <>
      <label className={styles.field}>{t('Find a driver', 'ค้นหาคนขับ')}
        <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
      </label>
      <ul className={styles.driverAssignments}>{filtered.map(driver => <li key={driver.id}>
        <span><strong>{driver.name}</strong>{driver.employeeId && <small>{driver.employeeId}</small>}</span>
        <select className={button} value={membership.get(driver.id) ?? ''} disabled={busy || !groups.length}
          aria-label={t('Group for ', 'กลุ่มของ ') + driver.name} onChange={event => assign(driver.id, event.target.value)}>
          <option value="">{t('Ungrouped', 'ยังไม่เข้ากลุ่ม')}</option>
          {groups.map((group, index) => <option value={group.id} key={group.id}>{group.name.trim() || t('Group ', 'กลุ่ม ') + (index + 1)}</option>)}
        </select>
      </li>)}</ul>
      {!filtered.length && <p>{t('No matching drivers.', 'ไม่พบคนขับ')}</p>}
    </>}
    {error && <div className={styles.error} role="alert">
      <p>{error}</p>
      <button className={button} disabled={busy} onClick={() => void reload()}>{t('Discard edits and reload', 'ทิ้งการแก้ไขและโหลดใหม่')}</button>
    </div>}
  </PlannerDrawer>;
}
