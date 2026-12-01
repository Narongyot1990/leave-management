'use client';

import { Fragment, useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CalendarOff, Copy, Eraser, Layers, Maximize2, Minimize2, Pencil, Search, Undo2, UsersRound, X } from 'lucide-react';
import BottomNav from '@/components/BottomNav';
import Sidebar from '@/components/Sidebar';
import UserAvatar from '@/components/UserAvatar';
import { useAccountLanguage } from '@/components/LanguageProvider';
import {
  adjacentPlannerPeriod, bangkokToday, cellKey, equalCell, isShift, leaveOn, mondayOf, moveDate, plannerRange, previewAssignments,
  scheduleConflict, shiftTime, toShift,
  type CellLocation, type PlannerPeriod, type PlannerPerson, type PlannerRole, type PlannerTemplate, type PlannerWeek, type ShiftCell, type ShiftChange, type ShiftConflict,
} from '@/lib/shift-planner';
import DriverGroupEditor from './DriverGroupEditor';
import { PlannerDrawer, TemplateEditor } from './ShiftPlannerDialogs';
import styles from './ShiftPlanner.module.css';
import { formatPlannerDate, plannerRequest, PlannerRequestError, type Translate } from './planner-client';


const dayOff = { dayOff: true } as const;
const button = styles.button;
const primary = button + ' ' + styles.primary;
type Preview = ReturnType<typeof previewAssignments>;
type PublishConflict = CellLocation & { reason: string };
type Filters = { search: string; byRole: PlannerRole | 'all'; collapsed: string[] };
type Mode = { type: 'templates' | 'driverGroups' | 'bulk' | 'dayOff' | 'clear' | 'publish' } | { type: 'cell'; cell: CellLocation };

function periodUrl(week: string, branch: string, period: PlannerPeriod) {
  return '/api/shift-planner?' + new URLSearchParams({ week, period, ...(branch ? { branch } : {}) });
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
  const [date, setDate] = useState(bangkokToday);
  const [period, setPeriod] = useState<PlannerPeriod>('week');
  const [editing, setEditing] = useState(false);
  const [wide, setWide] = useState(false);
  const [filters, setFilters] = useState<Filters>({ search: '', byRole: 'all', collapsed: [] });
  const { start } = plannerRange(date, period);
  const [branch, setBranch] = useState('');
  const [attempt, setAttempt] = useState(0);
  const requestKey = start + '/' + period + '/' + branch + '/' + attempt;
  const [result, setResult] = useState<{ key: string; data?: PlannerWeek; error?: string }>();

  useEffect(() => {
    const controller = new AbortController();
    plannerRequest<PlannerWeek>(periodUrl(start, branch, period), { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setResult({ key: requestKey, data }); })
      .catch(error => { if (!controller.signal.aborted) setResult({ key: requestKey, error: error.message }); });
    return () => controller.abort();
  }, [branch, start, period, requestKey]);

  const current = result?.key === requestKey ? result : undefined;
  return (
    <div className={styles.shell + (wide ? ' ' + styles.wide : '')} lang={language}>
      {!wide && <Sidebar role={role} />}
      <main className={styles.workspace}>
        <h1 className="sr-only">{t('Shift Planner', 'จัดตารางกะ')}</h1>
        {current?.data ? (
          <PlannerBoard key={current.data.actorId + '/' + current.data.branch + '/' + start + '/' + period}
            initial={current.data} role={role} week={start} period={period} anchorDate={date} editing={editing} setEditing={setEditing} wide={wide} setWide={setWide} locale={language === 'en' ? 'en-GB' : 'th-TH'}
            t={t} filters={filters} updateFilters={setFilters} changeDate={setDate} changePeriod={setPeriod} changeBranch={setBranch} />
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

function PlannerBoard({ initial, role, week, period, anchorDate, editing, setEditing, wide, setWide, locale, t, filters, updateFilters, changeDate, changePeriod, changeBranch }: {
  initial: PlannerWeek; role: 'admin' | 'leader'; week: string; period: PlannerPeriod; anchorDate: string; locale: string; t: Translate;
  editing: boolean; setEditing: (editing: boolean) => void;
  wide: boolean; setWide: (wide: boolean) => void;
  filters: Filters; updateFilters: (filters: Filters) => void;
  changeDate: (date: string) => void; changePeriod: (period: PlannerPeriod) => void; changeBranch: (branch: string) => void;
}) {
  const [data, setData] = useState(initial);
  const { search, byRole, collapsed } = filters;
  const [selection, setSelection] = useState<string[]>([]);
  const [focus, setFocus] = useState('');
  const anchor = useRef<CellLocation | null>(null);
  const dayAnchor = useRef<number | null>(null);
  const dragOrigin = useRef<CellLocation | null>(null);
  const dragging = useRef(false);
  const grid = useRef<HTMLTableElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const { end, days: length } = plannerRange(week, period);
  const days = useMemo(() => Array.from({ length }, (_, i) => moveDate(week, i)), [length, week]);
  const draftPrefix = 'fls-planner:v1:' + initial.actorId + '/' + initial.branch + '/';
  const draftWeeks = useMemo(() => [...new Set(days.map(mondayOf))], [days]);
  const [draft, setDraft] = useState<ShiftChange[]>(() => draftWeeks.flatMap(start =>
    loadDraft(draftPrefix + start).filter(change => change.date >= week && change.date <= end)));
  const draftDirty = useRef(false);
  const [undo, setUndo] = useState<ShiftChange[][]>([]);
  const [notice, setNotice] = useState('');
  const [storageError, setStorageError] = useState(false);
  const [mode, setMode] = useState<Mode>();
  const [choice, setChoice] = useState('');
  const [copyPreview, setCopyPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [conflicts, setConflicts] = useState<PublishConflict[]>([]);
  const { groups: driverGroups } = data.driverGroups;
  const groupByDriver = new Map(driverGroups.flatMap(group => group.driverIds.map(id => [id, group] as const)));
  const query = search.trim().toLowerCase();
  const people = data.people.filter(person => (byRole === 'all' || byRole === person.role)
    && [person.name, person.employeeId, groupByDriver.get(person.id)?.name].join(' ').toLowerCase().includes(query));
  const ungroupedDrivers: PlannerPerson[] = [];
  const siteLeaders: PlannerPerson[] = [];
  const grouped = new Map(driverGroups.map(group => [group.id, { id: group.id, name: group.name, members: [] as PlannerPerson[] }]));
  for (const person of people) {
    const group = grouped.get(groupByDriver.get(person.id)?.id ?? '');
    const destination = person.role === 'leader' ? siteLeaders : group?.members ?? ungroupedDrivers;
    destination.push(person);
  }
  const teams = [
    ...grouped.values(),
    { id: 'driver', name: driverGroups.length ? t('Ungrouped drivers', 'คนขับที่ยังไม่เข้ากลุ่ม') : t('Drivers', 'คนขับ'), members: ungroupedDrivers },
    { id: 'leader', name: t('Site Leaders', 'หัวหน้างาน'), members: siteLeaders },
  ].filter(team => team.members.length);
  const visible = teams.flatMap(team => collapsed.includes(team.id) ? [] : team.members);
  const selectedKeys = new Set(selection);
  const peopleById = new Map(data.people.map(person => [person.id, person]));
  const today = bangkokToday();
  const dayLabels = new Map(days.map(date => [date, formatPlannerDate(date, locale, { day: 'numeric', month: 'short' })]));
  const firstCell = visible[0] ? cellKey({ userId: visible[0].id, date: week }) : '';

  const published = useMemo(() => new Map(data.shifts.map(shift => [cellKey(shift), shift.value as ShiftCell])), [data.shifts]);
  const draftMap = useMemo(() => new Map(draft.map(change => [cellKey(change), change])), [draft]);
  const cells = useMemo(() => {
    if (!editing) return published;
    const combined = new Map(published);
    for (const item of draft) combined.set(cellKey(item), item.after);
    return combined;
  }, [draft, editing, published]);

  const leaveCells = useMemo(() => {
    const index = new Set<string>();
    for (const leave of data.leave) {
      for (const date of days) {
        if (leave.start <= date && date <= leave.end) index.add(cellKey({ userId: leave.userId, date }));
      }
    }
    return index;
  }, [data.leave, days]);

  useEffect(() => {
    if (!draftDirty.current) return;
    try {
      const byWeek = new Map<string, ShiftChange[]>();
      for (const change of draft) {
        const start = mondayOf(change.date);
        const entries = byWeek.get(start) ?? [];
        entries.push(change);
        byWeek.set(start, entries);
      }
      for (const start of draftWeeks) {
        const key = draftPrefix + start;
        const outside = loadDraft(key).filter(change => change.date < week || change.date > end);
        const entries = [...outside, ...(byWeek.get(start) ?? [])];
        if (entries.length) localStorage.setItem(key, JSON.stringify(entries));
        else localStorage.removeItem(key);
      }
      draftDirty.current = false;
    } catch {
      queueMicrotask(() => setStorageError(true));
    }
  }, [draft, draftPrefix, draftWeeks, end, week]);

  useEffect(() => {
    function stopDrag() { dragOrigin.current = null; }
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
    return () => {
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('pointercancel', stopDrag);
    };
  }, []);

  useEffect(() => {
    const viewport = scroller.current;
    const header = grid.current?.querySelector<HTMLElement>('[data-date="' + anchorDate + '"]');
    const staff = grid.current?.querySelector('thead th');
    if (!viewport || !header || !staff) return;
    const cell = header.getBoundingClientRect();
    const edge = viewport.getBoundingClientRect();
    if (cell.left < edge.left + staff.getBoundingClientRect().width || cell.right > edge.right) {
      viewport.scrollLeft += cell.left - edge.left - staff.getBoundingClientRect().width;
    }
  }, [anchorDate]);

  function changeDraft(next: ShiftChange[]) {
    draftDirty.current = true;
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
    if (!editing) return;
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

  async function copyPreviousPeriod() {
    if (!editing || busy || !data.branch) return;
    setBusy(true);
    setNotice('');
    try {
      const previousStart = adjacentPlannerPeriod(week, period, -1);
      const previousDays = plannerRange(previousStart, period).days;
      const dates = new Map(days.slice(0, previousDays).map((date, index) => [moveDate(previousStart, index), date]));
      const previous = await plannerRequest<PlannerWeek>(periodUrl(previousStart, data.branch, period));
      const peopleInView = new Set(visible.map(person => person.id));
      const candidates = previous.shifts.flatMap(shift => {
        const date = dates.get(shift.date);
        return date && peopleInView.has(shift.userId) ? [{ cell: { userId: shift.userId, date }, value: shift.value }] : [];
      });
      showCopyPreview(candidates);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t('Copy failed', 'คัดลอกไม่สำเร็จ'));
    } finally { setBusy(false); }
  }

  const clipboardType = 'application/x-fls-shifts+json';
  function copyCells(event: ClipboardEvent<HTMLTableElement>) {
    if (!editing || !selectedCells.length) return;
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
    if (!editing) return;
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
      setNotice(t('The copied range does not fit this date range or staff list.', 'ช่วงที่คัดลอกเกินขอบเขตของช่วงวันที่หรือรายชื่อที่แสดง'));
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
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ week, period, branch: data.branch, changes: draft }),
      });
      const merged = new Map<string, PlannerWeek['shifts'][number]>(data.shifts.map(shift => [cellKey(shift), shift]));
      for (const change of draft) {
        if (change.after) merged.set(cellKey(change), { ...change, value: change.after });
        else merged.delete(cellKey(change));
      }
      setData({ ...data, shifts: [...merged.values()] });
      draftDirty.current = true;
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
      const updated = await plannerRequest<PlannerWeek>(periodUrl(week, data.branch, period));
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

  const dayOffCells = selectedCells.filter(cell => {
    const key = cellKey(cell);
    return !leaveCells.has(key) && !equalCell(cells.get(key) ?? null, dayOff);
  });
  const dayOffSkipped = selectedCells.filter(cell => leaveCells.has(cellKey(cell)));
  const dayOffReplacements = dayOffCells.filter(cell => isShift(cells.get(cellKey(cell)) ?? null));
  const clearableCells = selectedCells.filter(cell => cells.get(cellKey(cell)) != null);
  const weekday = (date: string) => new Date(date).getUTCDay();
  const dayClass = (date: string) => [
    weekday(date) === 0 || weekday(date) === 6 ? styles.weekend : '',
    date !== week && weekday(date) === 1 ? styles.weekStart : '',
  ].join(' ');

  const activeCell = mode?.type === 'cell' ? mode.cell : undefined;
  const afterEdit = choice === 'clear' ? null : choice === 'off' ? dayOff : template ? toShift(template) : undefined;
  const editConflict = activeCell && afterEdit
    ? leaveOn(data.leave, activeCell) ? 'approvedLeave'
      : scheduleConflict(activeCell, afterEdit, cell => cells.get(cellKey(cell)) ?? null, data.leave)
    : undefined;
  const draftStatus = draft.length ? (editing ? t('Draft', 'ฉบับร่าง') : t('Unpublished', 'ยังไม่ประกาศ')) + ' · ' + draft.length : '';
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
      <section className={styles.sheet} aria-label={t('Shift schedule', 'ตารางกะ')}>
        <div className={styles.toolbar}>
          <div className={styles.toolbarFilters}>
            <div className={styles.group}>
              <button className={button} disabled={controlsLocked} onClick={() => changeDate(adjacentPlannerPeriod(week, period, -1))} aria-label={t('Previous period', 'ช่วงก่อนหน้า')}><ChevronLeft size={16} /></button>
              <button className={button} disabled={controlsLocked} onClick={() => changeDate(adjacentPlannerPeriod(week, period, 1))} aria-label={t('Next period', 'ช่วงถัดไป')}><ChevronRight size={16} /></button>
              <strong>{period === 'month' ? formatPlannerDate(week, locale, { month: 'long', year: 'numeric' })
                : dateText(week) + ' – ' + formatPlannerDate(end, locale, { day: 'numeric', month: 'short', year: 'numeric' })}</strong>
              <button className={button} disabled={controlsLocked} onClick={() => changeDate(bangkokToday())}>{t('Today', 'วันนี้')}</button>
              <input className={styles.dateInput} type="date" value={anchorDate} aria-label={t('Jump to date', 'ไปยังวันที่')}
                disabled={controlsLocked} onChange={event => { if (event.target.value) changeDate(event.target.value); }} />
              <select className={button} disabled={controlsLocked} value={period} aria-label={t('Date range', 'ช่วงวันที่')}
                onChange={event => changePeriod(event.target.value as PlannerPeriod)}>
                <option value="week">{t('Week', 'สัปดาห์')}</option>
                <option value="twoWeeks">{t('2 weeks', '2 สัปดาห์')}</option>
                <option value="month">{t('Month', 'เดือน')}</option>
              </select>
              <button className={button} type="button" aria-label={t('Expand table', 'ขยายพื้นที่ตาราง')} aria-pressed={wide} onClick={() => setWide(!wide)}>
                {wide ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
            </div>
            <div className={styles.group}>
              <label className={styles.search}><Search size={14} /><input type="search" value={search} aria-label={t('Find employee', 'ค้นหาพนักงาน')}
                placeholder={t('Find employee…', 'ค้นหาพนักงาน…')} onChange={event => { updateFilters({ ...filters, search: event.target.value }); clearSelection(); }} /></label>
              <select className={button} aria-label={t('Branch', 'สาขา')} value={data.branch} disabled={role === 'leader' || controlsLocked || !data.branches.length}
                onChange={event => changeBranch(event.target.value)}>
                {!data.branches.length && <option value="">{t('No branches', 'ไม่มีสาขา')}</option>}
                {data.branches.map(branch => <option key={branch} value={branch}>{branch}</option>)}
              </select>
              {role === 'admin' && <select className={button} value={byRole} aria-label={t('Employee role', 'บทบาทพนักงาน')}
                onChange={event => { updateFilters({ ...filters, byRole: event.target.value as typeof byRole }); clearSelection(); }}>
                <option value="all">{t('All roles', 'ทุกบทบาท')}</option><option value="driver">{t('Drivers', 'คนขับ')}</option><option value="leader">{t('Leaders', 'หัวหน้างาน')}</option>
              </select>}
              {draft.length > 0 && <span className={styles.draft}>{draftStatus}</span>}
            </div>
          </div>
          <div className={styles.modeControls}>
            <button type="button" className={button} disabled={!data.branch || controlsLocked} onClick={() => setMode({ type: 'driverGroups' })}>
              <UsersRound size={15} aria-hidden="true" />{t('Driver groups', 'กลุ่มคนขับ')}
            </button>
            <label className={styles.modeSwitch}>
              <span>{t('View', 'ดู')}</span>
              <input type="checkbox" role="switch" checked={editing} disabled={busy}
                aria-label={t('Edit mode', 'โหมดแก้ไข')}
                onChange={event => { clearSelection(); setMode(undefined); setEditing(event.target.checked); }} />
              <span>{t('Edit', 'แก้ไข')}</span>
            </label>
          </div>
        </div>

        {editing && <div className={styles.quick} role="group" aria-label={t('Quick shift tools', 'เครื่องมือจัดกะด่วน')}>
          <span className={styles.selectionCount} aria-live="polite">{selection.length
            ? selection.length + ' ' + t('selected', 'ช่องที่เลือก') : t('Select cells', 'เลือกช่อง')}</span>
          <button type="button" className={button + ' ' + styles.iconButton} disabled={!selection.length || busy} onClick={clearSelection}
            aria-label={t('Deselect', 'ยกเลิกการเลือก')} title={t('Deselect', 'ยกเลิกการเลือก')}><X size={14} /></button>
          <div className={styles.toolsGroup}>
            <button className={button} disabled={!dayOffCells.length || busy} onClick={() => open({ type: 'dayOff' })}>
              <CalendarOff size={14} aria-hidden="true" />{t('Day off', 'วันหยุด')}
            </button>
            <button className={button + ' ' + styles.clearButton} disabled={!clearableCells.length || busy} onClick={() => open({ type: 'clear' })}>
              <Eraser size={14} aria-hidden="true" />{t('Clear shift', 'ล้างกะ')}
            </button>
          </div>
          <div className={styles.toolsGroup} role="group" aria-label={t('Quick templates', 'แม่แบบกะด่วน')}>
            {data.templates.slice(0, 2).map(item => {
              const time = shiftTime(toShift(item));
              return <button key={item.id} className={button} onClick={() => open({ type: 'bulk' }, item.id)} disabled={!selection.length || busy}
                title={item.name + ' · ' + time} aria-label={item.name + ' · ' + time}>
                <span className={styles.swatch} style={{ backgroundColor: item.color }} />{item.name}
              </button>;
            })}
            {data.templates.length > 2 && <button className={button} disabled={!selection.length || busy} onClick={() => open({ type: 'bulk' })}>
              {t('More', 'เพิ่มเติม')}<ChevronDown size={13} aria-hidden="true" />
            </button>}
          </div>
          <div className={styles.toolsGroup + ' ' + styles.utilities}>
            <button className={button + ' ' + styles.iconButton} disabled={selectedCells.length !== 1 || busy}
              aria-label={t('Edit cell', 'แก้ไขช่อง')} title={t('Edit cell', 'แก้ไขช่อง')} onClick={() => {
                const cell = selectedCells[0];
                const value = cells.get(cellKey(cell)) ?? null;
                open({ type: 'cell', cell }, isShift(value) ? value.shiftTemplateId : value ? 'off' : '');
              }}><Pencil size={14} /></button>
            <button className={button + ' ' + styles.iconButton} disabled={!data.branch || busy} onClick={() => open({ type: 'templates' })}
              aria-label={t('Templates', 'แม่แบบกะ')} title={t('Templates', 'แม่แบบกะ')}><Layers size={14} /></button>
            <button className={button + ' ' + styles.iconButton} disabled={!people.length || busy} onClick={() => void copyPreviousPeriod()}
              aria-label={t('Copy previous period', 'คัดลอกช่วงก่อนหน้า')} title={t('Copy previous period', 'คัดลอกช่วงก่อนหน้า')}><Copy size={14} /></button>
            <button className={button + ' ' + styles.iconButton} disabled={!undo.length || busy}
              aria-label={t('Undo', 'ย้อนกลับ')} title={t('Undo', 'ย้อนกลับ')} onClick={() => {
                draftDirty.current = true;
                setDraft(undo[undo.length - 1]);
                setUndo(undo.slice(0, -1));
                setNotice(t('Last draft action undone', 'ย้อนการแก้ไขฉบับร่างล่าสุดแล้ว'));
              }}><Undo2 size={14} /></button>
            <button className={primary} disabled={!draft.length || busy} onClick={() => open({ type: 'publish' })}
              aria-label={t('Review & publish', 'ตรวจและประกาศ')}>{t('Publish', 'ประกาศ')}</button>
          </div>
        </div>}

        <div ref={scroller} className={styles.gridScroll}>
          <table ref={grid} className={styles.grid + (period !== 'week' ? ' ' + styles.compactGrid : '') + (period === 'month' && wide ? ' ' + styles.denseMonth : '')}
            style={{ minWidth: 150 + days.length * (period === 'week' ? 79 : period === 'month' && wide ? 40 : 58) }} onCopy={editing ? copyCells : undefined} onPaste={editing ? pasteCells : undefined}>
            <thead><tr>
              <th scope="col" className={styles.employee}>{t('Employee', 'พนักงาน')}<small>{people.length} {t('people', 'คน')}</small></th>
              {days.map((date, index) => {
                const label = formatPlannerDate(date, locale, { weekday: 'short', day: 'numeric' });
                let count = 0;
                let unavailable = 0;
                for (const person of visible) {
                  const key = cellKey({ userId: person.id, date });
                  if (!isShift(cells.get(key) ?? null)) continue;
                  if (leaveCells.has(key)) unavailable++;
                  else count++;
                }
                const summary = <small>{count} {t('scheduled', 'คนลงกะ')}{unavailable > 0 && <span
                  className={styles.staffWarning} title={t('Shift assigned on approved leave', 'มีกะตรงกับวันลาที่อนุมัติ')}> · !{unavailable}</span>}</small>;
                return <th key={date} data-date={date} scope="col" aria-current={date === today ? 'date' : undefined} className={dayClass(date)}>
                  {editing ? <button type="button" className={styles.columnDay} disabled={!visible.length}
                    aria-pressed={visible.length > 0 && visible.every(person => selectedKeys.has(cellKey({ userId: person.id, date })))}
                    aria-label={t('Select all visible staff for ', 'เลือกพนักงานที่แสดงทั้งหมดสำหรับ ') + dateText(date)}
                    onClick={event => selectDays(index, event.shiftKey)}>
                    {label}{summary}
                  </button> : <span className={styles.columnLabel}>{label}{summary}</span>}
                </th>;
              })}
            </tr></thead>
            <tbody>
              {teams.map(team => {
                const expanded = !collapsed.includes(team.id);
                return <Fragment key={team.id}>
                  <tr className={styles.team}><th colSpan={days.length + 1}><button aria-expanded={expanded} onClick={() => {
                    updateFilters({ ...filters, collapsed: expanded ? [...collapsed, team.id] : collapsed.filter(id => id !== team.id) });
                    clearSelection();
                  }}>{expanded ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
                    {team.name} <small>{team.members.length}</small>
                  </button></th></tr>
                  {expanded && team.members.map(person => {
                    const locations = days.map(date => ({ userId: person.id, date }));
                    const rowKeys = locations.map(cellKey);
                    const selectedRow = rowKeys.every(key => selectedKeys.has(key));
                    const group = groupByDriver.get(person.id);
                    const profile = <>
                      <span aria-hidden="true" className={styles.avatar}>
                        <UserAvatar key={person.lineProfileImage} size="2xs" loading="lazy" imageUrl={person.lineProfileImage} displayName={person.name} />
                      </span>
                      <span className={styles.personName}><b>{person.name}</b>
                        <small>{person.employeeId ?? (person.role === 'leader' ? t('Leader', 'หัวหน้างาน') : t('Driver', 'คนขับ'))}
                          {group && <span className={styles.personGroup}> · {group.name}</span>}</small>
                      </span>
                    </>;
                    return <tr key={person.id}>
                      <th scope="row" className={styles.employee}>
                        {editing ? <button type="button" className={styles.person + ' ' + styles.personSelect} aria-pressed={selectedRow}
                          aria-label={t('Select date range for ', 'เลือกทั้งช่วงของ ') + person.name}
                          title={person.name + (group ? ' · ' + group.name : '')}
                          onClick={() => {
                            const rest = selection.filter(key => !rowKeys.includes(key));
                            setSelection(selectedRow ? rest : [...rest, ...rowKeys]);
                          }}>{profile}</button>
                          : <div className={styles.person} title={person.name + (group ? ' · ' + group.name : '')}>{profile}</div>}
                      </th>
                      {locations.map((cell, column) => {
                        const key = cellKey(cell);
                        const value = cells.get(key) ?? null;
                        const selected = editing && selectedKeys.has(key);
                        const leave = leaveCells.has(key);
                        const change = editing ? draftMap.get(key) : undefined;
                        const label = leave ? t('Approved leave', 'ลาอนุมัติแล้ว')
                          : isShift(value) ? shiftTime(value) : value ? t('Day off', 'วันหยุด') : t('Unassigned', 'ยังไม่ได้ลงกะ');
                        const fullLabel = label + (isShift(value) ? ' · ' + value.shiftName + (leave ? ' ' + shiftTime(value) : '') : '');
                        const time = isShift(value) && !leave ? shiftTime(value).split('–') : undefined;
                        const content = <span className={leave ? styles.leave : isShift(value) ? styles.shift : styles.empty}
                          style={isShift(value) && !leave ? { borderInlineStartColor: value.color, backgroundColor: 'color-mix(in srgb, ' + value.color + ' 18%, var(--bg-surface))' } : undefined}>
                          <b>{time && period !== 'week' ? <><span>{time[0]}</span><span>{time[1].endsWith(' +1') ? <>{time[1].slice(0, -3)}<sup>+1</sup></> : time[1]}</span></> : leave ? t('Leave', 'ลา') : value ? label : '–'}</b>
                          {isShift(value) && <small>{leave ? t('Shift assigned', 'มีกะที่ลงไว้') : value.shiftName}</small>}
                          {change && <i aria-label={t('Draft change', 'เปลี่ยนในฉบับร่าง')} />}
                        </span>;
                        return <td key={cell.date} className={dayClass(cell.date) + (selected ? ' ' + styles.selected : '')} title={fullLabel}>
                          {editing ? <button type="button" data-cell={key} tabIndex={(focus || firstCell) === key ? 0 : -1} aria-pressed={selected}
                            aria-label={person.name + ', ' + dateText(cell.date) + ', ' + fullLabel} onFocus={() => setFocus(key)}
                            onKeyDown={event => {
                              if (event.key === 'Escape') { clearSelection(); return; }
                              if (event.key === 'Delete' && clearableCells.length && !busy) {
                                event.preventDefault();
                                open({ type: 'clear' });
                                return;
                              }
                              keyboard(event, cell, visible.indexOf(person), column);
                            }}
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
                            className={styles.cell}>{content}</button>
                            : <div className={styles.cell}>{content}</div>}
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

      </section>

      <footer className={styles.footer}>
        {editing && <span>{t('Click a name or date to select its row or column. Ctrl/Cmd + C or V copies and pastes.', 'กดชื่อหรือวันที่เพื่อเลือกทั้งแถวหรือคอลัมน์ ใช้ Ctrl/Cmd + C หรือ V เพื่อคัดลอกและวาง')}</span>}
        <span>{t('Asia/Bangkok · 24-hour time', 'เวลาไทย · รูปแบบ 24 ชั่วโมง')}</span>
      </footer>
      <p role="status" className={styles.notice}>{storageError ? t('Browser storage is unavailable. Keep this tab open until you publish.', 'บันทึกฉบับร่างในเบราว์เซอร์ไม่ได้ โปรดเปิดแท็บนี้ไว้จนกว่าจะประกาศ') : notice}</p>

      {mode?.type === 'driverGroups' && <DriverGroupEditor config={data.driverGroups} branch={data.branch}
        drivers={data.people.filter(person => person.role === 'driver')} t={t} close={() => setMode(undefined)}
        onSaved={driverGroups => { clearSelection(); setData(current => ({ ...current, driverGroups })); }} />}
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

      {mode?.type === 'dayOff' && <PlannerDrawer title={t('Set day off', 'กำหนดวันหยุด')} close={() => setMode(undefined)} t={t} footer={<>
        <button className={button} onClick={() => setMode(undefined)}>{t('Cancel', 'ยกเลิก')}</button>
        <button className={primary} disabled={!dayOffCells.length} onClick={() => applyEdits(dayOffCells.map(cell => ({ cell, value: dayOff })))}>
          {t('Apply to draft', 'ใส่ลงฉบับร่าง')} · {dayOffCells.length}
        </button>
      </>}>
        <div className={styles.metrics}>
          <div><strong>{dayOffCells.length}</strong>{t('Days off to set', 'วันที่จะลงวันหยุด')}</div>
          <div><strong>{dayOffReplacements.length}</strong>{t('Shifts to replace', 'กะที่จะถูกแทน')}</div>
          <div><strong>{dayOffSkipped.length}</strong>{t('Approved leave skipped', 'ข้ามวันลาที่อนุมัติ')}</div>
        </div>
        {dayOffReplacements.length > 0 && conflictList(dayOffReplacements.map(cell => ({
          cell, reason: t('Replace shift with day off', 'แทนกะด้วยวันหยุด'),
        })))}
        {dayOffSkipped.length > 0 && conflictList(dayOffSkipped.map(cell => ({ cell, reason: 'approvedLeave' })))}
      </PlannerDrawer>}

      {mode?.type === 'clear' && <PlannerDrawer title={t('Clear selected shifts', 'ล้างกะที่เลือก')} close={() => setMode(undefined)} t={t} footer={<>
        <button className={button} onClick={() => setMode(undefined)}>{t('Cancel', 'ยกเลิก')}</button>
        <button className={primary} disabled={!clearableCells.length} onClick={() => applyEdits(clearableCells.map(cell => ({ cell, value: null })))}>
          {t('Clear in draft', 'ล้างในฉบับร่าง')} · {clearableCells.length}
        </button>
      </>}>
        <p>{t('Remove shifts and days off from ', 'ล้างกะและวันหยุดจาก ')}<strong>{clearableCells.length}</strong>{t(' selected cells. Approved leave stays on the schedule.', ' ช่องที่เลือก วันลาที่อนุมัติยังแสดงในตาราง')}</p>
        {conflictList(clearableCells.map(cell => {
          const value = cells.get(cellKey(cell)) ?? null;
          return { cell, reason: isShift(value) ? shiftTime(value) : t('Day off', 'วันหยุด') };
        }))}
      </PlannerDrawer>}

      {mode?.type === 'publish' && <PlannerDrawer title={t('Review & publish', 'ตรวจและประกาศ')} close={() => { if (!busy) setMode(undefined); }} t={t} footer={<>
        <button className={button} disabled={busy} onClick={() => setMode(undefined)}>{t('Back to draft', 'กลับไปฉบับร่าง')}</button>
        <button className={primary} disabled={busy || !draft.length || !!conflicts.length} onClick={() => void publish()}>
          {busy ? t('Saving…', 'กำลังบันทึก…') : t('Publish', 'ประกาศ')} · {draft.length}
        </button>
      </>}>
        <p>{t('Publish the draft for ', 'ประกาศฉบับร่างของ ')}<strong>{data.branch}</strong> · {dateText(week)} – {dateText(end)}</p>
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
