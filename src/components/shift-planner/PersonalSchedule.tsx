'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import BottomNav from '@/components/BottomNav';
import Sidebar from '@/components/Sidebar';
import { useAccountLanguage } from '@/components/LanguageProvider';
import { bangkokToday, isShift, leaveOn, mondayOf, moveDate, shiftTime, type PlannerLeave, type PlannerShift } from '@/lib/shift-planner';
import { formatPlannerDate, plannerRequest, type Translate } from './planner-client';
import styles from './ShiftPlanner.module.css';

type PersonalWeek = { shifts: PlannerShift[]; leave: PlannerLeave[]; actorId: string };

export default function PersonalSchedule({ role }: { role: 'driver' | 'leader' }) {
  const language = useAccountLanguage()?.language ?? 'th';
  const locale = language === 'en' ? 'en-GB' : 'th-TH';
  const t: Translate = (en, th) => language === 'en' ? en : th;
  const [week, setWeek] = useState(() => mondayOf(bangkokToday()));
  const [retry, setRetry] = useState(0);
  const key = week + '/' + retry;
  const [result, setResult] = useState<{ key: string; value?: PersonalWeek; error?: string }>();

  useEffect(() => {
    const controller = new AbortController();
    plannerRequest<PersonalWeek>('/api/shift-planner?view=mine&week=' + encodeURIComponent(week), { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setResult({ key, value }); })
      .catch(error => { if (!controller.signal.aborted) setResult({ key, error: error.message }); });
    return () => controller.abort();
  }, [week, key]);

  const state = result?.key === key ? result : undefined;
  const days = Array.from({ length: 7 }, (_, index) => moveDate(week, index));

  return <div className={styles.shell} lang={language}>
    <Sidebar role={role} />
    <main className={styles.workspace}>
      <div className={styles.personal}>
        <header className={styles.heading}><h1>{t('My schedule', 'ตารางกะของฉัน')}</h1>
          <p>{t('Published shifts · Asia/Bangkok', 'กะที่ประกาศแล้ว · เวลาไทย')}</p></header>
        <div className={styles.sheet}>
          <div className={styles.toolbar}>
            <div className={styles.group}>
              <button className={styles.button} onClick={() => setWeek(moveDate(week, -7))} aria-label={t('Previous week', 'สัปดาห์ก่อน')}><ChevronLeft size={16} /></button>
              <button className={styles.button} onClick={() => setWeek(moveDate(week, 7))} aria-label={t('Next week', 'สัปดาห์ถัดไป')}><ChevronRight size={16} /></button>
              <strong>{formatPlannerDate(week, locale, { day: 'numeric', month: 'short' })} – {formatPlannerDate(days[6], locale, { day: 'numeric', month: 'short', year: 'numeric' })}</strong>
            </div>
            <button className={styles.button} onClick={() => setWeek(mondayOf(bangkokToday()))}>{t('Today', 'วันนี้')}</button>
          </div>
          {state?.value ? <ol className={styles.exceptionList}>{days.map(date => {
            const { actorId, leave, shifts } = state.value!;
            const value = shifts.find(shift => shift.date === date)?.value ?? null;
            const isLeave = leaveOn(leave, { userId: actorId, date });
            return <li key={date}>
              <strong>{formatPlannerDate(date, locale, { weekday: 'short', day: 'numeric', month: 'short' })}</strong>
              <span>{isLeave ? t('Approved leave', 'ลาอนุมัติแล้ว') : isShift(value)
                ? <><strong>{shiftTime(value)}</strong><small>{value.shiftName}</small></>
                : value ? t('Day off', 'วันหยุด') : t('No published shift', 'ยังไม่มีกะที่ประกาศ')}</span>
            </li>;
          })}</ol> : <div className={styles.status} role={state?.error ? 'alert' : 'status'}>
            {state?.error || t('Loading schedule…', 'กำลังโหลดตารางกะ…')}
            {state?.error && <button className={styles.button} onClick={() => setRetry(retry + 1)}>{t('Retry', 'ลองใหม่')}</button>}
          </div>}
        </div>
      </div>
    </main>
    <BottomNav role={role} />
  </div>;
}
