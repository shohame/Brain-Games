/**
 * Deterministic seeded PRNG (Mulberry32) for reproducible puzzles and AI.
 */

export function hashSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return (seed >>> 0) || 1;
  }
  const str = String(seed ?? 'brain-games');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

export function createRng(seed = 1) {
  let state = hashSeed(seed);

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function int(min, max) {
    if (max < min) {
      throw new RangeError(`max (${max}) must be >= min (${min})`);
    }
    return Math.floor(next() * (max - min + 1)) + min;
  }

  function pick(items) {
    if (!Array.isArray(items) || items.length === 0) return undefined;
    return items[int(0, items.length - 1)];
  }

  function shuffle(items) {
    const copy = Array.from(items);
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = int(0, i);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  return {
    next,
    int,
    pick,
    shuffle,
  };
}
