// Bounded concurrency for drives: page visits and HTTP link checks against the dev server are
// independent, so running a few at once cuts wall-clock time without changing what is checked.

/** Runs `fn(item, index)` over `items` with at most `limit` calls in flight. The result array
 *  keeps the input order, whatever order the calls finish in. A rejection rejects the whole run
 *  (no new call starts after it). */
export async function mapPool(items, limit, fn) {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError(`mapPool limit must be a positive integer, got ${limit}`);
  const out = new Array(items.length);
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < items.length) {
      const i = next++;
      try {
        out[i] = await fn(items[i], i);
      } catch (err) {
        failed = true;
        throw err;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
