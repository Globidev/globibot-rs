// Our time up the parkour of the arena, and the best ones. The plugin keeps those (`parkour.rs`)
import { formatTime, type LapTime } from './grand-prix';
import { COURSE, TOP, type Piece } from './parkour';
import type { DiscordMember } from '../../../../lib/stores/auth.svelte';

type Climb = {
  member: DiscordMember;
  ms: number;
  /** Got up there once without going back to a ledge */
  is_clean: boolean;
};
/** The fastest first, by index in `ENDS` */
export type Climbs = Climb[][];
export type Finish = { course: number; ms: number; is_clean: boolean };

/** Where each course ends. They start at the same place. Also the order of the plugin, where a new
 * route takes a new place at the end */
const ENDS: Piece[] = [COURSE[COURSE.length - 1], TOP];
export const CLIMB_NAMES = ['Practice', 'The tower'];

const SHOWN_MS = 5000;

/** Times are by the clock of the page, in milliseconds */
export function createClimb() {
  // Null before the start, and when they left
  let startedAt: number | null = null;
  // The highest ledge since then
  let reached = 0;
  let isClean = true;
  let done = 0;
  let shown: { time: LapTime; until: number } | null = null;

  return {
    /** With every frame. `piece` is what they stand on, `isThere` whether they're still around it.
     * Returns what they just finished */
    update(now: number, piece: Piece | undefined, isThere: boolean): Finish | null {
      if (!isThere) startedAt = null;
      if (piece === COURSE[0]) {
        [startedAt, reached, isClean, done] = [now, piece.top, true, 0];
        shown = null;
      }
      if (startedAt === null || !piece) return null;
      if (piece.isLedge) reached = Math.max(reached, piece.top);
      const course = ENDS.indexOf(piece);
      if (course < done) return null;
      done = course + 1;
      const finish = { course, ms: Math.round(now - startedAt), is_clean: isClean };
      if (done === ENDS.length) startedAt = null;
      return finish;
    },
    /** To the ledge of that height. The time goes on, unless it's from an earlier climb */
    goBack(height: number) {
      isClean = false;
      if (height > reached) startedAt = null;
    },
    /** The time of what they finished stays for a while, next to the best ones before it */
    showFinish({ course, ms }: Finish, climbs: Climbs | null, ownId: string | null, now: number) {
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
        toOwn: null,
        toFastest: null
      };
    }
  };
}

/** What's next to each name on the sign. The star is for who never went back to a ledge: there's none
 * on the practice course */
export const climbLine = ({ member, ms, is_clean }: Climb, course: number) => [
  `${member.username}${is_clean && course > 0 ? ' ⭐' : ''}`,
  formatTime(ms)
];
