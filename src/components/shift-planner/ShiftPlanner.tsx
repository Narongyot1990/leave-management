'use client';

import { Fragment, useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Copy, Layers, Search, Undo2 } from 'lucide-react';
import BottomNav from '@/components/BottomNav';
import Sidebar from '@/components/Sidebar';
import { useAccountLanguage } from '@/components/LanguageProvider';
import {
  bangkokToday, cellKey, equalCell, isShift, leaveOn, mondayOf, moveDate, previewAssignments,
  scheduleConflict, shiftTime, toShift,
  type CellLocation, type PlannerRole, type PlannerTemplate, type PlannerWeek, type ShiftCell, type ShiftChange, type ShiftConflict,
} from '@/lib/shift-planner';
import { PlannerDrawer, TemplateEditor } from './ShiftPlannerDialogs';
import styles from './ShiftPlanner.module.css';
import { formatPlannerDate, plannerRequest, PlannerRequestError, type Translate } from './planner-client';


const dayOff = { dayOff: true } as const;
const button = styles.button;
const primary = button + ' ' + styles.primary;
type Preview = ReturnType<typeof previewAssignments>;
type PublishConflict = CellLocation & { reason: string };
type Mode = { type: 'templates' | 'bulk' | 'publish' } | { type: 'cell'; cell: CellLocation };

function weekUrl(week: string, branch: string) {
  return '/api/shift-planner?' + new URLSearchParams({ week, ...(branch ? { branch } : {}) });
}

function message(reason: string, t: Translate) {
  switch (reason) {
    case 'approvedLeave': return t('Approved leave', 'ลาอนุมัติแล้ว');
    case 'existingShift': return t('Existing assignment kept', 'เก็บกะหรือวันหยุดเดิมไว้');
    case 'overlap': return t('Overlaps another shift', 'เวลาซ้อนกับกะอื่น');
    case 'templateScope': return t('Template is unavailable for this employee', 'แม่แบบใช้กับพนักงานคนนี้ไม่ได้');
    case 'changed': return t('Published cell changed', 'กะที่ประกาศถูกแก้ไขแล้ว');
    default: return reason;
  }
}

export default function ShiftPlanner({ role }: { role: 'admin' | 'leader' }) {
  const language = useAccountLanguage()?.language ?? (role === 'admin' ? 'en' : 'th');
  const t: Translate = (en, th) => language === 'en' ? en : th;
  const [week, setWeek] = useState(() => mondayOf(bangkokToday()));
  const [branch, setBranch] = useState('');
  const [attempt, setAttempt] = useState(0);
  const requestKey = week + '/' + branch + '/' + attempt;
  const [result, setResult] = useState<{ key: string; data?: PlannerWeek; error?: string }>();

  useEffect(() => {
    const controller = new AbortController();
    plannerRequest<PlannerWeek>(weekUrl(week, branch), { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setResult({ key: requestKey, data }); })
      .catch(error => { if (!controller.signal.aborted) setResult({ key: requestKey, error: error.message }); });
    return () => controller.abort();
  }, [branch, week, requestKey]);

  const current = result?.key === requestKey ? result : undefined;
  return (
    <div className={styles.shell} lang={language}>
      <Sidebar role={role} />
      <main className={styles.workspace}>
        <header className={styles.heading}>
          <p className={styles.breadcrumb}>{t('Operations / Schedule', 'ปฏิบัติการ / ตารางกะ')}</p>
          <h1>{t('Shift Planner', 'จัดตารางกะ')}</h1>
          <p>{t('Plan and publish shifts by branch.', 'วางแผนและประกาศตารางกะตามสาขา')}</p>
        </header>
        {current?.data ? (
          <PlannerBoard key={current.data.actorId + '/' + current.data.branch + '/' + week}
            initial={current.data} role={role} week={week} locale={language === 'en' ? 'en-GB' : 'th-TH'}
            t={t} changeWeek={setWeek} changeBranch={setBranch} />
        ) : <section className={styles.status} role={current?.error ? 'alert' : 'status'}>
          {current?.error || t('Loading schedule…', 'กำลังโหลดตารางกะ…')}
          {current?.error && <button className={button} onClick={() => setAttempt(n => n + 1)}>{t('Retry', 'ลองใหม่')}</button>}
        </section>}
      </main>
      <BottomNav role={role} />
    </div>
  );
}

function loadDraft(key: string): ShiftChange[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const draft: unknown = JSON.parse(raw);
    return Array.isArray(draft) ? draft.filter((entry): entry is ShiftChange => entry
      && typeof entry.userId === 'string' && typeof entry.date === 'string' && 'before' in entry && 'after' in entry) : [];
  } catch {
    return [];
  }
}

function PlannerBoard({ initial, role, week, locale, t, changeWeek, changeBranch }: {
  initial: PlannerWeek; role: 'admin' | 'leader'; week: string; locale: string; t: Translate;
  changeWeek: (week: string) => void; changeBranch: (branch: string) => void;
}) {
  const [data, setData] = useState(initial);
  const [search, setSearch] = useState('');
  const [byRole, setByRole] = useState<PlannerRole | 'all'>('all');
  const [collapsed, setCollapsed] = useState<PlannerRole[]>([]);
  const [selection, setSelection] = useState<string[]>([]);
  const [focus, setFocus] = useState('');
  const anchor = useRef<CellLocation | null>(null);
  const dayAnchor = useRef<number | null>(null);
  const dragOrigin = useRef<CellLocation | null>(null);
  const dragging = useRef(false);
  const grid = useRef<HTMLTableElement>(null);
  const draftKey = 'fls-planner:v1:' + initial.actorId + '/' + initial.branch + '/' + week;
  const [draft, setDraft] = useState<ShiftChange[]>(() => loadDraft(draftKey));
  const [undo, setUndo] = useState<ShiftChange[][]>([]);
  const [notice, setNotice] = useState('');
  const [storageError, setStorageError] = useState(false);
  const [mode, setMode] = useState<Mode>();
  const [choice, setChoice] = useState('');
  const [copyPreview, setCopyPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [conflicts, setConflicts] = useState<PublishConflict[]>([]);
  const days = Array.from({ length: 7 }, (_, i) => moveDate(week, i));
  const people = data.people.filter(person => (byRole === 'all' || byRole === person.role)
    && (person.name + ' ' + (person.employeeId ?? '')).toLowerCase().includes(search.trim().toLowerCase()));
  const visible = people.filter(person => !collapsed.includes(person.role));
  const selectedKeys = new Set(selection);
  const peopleById = new Map(data.people.map(person => [person.id, person]));
  const dayLabels = new Map(days.map(date => [date, formatPlannerDate(date, locale, { day: 'numeric', month: 'short' })]));
  const firstCell = visible[0] ? cellKey({ userId: visible[0].id, date: week }) : '';

  const published = useMemo(() => new Map(data.shifts.map(shift => [cellKey(shift), shift.value as ShiftCell])), [data.shifts]);
  const draftMap = useMemo(() => new Map(draft.map(change => [cellKey(change), change])), [draft]);
  const cells = useMemo(() => {
    const combined = new Map(published);
    for (const item of draft) combined.set(cellKey(item), item.after);
    return combined;
  }, [draft, published]);

  useEffect(() => {
    try {
      if (draft.length) localStorage.setItem(draftKey, JSON.stringify(draft));
      else localStorage.removeItem(draftKey);
    } catch {
      // The draft stays active in this tab if browser storage is unavailable.
      queueMicrotask(() => setStorageError(true));
    }
  }, [draft, draftKey]);

  useEffect(() => {
    function stopDrag() { dragOrigin.current = null; }
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
    return () => {
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('pointercancel', stopDrag);
    };
  }, []);

  function changeDraft(next: ShiftChange[]) {
    setUndo(stack => [...stack.slice(-19), draft]);
    setDraft(next);
  }

  function applyEdits(edits: { cell: CellLocation; value: ShiftCell }[]) {
    const next = new Map(draftMap);
    for (const { cell, value } of edits) {
      const key = cellKey(cell);
      const entry = next.get(key);
      const before = entry ? entry.before : published.get(key) ?? null;
      if (equalCell(before, value)) next.delete(key);
      else next.set(key, { ...cell, before, after: value });
    }
    changeDraft([...next.values()]);
    setNotice(t('Draft updated', 'อัปเดตฉบับร่างแล้ว'));
    setMode(undefined);
    setSelection([]);
  }

  function selectRange(from: CellLocation, to: CellLocation) {
    const firstRow = visible.findIndex(person => person.id === from.userId);
    const lastRow = visible.findIndex(person => person.id === to.userId);
    const firstDay = days.indexOf(from.date);
    const lastDay = days.indexOf(to.date);
    if (Math.min(firstRow, lastRow, firstDay, lastDay) < 0) return;
    setSelection(visible.slice(Math.min(firstRow, lastRow), Math.max(firstRow, lastRow) + 1).flatMap(person =>
      days.slice(Math.min(firstDay, lastDay), Math.max(firstDay, lastDay) + 1).map(date => cellKey({ userId: person.id, date }))));
  }

  function keyboard(event: KeyboardEvent<HTMLButtonElement>, cell: CellLocation, row: number, column: number) {
    const offsets: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
    const offset = offsets[event.key];
    if (!offset) return;
    const userId = visible[row + offset[0]]?.id;
    const date = days[column + offset[1]];
    if (!userId || !date) return;
    event.preventDefault();
    const next = { userId, date };
    if (event.shiftKey) {
      anchor.current ??= cell;
      selectRange(anchor.current, next);
    } else {
      anchor.current = next;
      setSelection([cellKey(next)]);
    }
    grid.current?.querySelector<HTMLButtonElement>('[data-cell="' + cellKey(next) + '"]')?.focus();
  }

  function open(next: Mode, template = '') {
    setFailure('');
    setConflicts([]);
    setChoice(template);
    setCopyPreview(undefined);
    setMode(next);
  }

  function acceptedFor(template: PlannerTemplate | undefined, targets: CellLocation[]) {
    if (!template) return [];
    return previewAssignments(targets.flatMap(cell => {
      const person = peopleById.get(cell.userId);
      return person && template.roles.includes(person.role) ? [{ cell, value: toShift(template) }] : [];
    }), cells, data.leave);
  }
  const selectedCells = visible.flatMap(person => days.map(date => ({ userId: person.id, date }))
    .filter(cell => selectedKeys.has(cellKey(cell))));
  const template = data.templates.find(item => item.id === choice);
  const preview = copyPreview ?? acceptedFor(template, selectedCells);
  const ready = preview.filter(item => !item.reason);
  const skipped = preview.filter(item => item.reason);
  const excluded = copyPreview ? 0 : template ? selectedCells.length - preview.length : 0;
  const personName = (id: string) => peopleById.get(id)?.name ?? id;

  function showCopyPreview(candidates: { cell: CellLocation; value: NonNullable<ShiftCell> }[]) {
    const templates = new Map(data.templates.map(item => [item.id, item]));
    const eligible = [];
    const excluded: Preview = [];
    for (const candidate of candidates) {
      const { cell, value } = candidate;
      const person = peopleById.get(cell.userId);
      const template = isShift(value) ? templates.get(value.shiftTemplateId) : undefined;
      if (template && (!person || !template.roles.includes(person.role))) excluded.push({ ...candidate, reason: 'templateScope' });
      else eligible.push(candidate);
    }
    open({ type: 'bulk' });
    setCopyPreview([...previewAssignments(eligible, cells, data.leave), ...excluded]);
  }

  async function copyLastWeek() {
    if (busy || !data.branch) return;
    setBusy(true);
    setNotice('');
    try {
      const previous = await plannerRequest<PlannerWeek>(weekUrl(moveDate(week, -7), data.branch));
      const peopleInView = new Set(visible.map(person => person.id));
      const candidates = previous.shifts.filter(shift => shift.date >= moveDate(week, -7) && shift.date < week && peopleInView.has(shift.userId))
        .map(shift => ({ cell: { userId: shift.userId, date: moveDate(shift.date, 7) }, value: shift.value }));
      showCopyPreview(candidates);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t('Copy failed', 'คัดลอกไม่สำเร็จ'));
    } finally { setBusy(false); }
  }

  const clipboardType = 'application/x-fls-shifts+json';
  function copyCells(event: ClipboardEvent<HTMLTableElement>) {
    if (!selectedCells.length) return;
    const rows = visible.filter(person => selectedCells.some(cell => person.id === cell.userId));
    const columns = days.filter(date => selectedCells.some(cell => cell.date === date));
    const matrix = rows.map(person => columns.map(date => {
      const key = cellKey({ userId: person.id, date });
      return selectedKeys.has(key) ? cells.get(key) ?? null : null;
    }));
    event.preventDefault();
    event.clipboardData.setData(clipboardType, JSON.stringify(matrix));
    event.clipboardData.setData('text/plain', matrix.map(row => row.map(value =>
      isShift(value) ? shiftTime(value) : value ? t('Day off', 'วันหยุด') : '').join('\t')).join('\n'));
    setNotice(t('Selected cells copied', 'คัดลอกช่องที่เลือกแล้ว'));
  }

  function pasteCells(event: ClipboardEvent<HTMLTableElement>) {
    const raw = event.clipboardData.getData(clipboardType);
    if (!raw) return;
    const [userId, date] = (focus || firstCell).split('/');
    const rowStart = visible.findIndex(person => person.id === userId);
    const dayStart = days.indexOf(date);
    if (rowStart === -1 || dayStart === -1) return;
    let matrix: ShiftCell[][];
    try {
      matrix = JSON.parse(raw);
      if (!Array.isArray(matrix) || !matrix.every(row => Array.isArray(row) && row.every(validClipboardCell))) return;
    } catch { return; }
    if (matrix.length + rowStart > visible.length || matrix.some(row => row.length + dayStart > days.length)) {
      setNotice(t('The copied range does not fit this week or staff list.', 'ช่วงที่คัดลอกเกินขอบเขตของสัปดาห์หรือรายชื่อที่แสดง'));
      return;
    }
    event.preventDefault();
    const candidates = matrix.flatMap((row, i) => row.flatMap((value, j) => value
      ? [{ cell: { userId: visible[rowStart + i].id, date: days[dayStart + j] }, value }] : []));
    showCopyPreview(candidates);
  }

  function validClipboardCell(value: unknown): value is ShiftCell {
    if (value === null) return true;
    if (typeof value !== 'object' || !value) return false;
    if ('dayOff' in value) return value.dayOff === true;
    const shift = value as Partial<Exclude<ShiftCell, { dayOff: true } | null>>;
    return typeof shift.shiftName === 'string' && typeof shift.shiftTemplateId === 'string' && typeof shift.color === 'string'
      && [shift.startHour, shift.endHour].every(n => Number.isInteger(n) && n! >= 0 && n! <= 23)
      && [shift.startMinute, shift.endMinute].every(n => Number.isInteger(n) && n! >= 0 && n! <= 59);
  }

  async function publish() {
    setBusy(true);
    setFailure('');
    setConflicts([]);
    try {
      const result = await plannerRequest<{ published: number }>('/api/shift-planner', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ week, branch: data.branch, changes: draft }),
      });
      const merged = new Map<string, PlannerWeek['shifts'][number]>(data.shifts.map(shift => [cellKey(shift), shift]));
      for (const change of draft) {
        if (change.after) merged.set(cellKey(change), { ...change, value: change.after });
        else merged.delete(cellKey(change));
      }
      setData({ ...data, shifts: [...merged.values()] });
      setDraft([]);
      setUndo([]);
      setMode(undefined);
      setNotice(t('Published changes: ', 'ประกาศการเปลี่ยนแปลงแล้ว ') + result.published);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : t('Publish failed', 'ประกาศไม่สำเร็จ'));
      if (error instanceof PlannerRequestError) setConflicts(error.details.filter(item => item.userId && item.date));
    } finally { setBusy(false); }
  }

  async function refreshConflicts() {
    setBusy(true);
    try {
      const updated = await plannerRequest<PlannerWeek>(weekUrl(week, data.branch));
      const conflicted = new Set(conflicts.map(cellKey));
      setData(updated);
      changeDraft(draft.filter(change => !conflicted.has(cellKey(change))));
      setConflicts([]);
      setFailure('');
    } catch (error) {
      setFailure(error instanceof Error ? error.message : t('Refresh failed', 'โหลดข้อมูลใหม่ไม่สำเร็จ'));
    } finally { setBusy(false); }
  }

  function clearSelection() {
    setSelection([]);
    setFocus('');
    anchor.current = null;
    dayAnchor.current = null;
  }

  function selectDays(column: number, extend: boolean) {
    const first = extend ? dayAnchor.current ?? column : column;
    dayAnchor.current = first;
    anchor.current = null;
    const dates = days.slice(Math.min(first, column), Math.max(first, column) + 1);
    const keys = visible.flatMap(person => dates.map(date => cellKey({ userId: person.id, date })));
    setSelection(keys.every(key => selectedKeys.has(key)) && keys.length === selection.length && !extend ? [] : keys);
  }

  const activeCell = mode?.type === 'cell' ? mode.cell : undefined;
  const afterEdit = choice === 'clear' ? null : choice === 'off' ? dayOff : template ? toShift(template) : undefined;
  const editConflict = activeCell && afterEdit
    ? leaveOn(data.leave, activeCell) ? 'approvedLeave'
      : scheduleConflict(activeCell, afterEdit, cell => cells.get(cellKey(cell)) ?? null, data.leave)
    : undefined;
  const draftStatus = draft.length ? t('Draft', 'ฉบับร่าง') + ' · ' + draft.length : t('Published schedule', 'ตารางที่ประกาศแล้ว');
  const dateText = (date: string) => dayLabels.get(date) ?? formatPlannerDate(date, locale, { day: 'numeric', month: 'short' });
  const controlsLocked = busy || storageError && draft.length > 0;

  function conflictList(items: { cell: CellLocation; reason?: ShiftConflict | string }[]) {
    return <ul className={styles.exceptionList}>{items.map(({ cell, reason }) => (
      <li key={cellKey(cell)}><span><strong>{personName(cell.userId)}</strong><small>{dateText(cell.date)}</small></span>
        <span>{reason && message(reason, t)}</span></li>
    ))}</ul>;
  }

  return (
    <>
      <div className={styles.actions}>
        <span className={draft.length ? styles.draft : styles.badge}>{draftStatus}</span>
        <button className={button} disabled={!data.branch || busy} onClick={() => open({ type: 'templates' })}><Layers size={15} />{t('Templates', 'แม่แบบกะ')}</button>
        <button className={button} disabled={!people.length || busy} onClick={() => void copyLastWeek()}><Copy size={15} />{t('Copy last week', 'คัดลอกสัปดาห์ก่อน')}</button>
        <button className={primary} disabled={!draft.length || busy} onClick={() => open({ type: 'publish' })}>{t('Review & publish', 'ตรวจและประกาศ')}</button>
      </div>

      <section className={styles.sheet} aria-label={t('Weekly schedule', 'ตารางกะรายสัปดาห์')}>
        <div className={styles.toolbar}>
          <div className={styles.group}>
            <button className={button} disabled={controlsLocked} onClick={() => changeWeek(moveDate(week, -7))} aria-label={t('Previous week', 'สัปดาห์ก่อน')}><ChevronLeft size={16} /></button>
            <button className={button} disabled={controlsLocked} onClick={() => changeWeek(moveDate(week, 7))} aria-label={t('Next week', 'สัปดาห์ถัดไป')}><ChevronRight size={16} /></button>
            <strong>{dateText(week)} – {formatPlannerDate(days[6], locale, { day: 'numeric', month: 'short', year: 'numeric' })}</strong>
            <button className={button} disabled={controlsLocked} onClick={() => changeWeek(mondayOf(bangkokToday()))}>{t('Today', 'วันนี้')}</button>
            <input className={styles.dateInput} type="date" value={week} aria-label={t('Jump to week', 'ไปยังสัปดาห์')}
              disabled={controlsLocked} onChange={event => { if (event.target.value) changeWeek(mondayOf(event.target.value)); }} />
          </div>
          <div className={styles.group}>
            <label className={styles.search}><Search size={14} /><input type="search" value={search} aria-label={t('Find employee', 'ค้นหาพนักงาน')}
              placeholder={t('Find employee…', 'ค้นหาพนักงาน…')} onChange={event => { setSearch(event.target.value); clearSelection(); }} /></label>
            <select className={button} aria-label={t('Branch', 'สาขา')} value={data.branch} disabled={role === 'leader' || controlsLocked || !data.branches.length}
              onChange={event => changeBranch(event.target.value)}>
              {!data.branches.length && <option value="">{t('No branches', 'ไม่มีสาขา')}</option>}
              {data.branches.map(branch => <option key={branch} value={branch}>{branch}</option>)}
            </select>
            {role === 'admin' && <select className={button} value={byRole} aria-label={t('Employee role', 'บทบาทพนักงาน')}
              onChange={event => { setByRole(event.target.value as typeof byRole); clearSelection(); }}>
              <option value="all">{t('All roles', 'ทุกบทบาท')}</option><option value="driver">{t('Drivers', 'คนขับ')}</option><option value="leader">{t('Leaders', 'หัวหน้างาน')}</option>
            </select>}
          </div>
        </div>

        <div className={styles.quick}>
          <span>{t('Quick templates', 'แม่แบบกะ')}</span>
          {data.templates.length
            ? data.templates.map(item => <button key={item.id} className={button} onClick={() => open({ type: 'bulk' }, item.id)} disabled={!selection.length || busy}>
              <span className={styles.swatch} style={{ backgroundColor: item.color }} />{item.name} <span className={styles.time}>{shiftTime(toShift(item))}</span>
            </button>)
            : <button className={button} disabled={!data.branch} onClick={() => open({ type: 'templates' })}>{t('Create a template', 'สร้างแม่แบบกะ')}</button>}
          <button className={button + ' ' + styles.undo} disabled={!undo.length || busy} onClick={() => {
            setDraft(undo[undo.length - 1]);
            setUndo(undo.slice(0, -1));
            setNotice(t('Last draft action undone', 'ย้อนการแก้ไขฉบับร่างล่าสุดแล้ว'));
          }}><Undo2 size={15} />{t('Undo', 'ย้อนกลับ')}</button>
        </div>

        <div className={styles.gridScroll}>
          <table ref={grid} className={styles.grid} onCopy={copyCells} onPaste={pasteCells}>
            <thead><tr>
              <th scope="col" className={styles.employee}>{t('Employee', 'พนักงาน')}<small>{people.length} {t('people', 'คน')}</small></th>
              {days.map((date, index) => <th key={date} scope="col" aria-current={date === bangkokToday() ? 'date' : undefined} className={index >= 5 ? styles.weekend : undefined}>
                <button type="button" className={styles.columnDay} disabled={!visible.length}
                  aria-pressed={visible.length > 0 && visible.every(person => selectedKeys.has(cellKey({ userId: person.id, date })))}
                  aria-label={t('Select all visible staff for ', 'เลือกพนักงานที่แสดงทั้งหมดสำหรับ ') + dateText(date)}
                  onClick={event => selectDays(index, event.shiftKey)}>
                  {formatPlannerDate(date, locale, { weekday: 'short', day: 'numeric' })}
                  <small>{people.filter(person => isShift(cells.get(cellKey({ userId: person.id, date })) ?? null)).length} {t('scheduled', 'คนลงกะ')}</small>
                </button>
              </th>)}
            </tr></thead>
            <tbody>
              {(['driver', 'leader'] as const).map(personRole => {
                const group = people.filter(person => person.role === personRole);
                if (!group.length) return null;
                const expanded = !collapsed.includes(personRole);
                return <Fragment key={personRole}>
                  <tr className={styles.team}><th colSpan={8}><button aria-expanded={expanded} onClick={() => {
                    setCollapsed(current => expanded ? [...current, personRole] : current.filter(item => item !== personRole));
                    clearSelection();
                  }}>{expanded ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
                    {personRole === 'driver' ? t('Drivers', 'คนขับ') : t('Site Leaders', 'หัวหน้างาน')} <small>{group.length}</small>
                  </button></th></tr>
                  {expanded && group.map(person => {
                    const locations = days.map(date => ({ userId: person.id, date }));
                    const rowKeys = locations.map(cellKey);
                    const selectedRow = rowKeys.every(key => selectedKeys.has(key));
                    return <tr key={person.id}>
                      <th scope="row" className={styles.employee}>
                        <div className={styles.person}>
                          <input type="checkbox" checked={selectedRow} aria-label={t('Select week for ', 'เลือกทั้งสัปดาห์ของ ') + person.name} onChange={() => {
                            const rest = selection.filter(key => !rowKeys.includes(key));
                            setSelection(selectedRow ? rest : [...rest, ...rowKeys]);
                          }} />
                          <span aria-hidden="true" className={styles.initial}>{person.name.split(/\s+/).slice(0, 2).map(name => name[0]).join('')}</span>
                          <span className={styles.personName}><b>{person.name}</b><small>{person.employeeId ?? (person.role === 'leader' ? t('Leader', 'หัวหน้างาน') : t('Driver', 'คนขับ'))}</small></span>
                        </div>
                      </th>
                      {locations.map((cell, column) => {
                        const key = cellKey(cell);
                        const value = cells.get(key) ?? null;
                        const selected = selectedKeys.has(key);
                        const leave = leaveOn(data.leave, cell);
                        const change = draftMap.get(key);
                        const label = leave ? t('Approved leave', 'ลาอนุมัติแล้ว')
                          : isShift(value) ? shiftTime(value) : value ? t('Day off', 'วันหยุด') : t('Unassigned', 'ยังไม่ได้ลงกะ');
                        return <td key={cell.date} className={selected ? styles.selected : column >= 5 ? styles.weekend : undefined}>
                          <button type="button" data-cell={key} tabIndex={(focus || firstCell) === key ? 0 : -1} aria-pressed={selected}
                            aria-label={person.name + ', ' + dateText(cell.date) + ', ' + label} onFocus={() => setFocus(key)}
                            onKeyDown={event => keyboard(event, cell, visible.indexOf(person), column)}
                            onPointerDown={event => {
                              if (event.button !== 0 || event.pointerType !== 'mouse' || event.shiftKey) return;
                              dragging.current = false;
                              dragOrigin.current = cell;
                            }}
                            onPointerEnter={() => {
                              if (!dragOrigin.current || cellKey(dragOrigin.current) === key) return;
                              dragging.current = true;
                              anchor.current = dragOrigin.current;
                              selectRange(dragOrigin.current, cell);
                            }}
                            onClick={event => {
                              if (dragging.current) { dragging.current = false; return; }
                              if (event.shiftKey && anchor.current) { selectRange(anchor.current, cell); return; }
                              anchor.current = cell;
                              setSelection(current => event.ctrlKey || event.metaKey
                                ? current.includes(key) ? current.filter(item => item !== key) : [...current, key]
                                : [key]);
                            }}
                            onDoubleClick={() => open({ type: 'cell', cell }, isShift(value) ? value.shiftTemplateId : value ? 'off' : '')}
                            className={styles.cell}>
                            <span className={leave ? styles.leave : isShift(value) ? styles.shift : styles.empty}
                              style={isShift(value) && !leave ? { borderInlineStartColor: value.color, backgroundColor: 'color-mix(in srgb, ' + value.color + ' 18%, var(--bg-surface))' } : undefined}>
                              <b>{leave || value ? label : '–'}</b>
                              {isShift(value) && <small>{leave ? t('Scheduled shift needs review', 'มีกะเดิมที่ควรตรวจสอบ') : value.shiftName}</small>}
                              {change && <i aria-label={t('Draft change', 'เปลี่ยนในฉบับร่าง')} />}
                            </span>
                          </button>
                        </td>;
                      })}
                    </tr>;
                  })}
                </Fragment>;
              })}
            </tbody>
          </table>
          {!people.length && <p className={styles.status}>{t('No staff match this view.', 'ไม่มีพนักงานในมุมมองนี้')}</p>}
        </div>

        <div className={styles.selectionBar}>
          <strong>{selection.length ? selection.length + ' ' + t('cells selected', 'ช่องที่เลือก') : t('Select employees and dates', 'เลือกพนักงานและวันที่')}</strong>
          <div className={styles.group}>
            <button className={button} disabled={!selection.length} onClick={clearSelection}>{t('Clear', 'ล้างการเลือก')}</button>
            <button className={button} disabled={selectedCells.length !== 1} onClick={() => {
              const cell = selectedCells[0];
              const value = cells.get(cellKey(cell)) ?? null;
              open({ type: 'cell', cell }, isShift(value) ? value.shiftTemplateId : value ? 'off' : '');
            }}>{t('Edit cell', 'แก้ไขช่อง')}</button>
            <button className={primary} disabled={!selection.length || !data.templates.length} onClick={() => open({ type: 'bulk' }, data.templates[0]?.id)}>{t('Apply template', 'ใส่แม่แบบกะ')}</button>
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <span>{t('Select dates from the header, or drag/Shift + click cells. Ctrl/Cmd + C or V copies and pastes.', 'กดหัววันที่เพื่อเลือกทุกคน หรือลาก/กด Shift + คลิกช่อง ใช้ Ctrl/Cmd + C หรือ V เพื่อคัดลอกและวาง')}</span>
        <span>{t('Asia/Bangkok · 24-hour time', 'เวลาไทย · รูปแบบ 24 ชั่วโมง')}</span>
      </footer>
      <p role="status" className={styles.notice}>{storageError ? t('Browser storage is unavailable. Keep this tab open until you publish.', 'บันทึกฉบับร่างในเบราว์เซอร์ไม่ได้ โปรดเปิดแท็บนี้ไว้จนกว่าจะประกาศ') : notice}</p>

      {mode?.type === 'templates' && <TemplateEditor templates={data.templates} branch={data.branch} role={role} t={t} close={() => setMode(undefined)}
        onSaved={(saved, archived) => setData(current => ({ ...current, templates: saved
          ? current.templates.some(item => item.id === saved.id) ? current.templates.map(item => item.id === saved.id ? saved : item) : [...current.templates, saved]
          : current.templates.filter(item => item.id !== archived) }))} />}

      {mode?.type === 'bulk' && <PlannerDrawer title={copyPreview ? t('Review copied shifts', 'ตรวจกะที่คัดลอก') : t('Apply shift template', 'ใส่แม่แบบกะ')}
        close={() => setMode(undefined)} t={t} footer={<>
          <button className={button} onClick={() => setMode(undefined)}>{t('Back to selection', 'กลับไปเลือก')}</button>
          <button className={primary} disabled={!ready.length} onClick={() => applyEdits(ready)}>{t('Apply to draft', 'ใส่ลงฉบับร่าง')} · {ready.length}</button>
        </>}>
        {!copyPreview && <label className={styles.field}>{t('Shift template', 'แม่แบบกะ')}
          <select className={button} value={choice} onChange={event => setChoice(event.target.value)}>
            <option value="" disabled>{t('Choose a template', 'เลือกแม่แบบกะ')}</option>
            {data.templates.map(item => <option key={item.id} value={item.id}>{item.name} · {shiftTime(toShift(item))}</option>)}
          </select></label>}
        <div className={styles.metrics}><div><strong>{ready.length}</strong>{t('Ready to apply', 'พร้อมลงกะ')}</div>
          <div><strong>{skipped.length}</strong>{t('Conflicts skipped', 'ข้ามรายการที่ชน')}</div>
          <div><strong>{excluded}</strong>{t('Role not eligible', 'บทบาทใช้แม่แบบไม่ได้')}</div></div>
        {skipped.length > 0 && conflictList(skipped)}
        <p className={styles.helper}>{t('Approved leave is protected and existing assignments are kept. Draft changes are visible to employees after publishing.', 'วันลาที่อนุมัติและกะเดิมจะถูกเก็บไว้ พนักงานจะเห็นการเปลี่ยนแปลงเมื่อประกาศแล้ว')}</p>
      </PlannerDrawer>}

      {activeCell && <PlannerDrawer title={t('Edit shift cell', 'แก้ไขช่องกะ')} close={() => setMode(undefined)} t={t} footer={<>
        <button className={button} onClick={() => setMode(undefined)}>{t('Cancel', 'ยกเลิก')}</button>
        <button className={primary} disabled={afterEdit === undefined || Boolean(editConflict)} onClick={() => {
          if (afterEdit !== undefined) applyEdits([{ cell: activeCell, value: afterEdit }]);
        }}>{t('Save to draft', 'บันทึกฉบับร่าง')}</button>
      </>}>
        <p><strong>{personName(activeCell.userId)}</strong> · {dateText(activeCell.date)}</p>
        <label className={styles.field}>{t('New assignment', 'กะใหม่')}
          <select className={button} value={choice} onChange={event => setChoice(event.target.value)}>
            <option value="" disabled>{t('Choose an action', 'เลือกการดำเนินการ')}</option>
            <option value="off">{t('Day off', 'วันหยุด')}</option>
            <option value="clear">{t('Clear assignment', 'ลบกะหรือวันหยุด')}</option>
            {data.templates.filter(item => data.people.some(person => person.id === activeCell.userId && item.roles.includes(person.role)))
              .map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
        {editConflict && <p role="alert" className={styles.error}>{message(editConflict, t)}</p>}
      </PlannerDrawer>}

      {mode?.type === 'publish' && <PlannerDrawer title={t('Review & publish', 'ตรวจและประกาศ')} close={() => { if (!busy) setMode(undefined); }} t={t} footer={<>
        <button className={button} disabled={busy} onClick={() => setMode(undefined)}>{t('Back to draft', 'กลับไปฉบับร่าง')}</button>
        <button className={primary} disabled={busy || !draft.length || !!conflicts.length} onClick={() => void publish()}>
          {busy ? t('Saving…', 'กำลังบันทึก…') : t('Publish', 'ประกาศ')} · {draft.length}
        </button>
      </>}>
        <p>{t('Publish the draft for ', 'ประกาศฉบับร่างของ ')}<strong>{data.branch}</strong> · {dateText(week)} – {dateText(days[6])}</p>
        <div className={styles.metrics}><div><strong>{draft.length}</strong>{t('Changed cells', 'ช่องที่เปลี่ยน')}</div>
          <div><strong>{new Set(draft.map(change => change.userId)).size}</strong>{t('Employees', 'พนักงาน')}</div></div>
        {failure && <p role="alert" className={styles.error}>{failure}</p>}
        {!!conflicts.length && <>{conflictList(conflicts.map(cell => ({ cell, reason: cell.reason })))}
          <button className={button} disabled={busy} onClick={() => void refreshConflicts()}>{t('Reload and drop conflicting edits', 'โหลดใหม่และยกเลิกเฉพาะช่องที่ชน')}</button></>}
        <details><summary>{t('View changes', 'ดูรายการเปลี่ยนแปลง')}</summary>
          {conflictList(draft.map(cell => ({ cell, reason: isShift(cell.after) ? shiftTime(cell.after) : cell.after ? t('Day off', 'วันหยุด') : t('Clear', 'ลบกะ') })))}</details>
      </PlannerDrawer>}
    </>
  );
}
