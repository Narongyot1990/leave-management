import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { bangkokToday, moveDate, plannerRange, type PersonalScheduleData } from '@/lib/shift-planner';
import PersonalSchedule from './PersonalSchedule';

vi.mock('@/components/Sidebar', () => ({ default: () => null }));
vi.mock('@/components/BottomNav', () => ({ default: () => null }));
vi.mock('@/components/LanguageProvider', () => ({ useAccountLanguage: () => ({ language: 'en' }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('shows published shifts and leave for the full month, and retains the history shortcut after reading an update', async () => {
  const { start, end } = plannerRange(bangkokToday(), 'month');
  const leaveDate = moveDate(end, -1);
  const shift = {
    shiftTemplateId: '1ns', shiftName: '1NS', color: '#818cf8',
    startHour: 19, startMinute: 0, endHour: 7, endMinute: 0,
  };
  const id = '123456789012345678901234';
  const data: PersonalScheduleData = {
    actorId: 'driver-id',
    shifts: [{ date: end, userId: 'driver-id', value: shift }],
    leave: [{ userId: 'driver-id', start: leaveDate, end: leaveDate }],
    history: [{ id, date: end, before: { dayOff: true }, after: shift, publishedAt: '2026-11-20T04:00:00Z', seen: false }],
  };
  const fetchData = vi.fn(async (_url: string, request?: RequestInit) => {
    if (request?.method === 'PATCH') {
      data.history[0].seen = true;
      return Response.json({ seen: true });
    }
    return Response.json(data);
  });
  vi.stubGlobal('fetch', fetchData);

  const view = render(<PersonalSchedule role="driver" />);
  const unread = await screen.findByRole('button', { name: /View unread shift changes/i });
  expect(fetchData).toHaveBeenCalledWith('/api/shift-planner?view=mine&period=month&week=' + start, expect.anything());
  const shiftDay = screen.getByRole('button', { name: /1NS · 19:00–07:00 \+1/ });
  expect(within(shiftDay).getByText('07:00 +1')).toBeVisible();
  expect(screen.getByRole('button', { name: /Approved leave/ })).toBeVisible();

  const dialog = view.container.querySelector('dialog')!;
  dialog.showModal = () => { dialog.open = true; };
  fireEvent.click(unread);
  const popup = within(screen.getByRole('dialog'));
  expect(popup.getByText('Day off')).toBeVisible();
  expect(popup.getByText('1NS · 19:00–07:00 +1')).toBeVisible();
  expect(fetchData).toHaveBeenLastCalledWith('/api/shift-planner', expect.objectContaining({
    method: 'PATCH', body: JSON.stringify({ throughId: id }),
  }));
  expect(await screen.findByRole('button', { name: /View shift history/i })).toBeVisible();
  expect(screen.queryByRole('button', { name: /View unread shift changes/i })).toBeNull();

  view.unmount();
  render(<PersonalSchedule role="driver" />);
  expect(await screen.findByRole('button', { name: /View shift history/i })).toBeVisible();
});

it('acknowledges the visible month in one request and keeps the history for each date', async () => {
  const { start, end } = plannerRange(bangkokToday(), 'month');
  const data: PersonalScheduleData = {
    actorId: 'driver-id', shifts: [], leave: [],
    history: [
      { id: 'newest', date: end, before: { dayOff: true }, after: null, publishedAt: '2026-11-23T04:00:00Z', seen: false },
      { id: 'first-day', date: start, before: null, after: { dayOff: true }, publishedAt: '2026-11-22T04:00:00Z', seen: false },
      { id: 'older', date: end, before: null, after: { dayOff: true }, publishedAt: '2026-11-21T04:00:00Z', seen: false },
    ],
  };
  const fetchData = vi.fn(async (_url: string, request?: RequestInit) =>
    Response.json(request?.method === 'PATCH' ? { seen: true } : data));
  vi.stubGlobal('fetch', fetchData);
  render(<PersonalSchedule role="driver" />);

  const acknowledge = await screen.findByRole('button', { name: 'Acknowledge all' });
  expect(screen.getByText('2 unread days')).toBeVisible();
  fireEvent.click(acknowledge);
  await screen.findByText('All changes acknowledged');
  expect(fetchData).toHaveBeenLastCalledWith('/api/shift-planner', expect.objectContaining({
    method: 'PATCH', body: JSON.stringify({ throughIds: ['newest', 'first-day'] }),
  }));
  expect(acknowledge).toBeDisabled();
  expect(screen.getAllByRole('button', { name: /View shift history/ })).toHaveLength(2);
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(4);
});
