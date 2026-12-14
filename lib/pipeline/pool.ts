/**
 * Runs `fn` over `items` with at most `limit` in flight, starting them in order. Once `deadline` (epoch ms) has passed no further
 * item is started: its slot in the result stays undefined. `fn` is expected to handle its own errors (a throw rejects the whole call).
 * Pure and isomorphic.
 */
export async function mapPool<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
  opts: { deadline?: number } = {},
): Promise<(R | undefined)[]> {
  const out: (R | undefined)[] = new Array<R | undefined>(items.length).fill(undefined);
  let next = 0;
  const worker = async () => {
    for (;;) {
      if (opts.deadline !== undefined && Date.now() > opts.deadline) return;
      const i = next++;
      if (i >= items.length) return;
      out[i] = await fn(items[i] as T, i);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  return out;
}
