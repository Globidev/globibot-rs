// The games of the arcade. Each only knows where the pointer is and when it's pressed: keys move
// the same pointer, see `arcade.ts`

/** Of the screen, in its own pixels */
export const WIDTH = 640;
export const HEIGHT = 480;

/** `isPressed` is only true once per press */
export type Input = { x: number; y: number; isPressed: boolean };
export type Sound = 'hit' | 'good' | 'miss';

export type Game = {
  readonly score: number;
  readonly isOver: boolean;
  update: (seconds: number, input: Input) => void;
  draw: (context: CanvasRenderingContext2D) => void;
  /** Where a perfect player would point now, null to wait. For tests */
  hint: () => { x: number; y: number } | null;
};

type Create = (play: (sound: Sound) => void) => Game;

const FONT = 'ui-monospace, Menlo, Consolas, monospace';
const limit = (value: number, from: number, to: number) => Math.min(Math.max(value, from), to);
const between = (from: number, to: number) => from + Math.random() * (to - from);
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

export function write(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color = '#ffffff',
  align: CanvasTextAlign = 'center'
) {
  context.font = `700 ${size}px ${FONT}`;
  context.textAlign = align;
  context.textBaseline = 'middle';
  context.fillStyle = color;
  context.fillText(text, x, y, WIDTH - 20);
}

const drawLives = (context: CanvasRenderingContext2D, lives: number) =>
  write(context, '❤️'.repeat(Math.max(lives, 0)), WIDTH - 14, 26, 20, '#ffffff', 'right');

/** Now I have a shotgun. Quack quack quack */
const duckHard: Create = (play) => {
  const MAGAZINE = 6;
  const RELOAD_SECONDS = 0.8;
  const REACH = 36;
  let time = 0;
  let score = 0;
  let lives = 5;
  let shots = MAGAZINE;
  let reloading = 0;
  let spawnIn = 0.6;
  let spawned = 0;
  let sight = { x: WIDTH / 2, y: HEIGHT / 2 };
  let flash = 0;
  let ducks: { x: number; y: number; vx: number; phase: number; shotsLeft: number; age: number }[] =
    [];
  let feathers: { x: number; y: number; age: number; text: string }[] = [];

  return {
    get score() {
      return score;
    },
    get isOver() {
      return lives <= 0;
    },
    update(seconds, { x, y, isPressed }) {
      time += seconds;
      flash -= seconds;
      sight = { x, y };
      spawnIn -= seconds;
      if (spawnIn <= 0) {
        spawnIn = Math.max(0.55, 1.5 - time * 0.012);
        spawned++;
        const side = Math.random() < 0.5 ? -1 : 1;
        const speed = Math.min(95 + time * 1.7, 320) * between(0.8, 1.25);
        ducks.push({
          x: side === 1 ? -40 : WIDTH + 40,
          y: between(70, 330),
          vx: side * speed,
          phase: between(0, 6),
          // These don't go down that easily
          shotsLeft: spawned % 5 === 0 ? 3 : 1,
          age: 0
        });
      }
      for (const duck of ducks) {
        duck.age += seconds;
        duck.x += duck.vx * seconds;
        duck.y += Math.cos(duck.age * 3 + duck.phase) * 60 * seconds;
      }
      for (const feather of feathers) feather.age += seconds;
      feathers = feathers.filter(({ age }) => age < 0.6);
      const flying = ducks.filter(({ x, vx }) => (vx > 0 ? x < WIDTH + 45 : x > -45));
      if (flying.length < ducks.length) play('miss');
      lives -= ducks.length - flying.length;
      ducks = flying;

      if (reloading > 0) {
        reloading -= seconds;
        if (reloading <= 0) shots = MAGAZINE;
      } else if (isPressed) {
        shots--;
        flash = 0.06;
        if (shots === 0) reloading = RELOAD_SECONDS;
        const hit = ducks.find((duck) => Math.hypot(duck.x - x, duck.y - y) < REACH);
        if (!hit) return play('hit');
        hit.shotsLeft--;
        if (hit.shotsLeft > 0) {
          feathers.push({ x: hit.x, y: hit.y, age: 0, text: 'YIPPEE KI-QUACK' });
          return play('hit');
        }
        // The faster, the better
        const points = Math.round(Math.abs(hit.vx) / 10);
        score += points;
        feathers.push({ x: hit.x, y: hit.y, age: 0, text: `+${points}` });
        ducks = ducks.filter((duck) => duck !== hit);
        play('good');
      }
    },
    draw(context) {
      const sky = context.createLinearGradient(0, 0, 0, HEIGHT);
      sky.addColorStop(0, '#1e1b4b');
      sky.addColorStop(1, '#f97316');
      context.fillStyle = sky;
      context.fillRect(0, 0, WIDTH, HEIGHT);
      // The tower
      context.fillStyle = '#111827';
      context.fillRect(270, 150, 100, 260);
      context.fillStyle = '#fde68a';
      for (let i = 0; i < 40; i++) {
        if (i % 3 !== 1) context.fillRect(282 + (i % 4) * 21, 164 + Math.floor(i / 4) * 22, 12, 9);
      }
      for (const { x, y, vx, shotsLeft } of ducks) {
        context.save();
        context.translate(x, y);
        // They look to the left
        if (vx > 0) context.scale(-1, 1);
        write(context, '🦆', 0, 0, 54);
        if (shotsLeft > 1) write(context, '🕶️', -15, -12, 20);
        context.restore();
      }
      context.fillStyle = '#14532d';
      context.fillRect(0, 405, WIDTH, 75);
      for (const { x, y, age, text } of feathers)
        write(context, text, x, y - age * 60, 24, '#fde047');
      context.strokeStyle = flash > 0 ? '#fde047' : '#ffffff';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(sight.x, sight.y, 20, 0, 2 * Math.PI);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ]) {
        context.moveTo(sight.x + dx * 10, sight.y + dy * 10);
        context.lineTo(sight.x + dx * 30, sight.y + dy * 30);
      }
      context.stroke();
      write(context, `${score}`, 14, 26, 28, '#ffffff', 'left');
      drawLives(context, lives);
      const magazine = reloading > 0 ? 'RELOADING' : '▮'.repeat(shots);
      write(context, magazine, 14, 455, 24, '#fde047', 'left');
    },
    hint: () => (reloading > 0 ? null : (ducks.find(({ x }) => x > 0 && x < WIDTH) ?? null))
  };
};

/** Because sorting the real ones took too long */
const brickSorter: Create = (play) => {
  const COLORS = ['#dc2626', '#2563eb', '#facc15', '#16a34a'];
  const COLUMN = WIDTH / COLORS.length;
  const BINS_TOP = 390;
  const BUTTON = { left: 418, top: 48, width: 212, height: 34 };
  const REMARKS = [
    'Money does not sort bricks.',
    'Your accountant is worried.',
    'Still infinite.',
    'You could have bought them sorted.'
  ];
  let score = 0;
  let lives = 3;
  let bins = [0, 1, 2, 3];
  let isRich = false;
  let remark = { text: '', secondsLeft: 0 };
  let brick = { color: 0, studs: 4, column: 1, y: 60, isDropped: false };

  function nextBrick() {
    const { column } = brick;
    brick = { color: pick([0, 1, 2, 3]), studs: pick([2, 3, 4]), column, y: 100, isDropped: false };
  }
  nextBrick();

  return {
    get score() {
      return score;
    },
    get isOver() {
      return lives <= 0;
    },
    update(seconds, { x, y, isPressed }) {
      remark.secondsLeft -= seconds;
      const isOnButton =
        x > BUTTON.left &&
        x < BUTTON.left + BUTTON.width &&
        y > BUTTON.top &&
        y < BUTTON.top + BUTTON.height;
      if (isPressed && isOnButton) {
        remark = { text: isRich ? pick(REMARKS) : 'INFINITE MONEY!', secondsLeft: 2 };
        isRich = true;
        play('good');
      } else if (!brick.isDropped) {
        brick.column = limit(Math.floor(x / COLUMN), 0, COLORS.length - 1);
        brick.isDropped = isPressed;
      }
      brick.y += (brick.isDropped ? 1500 : Math.min(70 + score * 4, 420)) * seconds;
      if (brick.y < BINS_TOP) return;
      if (bins[brick.column] === brick.color) {
        score++;
        play('good');
        // Someone moves the bins around
        if (score % 8 === 0) {
          const [a, b] = [pick([0, 1]), pick([2, 3])];
          bins = bins.map((color, i) => (i === a ? bins[b] : i === b ? bins[a] : color));
          remark = { text: 'THE BINS MOVED', secondsLeft: 1.2 };
        }
      } else {
        lives--;
        play('miss');
      }
      nextBrick();
    },
    draw(context) {
      context.fillStyle = '#1f2937';
      context.fillRect(0, 0, WIDTH, HEIGHT);
      context.fillStyle = '#ffffff10';
      context.fillRect(brick.column * COLUMN, 90, COLUMN, BINS_TOP - 90);
      bins.forEach((color, i) => {
        context.fillStyle = COLORS[color];
        context.fillRect(i * COLUMN + 8, BINS_TOP + 14, COLUMN - 16, 68);
        context.fillStyle = '#00000055';
        context.fillRect(i * COLUMN + 18, BINS_TOP + 14, COLUMN - 36, 14);
      });
      const width = brick.studs * 26;
      const left = (brick.column + 0.5) * COLUMN - width / 2;
      context.fillStyle = COLORS[brick.color];
      context.fillRect(left, brick.y - 18, width, 36);
      for (let i = 0; i < brick.studs; i++)
        context.fillRect(left + 5 + i * 26, brick.y - 27, 16, 9);
      context.fillStyle = '#ffffff44';
      context.fillRect(left, brick.y - 18, width, 6);
      write(context, `${score}`, 14, 26, 28, '#ffffff', 'left');
      drawLives(context, lives);
      write(
        context,
        `💰 ${isRich ? '∞' : (score * 0.02).toFixed(2)} $`,
        14,
        65,
        22,
        '#4ade80',
        'left'
      );
      context.fillStyle = '#f59e0b';
      context.fillRect(BUTTON.left, BUTTON.top, BUTTON.width, BUTTON.height);
      const middle = BUTTON.top + BUTTON.height / 2;
      write(context, 'INFINITE MONEY', BUTTON.left + BUTTON.width / 2, middle, 20, '#451a03');
      if (remark.secondsLeft > 0) write(context, remark.text, WIDTH / 2, 130, 26, '#fde047');
    },
    hint: () => ({ x: (bins.indexOf(brick.color) + 0.5) * COLUMN, y: 300 })
  };
};

/** She has been here since six in the morning */
const pickleball: Create = (play) => {
  const REACH = 52;
  const OUR_Y = 430;
  const HER_Y = 62;
  const ACROSS = { left: 90, right: 550 };
  const WON = ['Lucky.', 'That was out.', 'My hip slipped.', 'I was not ready.'];
  const LOST = [
    'That is MY warm-up spot.',
    'Is it your first day, dear?',
    'I am sixty, by the way.',
    'Go stretch, sweetheart.',
    'I play better players at 7 am.'
  ];
  let score = 0;
  let lives = 3;
  let won = 0;
  let rally = 0;
  let our = WIDTH / 2;
  let her = WIDTH / 2;
  let ball = { x: WIDTH / 2, y: 240, vx: 0, vy: 0 };
  let serveIn = 1.2;
  let server = 1;
  let said = 'You are in my spot.';

  function point(isOurs: boolean) {
    if (isOurs) {
      won++;
      score += 5;
      said = pick(WON);
      play('good');
    } else {
      lives--;
      said = pick(LOST);
      play('miss');
    }
    rally = 0;
    ball = { x: WIDTH / 2, y: 240, vx: 0, vy: 0 };
    serveIn = 1.4;
    // To whoever lost it
    server = isOurs ? -1 : 1;
  }

  /** Off a paddle at `x`, towards `direction`. The further from its middle, the more to the side */
  function hit(x: number, direction: number) {
    rally++;
    const speed = Math.min(270 + won * 18 + rally * 14, 640);
    ball.vy = direction * speed;
    ball.vx = limit((ball.x - x) / REACH, -1, 1) * speed * 0.75;
    play('hit');
  }

  return {
    get score() {
      return score;
    },
    get isOver() {
      return lives <= 0;
    },
    update(seconds, { x }) {
      our = limit(x, ACROSS.left, ACROSS.right);
      if (serveIn > 0) {
        serveIn -= seconds;
        if (serveIn <= 0) ball = { ...ball, vx: between(-90, 90), vy: server * 240 };
        return;
      }
      ball.x += ball.vx * seconds;
      ball.y += ball.vy * seconds;
      if (ball.x < ACROSS.left || ball.x > ACROSS.right) {
        ball.x = limit(ball.x, ACROSS.left, ACROSS.right);
        ball.vx *= -1;
      }
      // She gets faster with every point she loses
      const herSpeed = (130 + won * 16) * seconds;
      const wanted = ball.vy < 0 ? ball.x : WIDTH / 2;
      her += limit(wanted - her, -herSpeed, herSpeed);
      if (ball.vy > 0 && ball.y >= OUR_Y - 8 && ball.y < OUR_Y + 24) {
        if (Math.abs(ball.x - our) < REACH + 8) {
          hit(our, -1);
          score++;
        }
      } else if (ball.vy < 0 && ball.y <= HER_Y + 8 && ball.y > HER_Y - 24) {
        // Sent straight back to her, or not
        if (Math.abs(ball.x - her) < REACH) {
          ball.x += between(-REACH, REACH) * 0.5;
          hit(her, 1);
        }
      }
      if (ball.y > HEIGHT + 10) point(false);
      else if (ball.y < -10) point(true);
    },
    draw(context) {
      context.fillStyle = '#166534';
      context.fillRect(0, 0, WIDTH, HEIGHT);
      const { left, right } = ACROSS;
      context.fillStyle = '#1d4ed8';
      context.fillRect(left - 20, 36, right - left + 40, 414);
      context.fillStyle = '#3b82f6';
      context.fillRect(left - 20, 180, right - left + 40, 120);
      context.strokeStyle = '#ffffff';
      context.lineWidth = 3;
      context.strokeRect(left - 20, 36, right - left + 40, 414);
      context.strokeRect(left - 20, 180, right - left + 40, 120);
      context.fillStyle = '#e5e7eb';
      context.fillRect(left - 34, 236, right - left + 68, 8);
      write(context, '👵', her, HER_Y - 26, 36);
      for (const [x, y, color] of [
        [her, HER_Y, '#f472b6'],
        [our, OUR_Y, '#facc15']
      ] as const) {
        context.fillStyle = color;
        context.beginPath();
        context.roundRect(x - REACH, y - 7, REACH * 2, 14, 7);
        context.fill();
      }
      context.fillStyle = '#d9f99d';
      context.beginPath();
      context.arc(ball.x, ball.y, 9, 0, 2 * Math.PI);
      context.fill();
      write(context, `${score}`, 12, 26, 28, '#ffffff', 'left');
      drawLives(context, lives);
      if (serveIn > 0) write(context, `“${said}”`, WIDTH / 2, 120, 24, '#ffffff');
    },
    hint: () => ({ x: ball.x, y: OUR_Y })
  };
};

/** Scores are kept by index: only add new ones at the end. One by cabinet, the rest is out of order */
export const GAMES: { name: string; hint: string; color: string; create: Create }[] = [
  {
    name: 'DUCK HARD',
    hint: 'Shoot the ducks. The ones with sunglasses take three shots',
    color: '#f97316',
    create: duckHard
  },
  {
    name: 'BRICK SORTER 3000',
    hint: 'Move the brick over its bin, click to drop it',
    color: '#facc15',
    create: brickSorter
  },
  {
    name: 'PICKLEBALL',
    hint: 'Move to send the ball back. She is sixty and merciless',
    color: '#4ade80',
    create: pickleball
  }
];
