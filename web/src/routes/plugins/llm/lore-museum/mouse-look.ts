// Looking around without dragging: the browser hides the mouse, and only tells how much it moves.
// It alone decides: it can refuse, and Escape always gives the mouse back

/** `ready`: the mouse is free, and a click on the house locks it again */
export type LookMode = 'off' | 'ready' | 'on';

// In radians per pixel, at the normal speed
const SPEED = 0.002;
// More than that at once is a glitch of the browser, not a hand
const MAX_PIXELS = 300;
/** In radians, up and down */
export const MAX_PITCH = 1.2;

/** The new angles after the mouse moved by `dx`, `dy`. `speed` is the one of the settings */
export function turnView(
  { yaw, pitch }: { yaw: number; pitch: number },
  dx: number,
  dy: number,
  speed: number
): { yaw: number; pitch: number } {
  if (Math.hypot(dx, dy) > MAX_PIXELS) return { yaw, pitch };
  return {
    yaw: yaw - dx * SPEED * speed,
    pitch: Math.min(Math.max(pitch - dy * SPEED * speed, -MAX_PITCH), MAX_PITCH)
  };
}

/** `onchange` also says when the mouse was taken back from us, with Escape or another window */
export function createMouseLook(
  canvas: HTMLCanvasElement,
  onchange: (isLocked: boolean, isLost: boolean) => void
) {
  let mode: LookMode = 'off';
  // We gave the mouse back, and the browser is about to
  let isLeaving = false;
  const isLocked = () => document.pointerLockElement === canvas;

  function request() {
    if (mode === 'off' || isLocked()) return;
    // Refused without a recent click, or right after Escape: the next click tries again.
    // Older browsers don't return a promise
    const asked = canvas.requestPointerLock?.() as Promise<void> | undefined;
    asked?.catch(() => {});
  }
  function leave() {
    if (!isLocked()) return;
    isLeaving = true;
    document.exitPointerLock();
  }

  function onLockChange() {
    if (isLocked()) {
      // Something opened meanwhile
      if (mode === 'off') leave();
      else onchange(true, false);
      return;
    }
    const isLost = !isLeaving && mode === 'on';
    isLeaving = false;
    onchange(false, isLost);
    // It closed again meanwhile
    if (!isLost && mode === 'on') request();
  }
  document.addEventListener('pointerlockchange', onLockChange);

  return {
    isLocked,
    request,
    setMode(newMode: LookMode) {
      mode = newMode;
      if (mode === 'on') request();
      else leave();
    },
    dispose() {
      document.removeEventListener('pointerlockchange', onLockChange);
      leave();
    }
  };
}
