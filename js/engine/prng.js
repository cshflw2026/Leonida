// Pure deterministic PRNG and hashing utilities (zero DOM dependencies)

/**
 * Computes a deterministic 32-bit unsigned integer hash from any sequence of values.
 * Uses FNV-1a + Murmur3 finalizer mixing for strong avalanche properties.
 */
export function hashSeed(...parts) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < parts.length; i++) {
    const str = String(parts[i]);
    for (let j = 0; j < str.length; j++) {
      h ^= str.charCodeAt(j);
      h = Math.imul(h, 16777619) >>> 0;
    }
    // Field separator so ("ab","c") !== ("a","bc")
    h ^= 0xff;
    h = Math.imul(h, 16777619) >>> 0;
  }
  // Murmur3 fmix32 finalizer
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Mulberry32 deterministic PRNG returning floats in [0, 1).
 */
export function createPrng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic standard normal sample N(0, 1) via Box-Muller transform.
 */
export function sampleNormal(rng) {
  let u1 = rng();
  let u2 = rng();
  if (u1 < 1e-7) u1 = 1e-7;
  if (u1 > 0.9999999) u1 = 0.9999999;
  const r = Math.sqrt(-2.0 * Math.log(u1));
  const theta = 2.0 * Math.PI * u2;
  return r * Math.cos(theta);
}
