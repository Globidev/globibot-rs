import { describe, expect, it } from 'vitest';
import {
  addMessage,
  mergeLog,
  sayPictures,
  whenOf,
  withPictures,
  type ChatMessage
} from './chat-log';

const member = { user_id: '1', username: 'Alice', avatar_url: null };
const message = (id: number | null, text = String(id)) => ({
  id,
  member,
  text,
  at: id ?? 0,
  discordId: null
});
const messagesOf = (...ids: number[]) => ids.map((id) => message(id) as ChatMessage);
const ids = (messages: ChatMessage[]) => messages.map(({ id }) => id);

describe('chat log', () => {
  it('has each message once, whichever way it came', () => {
    let messages = addMessage([], message(5));
    messages = mergeLog(messages, messagesOf(3, 4, 5, 6));
    // Was on its way when the log was sent
    messages = addMessage(messages, message(6));
    messages = addMessage(messages, message(7));
    expect(ids(messages)).toEqual([3, 4, 5, 6, 7]);
  });

  it('forgets what was deleted while we were away, but not what only we know', () => {
    const slapped = addMessage(messagesOf(1, 2), message(null, 'slapped you'));
    const texts = mergeLog(slapped, messagesOf(1, 3)).map(({ text }) => text);
    expect(texts).toEqual(['1', '3', 'slapped you']);
  });

  it('tells apart messages of plugins that number none', () => {
    let messages: ChatMessage[] = [];
    for (let i = 0; i < 250; i++) messages = addMessage(messages, message(null));
    expect(messages.length).toBe(200);
    expect(new Set(ids(messages)).size).toBe(200);
  });

  it('says when, only after a silence or on another day', () => {
    const at = (date: number, hour: number, minute = 0) =>
      new Date(2026, 11, date, hour, minute).getTime();
    const now = at(28, 20);
    expect(whenOf(at(28, 12, 5), at(28, 12), now)).toEqual({ day: null, time: null });
    expect(whenOf(at(28, 12, 30), at(28, 12), now)).toEqual({ day: null, time: '12:30' });
    expect(whenOf(at(28, 0, 1), at(27, 23, 59), now)).toEqual({ day: 'Today', time: '00:01' });
    expect(whenOf(at(27, 9), null, now)).toEqual({ day: 'Sunday 27 December', time: '09:00' });
    expect(whenOf(at(28, 9), null, now)).toEqual({ day: null, time: '09:00' });
  });
});

it('tells pictures from texts', () => {
  expect(withPictures('[picture]', 2)).toEqual({ text: '', pictures: 2 });
  // From before they were counted
  expect(withPictures('[picture]', 0)).toEqual({ text: '', pictures: 1 });
  expect(withPictures('look', undefined)).toEqual({ text: 'look', pictures: 0 });
  expect(sayPictures(withPictures('look', 1))).toBe('look [picture]');
  expect(sayPictures(withPictures('[picture]', 3))).toBe('[3 pictures]');
});
