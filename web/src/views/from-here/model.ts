// The map behind "From here": of the simulated lives that stood at an age with a given
// balance, how many went on to hold. Built from `summary.standing`, which counts lives by
// year, balance cell and outcome, separately for lives still working and lives that had
// stopped. The two are never mixed: the same balance means different things in each.
//
// Balances are handled as log2 dollars throughout, the scale the map is drawn on. The
// engine's cells are not equal steps on it (a doubling is split into four equal dollar
// steps), so positions always come from the cells' own edges.
import type { Summary } from '@/engine/output-types';

export type Ground = 'working' | 'retired';
/** Lives of 100 that hold along each drawn line, ascending. */
export const LEVELS = [50, 70, 85, 95] as const;
export type Level = (typeof LEVELS)[number];

/** Fewest lives a cell needs before the map says anything about it. */
export const MIN_CELL = 100;
/** Fewest lives a year needs on one ground to be drawn. */
const MIN_YEAR = 500;
/** A gap between the best-off and worst-off fifth smaller than this many lives of 100 is called flat. */
const MIN_GAP = 5;
/** The five fifths spreading wider than this many lives of 100 is a pattern, even when the ends agree. */
const MAX_FLAT_SPREAD = 10;
const Z = 1.96;

/** Wilson 95% interval for a share: unlike the plain half-width it stays honest near 0 and 1. */
export function interval(p: number, n: number): [number, number] {
  const scale = 1 + Z ** 2 / n;
  const middle = (p + Z ** 2 / (2 * n)) / scale;
  const half = (Z / scale) * Math.sqrt((p * (1 - p)) / n + Z ** 2 / (4 * n * n));
  return [Math.max(0, Math.min(p, middle - half)), Math.min(1, Math.max(p, middle + half))];
}

export interface Cell {
  /** Log2 dollars. */
  lo: number;
  hi: number;
  lives: number;
  held: number;
}

/** Where a level is crossed, in log2 dollars. -Infinity: every balance drawn is above it. Infinity: none reaches it. */
export interface Crossing {
  at: number;
  /** The lower and upper ends of the sampling interval. */
  lo: number;
  hi: number;
}

/**
 * What balance says about the odds at one age.
 * `rises`: more savings, better odds. `flat`: no difference worth the name.
 * `falls`: more savings goes with worse odds (possible while working: richer lives stop sooner).
 * `uneven`: the odds turn somewhere in the range, so neither "no difference" nor one direction is true.
 */
export type Slope = 'rises' | 'flat' | 'falls' | 'uneven';

/** One year of one ground. */
export interface Column {
  index: number;
  age: number;
  /** Lives standing here with money left. */
  lives: number;
  /** Lives that had already run out, which are not on the map. */
  ranOut: number;
  /** Neighbouring cells with enough lives, low to high: the drawn extent. */
  cells: Cell[];
  /** Log2 dollars: the drawn extent and the middle life. */
  lo: number;
  hi: number;
  median: number;
  /** Share held over every balance. */
  held: number;
  /** Share held in each fifth of balance, low to high. */
  fifths: number[];
  /** Best-off less worst-off fifth, lives of 100, and its 95% half-width. */
  gap: number;
  gapError: number;
  slope: Slope;
  /** Smoothed share held at each cell's middle (never falling with balance), and its 95% interval. */
  middles: number[];
  share: number[];
  low: number[];
  high: number[];
  crossings: Record<Level, Crossing>;
}

export interface FromHereMap {
  paths: number;
  /** By year index; null where too few lives stood on that ground. */
  working: (Column | null)[];
  retired: (Column | null)[];
}

/**
 * Pool adjacent violators: the closest non-decreasing sequence to `values` under
 * `weights`. More money cannot by itself hurt someone who has stopped working, so a dip
 * between neighbouring cells is sampling noise (measured: no more common than chance).
 */
export function nonDecreasing(values: number[], weights: number[]): number[] {
  const blocks: { sum: number; weight: number; size: number }[] = [];
  values.forEach((v, i) => {
    const w = weights[i] ?? 0;
    blocks.push({ sum: v * w, weight: w, size: 1 });
    while (blocks.length > 1) {
      const b = blocks[blocks.length - 1]!;
      const a = blocks[blocks.length - 2]!;
      if (a.sum / a.weight < b.sum / b.weight) break;
      a.sum += b.sum;
      a.weight += b.weight;
      a.size += b.size;
      blocks.pop();
    }
  });
  return blocks.flatMap((b) => Array<number>(b.size).fill(b.sum / b.weight));
}

/** Where a non-decreasing curve first reaches `target`, linear between its points. */
export function crossing(xs: number[], ys: number[], target: number): number {
  if (ys.length === 0 || ys[ys.length - 1]! < target) return Infinity;
  if (ys[0]! >= target) return -Infinity;
  const i = ys.findIndex((y) => y >= target);
  const [y0, y1, x0, x1] = [ys[i - 1]!, ys[i]!, xs[i - 1]!, xs[i]!];
  return x0 + ((x1 - x0) * (target - y0)) / (y1 - y0);
}

/** Share held in each fifth of lives ranked by balance. A cell on a boundary is split in proportion. */
export function heldByFifth(cells: Cell[]): number[] {
  const total = cells.reduce((sum, c) => sum + c.lives, 0);
  const size = total / 5;
  const held = [0, 0, 0, 0, 0];
  let from = 0;
  for (const c of cells) {
    const to = from + c.lives;
    for (let f = 0; f < 5; f++) {
      const overlap = Math.min(to, (f + 1) * size) - Math.max(from, f * size);
      if (overlap > 0) held[f]! += (overlap * c.held) / c.lives;
    }
    from = to;
  }
  return held.map((h) => (size > 0 ? Math.min(1, h / size) : 0));
}

function medianOf(cells: Cell[], lives: number): number {
  let before = 0;
  for (const c of cells) {
    if (before + c.lives >= lives / 2) return c.lo + ((c.hi - c.lo) * (lives / 2 - before)) / c.lives;
    before += c.lives;
  }
  return cells[cells.length - 1]?.hi ?? 0;
}

/** The longest stretch of neighbouring cells that each hold enough lives. */
function solid(cells: Cell[]): Cell[] {
  let best: Cell[] = [];
  let run: Cell[] = [];
  for (const c of cells) {
    if (c.lives < MIN_CELL) run = [];
    else run = run.length > 0 && Math.abs(run[run.length - 1]!.hi - c.lo) < 1e-6 ? [...run, c] : [c];
    if (run.length > best.length) best = run;
  }
  return best;
}

function buildGround(summary: Summary, ground: Ground): (Column | null)[] {
  const { edges } = summary.standing;
  const g = summary.standing[ground];
  const years: Cell[][] = summary.axis.ages.map((_, y) =>
    (g.lives[y] ?? []).flatMap((lives, k) => {
      const at = (g.starts[y] ?? 0) + k;
      const [lo, hi] = [edges[at] ?? 0, edges[at + 1] ?? 0];
      // The bottom cell starts at zero. It gets the width of its neighbours so that it can be ranked, and never drawn.
      return lives > 0 ? [{ lo: lo > 0 ? Math.log2(lo) : Math.log2(hi) - 1, hi: Math.log2(hi), lives, held: g.held[y]?.[k] ?? 0 }] : [];
    }),
  );
  return summary.axis.ages.map((age, index) => {
    const all = years[index] ?? [];
    const lives = all.reduce((sum, c) => sum + c.lives, 0);
    if (lives < MIN_YEAR) return null;
    const cells = solid(all.filter((c) => c.lo >= 10));
    if (cells.length < 3) return null;

    const fifths = heldByFifth(all);
    const [worst, best] = [fifths[0]!, fifths[4]!];
    const gap = (best - worst) * 100;
    const gapError = Z * 100 * Math.sqrt((best * (1 - best) + worst * (1 - worst)) / (lives / 5));
    const spread = (Math.max(...fifths) - Math.min(...fifths)) * 100;
    const level = Math.abs(gap) <= gapError || Math.abs(gap) < MIN_GAP;
    let slope: Slope = !level ? (gap > 0 ? 'rises' : 'falls') : spread > Math.max(MAX_FLAT_SPREAD, 1.5 * gapError) ? 'uneven' : 'flat';

    // The line borrows from the years either side at half weight, to steady it. Its error does
    // not: those years hold mostly the same lives, so they are not fresh evidence.
    const raw = cells.map((c) => {
      let [n, h] = [c.lives, c.held];
      for (const near of [years[index - 1], years[index + 1]]) {
        const same = near?.find((x) => Math.abs(x.lo - c.lo) < 1e-6);
        if (same) [n, h] = [n + same.lives / 2, h + same.held / 2];
      }
      return h / n;
    });
    const weights = cells.map((c) => c.lives);
    const middles = cells.map((c) => (c.lo + c.hi) / 2);
    const share = nonDecreasing(raw, weights);
    // While working, richer lives stop sooner, so a downturn at the top can be real. Where the
    // non-decreasing curve is clearly at odds with a cell's own count, do not call it rising.
    if (ground === 'working' && slope === 'rises' && cells.some((c, i) => Math.abs(c.held / c.lives - share[i]!) > 0.02 + 3 * Math.sqrt((share[i]! * (1 - share[i]!)) / c.lives))) slope = 'uneven';
    const bounds = share.map((p, i) => interval(p, weights[i]!));
    const low = nonDecreasing(bounds.map((b) => b[0]), weights);
    const high = nonDecreasing(bounds.map((b) => b[1]), weights);
    const cross = (level: Level): Crossing => ({ at: crossing(middles, share, level / 100), lo: crossing(middles, high, level / 100), hi: crossing(middles, low, level / 100) });

    return {
      index,
      age,
      lives,
      ranOut: g.ran_out[index] ?? 0,
      cells,
      lo: cells[0]!.lo,
      hi: cells[cells.length - 1]!.hi,
      median: medianOf(all, lives),
      held: all.reduce((sum, c) => sum + c.held, 0) / lives,
      fifths,
      gap,
      gapError,
      slope,
      middles,
      share,
      low,
      high,
      crossings: { 50: cross(50), 70: cross(70), 85: cross(85), 95: cross(95) },
    };
  });
}

export function buildMap(summary: Summary): FromHereMap {
  return { paths: summary.paths, working: buildGround(summary, 'working'), retired: buildGround(summary, 'retired') };
}

export const columnsOf = (map: FromHereMap, ground: Ground): Column[] => map[ground].filter((c): c is Column => c !== null);

/** The drawn column nearest a year index; null when the ground has none. */
export function nearestColumn(map: FromHereMap, ground: Ground, index: number): Column | null {
  return columnsOf(map, ground).reduce<Column | null>((best, c) => (best === null || Math.abs(c.index - index) < Math.abs(best.index - index) ? c : best), null);
}

/** Where the user says they are. Balance in log2 dollars. */
export interface Pin {
  index: number;
  balance: number;
}

/** Until the reader moves it: the middle life a few years either side of the middle stopping age. */
export function defaultPin(map: FromHereMap, ground: Ground, ages: number[], stopAge: number | null): Pin | null {
  const columns = columnsOf(map, ground);
  const want = stopAge === null ? (ages[0] ?? 0) : ground === 'retired' ? stopAge + 5 : Math.max((ages[0] ?? 0) + 1, stopAge - 5);
  const c = columns.reduce<Column | null>((best, x) => (best === null || Math.abs(x.age - want) < Math.abs(best.age - want) ? x : best), null);
  return c && { index: c.index, balance: Math.min(c.hi, Math.max(c.lo, c.median)) };
}

export interface Reading {
  column: Column;
  /** Share of the lives that stood here that held, with its 95% interval. */
  share: number;
  low: number;
  high: number;
  /** Lives in the balance cell, or everyone on this ground when balance does not matter. */
  lives: number;
  cell: Cell;
  /** Signed distance to the chosen line in dollars: positive is above it. Null when the line is not crossed here. */
  room: number | null;
  crossing: Crossing;
}

/** What the map says at a pin, or null when too few lives came near it. */
export function readPin(map: FromHereMap, ground: Ground, pin: Pin, level: Level): Reading | null {
  const column = map[ground][pin.index];
  if (!column || pin.balance < column.lo - 1e-9 || pin.balance > column.hi + 1e-9) return null;
  const cell = column.cells.find((c) => pin.balance <= c.hi + 1e-9)!;
  const cross = column.crossings[level];
  if (column.slope !== 'rises') {
    return { column, cell, share: column.held, low: interval(column.held, column.lives)[0], high: interval(column.held, column.lives)[1], lives: column.lives, room: null, crossing: cross };
  }
  const { middles } = column;
  const at = (ys: number[]) => {
    const i = middles.findIndex((m) => m >= pin.balance);
    if (i === 0) return ys[0]!;
    if (i < 0) return ys[ys.length - 1]!;
    const t = (pin.balance - middles[i - 1]!) / (middles[i]! - middles[i - 1]!);
    return ys[i - 1]! + (ys[i]! - ys[i - 1]!) * t;
  };
  return { column, cell, share: at(column.share), low: at(column.low), high: at(column.high), lives: cell.lives, room: Number.isFinite(cross.at) ? 2 ** pin.balance - 2 ** cross.at : null, crossing: cross };
}

/** The vertical extent of the map in log2 dollars, shared by both grounds so switching does not rescale. */
export function balanceDomain(map: FromHereMap): [number, number] {
  const all = [...columnsOf(map, 'working'), ...columnsOf(map, 'retired')];
  if (all.length === 0) return [Math.log2(50_000), Math.log2(5_000_000)];
  const top = Math.max(...all.map((c) => c.hi));
  // Everything that matters sits below the 95 line: leave room above it and the middle life, not a
  // whole tail of rich lives where every outcome is the same.
  const interest = Math.max(...all.map((c) => Math.max(c.median, ...LEVELS.map((l) => c.crossings[l].at).filter(Number.isFinite))));
  const floor = Math.min(...all.map((c) => c.lo));
  // Eight doublings at most, so the lines are not squeezed by a few near-empty accounts.
  const hi = Math.min(top, interest + 0.75);
  return [Math.max(floor, hi - 8), hi];
}
