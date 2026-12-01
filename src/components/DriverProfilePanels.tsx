'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { dayjs } from '@/lib/dayjs';
import { formatDate, getLeaveDays } from '@/lib/date-utils';
import { leaveDaysInYear } from '@/lib/leave-calendar';
import { getLeaveTypeMeta, getStatusBadge, LEAVE_TYPE_LIST } from '@/lib/leave-types';
import { getIncomeClaimTypeMeta, INCOME_CLAIM_TYPE_LIST } from '@/lib/ot-types';
import { getWorkDurationLabel } from '@/lib/ot-duration';
import { getTaskCategoryLabel } from '@/lib/tasks';
import type { AppLanguage } from '@/lib/language';
import type { AnswerReview } from '@/lib/task-answer-review';

type RequestRecord = { _id: string; status: string; reason?: string; rejectedReason?: string };
type LeaveRecord = RequestRecord & { leaveType: string; startDate: string; endDate: string };
type IncentiveRecord = RequestRecord & { claimType: string; date: string; startTime?: string; endTime?: string };
type Balances = { vacationDays?: number; sickDays?: number; personalDays?: number; unpaidDays?: number };
type Course = { taskId: string; title: string; category: string; score: number; total: number; submittedAt: string };
type Scores = {
  completedTasks: number;
  overallPercentage: number;
  knowledgeLevel: string;
  knowledgeLevelTh: string;
  history: Course[];
};

function useProfileData<T>(url: string, field: 'requests' | 'data') {
  const [result, setResult] = useState<{ data: T } | { error: number } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) {
          if (!controller.signal.aborted) setResult({ error: response.status });
          return;
        }
        const body = await response.json();
        if (!controller.signal.aborted) {
          setResult(body.success && body[field] != null ? { data: body[field] } : { error: 500 });
        }
      } catch {
        if (!controller.signal.aborted) setResult({ error: 500 });
      }
    }
    void load();
    return () => controller.abort();
  }, [url, field, attempt]);

  return {
    data: result && 'data' in result ? result.data : undefined,
    error: result && 'error' in result ? result.error : undefined,
    retry: () => { setResult(null); setAttempt(count => count + 1); },
  };
}

function LoadStatus({ error, retry, language }: { error?: number; retry: () => void; language: AppLanguage }) {
  const english = language === 'en';
  return (
    <div role="status" className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
      {error === 403
        ? (english ? 'You do not have access to this information.' : 'คุณไม่มีสิทธิ์ดูข้อมูลนี้')
        : error ? (english ? 'Could not load information.' : 'โหลดข้อมูลไม่สำเร็จ')
        : (english ? 'Loading…' : 'กำลังโหลด…')}
      {error && error !== 403 && <button type="button" onClick={retry} className="min-h-11 px-2 font-medium text-[var(--accent)]">{english ? 'Retry' : 'ลองใหม่'}</button>}
    </div>
  );
}

function History<T>({ title, items, error, retry, language, empty, renderItem }: {
  title: string; items?: T[]; error?: number; retry: () => void; language: AppLanguage; empty: string;
  renderItem: (item: T) => ReactNode;
}) {
  const [visibleCount, setVisibleCount] = useState(20);
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold">{title} {items && <span className="text-xs font-normal text-[var(--text-muted)]">({items.length})</span>}</h2>
      {error || !items ? <LoadStatus error={error} retry={retry} language={language} />
        : items.length === 0 ? <p className="text-sm text-[var(--text-muted)]">{empty}</p>
        : (
          <>
            <ul className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--bg-surface)]">
              {items.slice(0, visibleCount).map(renderItem)}
            </ul>
            {items.length > visibleCount && (
              <button type="button" onClick={() => setVisibleCount(count => count + 20)} className="min-h-11 px-3 text-sm font-medium text-[var(--accent)]">
                {language === 'en' ? 'Show older records' : 'ดูรายการก่อนหน้า'}
              </button>
            )}
          </>
        )}
    </section>
  );
}

const summaryGrid = 'divide-x divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--bg-surface)]';
const summaryCell = 'min-w-0 px-1 py-2 text-center';
const summaryLabel = 'block text-xs text-[var(--text-muted)]';
const summaryValue = 'mt-0.5 block text-sm font-semibold tabular-nums';
const historyRow = 'flex min-h-11 items-center gap-2 px-3 py-2';
const expandableRow = historyRow + ' cursor-pointer list-none [&::-webkit-details-marker]:hidden';

function RequestRow({ record, title, detail, language }: { record: RequestRecord; title: string; detail: string; language: AppLanguage }) {
  const status = getStatusBadge(record.status, language);
  const hasNotes = Boolean(record.reason || record.rejectedReason);
  const row = (
    <>
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-medium">{title}</p>
        <p className="text-xs text-[var(--text-muted)]">{detail}</p>
      </div>
      <span className={'badge shrink-0 ' + status.cls}>{status.label}</span>
      {hasNotes && <ChevronDown aria-hidden="true" size={15} className="shrink-0 text-[var(--text-muted)] group-open:rotate-180" />}
    </>
  );
  return (
    <li>
      {hasNotes ? (
        <details className="group">
          <summary className={expandableRow}>{row}</summary>
          <div className="space-y-1 border-t border-[var(--border)] px-3 py-2 text-xs text-[var(--text-secondary)]">
            {record.reason && <p className="whitespace-pre-wrap break-words">{record.reason}</p>}
            {record.rejectedReason && <p className="whitespace-pre-wrap break-words">
              {language === 'en' ? 'Rejection reason' : 'เหตุผลที่ไม่อนุมัติ'} · {record.rejectedReason}
            </p>}
          </div>
        </details>
      ) : <div className={historyRow}>{row}</div>}
    </li>
  );
}

export function LeavePanel({ userId, language, balances }: { userId: string; language: AppLanguage; balances: Balances }) {
  const { data, error, retry } = useProfileData<LeaveRecord[]>('/api/leave?userId=' + encodeURIComponent(userId), 'requests');
  const [selected, setSelected] = useState('');
  const english = language === 'en';
  const year = dayjs().tz('Asia/Bangkok').year();
  const usage = new Map<string, number>();
  for (const request of data ?? []) {
    if (request.status === 'approved') {
      const used = leaveDaysInYear(request.startDate, request.endDate, year);
      usage.set(request.leaveType, (usage.get(request.leaveType) ?? 0) + used);
    }
  }
  const labels: Record<string, string> = english
    ? { vacation: 'Annual', sick: 'Sick', personal: 'Personal', unpaid: 'Unpaid' }
    : { vacation: 'พักร้อน', sick: 'ป่วย', personal: 'กิจ', unpaid: 'ไม่รับค่าจ้าง' };
  return (
    <>
      <section className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <h2 className="text-sm font-semibold">{english ? 'Leave usage · ' + year : 'สรุปวันลา · ' + (year + 543)}</h2>
          <span className="text-xs text-[var(--text-muted)]">{english ? 'Used / left (days)' : 'ใช้แล้ว / เหลือ (วัน)'}</span>
        </div>
        <div role="group" aria-label={english ? 'Filter leave history' : 'กรองประวัติการลา'} className={'grid grid-cols-4 ' + summaryGrid}>
          {LEAVE_TYPE_LIST.map(type => {
            const label = getLeaveTypeMeta(type.value, language).label;
            const used = data ? usage.get(type.value) ?? 0 : '—';
            const left = type.daysKey ? balances[type.daysKey] ?? '—' : '—';
            return (
              <button key={type.value} type="button" aria-pressed={selected === type.value} aria-label={label + ' · ' + used + ' / ' + left}
                onClick={() => setSelected(current => current === type.value ? '' : type.value)}
                className={summaryCell + ' min-h-11 first:rounded-l-lg last:rounded-r-lg hover:bg-[var(--bg-inset)] aria-pressed:bg-[var(--accent-light)] aria-pressed:text-[var(--accent)]'}>
                <span className={summaryLabel}>{labels[type.value] ?? label}</span>
                <span className={summaryValue}>{used} / {left}</span>
              </button>
            );
          })}
        </div>
      </section>
      <History key={selected} title={english ? 'Leave history' : 'ประวัติการลา'} items={selected ? data?.filter(request => request.leaveType === selected) : data}
        error={error} retry={retry} language={language}
        empty={selected ? (english ? 'No requests for this leave type.' : 'ไม่มีประวัติการลาประเภทนี้') : (english ? 'No leave requests yet.' : 'ยังไม่มีคำขอลา')}
        renderItem={record => {
          const days = getLeaveDays(record.startDate, record.endDate);
          const start = formatDate(record.startDate, language);
          const range = days === 1 ? start : start + ' – ' + formatDate(record.endDate, language);
          const unit = english ? (days === 1 ? 'day' : 'days') : 'วัน';
          return <RequestRow key={record._id} language={language} record={record} title={getLeaveTypeMeta(record.leaveType, language).label} detail={range + ' · ' + days + ' ' + unit} />;
        }}
      />
    </>
  );
}

export function IncentivePanel({ userId, language }: { userId: string; language: AppLanguage }) {
  const { data, error, retry } = useProfileData<IncentiveRecord[]>('/api/ot?userId=' + encodeURIComponent(userId), 'requests');
  const [selectedMonth, setSelectedMonth] = useState('');
  const english = language === 'en';
  const current = dayjs().tz('Asia/Bangkok').format('YYYY-MM');
  const recorded = [...new Set((data ?? []).map(record => record.date.slice(0, 7)))].sort().reverse();
  const month = selectedMonth || recorded[0] || current;
  const choices = [...new Set([current, ...recorded])].sort().reverse();
  const monthly = data?.filter(record => record.date.startsWith(month));
  const labels: Record<string, string> = english
    ? { ot: 'OT', holiday_work: 'Holiday', extra_trip: 'Extra trip', night_shift: 'Night shift' }
    : { ot: 'OT', holiday_work: 'วันหยุด', extra_trip: 'รอบพิเศษ', night_shift: 'กะดึก' };
  const formatter = new Intl.DateTimeFormat(english ? 'en-GB' : 'th-TH', { month: 'short', year: 'numeric', timeZone: 'UTC' });

  return (
    <>
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{english ? 'Approved incentives' : 'รายได้พิเศษที่อนุมัติ'}</h2>
          <select aria-label={english ? 'Incentive month' : 'เดือนของรายได้พิเศษ'} value={month} onChange={event => setSelectedMonth(event.target.value)}
            className="h-11 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-2 text-xs">
            {choices.map(choice => <option key={choice} value={choice}>{formatter.format(new Date(choice + '-01T00:00:00Z'))}</option>)}
          </select>
        </div>
        <dl className={'grid grid-cols-4 ' + summaryGrid}>
          {INCOME_CLAIM_TYPE_LIST.map(({ value }) => {
            const label = getIncomeClaimTypeMeta(value, language).label;
            return (
              <div key={value} className={summaryCell}>
                <dt title={label} className={summaryLabel}>{labels[value] ?? label}</dt>
                <dd className={summaryValue}>{monthly?.filter(record => record.claimType === value && record.status === 'approved').length ?? '—'}</dd>
              </div>
            );
          })}
        </dl>
      </section>
      <History key={month} title={english ? 'Incentive history' : 'ประวัติรายได้พิเศษ'} items={monthly}
        error={error} retry={retry} language={language} empty={english ? 'No incentive requests this month.' : 'เดือนนี้ยังไม่มีคำขอรายได้พิเศษ'}
        renderItem={record => {
          const duration = getWorkDurationLabel(record.startTime, record.endTime, language);
          const date = formatDate(record.date, language);
          return <RequestRow key={record._id} language={language} record={record} title={getIncomeClaimTypeMeta(record.claimType, language).label} detail={duration ? date + ' · ' + duration : date} />;
        }}
      />
    </>
  );
}

function CourseReview({ course, userId, language }: { course: Course; userId: string; language: AppLanguage }) {
  const query = new URLSearchParams({ userId, taskId: course.taskId });
  const { data, error, retry } = useProfileData<AnswerReview>('/api/tasks/scores?' + query, 'data');
  const english = language === 'en';
  if (data?.source === 'unavailable' || error === 404) {
    return <p role="status">{english ? 'Answers are unavailable for this submission.' : 'ไม่มีรายละเอียดคำตอบสำหรับการส่งครั้งนี้'}</p>;
  }
  if (!data || error) return <LoadStatus error={error} retry={retry} language={language} />;
  return (
    <>
      {data.source === 'current' && <p className="mb-2">{english
        ? 'This review uses the current question set, which may have changed since submission.'
        : 'รายการนี้ใช้ชุดคำถามปัจจุบัน ซึ่งอาจต่างจากตอนที่คุณทำแบบทดสอบ'}</p>}
      <ol className="space-y-2">
        {data.questions.map(({ question, selected, correct, isCorrect, hint }, index) => (
          <li key={index} className="space-y-1 rounded-lg border border-[var(--border)] p-2">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 break-words font-medium text-[var(--text-primary)]">{index + 1}. {question}</p>
              <span className={'badge shrink-0 ' + (isCorrect ? 'badge-success' : 'badge-danger')}>
                {isCorrect ? (english ? 'Correct' : 'ตอบถูก') : (english ? 'Incorrect' : 'ตอบผิด')}
              </span>
            </div>
            <p className="break-words">{english ? 'Your answer' : 'คำตอบของคุณ'} · {selected ?? (english ? 'No answer' : 'ไม่ได้ตอบ')}</p>
            <p className="break-words">{english ? 'Correct answer' : 'คำตอบที่ถูก'} · {correct}</p>
            {hint && <p className="whitespace-pre-wrap break-words">{english ? 'Review note' : 'ข้อแนะนำ'} · {hint}</p>}
          </li>
        ))}
      </ol>
    </>
  );
}

function CourseRow({ course, userId, language }: { course: Course; userId: string; language: AppLanguage }) {
  const [opened, setOpened] = useState(false);
  return (
    <li>
      <details className="group" onToggle={event => { if (event.currentTarget.open) setOpened(true); }}>
        <summary className={expandableRow}>
          <div className="min-w-0 flex-1">
            <p className="break-words text-sm font-medium">{course.title}</p>
            <p className="text-xs text-[var(--text-muted)]">
              {getTaskCategoryLabel(course.category === 'ทั่วไป' ? 'other' : course.category, language)}
              {course.submittedAt && ' · ' + formatDate(course.submittedAt, language)}
            </p>
          </div>
          <span className="shrink-0 text-sm font-semibold tabular-nums">{course.score}/{course.total}</span>
          <ChevronDown aria-hidden="true" size={15} className="shrink-0 text-[var(--text-muted)] group-open:rotate-180" />
        </summary>
        {opened && <div className="border-t border-[var(--border)] p-3 text-xs text-[var(--text-secondary)]"><CourseReview course={course} userId={userId} language={language} /></div>}
      </details>
    </li>
  );
}

export function PerformancePanel({ userId, language }: { userId: string; language: AppLanguage }) {
  const { data, error, retry } = useProfileData<Scores>('/api/tasks/scores?userId=' + encodeURIComponent(userId) + '&includeHistory=true', 'data');
  const english = language === 'en';
  const metrics = [
    { label: english ? 'Completed' : 'ทำแล้ว', value: data?.completedTasks ?? '—' },
    { label: english ? 'Average score' : 'คะแนนเฉลี่ย', value: data?.completedTasks ? data.overallPercentage + '%' : '—' },
    { label: english ? 'Knowledge level' : 'ระดับความรู้', value: data?.completedTasks ? (english ? data.knowledgeLevel : data.knowledgeLevelTh) : '—' },
  ];
  return (
    <>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{english ? 'Training performance' : 'ผลการอบรม'}</h2>
        <dl className={'grid grid-cols-3 ' + summaryGrid}>
          {metrics.map(({ label, value }) => <div key={label} className={summaryCell}><dt className={summaryLabel}>{label}</dt><dd className={summaryValue}>{value}</dd></div>)}
        </dl>
      </section>
      <History title={english ? 'Completed courses and quizzes' : 'หลักสูตรและแบบทดสอบที่ผ่านมา'} items={data?.history} error={error} retry={retry} language={language}
        empty={english ? 'No completed courses or quizzes yet.' : 'ยังไม่มีหลักสูตรหรือแบบทดสอบที่ทำเสร็จ'}
        renderItem={course => <CourseRow key={course.taskId} course={course} userId={userId} language={language} />}
      />
    </>
  );
}
