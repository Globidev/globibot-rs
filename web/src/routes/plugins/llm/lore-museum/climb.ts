// Our time up the parkour of the arena, and the best ones. The plugin keeps those (`parkour.rs`)
import { formatTime, type LapTime } from './grand-prix';
import { COURSE, type Piece } from './parkour';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';

type Climb = {
  member: DiscordMember;
  ms: number;
  /** How many times they went back to a ledge. Not known for the first ones */
  resets?: number | null;
};
/** The fastest first, by index in `CLIMB_NAMES` */
export type Climbs = Climb[][];
/** `is_clean` is for the first plugin with it, which doesn't count the resets */
export type Finish = { course: number; ms: number; is_clean: boolean; resets: number };

/** They start at the same place. The first ends on its last piece, the other with what's at the top
 * (`GOAL`). Also the order of the plugin, where a new route takes a new place at the end */
export const CLIMB_NAMES = ['Practice', 'The tower', 'No resets'];
const TOWER = 1;

const SHOWN_MS = 5000;

/** Times are by the clock of the page, in milliseconds */
export function createClimb() {
  // Null before the start, and when they left
  let startedAt: number | null = null;
  let resets = 0;
  let done = 0;
  let shown: { time: LapTime; until: number } | null = null;

  return {
    /** With every frame. `piece` is what they stand on, `isThere` whether they're still around it,
     * `hasGoal` whether they touch what's at the top. Returns what they just finished */
    update(
      now: number,
      piece: Piece | undefined,
      isThere: boolean,
      hasGoal: boolean
    ): Finish | null {
      if (!isThere) startedAt = null;
      if (piece === COURSE[0]) {
        [startedAt, resets, done] = [now, 0, 0];
        shown = null;
      }
      if (startedAt === null) return null;
      const course = hasGoal ? TOWER : piece === COURSE[COURSE.length - 1] ? 0 : -1;
      if (course < done) return null;
      done = course + 1;
      const ms = Math.round(now - startedAt);
      const finish = { course, ms, is_clean: resets === 0, resets };
      if (hasGoal) startedAt = null;
      return finish;
    },
    /** To their last ledge. The time goes on */
    goBack() {
      resets++;
    },
    /** Whether going back ends a climb without resets */
    isClean: () => startedAt !== null && resets === 0,
    /** The time of what they finished stays for a while, next to the best ones before it */
    showFinish(
      { course, ms, resets }: Finish,
      climbs: Climbs | null,
      ownId: string | null,
      now: number
    ) {
      const best = climbs?.[course] ?? [];
      const own = best.find(({ member }) => member.user_id === ownId);
      const [fastest] = best;
      const isOurs = own !== undefined && own === fastest;
      shown = {
        until: now + SHOWN_MS,
        time: {
          ms,
          isDone: true,
          isPractice: false,
          note: course === TOWER ? noteOf(resets) : undefined,
          toOwn: own && !isOurs ? ms - own.ms : null,
          toFastest: fastest
            ? { diff: ms - fastest.ms, username: fastest.member.username, isOurs }
            : null
        }
      };
    },
    /** Null when there's nothing to show, like before the first jump */
    read(now: number): LapTime | null {
      if (shown && now < shown.until) return shown.time;
      if (startedAt === null || now - startedAt < 100) return null;
      return {
        ms: now - startedAt,
        isDone: false,
        isPractice: false,
        note: noteOf(resets),
        toOwn: null,
        toFastest: null
      };
    }
  };
}

const noteOf = (resets: number) =>
  resets === 0 ? '💀 No resets' : `↩ ${resets} reset${resets === 1 ? '' : 's'}`;

/** On the sign. There's nothing to go back to on the practice course */
export const climbLine = ({ member, ms, resets }: Climb, course: number) => ({
  name: member.username,
  time: formatTime(ms),
  resets: course === TOWER && resets != null ? `↩${resets}` : ''
});
