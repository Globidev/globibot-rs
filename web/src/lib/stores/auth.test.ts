import { afterEach, expect, it, vi } from 'vitest';
import { authStore } from './auth.svelte';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('asks again who we are while a page stays open, without logging out when that fails', () => {
  vi.useFakeTimers();
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const fetched = vi.fn(() => Promise.reject(new Error('offline')));
  vi.stubGlobal('document', page);
  vi.stubGlobal('fetch', fetched);
  const stop = authStore.keepSession();
  vi.advanceTimersByTime(3_600_000);
  expect(fetched).not.toHaveBeenCalled();

  const user = { user_id: '1', username: 'Tester', avatar_url: null };
  authStore.user = user;
  vi.advanceTimersByTime(3_600_000);
  expect(fetched).toHaveBeenCalledTimes(12);
  page.dispatchEvent(new Event('visibilitychange'));
  expect(fetched).toHaveBeenCalledTimes(13);
  expect(authStore.user).toEqual(user);

  stop();
  vi.advanceTimersByTime(3_600_000);
  page.dispatchEvent(new Event('visibilitychange'));
  expect(fetched).toHaveBeenCalledTimes(13);
});
