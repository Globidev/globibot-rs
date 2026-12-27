// Walks that only depend on the time: everyone sees the same, without the server moving anyone

/** Where someone goes, over and over. They stay a while where there are `seconds` */
export type RoutePoint = {
  x: number;
  z: number;
  seconds?: number;
  // From the point before, at once: they rode the elevator
  isJump?: boolean;
};

export function createRound(route: RoutePoint[], speed: number) {
  const legs = route.map((from, i) => {
    const to = route[(i + 1) % route.length];
    const walk = to.isJump ? 0 : Math.hypot(to.x - from.x, to.z - from.z) / speed;
    return { from, to, stay: from.seconds ?? 0, walk };
  });
  const roundSeconds = legs.reduce((sum, { stay, walk }) => sum + stay + walk, 0);

  /**
   * `stop` is where they stay, by index in the route, null while they walk towards `yaw`. `round` is
   * how many they did
   */
  function at(seconds: number) {
    const round = Math.floor(seconds / roundSeconds);
    let left = seconds - round * roundSeconds;
    for (const [i, { from, to, stay, walk }] of legs.entries()) {
      if (left < stay) return { x: from.x, z: from.z, yaw: null, round, stop: i };
      left -= stay;
      if (left < walk) {
        const [dx, dz] = [to.x - from.x, to.z - from.z];
        const share = left / walk;
        return {
          x: from.x + dx * share,
          z: from.z + dz * share,
          // Characters look towards -z
          yaw: Math.atan2(-dx, -dz),
          round,
          stop: null
        };
      }
      left -= walk;
    }
    // Rounding errors
    return { x: route[0].x, z: route[0].z, yaw: null, round, stop: 0 };
  }
  return { roundSeconds, at };
}
