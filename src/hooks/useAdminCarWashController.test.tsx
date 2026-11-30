import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useAdminCarWashController } from './useAdminCarWashController';

vi.mock('@/hooks/usePusher', () => ({ usePusher: vi.fn() }));

afterEach(() => vi.unstubAllGlobals());

it('only reloads the feed when its filters or signed-in user change', async () => {
  const firstPage = '/api/car-wash?page=1&limit=10';
  const driversUrl = '/api/users?status=active';
  const fetchMock = vi.fn((url: string) => {
    if (fetchMock.mock.calls.length > 8) {
      // Stop resolving requests if a regression starts an endless render loop.
      return new Promise<Response>(() => {});
    }

    const data = url === driversUrl
      ? { success: true, users: [{ _id: 'driver-1', lineDisplayName: 'Driver 1' }] }
      : { success: true, activities: [], hasMore: false };
    return Promise.resolve(Response.json(data));
  });
  vi.stubGlobal('fetch', fetchMock);

  const { result, rerender } = renderHook(
    ({ userId }) => useAdminCarWashController({ id: userId, name: 'Admin' }),
    { initialProps: { userId: 'admin-1' } },
  );

  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.drivers).toHaveLength(1);
  expect(fetchMock.mock.calls).toEqual([[driversUrl], [firstPage]]);

  rerender({ userId: 'admin-1' });
  act(() => result.current.toggleFilters());
  expect(fetchMock).toHaveBeenCalledTimes(2);

  act(() => result.current.setSelectedDriver('driver-1'));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(fetchMock.mock.calls).toEqual([[driversUrl], [firstPage], [`${firstPage}&userId=driver-1`]]);

  rerender({ userId: 'admin-2' });
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(fetchMock.mock.calls.slice(3)).toEqual([[driversUrl], [`${firstPage}&userId=driver-1`]]);
});
