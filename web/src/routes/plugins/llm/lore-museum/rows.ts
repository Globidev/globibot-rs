// How the people who watch the TV sit under it, or beside it in theater mode

export const SPACING = 0.85;
/** What a row needs, in meters: from the pictures on the couch to the raised hands */
export const BOTTOM = 0.66;
export const TOP = 2.3;
/** From one row to the one behind it, as seen on the page */
export const ROW_HEIGHT = 1.12;
const MAX_ROWS = 5;
const MAX_PIXELS_PER_METER = 130;

export const rowWidth = (seats: number) => Math.max(seats, 2) * SPACING + 0.3;

/** The rows where everyone is the biggest, in so many pixels */
export function rowsFor(people: number, width: number, height: number) {
  const options = Array.from({ length: MAX_ROWS }, (_, i) => {
    const rows = i + 1;
    const seats = Math.max(Math.ceil(people / rows), 1);
    const pixelsPerMeter = Math.min(
      width / rowWidth(seats),
      height / (TOP - BOTTOM + i * ROW_HEIGHT),
      MAX_PIXELS_PER_METER
    );
    // Not every number of seats fills them all
    return { rows: Math.max(Math.ceil(people / seats), 1), seats, pixelsPerMeter };
  });
  return options.reduce((best, option) =>
    option.pixelsPerMeter > best.pixelsPerMeter ? option : best
  );
}
