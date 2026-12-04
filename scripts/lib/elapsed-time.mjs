// Elapsed time as scripts/measure-price-to-live.mjs reports it: seconds to 0.1 s, and minutes derived
// from those reported seconds (one measurement, so "3 s (0.1 phút)" never reads "3 s (0 phút)").
export function elapsedFields(seconds) {
  const elapsedSeconds = Math.round(seconds * 10) / 10;
  return { elapsedSeconds, elapsedMinutes: Number((elapsedSeconds / 60).toFixed(1)) };
}
