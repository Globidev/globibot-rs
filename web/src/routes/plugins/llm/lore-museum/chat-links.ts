// The links in what people say. Only shown as links, without a preview: whoever clicks sees which website it is
export type Link = { url: string; label: string };

// Custom emojis are characters that no link has, see `chat-emojis.ts`
const LINK = /https?:\/\/[^\s<>"\ue000-\uf8ff]+/gi;
const MAX_LABEL = 44;

/** Without the end of the sentence it's in */
function trimLink(text: string): string {
  let link = text;
  for (;;) {
    const last = link.at(-1)!;
    const opens = { ')': '(', ']': '[' }[last];
    const isUnopened = opens !== undefined && link.split(last).length > link.split(opens).length;
    if (!/[.,;:!?'*_~|]/.test(last) && !isUnopened) return link;
    link = link.slice(0, -1);
  }
}

/** The texts and the links, in order */
export function splitLinks(text: string): (string | Link)[] {
  const parts: (string | Link)[] = [];
  let from = 0;
  for (const { 0: found, index } of text.matchAll(LINK)) {
    const written = trimLink(found);
    // Long messages of Discord are cut: that one would go somewhere else
    if (found.endsWith('…') || !URL.canParse(written)) continue;
    const { href, host, pathname, search, hash } = new URL(written);
    // Not what's before an @, which can look like another website
    const all = `${host}${pathname === '/' ? '' : pathname}${search}${hash}`;
    const label = all.length > MAX_LABEL ? `${all.slice(0, MAX_LABEL - 1)}…` : all;
    if (index > from) parts.push(text.slice(from, index));
    parts.push({ url: href, label });
    from = index + written.length;
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}
