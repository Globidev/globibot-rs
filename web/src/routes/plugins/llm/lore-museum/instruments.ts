// The instruments of the music room: which key of the keyboard plays which note, and when the notes
// of others are heard. What they sound like is in `instrument-sounds.ts`

/** By index in the plugin, which knows how many there are */
export const INSTRUMENTS = [
  { name: 'drums', emoji: '🥁', isHeld: false, lowest: 0 },
  { name: 'piano', emoji: '🎹', isHeld: false, lowest: 60 },
  // Chords below the middle C, one string from there
  { name: 'electric guitar', emoji: '🎸', isHeld: true, lowest: 48 },
  { name: 'bass', emoji: '🎸', isHeld: true, lowest: 36 },
  { name: 'saxophone', emoji: '🎷', isHeld: true, lowest: 60 }
];
export const [DRUMS, PIANO, GUITAR, BASS, SAXOPHONE] = INSTRUMENTS.map((_, i) => i);
/** By instrument, the connection of who plays it */
export type Players = (number | null)[];
/** Like in MIDI, when it was in milliseconds, and whether it starts or ends */
export type Note = [pitch: number, at: number, isOn: boolean];

/** From here on the guitar plays one string at a time */
export const SOLO_PITCH = 60;
export const MAX_OCTAVES = 2;

/** `code` is where the key is, whatever is written on it */
export type Key = { code: string; pitch: number; name: string; isBlack: boolean };
const HOME_ROW = 'KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote'.split(' ');
// As in MIDI
const PADS: [number, string][] = [
  [36, 'Kick'],
  [38, 'Snare'],
  [42, 'Hi-hat'],
  [46, 'Open hat'],
  [45, 'Low tom'],
  [47, 'Mid tom'],
  [50, 'High tom'],
  [49, 'Crash'],
  [51, 'Ride']
];
const WHITE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17];
// Between the white ones, on the row above them like on a piano
const BLACK: [string, number][] = [
  ['KeyW', 1],
  ['KeyE', 3],
  ['KeyT', 6],
  ['KeyY', 8],
  ['KeyU', 10],
  ['KeyO', 13],
  ['KeyP', 15]
];
const NAMES = 'C C# D D# E F F# G G# A A# B'.split(' ');
export const LOWER_KEY = 'KeyZ';
export const HIGHER_KEY = 'KeyX';

/** The home row stays in C major: whatever people play together sounds fine */
export function keysOf(instrument: number, octaves: number): Key[] {
  if (instrument === DRUMS) {
    return PADS.map(([pitch, name], i) => ({ code: HOME_ROW[i], pitch, name, isBlack: false }));
  }
  const lowest = INSTRUMENTS[instrument].lowest + 12 * octaves;
  const key = (code: string, step: number, isBlack: boolean) => ({
    code,
    pitch: lowest + step,
    name: NAMES[step % 12],
    isBlack
  });
  return [
    ...WHITE.map((step, i) => key(HOME_ROW[i], step, false)),
    ...BLACK.map(([code, step]) => key(code, step, true))
  ];
}

// Notes come a few at a time: they wait for the slowest to come, for all to keep their rhythm
const DELAY_MS = 150;
// Clocks don't all run as fast
const FORGET_MS = 0.02;
// Of how late a note is, for when a connection gets slower
const LATE_SHARE = 0.2;
// After this the clock isn't the same one anymore
const MAX_LATE_MS = 2000;

/** For the notes of one person. Says when to play each, from when they played it and when it came */
export function createRhythm() {
  // Between their clock and ours, from the note that was the quickest to come
  let offset = Infinity;
  return (sent: number, now: number): number => {
    offset = Math.min(offset + FORGET_MS, now - sent);
    if (now - sent - offset > MAX_LATE_MS) offset = now - sent;
    const late = now - (offset + sent + DELAY_MS);
    if (late > 0) offset += late * LATE_SHARE;
    return Math.max(offset + sent + DELAY_MS, now);
  };
}
