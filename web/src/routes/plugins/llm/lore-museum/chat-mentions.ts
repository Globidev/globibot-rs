// `@name` in what people say. It stays plain text, also from Discord: each page finds the names it
// knows by itself. They're the ones shown on the server, which can have spaces and anything else
import { splitLinks } from './chat-links';

const withoutLinks = (text: string) =>
  splitLinks(text)
    .map((part) => (typeof part === 'string' ? part : ' '))
    .join('');
const isInWord = (character: string | undefined) => /[\p{L}\p{N}_]/u.test(character ?? '');
const isSame = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The texts and the mentions, in order. The longest name wins */
export function splitMentions(text: string, names: string[]): (string | { name: string })[] {
  const parts: (string | { name: string })[] = [];
  let from = 0;
  for (let at = text.indexOf('@'); at !== -1; at = text.indexOf('@', at + 1)) {
    // Part of the name before it, or of an email
    if (at < from || isInWord(text[at - 1])) continue;
    const start = at + 1;
    let found = '';
    for (const name of names) {
      const end = start + name.length;
      if (name.length <= found.length || isInWord(text[end])) continue;
      if (isSame(text.slice(start, end), name)) found = name;
    }
    if (!found) continue;
    if (at > from) parts.push(text.slice(from, at));
    parts.push({ name: found });
    from = start + found.length;
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}

export const isOneOf = (name: string, names: string[]) => names.some((some) => isSame(some, name));

/** Whether it mentions one of `wanted`, among all the `names` we know */
export const hasMention = (text: string, wanted: string[], names: string[]) =>
  // Some links have an @ too
  splitMentions(withoutLinks(text), names).some(
    (part) => typeof part !== 'string' && isOneOf(part.name, wanted)
  );

/** The ones who answer in the house: Sir Globington, the bossman and Sal of the pizzeria */
export type Host = 'butler' | 'bossman' | 'sal';
export const HOST_NAMES: Record<Host, string> = {
  butler: 'The butler',
  bossman: 'The bossman',
  sal: 'Sal'
};

/** Who a line is for, one of them at most: whoever is called by their name, with or without an @ and
 * from anywhere, then who of the ones `near` (the closest first) answered last, then the closest.
 * `botName` is how the bossman is called on Discord these days */
export function hostFor(
  text: string,
  near: Host[],
  last: Host | null,
  botName: string | null
): Host | null {
  const names: [string, Host][] = [
    ['globington', 'butler'],
    ['bossman', 'bossman'],
    ['boss man', 'bossman'],
    ['globibot', 'bossman'],
    ['sal', 'sal'],
    [botName?.toLowerCase() ?? '', 'bossman']
  ];
  const lower = text.toLowerCase();
  const called = names
    .filter(([name]) => name !== '')
    .flatMap(([name, host]) => {
      for (let at = lower.indexOf(name); at !== -1; at = lower.indexOf(name, at + 1)) {
        if (!isInWord(lower[at - 1]) && !isInWord(lower[at + name.length])) return [{ at, host }];
      }
      return [];
    })
    .toSorted((a, b) => a.at - b.at);
  return called[0]?.host ?? near.find((host) => host === last) ?? near[0] ?? null;
}

/** Whether `text` ends with a whole name: there's nothing left to complete, even if longer names start
 * the same way */
export const endsWithMention = (text: string, names: string[]) =>
  typeof (splitMentions(text.trimEnd(), names).at(-1) ?? '') !== 'string';

const MAX_SUGGESTIONS = 8;
/** For the `@na` being written at the end of `text`: the names that start with it come first */
export function suggestMentions(text: string, names: string[]): string[] {
  const at = text.lastIndexOf('@');
  if (at === -1 || isInWord(text[at - 1])) return [];
  const written = text.slice(at + 1).toLowerCase();
  if (written.startsWith(' ')) return [];
  return names
    .map((name) => ({ name, at: name.toLowerCase().indexOf(written) }))
    .filter(({ at }) => at !== -1)
    .toSorted((a, b) => Number(a.at > 0) - Number(b.at > 0))
    .slice(0, MAX_SUGGESTIONS)
    .map(({ name }) => name);
}
export const completeMention = (text: string, name: string) =>
  `${text.slice(0, text.lastIndexOf('@'))}@${name} `;
