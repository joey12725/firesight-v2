import * as THREE from 'three';
import { Ball } from './ball.js';
import { Post } from './post.js';
import { Futures, Ribbon, Embers, floor, X, Y } from './futures.js';
import { Pane } from './shatter.js';
import { say, drawText } from './text.js';
import { Corridor, Panel, householdCard } from './panels.js';
import { BEAT, DURATION, bar, clamp, inCubic, inExpo, inOut, lerp, outCubic, outExpo, prog, pulse, smooth, window_ } from './time.js';

const W = 1920, H = 1080;
const json = async (f) => (await fetch(`data/${f}.json`)).json();
const [paths, params, homes, life] = await Promise.all(['paths', 'params', 'households', 'hero'].map(json));
await Promise.all(['500 20px Geist', '700 20px Geist', '500 20px GeistMono'].map((f) => document.fonts.load(f)));
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: false, preserveDrawingBuffer: true });
renderer.setSize(W, H, false); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = false;
const post = new Post(renderer, W, H);

// ---- what the ball shows: the same real lives, drawn on a small canvas ----
const inner = document.createElement('canvas'); inner.width = inner.height = 1024; const ig = inner.getContext('2d');
const innerTex = new THREE.CanvasTexture(inner);
function drawInner(head, n, gain) {
  ig.globalCompositeOperation = 'source-over'; ig.fillStyle = '#000'; ig.fillRect(0, 0, 1024, 1024); ig.globalCompositeOperation = 'lighter'; ig.lineJoin = 'round';
  for (let k = 0; k < n; k++) { const p = paths[k + 1]; const fade = clamp(n - k); ig.beginPath();
    for (let i = 0; i <= Math.min(head, p.nw.length - 1); i++) ig[i ? 'lineTo' : 'moveTo'](190 + i * 11, 690 - Y(p.nw[i]) * 34);
    const d = p.dep !== null; ig.strokeStyle = d ? '#a01c50' : k % 3 ? '#e0561c' : '#ffb070'; ig.globalAlpha = gain * fade * (n > 40 ? 0.22 : 0.6); ig.lineWidth = n > 40 ? 2 : 3; ig.stroke(); }
  ig.globalAlpha = 1; ig.globalCompositeOperation = 'source-over'; const m = ig.createLinearGradient(600, 0, 860, 0); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, '#000'); ig.fillStyle = m; ig.fillRect(600, 0, 424, 1024); innerTex.needsUpdate = true;
}
const ball = new Ball(innerTex);

// ---- the open world ----
const world = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(42, W / H, 0.1, 400);
const fut = new Futures(paths); world.add(fut.lines);
const ground = floor(); world.add(ground.mesh);
const embers = new Embers(); world.add(embers.mesh);
const hero = new Ribbon(life.nw.map((w, i) => [X(i / 4), Y(w), 0]), '#ffb98a', 0.09); world.add(hero.mesh);

// ---- the one line, on glass ----
const flat = document.createElement('canvas'); flat.width = 2048; flat.height = 1152; const fg = flat.getContext('2d'); const flatTex = new THREE.CanvasTexture(flat);
const typical = (x) => { const s = (v) => 1 / (1 + Math.exp(-(v - 0.33) * 11)); return ((s(x) - s(0)) / (1 - s(0))) * 0.72 + x * 0.2; };
function drawFlat(head) {
  fg.fillStyle = '#000'; fg.fillRect(0, 0, 2048, 1152); const gx = (x) => 230 + x * 1590, gy = (y) => 930 - y * 720;
  fg.strokeStyle = '#3a3432'; fg.lineWidth = 2; fg.beginPath(); fg.moveTo(gx(0), gy(0)); fg.lineTo(gx(1), gy(0)); fg.stroke();
  fg.fillStyle = '#9a8f88'; fg.font = '500 30px Geist'; fg.textAlign = 'center'; [35, 45, 55, 65, 75, 85, 95].forEach((a) => fg.fillText(a === 35 ? 'Age 35' : a, gx((a - 35) / 60), gy(0) + 52));
  fg.beginPath(); for (let i = 0; i <= 300 * head; i++) fg[i ? 'lineTo' : 'moveTo'](gx(i / 300), gy(typical(i / 300))); fg.strokeStyle = '#f7ece4'; fg.lineWidth = 9; fg.lineCap = 'round'; fg.stroke();
  fg.beginPath(); fg.arc(gx(head), gy(typical(head)), 13, 0, 7); fg.fillStyle = '#fff'; fg.fill(); flatTex.needsUpdate = true;
}
const glassScene = new THREE.Scene(), glassCam = new THREE.PerspectiveCamera(40, W / H, 0.1, 100); const pane = new Pane(flatTex); glassScene.add(pane.mesh);

// ---- one real life, annotated (path 281 of the dual-income household) ----
const EVENTS = [[0.2, 'Laid off', 37], [1.8, 'Buys a home', 39], [18.9, 'Stops working', 56], [23.1, 'Markets crash', 60], [29.9, 'Social Security starts', 67], [51.2, 'Long-term care', 88]].map(([i, text, age], n) => {
  const el = document.createElement('div'); el.className = 'ev'; el.innerHTML = `<i></i><span>${text}<small>age ${age}</small></span>`; document.getElementById('text').append(el);
  const k = Math.min(life.nw.length - 1, Math.round(i * 4)); return { el, i, p: new THREE.Vector3(X(i), Y(life.nw[k]), 0), up: [-70, 200, 170, 270, 150, 150][n], left: n === 2 || n === 5 }; });
const counter = document.createElement('div'); counter.className = 'count'; document.getElementById('text').append(counter);

// ---- the corridor of settings ----
const GROUPS = [
  { name: 'Your job', sub: 'Raises. Layoffs. Bonuses. Startup equity.', match: ['Career', 'Startup equity'] },
  { name: 'Your family', sub: 'Children. College. Divorce. Inheritance.', match: ['Family'] },
  { name: 'Your home', sub: 'Mortgages. Rentals. Repairs. Downsizing.', match: ['Home'] },
  { name: 'Your health', sub: 'Insurance. Disability. Long-term care.', match: ['Health'] },
  { name: 'Your taxes', sub: 'Federal, plus 51 state systems.', match: ['Taxes', 'Retirement'] },
  { name: 'The markets', sub: '1,200 months of real history.', match: ['Markets'] } ];
const hall = new THREE.Scene(), hallCam = new THREE.PerspectiveCamera(58, W / H, 0.1, 300); const corridor = new Corridor(params.params, GROUPS); hall.add(corridor.group);

// ---- five households ----
const cardScene = new THREE.Scene(), cardCam = new THREE.PerspectiveCamera(30, W / H, 0.1, 200);
const cards = homes.map((h, i) => { const p = new Panel('', 1, 720 / 1040, 4.0); p.tex.dispose(); const t = new THREE.CanvasTexture(householdCard(h)); t.anisotropy = 8; p.uniforms.map.value = t; p.mesh.position.x = (i - 2) * 4.35; cardScene.add(p.mesh); return p; });

// ---- the views, filmed from the app ----
const shots = await json('cap/shots');
// Each card ends in small print; the film keeps the chart and leaves the print in the app.
const CROP = { 'overview-a': 0.9, 'outcomes-a': 0.835, 'fromhere-a': 0.94, 'cashflow-a': 0.915, 'equity-a': 0.875, 'levers-a': 0.905, 'scenarios-a': 0.91, 'lives-a': 0.925, 'assumptions-a': 0.8, 'equity-b': 0.87, 'levers-b': 0.95, 'scenarios-b': 0.87, 'scenarios-c': 0.87, 'overview-b': 0.84, 'cashflow-b': 0.93 };
const VIEWS = [['overview', 'When could you stop working?'], ['outcomes', 'How good could it get? How bad?'], ['fromhere', 'How much could you lose and still be okay?'], ['cashflow', 'Where will your money go?'],
  ['equity', 'What if your company fails? Or makes it big?'], ['levers', 'Which choices matter most?'], ['scenarios', 'What if you change just one thing?'], ['lives', 'Step inside a single life.']];
const gallery = new THREE.Scene(), galCam = new THREE.PerspectiveCamera(34, W / H, 0.1, 300); const GAP = 34;
const stations = VIEWS.map(([k], i) => { const side = i % 2 ? -1 : 1, made = {};
  for (const [s, w] of [['a', 15.6], ['b', 10], ['c', 9]]) { const m = shots[`${k}-${s}`]; if (!m) continue; const cr = CROP[`${k}-${s}`] ?? 1, ar = m.w / m.h / cr, p = new Panel(`${k}-${s}`, m.n, ar, Math.min(w, 8.9 * ar)); p.uniforms.crop.value.y = cr; gallery.add(p.mesh); made[s] = p; }
  return { ...made, side, z: -i * GAP }; });

// ---- the wall of nine, falling into the ball ----
const wallScene = new THREE.Scene(), wallCam = new THREE.PerspectiveCamera(34, W / H, 0.1, 300);
const nine = ['overview-a', 'outcomes-a', 'fromhere-a', 'cashflow-a', 'levers-a', 'equity-b', 'scenarios-a', 'lives-a', 'assumptions-a'].filter((k) => shots[k]).map((k, i) => { const m = shots[k], p = new Panel(k, m.n, 1.72, 9); const cr = CROP[k] ?? 1, ar = m.w / m.h / cr; if (ar > 1.72) p.uniforms.crop.value.set(1.72 / ar, cr); else p.uniforms.crop.value.set(1, m.w / m.h / 1.72); p.home = [(i % 3 - 1) * 9.7, (1 - Math.floor(i / 3)) * 5.8]; wallScene.add(p.mesh); return p; });

// ---- words ----
const L = { x: 120 };
say('What if you could see your future?', bar(1), bar(2, 3), { y: 150, size: 104, stagger: 0.16 });
say('And know the day you could stop working?', bar(2, 3), bar(3, 3), { y: 150, size: 88, stagger: 0.12 });
say('Most retirement calculators show you just *one single line.*', bar(4, 0.5), bar(5, 2), { y: 120, size: 68 });
say('They pretend every year is an average year.', bar(5, 2), bar(6, 3), { y: 120, size: 76 });
say('But real life doesn’t work that way.', bar(7), bar(8), { y: 540, size: 112, stagger: 0.08, dur: 0.4, out: 0.35 });
say('FIRESight plays out your whole life, *month by month.*', bar(8, 0.5), bar(10) - 0.05, { y: 120, size: 76 });
say('Then it does it again.', bar(10), bar(11), { y: 120, size: 88 });
say('And again.', bar(11), bar(12) - 0.1, { y: 120, size: 88, out: 0.15 });
say('FIRESight', bar(12), bar(14), { y: 460, size: 330, weight: 700, track: -0.055, dur: 0.35, rise: 0, drift: 0.07 });
say('It shows you how likely your retirement plan is to work.', bar(12, 2), bar(14), { y: 690, size: 66, stagger: 0.09 });
say('A typical calculator', bar(14), bar(16), { x: 170, y: 170, size: 50, color: '#a3958b', weight: 500, drift: 0 });
say('*FIRESight*', bar(14, 0.5), bar(16), { x: 980, y: 170, size: 50, weight: 700, drift: 0 });
[['One guess', '100 years of real history'], ['One smooth line', '100,000 possible lives'], ['A handful of inputs', `${params.count} settings`], ['One answer', 'Your real odds']].forEach(([a, b], i) => {
  const at = bar(14, 0.5 + i * 1.5), y = 340 + i * 170;
  say(a, at, bar(16), { x: 170, y, size: 62, color: '#8d8079', weight: 500, drift: 0, dur: 0.4 }); say(b, at + 0.22, bar(16), { x: 980, y, size: 72, drift: 0, dur: 0.4 }); });
GROUPS.forEach((g, i) => { const a = bar(16, i * 1.5); say(g.name, a, a + 1.5 * BEAT, { y: 490, size: 150, dur: 0.3, stagger: 0.03, out: 0.12, drift: 0.06 }); say(g.sub, a + 0.08, a + 1.5 * BEAT, { y: 620, size: 50, weight: 500, dur: 0.3, stagger: 0.02, out: 0.12 }); });
say(`*${params.count} settings.*`, bar(18, 1), bar(19), { y: 480, size: 190, weight: 700, dur: 0.35, out: 0.15 });
say('All yours to change.', bar(18, 1.8), bar(19), { y: 640, size: 66, dur: 0.4, out: 0.15 });
say('Any family. Any plan.', bar(19), bar(20) - 0.05, { y: 105, size: 84, stagger: 0.05, out: 0.15 });
VIEWS.forEach(([, q], i) => say(q, bar(20 + i) + 0.08, bar(21 + i) - 0.02, { y: 92, size: 78, stagger: 0.035, dur: 0.4, out: 0.16, drift: 0.01 }));
say('You can’t know the future.', bar(29, 1), bar(30, 1), { y: 150, size: 104, stagger: 0.1 });
say('But now, you can see *your odds.*', bar(30, 1), bar(31, 1), { y: 150, size: 104, stagger: 0.1 });
say('FIRESight', bar(31, 1), 91, { y: 150, size: 200, weight: 700, track: -0.055, rise: 0, drift: 0.02 });
say('Free. Private. Runs right in your browser.', bar(31, 2.5), 91, { y: 296, size: 46, weight: 500, drift: 0 });
say('*firesight-v2.vercel.app*', bar(32, 0), 91, { y: 372, size: 54, drift: 0 });

const beats = Array.from({ length: 140 }, (_, i) => bar(0, i)); const v3 = new THREE.Vector3();
const place = (c, pos, at) => { c.position.set(...pos); c.lookAt(...at); };
const mix3 = (a, b, k) => a.map((x, i) => lerp(x, b[i], k));

async function seek(t) {
  const look = { amount: 0.24, ca: 0.0035, flash: 0, seed: (t * 60) % 97, fade: 1, vig: 0.85, zoom: 0 };
  renderer.setRenderTarget(post.main); renderer.setClearColor(0x030202, 1); renderer.clear();
  const draw = (scene, camera) => { renderer.setRenderTarget(post.main); renderer.render(scene, camera); };
  EVENTS.forEach((e) => (e.el.style.opacity = 0)); counter.style.opacity = 0;
  const f = fut.uniforms; f.split.value = 0; f.skip.value = 0; f.pulseAt.value = -99; f.head.value = 64; f.count.value = 0; hero.mesh.visible = false; embers.uniforms.time.value = t; embers.uniforms.gain.value = 1; ground.uniforms.gain.value = 1;
  const kick = pulse(t, beats.filter((b) => b >= bar(12) - 0.01 && b < bar(28)), 6);

  if (t < bar(4)) { // the ball wakes
    const k = prog(t, 0, bar(4)), dive = inExpo(prog(t, bar(3, 1), bar(4)));
    drawInner(60 * outCubic(prog(t, bar(1), bar(3, 3))), 1 + 150 * inCubic(prog(t, bar(2), bar(3, 3))), 0.95 * prog(t, bar(1), bar(2)));
    ball.set({ time: t, aspect: W / H, reveal: smooth(prog(t, 0.2, 3.4)), glow: 0.12 + 0.88 * smooth(prog(t, 1.6, 8)) + 0.12 * pulse(t, beats, 4) * prog(t, 3, 6), smoke: smooth(prog(t, 0.6, 4)),
      dist: lerp(7.6, 4.9, smooth(k)) - 4.1 * dive, camY: lerp(0.7, 0.34, k) * (1 - dive), camX: lerp(-0.9, 0.35, smooth(k)) * (1 - dive), look: lerp(0.42, 0.34, k) * (1 - dive), fade: smooth(prog(t, 0, 1.6)) });
    draw(ball.scene, ball.camera); look.zoom = dive * 0.35; look.flash = 0.9 * inCubic(prog(t, bar(3, 3.2), bar(4)));
  } else if (t < bar(8)) { // one line, on glass, until it breaks
    const fly = Math.max(0, t - bar(7)), tear = prog(t, bar(6, 2), bar(7));
    drawFlat(smooth(prog(t, bar(4, 0.3), bar(5, 3)))); pane.uniforms.crack.value = fly ? 1 : inCubic(tear) * 0.5; pane.uniforms.fly.value = fly * 0.95; pane.uniforms.gain.value = 1 - 0.7 * prog(t, bar(7, 2), bar(8));
    ground.uniforms.gain.value = 0; place(cam, [-20 + t, 12, 40], [0, 8, 0]); draw(world, cam);
    const sh = inCubic(tear) * 0.05 + 0.25 * Math.exp(-fly * 5) * (fly > 0); place(glassCam, [lerp(-0.8, 0.5, prog(t, bar(4), bar(7))) + Math.sin(t * 91) * sh, -0.2 + Math.sin(t * 77) * sh, lerp(12.6, 11.4, prog(t, bar(4), bar(7)))], [0, 0.35, 0]);
    draw(glassScene, glassCam); look.flash = 0.9 * (1 - outExpo(prog(t, bar(4), bar(4) + 0.9))) + (fly > 0 ? 0.55 * Math.exp(-fly * 7) : 0); look.ca = 0.0035 + 0.02 * Math.exp(-fly * 4) * (fly > 0);
  } else if (t < bar(14)) { // one life, then all of them
    const h = 54.5 * smooth(prog(t, bar(8, 0.3), bar(9, 3.4))), grow = prog(t, bar(10), bar(11, 3));
    hero.mesh.visible = true; hero.uniforms.head.value = h / 54; hero.uniforms.gain.value = lerp(1.4, 0.7, grow) * (1 - prog(t, bar(12), bar(12, 2)));
    const lives = Math.exp(Math.log(100000) * grow ** 1.25), n = grow <= 0 ? 0 : t >= bar(12) ? 3000 : Math.exp(Math.log(2600) * grow ** 1.25);
    f.count.value = n; f.gain.value = t < bar(12) ? lerp(0.95, 0.13, grow ** 0.8) : lerp(0.125, 0.05, prog(t, bar(12, 1), bar(12, 3))) + 0.10 * pulse(t, [bar(12)], 1.6) + 0.02 * kick;
    f.pulseAt.value = t >= bar(12) ? ((t - bar(12)) * 45) % 110 : -99;
    const x = X(h); let from, at;
    if (t < bar(10)) { const k = smooth(prog(t, bar(8), bar(10))); from = [lerp(-30, 4, k), lerp(5, 9.5, k), lerp(17, 47, k)]; at = [lerp(-24, 1, k), lerp(4, 6.4, k), 0]; }
    else if (t < bar(12)) { const k = inOut(prog(t, bar(10), bar(12))); from = mix3([4, 9.5, 47], [-30, 11, 30], k); at = mix3([1, 6.4, 0], [2, 7, 0], k); }
    else { const k = outCubic(prog(t, bar(12), bar(14))); from = mix3([-30, 11, 30], [-50, 21, 36], k); at = mix3([2, 7, 0], [2, 4, 0], k); }
    place(cam, from, at); draw(world, cam);
    if (t < bar(10, 1)) EVENTS.forEach((e) => { const k = outExpo(prog(h, e.i, e.i + 3.5)) * (1 - prog(t, bar(10), bar(10, 0.7))); if (k <= 0) return; v3.copy(e.p).project(cam); const px = (v3.x + 1) * W / 2, py = (1 - v3.y) * H / 2;
      if (px < -100 || px > W + 100) return; e.el.style.opacity = k; e.el.style.transform = `translate(${px}px,${py - e.up}px)`; const i = e.el.firstChild, w = e.el.lastChild; i.style.height = `${Math.abs(e.up) * k}px`; i.style.top = e.up < 0 ? `${e.up}px` : 0; w.style.left = e.left ? 'auto' : ''; w.style.right = e.left ? '14px' : ''; w.style.textAlign = e.left ? 'right' : ''; });
    if (t >= bar(10) && t < bar(12)) { counter.style.opacity = prog(t, bar(10), bar(10, 1)); counter.innerHTML = `${Math.max(1, Math.round(lives)).toLocaleString('en-US')}<small>${lives < 1.5 ? 'life' : 'lives'} simulated</small>`; counter.style.transform = `scale(${1 + 0.18 * inCubic(grow)})`; }
    if (t >= bar(12)) { look.flash = 0.75 * Math.exp(-(t - bar(12)) * 7); look.zoom = 0.25 * Math.exp(-(t - bar(12)) * 4); look.vig = 1; }
  } else if (t < bar(16)) { // side by side
    const k = prog(t, bar(14), bar(16)); f.count.value = 3000; f.gain.value = 0.030 + 0.012 * kick; f.pulseAt.value = ((t - bar(14)) * 40) % 120; ground.uniforms.gain.value = 0.5; place(cam, [lerp(20, 36, k), 12, 38], [6, 7, 0]); draw(world, cam);
    look.flash = 0.18 * Math.exp(-(t - bar(14)) * 6); const u = prog(t, bar(15, 3), bar(16)); look.zoom = 0.4 * inCubic(u); look.fade = 1;
  } else if (t < bar(19)) { // every setting
    const i = Math.min(5, Math.floor((t - bar(16)) / (1.5 * BEAT))), u = (t - bar(16)) / (1.5 * BEAT) - i, end = prog(t, bar(18, 1), bar(19)); const mid = (n) => (corridor.span[n][0] + corridor.span[n][1]) / 2;
    const c0 = i ? mid(i - 1) : -4, c = end > 0 ? mid(5) : lerp(c0, mid(i), outExpo(clamp(u * 1.1))) + u * 0.35 - 0.35; const z = -c * 5 + 11;
    const back = inOut(end); corridor.uniforms.time.value = t * 1.6; corridor.uniforms.lit.value = i; corridor.uniforms.all.value = end; corridor.uniforms.wall.value = prog(end, 0, 0.7); corridor.uniforms.wallZ.value = z - 37 - end * 3; corridor.uniforms.gain.value = 1 + 0.25 * kick;
    place(hallCam, [Math.sin(t * 0.8) * 0.5, Math.sin(t * 0.6) * 0.3, z], [0, 0, z - 20]); hallCam.up.set(Math.sin(t * 0.7) * 0.06, 1, 0); draw(hall, hallCam);
    look.flash = 0.14 * Math.exp(-u * 9) * (end > 0 ? 0 : 1); look.zoom = end > 0 ? 0.14 * Math.sin(Math.PI * Math.min(1, end * 2)) : 0.30 * Math.exp(-u * 7); look.vig = 1;
  } else if (t < bar(20)) { // five households
    f.count.value = 3000; f.gain.value = 0.022; place(cam, [-20, 12, 40], [6, 7, 0]); draw(world, cam); const k = prog(t, bar(19), bar(20)), go_ = inExpo(prog(t, bar(19, 3), bar(20)));
    cards.forEach((c, i) => { const a = outExpo(prog(t, bar(19, i * 0.5), bar(19, i * 0.5) + 0.6)); c.mesh.position.set((i - 2) * 4.35, -0.8 - (1 - a) * 3, (1 - a) * -8 + Math.abs(i - 2) * 0.35); c.mesh.rotation.y = -(i - 2) * 0.07 + (1 - a) * 0.9; c.uniforms.alpha.value = a; c.uniforms.sweep.value = lerp(-0.5, 2, prog(t, bar(19, i * 0.5), bar(19, i * 0.5 + 1.4))); });
    place(cardCam, [lerp(-0.6, 0.6, k), 0, lerp(27.6, 26.6, k) - 18 * go_], [0, 0, 0]); draw(cardScene, cardCam); look.zoom = 0.4 * go_; look.flash = 0.6 * inCubic(prog(t, bar(19, 3.4), bar(20)));
  } else if (t < bar(28)) { // the views
    const i = Math.min(7, Math.floor((t - bar(20)) / (4 * BEAT))), u = (t - bar(20 + i)) / (4 * BEAT), s = stations[i], arrive = outExpo(clamp(u * 2.6)), leave = inExpo(prog(u, 0.84, 1));
    f.count.value = 3000; f.gain.value = 0.026 + 0.02 * kick; f.pulseAt.value = ((t - bar(20)) * 50) % 130; place(cam, [lerp(-34, 30, prog(t, bar(20), bar(28))), 14, 40], [4, 6, 0]); draw(world, cam);
    stations.forEach((q, j) => { for (const x of ['a', 'b', 'c']) if (q[x]) q[x].mesh.visible = j === i; });
    s.a.mesh.position.set(0, -0.92, s.z); s.a.mesh.rotation.set(-0.02, s.side * lerp(0.62, 0.10, arrive) - s.side * 0.16 * u, 0); s.a.uniforms.sweep.value = lerp(-0.6, 2.4, prog(u, 0.02, 0.5)); s.a.uniforms.gain.value = VIEWS[i][0] === 'levers' ? 0.55 : 1;
    const load = [s.a.frame(clamp(u * 1.02))];
    for (const [x, dx, dy, dz] of [['b', 8.6, 0.8, -7.5], ['c', -9.5, -1.6, -9.5]]) if (s[x]) { s[x].mesh.position.set(s.side * dx * lerp(2.2, 1, arrive), dy, s.z + dz); s[x].mesh.rotation.set(0, -s.side * Math.sign(dx) * 0.38, 0); s[x].uniforms.gain.value = 0.5; load.push(s[x].frame(clamp(u))); }
    await Promise.all(load);
    const z = s.z + lerp(38, 18.6, arrive) - 0.9 * u - 13 * leave; place(galCam, [s.side * lerp(-7, -0.9, arrive) + s.side * 1.3 * u, 0.15, z], [0, 0, s.z]); draw(gallery, galCam);
    look.zoom = 0.22 * (1 - arrive) + 0.4 * leave; look.flash = (i ? 0.16 : 0.7) * Math.exp(-u * 13); look.amount = 0.2; look.vig = 0.75;
  } else { // everything falls back into the ball
    const k = prog(t, bar(28), 90), fall = inOut(prog(t, bar(28, 1.2), bar(29, 0.8))), end = smooth(prog(t, bar(31), bar(32)));
    drawInner(60, 420 * smooth(prog(t, bar(28, 3), bar(30))) + 1, 0.85);
    ball.set({ time: t, aspect: W / H, reveal: 1, glow: smooth(prog(t, bar(28, 3), bar(29, 2))) * (1 + 0.1 * pulse(t, beats, 4)), smoke: 1, dist: lerp(4.7, 5.3, smooth(k)) + 0.75 * end, camY: 0.34, camX: lerp(-0.5, 0.45, k), look: lerp(0.34, 0.60, end), fade: smooth(prog(t, bar(28, 2), bar(29, 1))) });
    draw(ball.scene, ball.camera);
    if (fall < 1) { await Promise.all(nine.map((p) => p.frame(clamp((t - bar(28)) / 3)))); const spin = fall * 2.2;
      nine.forEach((p, i) => { const s = 1 - fall, [x, y] = p.home; const c = Math.cos(spin), q = Math.sin(spin); p.mesh.position.set((x * c - y * q) * s, (x * q + y * c) * s - 1.3 * fall, 0); p.mesh.scale.setScalar(Math.max(0.001, s ** 0.8)); p.mesh.rotation.z = spin * 0.6; p.uniforms.sweep.value = lerp(-1, 3, prog(t, bar(28) + i * 0.05, bar(28, 2) + i * 0.05)); p.uniforms.gain.value = 1 + 2.5 * fall; p.uniforms.alpha.value = 1 - prog(fall, 0.8, 0.97); });
      place(wallCam, [0, 0, lerp(24, 33, outExpo(prog(t, bar(28), bar(28, 2))))], [0, 0, 0]); draw(wallScene, wallCam); }
    look.flash = 0.35 * Math.exp(-(t - bar(28)) * 6) + 0.35 * pulse(t, [bar(29, 0.7)], 4); look.fade = 1 - prog(t, 89.2, 89.95);
  }
  post.finish(post.main, look); drawText(t); document.getElementById('text').style.opacity = 1 - prog(t, 89.2, 89.95);
}
window.seek = seek; window.duration = DURATION; window.ready = true;
if (new URLSearchParams(location.search).has('play')) { const s = performance.now(); (async function f() { await seek((performance.now() - s) / 1000); requestAnimationFrame(f); })(); }
