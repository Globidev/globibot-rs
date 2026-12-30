import { expect, it } from 'vitest';
import { splitLinks } from './chat-links';

const urls = (text: string) =>
  splitLinks(text).flatMap((part) => (typeof part === 'string' ? [] : [part.url]));

it('finds links, without the sentence around them', () => {
  expect(splitLinks('look: https://example.com/a?b=1. Nice')).toEqual([
    'look: ',
    { url: 'https://example.com/a?b=1', label: 'example.com/a?b=1' },
    '. Nice'
  ]);
  expect(
    urls('(see https://example.com/a_(b)) or <https://example.org>, http://c.example!')
  ).toEqual(['https://example.com/a_(b)', 'https://example.org/', 'http://c.example/']);
  expect(splitLinks('no link')).toEqual(['no link']);
  expect(splitLinks('')).toEqual([]);
});

it('only links to websites, and says which', () => {
  expect(urls('javascript:alert(1) data:text/html,a ftp://a.b https:// https://…')).toEqual([]);
  // Cut in the middle
  expect(urls('https://example.com/some-lo…')).toEqual([]);
  expect(splitLinks('https://bank.example@evil.example/')).toMatchObject([
    { label: 'evil.example' }
  ]);
  const [long] = splitLinks(`https://example.com/${'a'.repeat(90)}`);
  expect(long).toMatchObject({ label: expect.stringMatching(/^example\.com\/a+…$/) });
});
