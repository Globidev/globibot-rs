import { expect, test } from 'vitest';
import { actionOf, giveKeys, SPARE_KEYS } from './hotkeys';

const keysOf = (...own: (string | null | undefined)[]) =>
  giveKeys(own.map((own) => ({ own }))).map(({ key }) => key);

test('gives every action a key that no other has', () => {
  expect(keysOf(undefined, 'X', undefined, 'R')).toEqual(['H', 'X', 'J', 'R']);
  // The second one that wants the same key gets another
  expect(keysOf('R', 'R')).toEqual(['R', 'H']);
  // That one has to be clicked
  expect(keysOf(null, undefined)).toEqual([null, 'H']);
});

test('keeps their own key when E does it too', () => {
  const actions = giveKeys([{ name: 'Get up', own: 'X', isMain: true }, { name: 'Decorate' }]);
  expect(actions.map(({ key }) => key)).toEqual(['E', 'H']);
  expect(actionOf(actions, 'KeyX')?.name).toBe('Get up');
  expect(actionOf(actions, 'KeyH')?.name).toBe('Decorate');
  expect(actionOf(actions, 'KeyE')).toBeUndefined();
  expect(actionOf(giveKeys([{ own: null }]), 'KeyH')).toBeUndefined();
});

test('leaves the keys of the house alone', () => {
  // Walk, crouch, use, chat, map, touch, food, phone, butler and chair. F and N are the
  // microphone's, V the vehicle's
  for (const key of 'WASDCVETMFNGRPBX') expect(SPARE_KEYS).not.toContain(key);
});
