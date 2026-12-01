'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCheck, ChevronLeft, ChevronRight, FileDiff, MoveRight, X } from 'lucide-react';
import BottomNav from '@/components/BottomNav';
import Sidebar from '@/components/Sidebar';
import { useAccountLanguage } from '@/components/LanguageProvider';
import {
  adjacentPlannerPeriod, bangkokToday, isShift, leaveOn, mondayOf, moveDate, plannerRange, shiftTime,
  type PersonalScheduleData, type PublishedShiftChange, type ShiftCell,
} from '@/lib/shift-planner';
import { formatPlannerDate, plannerRequest, type Translate } from './planner-client';
import layout from './ShiftPlanner.module.css';
import styles from './PersonalSchedule.module.css';

function shiftLabel(value: ShiftCell, t: Translate) {
  if (isShift(value)) return value.shiftName + ' · ' + shiftTime(value);
  return value ? t('Day off', 'วันหยุด') : t('No shift', 'ยังไม่มีกะ');
}

function ShiftTag({ value, onLeave, t }: { value: ShiftCell; onLeave: boolean; t: Translate }) {
  if (onLeave) return <span className={styles.leave}>{t('Leave', 'ลา')}</span>;
  if (isShift(value)) {
    const [start, end] = shiftTime(value).split('–');
    return <span className={styles.shift} style={{
      background: `color-mix(in srgb, ${value.color} 18%, var(--bg-surface))`,
      borderLeftColor: value.color,
    }}>
      <strong>{value.shiftName}</strong>
      <span className={styles.times}><span>{start}</span><span className={styles.dash}>–</span><span>{end}</span></span>
    </span>;
  }
  return value ? <span className={styles.off}>{t('Off', 'หยุด')}</span> : null;
}

function ShiftChangeHistory({ history, dateLabel, stamp, t }: {
  history: PublishedShiftChange[];
  dateLabel: (date: string) => string;
  stamp: Intl.DateTimeFormat;
  t: Translate;
}) {
  return <table className={styles.history}>
    <thead><tr>
      <th scope="col">{t('Shift date', 'วันที่กะ')}</th>
      <th scope="col">{t('Before → After', 'ก่อน → หลัง')}</th>
      <th scope="col">{t('Published', 'เวลาประกาศ')}</th>
    </tr></thead>
    <tbody>{history.map(change => <tr key={change.id}>
      <th scope="row">{dateLabel(change.date)}</th>
      <td><div className={styles.change}>
        <span className={styles.before}>{shiftLabel(change.before, t)}</span>
        <MoveRight size={14} aria-hidden="true" />
        <strong>{shiftLabel(change.after, t)}</strong>
      </div></td>
      <td><time dateTime={change.publishedAt}>{stamp.format(new Date(change.publishedAt))}</time></td>
    </tr>)}</tbody>
  </table>;
}

export default function PersonalSchedule({ role }: { role: 'driver' | 'leader' }) {
  const language = useAccountLanguage()?.language ?? 'th';
  const locale = language === 'en' ? 'en-GB' : 'th-TH';
  const t: Translate = (en, th) => language === 'en' ? en : th;
  const today = bangkokToday();
  const [month, setMonth] = useState(() => plannerRange(today, 'month').start);
  const [selected, setSelected] = useState<string>();
  const [historyDate, setHistoryDate] = useState<string>();
  const [seenError, setSeenError] = useState<{ key: string; date?: string }>();
  const [acknowledgingMonth, setAcknowledgingMonth] = useState(false);
  const historyDialog = useRef<HTMLDialogElement>(null);
  const [retry, setRetry] = useState(0);
  const key = month + '/' + retry;
  const [result, setResult] = useState<{ key: string; value?: PersonalScheduleData; error?: boolean }>();

  useEffect(() => {
    const controller = new AbortController();
    plannerRequest<PersonalScheduleData>('/api/shift-planner?view=mine&period=month&week=' + encodeURIComponent(month), { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setResult({ key, value }); })
      .catch(() => { if (!controller.signal.aborted) setResult({ key, error: true }); });
    return () => controller.abort();
  }, [month, key]);

  function showMonth(date: string) {
    setSelected(undefined);
    setMonth(date);
  }

  const state = result?.key === key ? result : undefined;
  const data = state?.value;
  const { start, days } = plannerRange(month, 'month');
  const firstMonday = mondayOf(start);
  const leading = (Date.parse(start) - Date.parse(firstMonday)) / 86_400_000;
  const calendar = Array.from({ length: Math.ceil((leading + days) / 7) * 7 }, (_, index) =>
    index < leading || index >= leading + days ? null : moveDate(firstMonday, index));
  const shifts = new Map(data?.shifts.map(shift => [shift.date, shift.value]));
  const changes = data?.history ?? [];
  const updatedDates = new Set(changes.map(change => change.date));
  const unreadDates = new Set(changes.filter(change => !change.seen).map(change => change.date));
  const history = selected ? changes.filter(change => change.date === selected) : changes;
  const dateLabel = (date: string) => formatPlannerDate(date, locale, { weekday: 'short', day: 'numeric', month: 'short' });
  const stamp = new Intl.DateTimeFormat(locale, {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    hourCycle: 'h23', timeZone: 'Asia/Bangkok',
  });
  const hasLeave = (date: string) => Boolean(data && leaveOn(data.leave, { userId: data.actorId, date }));
  const dayLabel = (date: string) => {
    const value = shifts.get(date) ?? null;
    return hasLeave(date) ? t('Approved leave', 'ลาอนุมัติแล้ว') : shiftLabel(value, t);
  };

  async function markSeen(date?: string) {
    const unread = changes.filter(change => (!date || change.date === date) && !change.seen);
    if (!unread.length) return;
    setSeenError(undefined);
    if (!date) setAcknowledgingMonth(true);
    const latestByDay = new Map<string, string>();
    for (const change of unread) {
      if (!latestByDay.has(change.date)) latestByDay.set(change.date, change.id);
    }
    try {
      await plannerRequest('/api/shift-planner', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(date ? { throughId: unread[0].id } : { throughIds: [...latestByDay.values()] }),
      });
      const ids = new Set(unread.map(change => change.id));
      setResult(current => {
        if (!current?.value || current.key !== key) return current;
        return { ...current, value: {
          ...current.value,
          history: current.value.history.map(change => ids.has(change.id) ? { ...change, seen: true } : change),
        } };
      });
    } catch {
      setSeenError({ key, date });
    } finally {
      if (!date) setAcknowledgingMonth(false);
    }
  }

  function openHistory(date: string) {
    setHistoryDate(date);
    historyDialog.current?.showModal();
    void markSeen(date);
  }

  return <div className={layout.shell} lang={language}>
    <Sidebar role={role} />
    <main className={layout.workspace}>
      <div className={styles.page}>
        <h1 className={styles.title}>{t('My schedule', 'ตารางกะของฉัน')}</h1>
        <section className={styles.panel} aria-label={t('Monthly schedule', 'ปฏิทินกะรายเดือน')}>
          <div className={styles.toolbar}>
            <button className={layout.button} onClick={() => showMonth(adjacentPlannerPeriod(month, 'month', -1))} aria-label={t('Previous month', 'เดือนก่อน')}><ChevronLeft size={16} /></button>
            <h2>{formatPlannerDate(month, locale, { month: 'long', year: 'numeric' })}</h2>
            <button className={layout.button} onClick={() => showMonth(adjacentPlannerPeriod(month, 'month', 1))} aria-label={t('Next month', 'เดือนถัดไป')}><ChevronRight size={16} /></button>
            <button className={layout.button} onClick={() => showMonth(plannerRange(bangkokToday(), 'month').start)}>{t('Today', 'วันนี้')}</button>
          </div>
          {data ? <>
            {changes.length > 0 && <div className={styles.acknowledgeBar}>
              <span role="status">{unreadDates.size
                ? t(unreadDates.size + (unreadDates.size === 1 ? ' unread day' : ' unread days'), 'ยังไม่รับทราบ ' + unreadDates.size + ' วัน')
                : t('All changes acknowledged', 'รับทราบการเปลี่ยนกะทั้งหมดแล้ว')}</span>
              <button type="button" className={layout.button + ' ' + styles.acknowledge}
                disabled={!unreadDates.size || acknowledgingMonth} onClick={() => void markSeen()}>
                <CheckCheck size={15} aria-hidden="true" />{t('Acknowledge all', 'รับทราบทั้งเดือน')}
              </button>
            </div>}
            {seenError?.key === key && !seenError.date && <p className={styles.historyNote} role="alert">
              {t('Could not acknowledge these changes. Try again.', 'บันทึกการรับทราบไม่สำเร็จ กดลองอีกครั้งได้เลย')}
            </p>}
            <div className={styles.calendar}>
              {Array.from({ length: 7 }, (_, index) => <div className={styles.weekday} key={index}>
                {formatPlannerDate(moveDate(firstMonday, index), locale, { weekday: 'short' })}
              </div>)}
              {calendar.map((date, index) => date ? <div className={styles.cell} key={date} data-unread={unreadDates.has(date) || undefined}>
                <button
                  className={styles.day}
                  onClick={() => setSelected(current => current === date ? undefined : date)}
                  aria-pressed={selected === date}
                  aria-current={date === today ? 'date' : undefined}
                  aria-label={dateLabel(date) + ' · ' + dayLabel(date)}
                >
                  <span className={styles.dayNumber}>{Number(date.slice(-2))}</span>
                  <ShiftTag value={shifts.get(date) ?? null} onLeave={hasLeave(date)} t={t} />
                </button>
                {updatedDates.has(date) && <button
                  className={styles.historyIcon}
                  onClick={() => openHistory(date)}
                  aria-haspopup="dialog"
                  aria-label={dateLabel(date) + ' · ' + (unreadDates.has(date)
                    ? t('View unread shift changes', 'ดูการเปลี่ยนกะที่ยังไม่ได้อ่าน')
                    : t('View shift history', 'ดูประวัติการแก้ไขกะ'))}
                ><FileDiff size={15} aria-hidden="true" /></button>}
              </div> : <div className={styles.blank} key={'blank-' + index} aria-hidden="true" />)}
            </div>
            <div className={styles.legend}>
              <span><FileDiff className={styles.unreadLegend} size={14} aria-hidden="true" /> {t('Unread shift changes', 'การเปลี่ยนกะที่ยังไม่ได้อ่าน')}</span>
              <span>{t('Times shown in Bangkok · +1 next day', 'เวลาไทย · +1 คือวันถัดไป')}</span>
            </div>
          </> : <div className={layout.status} role={state?.error ? 'alert' : 'status'}>
            {state?.error ? t('Could not load your schedule.', 'โหลดตารางกะไม่สำเร็จ') : t('Loading schedule…', 'กำลังโหลดตารางกะ…')}
            {state?.error && <button className={layout.button} onClick={() => setRetry(retry + 1)}>{t('Retry', 'ลองใหม่')}</button>}
          </div>}
        </section>
        {data && <section className={styles.panel} id="shift-history" aria-labelledby="shift-history-title">
          <div className={styles.historyHeader}>
            <h2 id="shift-history-title">{t('Shift history', 'ประวัติการอัปเดตกะ')}</h2>
            {selected && <button className={layout.button} onClick={() => setSelected(undefined)}>{t('Show all dates', 'ดูทุกวัน')}</button>}
          </div>
          {selected && <p className={styles.historyNote}><strong>{dateLabel(selected)}</strong> · {dayLabel(selected)}</p>}
          {history.length ? <div className={styles.historyScroll} tabIndex={0} role="region" aria-labelledby="shift-history-title">
            <ShiftChangeHistory history={history} dateLabel={dateLabel} stamp={stamp} t={t} />
          </div> : <p className={styles.historyNote}>{selected
            ? t('No published updates for this date.', 'ยังไม่มีประวัติการอัปเดตของวันนี้')
            : t('No published updates for this month.', 'ยังไม่มีประวัติการอัปเดตของเดือนนี้')}</p>}
        </section>}
        <dialog className={styles.dialog} ref={historyDialog} aria-labelledby="day-history-title">
          <div className={styles.historyHeader}>
            <h2 id="day-history-title">{t('Shift history', 'ประวัติการอัปเดตกะ')}</h2>
            <form method="dialog">
              <button className={layout.button} aria-label={t('Close history', 'ปิดประวัติ')}><X size={16} /></button>
            </form>
          </div>
          {historyDate && <>
            <p className={styles.historyNote}><strong>{dateLabel(historyDate)}</strong> · {dayLabel(historyDate)}</p>
            {seenError?.key === key && seenError.date === historyDate && <div className={styles.historyNote} role="alert">
              {t('Could not mark these changes as read.', 'บันทึกสถานะอ่านแล้วไม่สำเร็จ')}{' '}
              <button className={layout.button} onClick={() => void markSeen(historyDate)}>{t('Retry', 'ลองใหม่')}</button>
            </div>}
            <ShiftChangeHistory history={changes.filter(change => change.date === historyDate)} dateLabel={dateLabel} stamp={stamp} t={t} />
          </>}
        </dialog>
      </div>
    </main>
    <BottomNav role={role} />
  </div>;
}
