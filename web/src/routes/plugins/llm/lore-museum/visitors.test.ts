import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Mall, MallMessage, Wallet } from './shop';
import { CAPSULE_MS, connectVisitors, type Pose } from './visitors.svelte';

/** The other end of the connection */
class FakeSocket {
  static OPEN = 1;
  static last: FakeSocket;
  readyState = 1;
  sent: Record<string, unknown>[] = [];
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: () => void;
  constructor() {
    FakeSocket.last = this;
  }
  send = (text: string) => void this.sent.push(JSON.parse(text));
  close() {}
  tell = (message: object) => this.onmessage?.({ data: JSON.stringify(message) });
  asked = (type: string) => this.sent.filter((message) => message.type === type);
}

const member = (user_id: string) => ({ user_id, username: `User ${user_id}`, avatar_url: null });
const visitor = (id: number, user_id: string) => ({
  id,
  member: member(user_id),
  pose: { place: null, x: 0, z: 0 } as Pose
});
const mall: Mall = { prices: {}, capsule_price: 25, max_loan: 500, capsules: {}, wanted: null };
const wallet: Wallet = { chips: 80, owned: ['geta'], savings: 0, owed: 0, is_wanted: false };
const everyone = {
  type: 'everyone',
  your_id: 1,
  visitors: [visitor(1, 'me'), visitor(2, 'other')],
  lounge: []
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('location', { href: 'http://localhost/' });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('asks for our wallet in the house, when it changes, and after a reconnection', () => {
  const visitors = connectVisitors(() => {});
  const first = FakeSocket.last;
  first.tell({ ...everyone, mall });
  expect(first.asked('show_wallet')).toHaveLength(0);
  visitors.showWallet();
  expect(first.asked('show_wallet')).toHaveLength(1);
  first.tell({ type: 'wallet', wallet });
  expect(visitors.wallet).toEqual(wallet);

  first.tell({ type: 'wallet_changed', user_id: 'other' });
  expect(first.asked('show_wallet')).toHaveLength(1);
  first.tell({ type: 'wallet_changed', user_id: 'me' });
  expect(first.asked('show_wallet')).toHaveLength(2);

  first.onclose?.();
  expect(visitors.wallet).toBeNull();
  vi.runOnlyPendingTimers();
  const second = FakeSocket.last;
  expect(second).not.toBe(first);
  second.tell({ ...everyone, mall });
  expect(second.asked('show_wallet')).toHaveLength(1);
  visitors.close();
});

it('sends nothing about the mall to a plugin without one', () => {
  const visitors = connectVisitors(() => {});
  FakeSocket.last.tell(everyone);
  visitors.showWallet();
  visitors.shop({ do: 'enter' });
  expect(visitors.mall).toBeNull();
  expect(FakeSocket.last.sent).toEqual([]);
  visitors.close();
});

it('keeps what is in a capsule a secret until it opens', () => {
  const visitors = connectVisitors(() => {});
  const socket = FakeSocket.last;
  socket.tell({ ...everyone, mall });
  const drawn = (id: number, user_id: string): MallMessage => ({
    type: 'capsule_drawn',
    id,
    user_id,
    capsule: 11,
    is_new: true,
    capsules: { 11: 1 }
  });
  socket.tell(drawn(2, 'other'));
  expect(visitors.isCapsuleComing).toBe(false);
  socket.tell(drawn(1, 'me'));
  expect(visitors.isCapsuleComing).toBe(true);
  expect(visitors.openedCapsule).toBeNull();
  expect(visitors.mall?.capsules).toEqual({});
  vi.advanceTimersByTime(CAPSULE_MS);
  expect(visitors.isCapsuleComing).toBe(false);
  expect(visitors.openedCapsule).toMatchObject({ id: 1, name: 'User me', capsule: 11 });
  expect(visitors.mall?.capsules).toEqual({ me: { 11: 1 }, other: { 11: 1 } });
  visitors.close();
});

it('tells what is said live from what comes with the log', () => {
  const visitors = connectVisitors(() => {});
  const { tell } = FakeSocket.last;
  tell(everyone);
  const line = { member: member('other'), text: 'hi @User me', emojis: {}, message_id: null };
  tell({ type: 'chat_log', lines: [{ ...line, said_at: 5 }] });
  expect(visitors.messages).toHaveLength(1);
  tell({ type: 'said', id: 2, said_at: 5, text: line.text });
  expect(visitors.newMessage).toBeNull();
  tell({ type: 'said', id: 2, said_at: 6, text: 'again' });
  expect(visitors.newMessage?.text).toBe('again');
  visitors.close();
});
