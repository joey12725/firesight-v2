// The song is 90 BPM with its first downbeat at 0.56 s; every cut in the trailer sits on this grid.
export const BEAT = 2 / 3, BAR = 4 * BEAT, T0 = 0.56, DURATION = 90;
export const bar = (b, beat = 0) => T0 + b * BAR + beat * BEAT;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const prog = (t, a, b) => clamp((t - a) / (b - a));
export const smooth = (x) => x * x * (3 - 2 * x);
export const outExpo = (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x));
export const inExpo = (x) => (x <= 0 ? 0 : 2 ** (10 * (x - 1)));
export const outCubic = (x) => 1 - (1 - x) ** 3;
export const inCubic = (x) => x ** 3;
export const inOut = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
/** In over `i`, out over `o`. */
export const window_ = (t, a, b, i = 0.3, o = 0.3) => Math.min(prog(t, a, a + i), 1 - prog(t, b - o, b));
/** A hit that decays after each time in `times`. */
export const pulse = (t, times, decay = 5) => times.reduce((m, h) => (t >= h ? Math.max(m, Math.exp(-(t - h) * decay)) : m), 0);
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
