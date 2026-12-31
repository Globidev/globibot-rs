// The small game of the laundry room: red socks got in with the sheets, and have to be caught in the
// turning drum before everything is pink. Played in `LaundryPanel.svelte`. Its middle is 0, its edge
// is 1 away from it
export type Sock = {
  color: string;
  isRed: boolean;
  angle: number;
  far: number;
  /** Each turns at its own, in radians per second */
  speed: number;
  isOut: boolean;
};
export type Drum = {
  socks: Sock[];
  /** How far it turned, in seconds at its first speed */
  turned: number;
  /** From white to 1. Never goes back */
  pink: number;
};
export const RED_SOCKS = 3;
const OTHERS = ['#f8fafc', '#60a5fa', '#facc15', '#f8fafc', '#4ade80', '#334155'];
const RED = '#dc2626';
/** Of one red sock, each second: about 25 seconds for all three */
const DYE = 0.0135;
const SHOCK = 0.1;
/** Where the keyboard catches */
export const HATCH = { x: 0, y: 0.6, reach: 0.26 };
const REACH = 0.2;

export function createDrum(random = Math.random): Drum {
  const colors = [...Array.from({ length: RED_SOCKS }, () => RED), ...OTHERS];
  const socks = colors.map(
    (color, i): Sock => ({
      color,
      isRed: color === RED,
      angle: i * 2.4 + random(),
      far: 0.36 + 0.42 * random(),
      speed: 1.1 + 0.8 * random(),
      isOut: false
    })
  );
  return { socks, turned: 0, pink: 0 };
}

export const redLeft = ({ socks }: Drum) => socks.filter((it) => it.isRed && !it.isOut).length;
/** Too much to call them white */
export const isPink = ({ pink }: Drum) => pink > 0.5;

/** Faster with each one that's caught */
export function turn(drum: Drum, seconds: number) {
  const left = redLeft(drum);
  drum.turned += seconds * (1 + 0.3 * (RED_SOCKS - left));
  drum.pink = Math.min(drum.pink + seconds * left * DYE, 1);
}

export function placeOf({ angle, far, speed }: Sock, { turned }: Drum) {
  const at = angle + turned * speed;
  // They fall a bit on the way down
  const wide = far + 0.07 * Math.sin(turned * 2.3 + angle * 3);
  return { x: wide * Math.cos(at), y: wide * Math.sin(at) };
}

/** Takes out the closest one, when it's a red one. The others give the hand a fright */
export function catchAt(
  drum: Drum,
  point: { x: number; y: number },
  reach = REACH
): 'caught' | 'wrong' | 'missed' {
  const away = (sock: Sock) => {
    const { x, y } = placeOf(sock, drum);
    return Math.hypot(x - point.x, y - point.y);
  };
  const near = drum.socks.filter((sock) => !sock.isOut && away(sock) < reach);
  // A red one first: they're over each other all the time
  const sock = near.toSorted((a, b) => +b.isRed - +a.isRed || away(a) - away(b))[0];
  if (!sock) return 'missed';
  if (!sock.isRed) {
    drum.pink = Math.min(drum.pink + SHOCK, 1);
    return 'wrong';
  }
  sock.isOut = true;
  return 'caught';
}
