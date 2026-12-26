// When enough people react the same way at once, the whole audience of the TV joins in

/** They count together for this long */
const TOGETHER_MS = 4000;
/** Before the same emoji does it again */
const REST_MS = 6000;

/** How many of the `watching` have to react the same way: never one alone */
export const neededFor = (watching: number) => Math.min(Math.max(Math.ceil(watching / 3), 2), 5);

export function createCrowd() {
  // By emoji, when each user last sent it
  const reactions = new Map<string, Map<string, number>>();
  const doneAt = new Map<string, number>();

  return {
    /** Whether that's the one that sets the crowd off */
    react(emoji: string, userId: string, watching: number, now: number): boolean {
      const users = reactions.get(emoji) ?? new Map<string, number>();
      reactions.set(emoji, users);
      users.set(userId, now);
      for (const [id, at] of users) if (now - at > TOGETHER_MS) users.delete(id);
      const isResting = now - (doneAt.get(emoji) ?? -Infinity) < REST_MS;
      if (isResting || users.size < neededFor(watching)) return false;
      users.clear();
      doneAt.set(emoji, now);
      return true;
    }
  };
}
