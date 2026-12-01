import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import DriverProfile from './DriverProfile';

const user = { id: 'driver-1', name: 'Test Driver', branch: 'CHO', status: 'active', vacationDays: 3 };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('filters leave history by the selected summary cell and clears the filter on a second click', async () => {
  const fetchData = vi.fn(async () => Response.json({ success: true, requests: [
    { _id: '1', leaveType: 'vacation', startDate: '2026-11-16', endDate: '2026-11-18', status: 'approved' },
    { _id: '2', leaveType: 'sick', startDate: '2026-11-20', endDate: '2026-11-20', status: 'pending' },
  ] }));
  vi.stubGlobal('fetch', fetchData);
  render(<DriverProfile user={user} language="en" isMe />);

  expect(screen.getByRole('link', { name: 'Edit profile' })).toHaveAttribute('href', '/settings');
  expect(fetchData).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('tab', { name: 'Leave' }));
  const panel = screen.getByRole('tabpanel');
  await within(panel).findByText('Sick leave');

  const annual = within(panel).getByRole('button', { name: /Annual leave/ });
  fireEvent.click(annual);
  expect(annual).toHaveAttribute('aria-pressed', 'true');
  expect(within(panel).queryByText('Sick leave')).toBeNull();
  expect(within(panel).getByText('Annual leave')).toBeVisible();
  fireEvent.click(annual);
  expect(within(panel).getByText('Sick leave')).toBeVisible();
});

it('loads answers on expansion and gives managers read-only access', async () => {
  const fetchData = vi.fn(async (url: string) => Response.json({ success: true, data: url.includes('taskId=')
    ? { source: 'submission', questions: [
      { question: 'When should you check the tires?', selected: 'After departure', correct: 'Before departure', isCorrect: false },
    ] }
    : { completedTasks: 1, overallPercentage: 0, knowledgeLevel: 'Beginner', history: [
      { taskId: 'course-1', title: 'Vehicle inspection', category: 'safety', score: 0, total: 1, submittedAt: '2026-11-20T10:00:00Z' },
    ] } }));
  vi.stubGlobal('fetch', fetchData);
  render(<DriverProfile user={user} language="en" canViewHistory />);

  expect(screen.queryByRole('link', { name: 'Edit profile' })).toBeNull();
  fireEvent.click(screen.getByRole('tab', { name: 'Performance' }));
  const course = await screen.findByText('Vehicle inspection');
  expect(fetchData).toHaveBeenCalledTimes(1);
  fireEvent.click(course);
  expect(await screen.findByText('Incorrect')).toBeVisible();
  expect(screen.getByText(/Correct answer · Before departure/)).toBeVisible();
  expect(fetchData).toHaveBeenLastCalledWith('/api/tasks/scores?userId=driver-1&taskId=course-1', expect.anything());
});
