import { clamp, outExpo, inCubic, prog } from './time.js';
const root = document.getElementById('text');
const items = [];
/**
 * A line of type on screen from `a` to `b`. Words rise out of a blur one after another;
 * `*word*` is set in ember. `y` is the centre line in pixels.
 */
export function say(text, a, b, o = {}) {
  const el = document.createElement('div'); el.className = 't' + (o.x === undefined ? ' c' : '');
  if (o.x !== undefined) el.style.left = `${o.x}px`;
  if (o.right !== undefined) { el.style.left = 'auto'; el.style.right = `${o.right}px`; }
  el.style.fontSize = `${o.size ?? 84}px`; el.style.top = `${(o.y ?? 540) - (o.size ?? 84) * 0.52}px`;
  if (o.weight) el.style.fontWeight = o.weight; if (o.color) el.style.color = o.color; if (o.mono) el.style.fontFamily = 'GeistMono';
  if (o.track !== undefined) el.style.letterSpacing = `${o.track}em`;
  const words = [];
  for (const [i, part] of text.split('*').entries()) for (const w of part.split(/(?<= )/)) { if (!w) continue;
    const s = document.createElement('span'); s.className = 'w'; s.textContent = w; if (i % 2) s.style.color = '#ff8a4c'; el.append(s); words.push(s); }
  root.append(el);
  const it = { el, words, a, b, o: { stagger: 0.07, dur: 0.7, out: 0.28, rise: 26, drift: 0.02, ...o } }; items.push(it); return it;
}
export function drawText(t) {
  for (const { el, words, a, b, o } of items) {
    const on = t >= a - 0.001 && t < b; el.style.display = on ? '' : 'none'; if (!on) continue;
    const out = o.out ? inCubic(prog(t, b - o.out, b)) : 0;
    el.style.transform = `scale(${1 + o.drift * (t - a) / (b - a) + out * 0.03})`;
    el.style.opacity = (1 - out) * (o.alpha ?? 1); el.style.filter = out > 0.01 ? `blur(${out * 12}px)` : '';
    words.forEach((w, i) => { const at = o.at ? o.at[Math.min(i, o.at.length - 1)] : a + i * o.stagger; const k = outExpo(clamp((t - at) / o.dur));
      w.style.opacity = k; w.style.transform = `translateY(${(1 - k) * o.rise}px)`; w.style.filter = k < 0.985 ? `blur(${(1 - k) * 14}px)` : ''; });
  }
}
