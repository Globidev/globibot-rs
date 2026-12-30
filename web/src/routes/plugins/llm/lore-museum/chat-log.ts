// What people say in the house, and said there before we came in: the plugin keeps it for a week
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';

export type ChatMessage = {
  /** When it was said by the clock of the plugin, unique. See `idOfOurs` for the ones it doesn't keep */
  id: number;
  member: DiscordMember;
  text: string;
  /** By the clock of the page */
  at: number;
  // Null when it's from the museum
  discordId: string | null;
  /** How many it has. Only from Discord */
  pictures?: number;
  /** The name of who it answers. Only from Discord */
  replyTo?: string | null;
};

/** Same as the plugin's */
const MAX_MESSAGES = 200;
/** Without a word for longer, the next message says at what time it was */
const QUIET_MS = 10 * 60_000;

const PICTURE = '[picture]';
/** What to show of a message, and the pictures it has: the plugin only sends `[picture]` when there's no
 * text. Older versions of it don't say how many */
export const withPictures = (text: string, pictures: number | undefined) =>
  text === PICTURE ? { text: '', pictures: pictures || 1 } : { text, pictures: pictures ?? 0 };
/** In a few words, for above their head */
export const sayPictures = ({ text, pictures }: { text: string; pictures: number }) =>
  pictures > 0 ? `${text} ${pictures > 1 ? `[${pictures} pictures]` : PICTURE}`.trim() : text;

/** For what the plugin doesn't keep: slaps, and everything with older plugins. Never one of its own,
 * which are whole */
const idOfOurs = (messages: ChatMessage[]) =>
  Math.floor(Math.max(Date.now(), (messages.at(-1)?.id ?? 0) + 1)) + 0.5;

/** `id` is null when the plugin doesn't keep it. What we have already can come again after its log */
export function addMessage(
  messages: ChatMessage[],
  { id, ...message }: Omit<ChatMessage, 'id'> & { id: number | null }
): ChatMessage[] {
  if (id !== null && messages.some((known) => known.id === id)) return messages;
  return [...messages, { id: id ?? idOfOurs(messages), ...message }].slice(-MAX_MESSAGES);
}

/** What the plugin kept, with what only we know. What it doesn't have anymore was deleted, or is old */
export function mergeLog(messages: ChatMessage[], log: ChatMessage[]): ChatMessage[] {
  const known = new Map(messages.map((message) => [message.id, message]));
  return [
    ...messages.filter(({ id }) => !Number.isInteger(id)),
    ...log.map((message) => known.get(message.id) ?? message)
  ]
    .toSorted((a, b) => a.id - b.id)
    .slice(-MAX_MESSAGES);
}

const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const isSameDay = (a: number, b: number) =>
  new Date(a).toDateString() === new Date(b).toDateString();
/** HH:mm */
export const shortTime = (at: number) => time.format(at);
export const fullTime = (at: number) => `${day.format(at)}, ${time.format(at)}`;

/** What to say of when a message was: its day above it, only when the one before it is of another
 * one, and its time next to it, only after some silence. `before` is null for the first one */
export function whenOf(at: number, before: number | null, now = Date.now()) {
  const isNewDay = !isSameDay(at, before ?? now);
  const isAfterSilence = before === null || at - before >= QUIET_MS;
  return {
    day: isNewDay ? (isSameDay(at, now) ? 'Today' : day.format(at)) : null,
    time: isNewDay || isAfterSilence ? time.format(at) : null
  };
}
