import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as wasm from '@/engine/pkg/firesight_wasm.js';
import type { StandingGround, Summary } from '@/engine/output-types';
import type { ExampleProfile } from '@/engine/types';
import { LEVELS, balanceDomain, buildMap, columnsOf, crossing, defaultPin, heldByFifth, interval, nonDecreasing, readPin, type Cell } from './model';
import { evidence, fallSentence, guidance, leadSentence, pinSentence, roughly, stopRule, tellsSentence } from './text';

/** Edges from 2^16 ($65,536) up, four per doubling: equal log steps, simpler than the engine's, so expected values can be worked by hand. */
const EDGES = Array.from({ length: 21 }, (_, i) => 2 ** (16 + i / 4));

/** A summary holding only what the map reads: `held(cell)` lives of 1,000 in each of 20 cells, the same every year. */
function summaryWith(retired: ((cell: number) => number) | null, working: ((cell: number) => number) | null = null, years = 30, lives = 1_000): Summary {
  const ground = (held: ((cell: number) => number) | null): StandingGround => ({
    starts: Array<number>(years).fill(0),
    lives: Array.from({ length: years }, () => (held ? Array<number>(20).fill(lives) : [])),
    held: Array.from({ length: years }, () => (held ? Array.from({ length: 20 }, (_, k) => Math.round((held(k) * lives) / 1_000)) : [])),
    ran_out: Array<number>(years).fill(held ? 7 : 0),
  });
  return {
    paths: 20_000,
    axis: { start: '2026-01', start_age: 40, first_year_months: 12, years: Array.from({ length: years }, (_, i) => 2026 + i), ages: Array.from({ length: years }, (_, i) => 40.9 + i), alive: Array<number>(years).fill(20_000) },
    standing: { edges: EDGES, retired: ground(retired), working: ground(working) },
  } as unknown as Summary;
}
const rising = (k: number) => 400 + k * 30; // 40 of 100 in the poorest cell, 97 in the richest

const FLEX = { flexible: true, latest: null, matters: true };

describe('arithmetic', () => {
  it('pools a dip and leaves a rising curve alone', () => {
    expect(nonDecreasing([0.1, 0.2, 0.3], [1, 1, 1])).toEqual([0.1, 0.2, 0.3]);
    const out = nonDecreasing([0.5, 0.4, 0.9], [100, 300, 50]);
    expect(out[0]).toBeCloseTo(0.425);
    expect(out[1]).toBeCloseTo(0.425);
    expect(out[2]).toBe(0.9);
  });

  it('finds a crossing between points, and says when there is none', () => {
    expect(crossing([1, 2, 3], [0.2, 0.6, 1], 0.4)).toBeCloseTo(1.5);
    expect(crossing([1, 2], [0.2, 0.6], 0.9)).toBe(Infinity);
    expect(crossing([1, 2], [0.7, 0.8], 0.5)).toBe(-Infinity);
  });

  it('splits a cell that straddles two fifths', () => {
    const cell = (lives: number, held: number): Cell => ({ lo: 0, hi: 1, lives, held });
    // 100 lives: fifths of 20. The first cell of 30 fills the first fifth and half of the second.
    expect(heldByFifth([cell(30, 0), cell(70, 70)])).toEqual([0, 0.5, 1, 1, 1]);
  });
});

describe('the map', () => {
  it('rises: reads the share, the line and the room to it', () => {
    const map = buildMap(summaryWith(rising));
    const c = map.retired[10]!;
    expect(c.slope).toBe('rises');
    expect(c.ranOut).toBe(7);
    expect(map.working.every((x) => x === null)).toBe(true);
    // Cell 15 holds 85 of 100, so the line runs through its middle.
    expect(c.crossings[85].at).toBeCloseTo(16 + 15.5 / 4);
    expect(c.crossings[85].lo).toBeLessThan(c.crossings[85].at);
    expect(c.crossings[85].hi).toBeGreaterThan(c.crossings[85].at);
    const pin = { index: 10, balance: c.crossings[85].at + 0.25 };
    const r = readPin(map, 'retired', pin, 85)!;
    expect(r.share).toBeCloseTo(0.88);
    expect(r.room).toBeCloseTo(2 ** pin.balance - 2 ** c.crossings[85].at);
    expect(pinSentence(r, 'retired', pin, 50.9, 85)).toMatch(/^At 50, stopped, with \$[\d.]+[kM]: 88 of 100 lives that stood here held\. You could lose about \$\d+k before that drops below 85 of 100\.$/);
    expect(evidence(r, 'retired')).toMatch(/^86 to 90 of 100 allowing for chance\. From 1,000 lives with /);
    const below = { index: 10, balance: c.crossings[85].at - 1 };
    expect(pinSentence(readPin(map, 'retired', below, 85), 'retired', below, 50.9, 85)).toMatch(/short of the 85 of 100 line\.$/);
  });

  it('never offers room to fall to someone still working', () => {
    const map = buildMap(summaryWith(null, rising));
    const pin = { index: 5, balance: 20.5 };
    const r = readPin(map, 'working', pin, 85)!;
    expect(pinSentence(r, 'working', pin, 45.9, 85)).toContain('line is about');
    expect(pinSentence(r, 'working', pin, 45.9, 85)).not.toContain('could lose');
    expect(guidance(r, 'working', 85, FLEX)).toContain('not as room to fall');
    expect(guidance(r, 'working', 85, { ...FLEX, flexible: false })).toContain('stops work at a set time');
  });

  it('flat and falling ground says so and quotes everyone, not the cell', () => {
    const flat = buildMap(summaryWith(() => 860));
    const r = readPin(flat, 'retired', { index: 3, balance: 18 }, 85)!;
    expect([r.column.slope, r.room, r.lives]).toEqual(['flat', null, 20_000]);
    expect(r.share).toBeCloseTo(0.86);
    expect(pinSentence(r, 'retired', { index: 3, balance: 18 }, 43.9, 85)).toBe('At 43 and stopped, your balance says little about the odds: about 86 of 100 hold, whatever it is.');
    const falls = buildMap(summaryWith(null, (k) => 900 - k * 8));
    expect(falls.working[3]!.slope).toBe('falls');
    expect(pinSentence(readPin(falls, 'working', { index: 3, balance: 18 }, 85), 'working', { index: 3, balance: 18 }, 43.9, 85)).toContain('a bigger balance does not mean better odds');
  });

  it('a gap within its own noise is flat', () => {
    // 6 lives of 100 apart, but only 600 lives: 120 in each fifth.
    const map = buildMap(summaryWith((k) => 700 + k * 4, null, 5, 30));
    expect(map.retired.every((c) => c === null)).toBe(true); // too few in each cell to draw at all
    const wide = buildMap(summaryWith((k) => 700 + k * 3.5, null, 5, 100));
    expect(wide.retired[2]!.gap).toBeGreaterThan(5);
    expect(wide.retired[2]!.slope).toBe('flat');
  });

  it('says when a pin is off the map, and when the line is out of reach', () => {
    const map = buildMap(summaryWith(() => 0));
    expect(readPin(map, 'retired', { index: 2, balance: 30 }, 85)).toBeNull();
    expect(pinSentence(null, 'retired', { index: 2, balance: 30 }, 42.9, 85)).toContain('too few simulated lives came here');
    const low = buildMap(summaryWith((k) => 100 + k * 30));
    expect(pinSentence(readPin(low, 'retired', { index: 2, balance: 19 }, 85), 'retired', { index: 2, balance: 19 }, 42.9, 85)).toContain('No balance with enough lives to count reaches 85 of 100');
    expect(leadSentence(low, 85, null)).toContain('hardly any balance on this map');
    const high = buildMap(summaryWith((k) => 900 + k * 5));
    expect(pinSentence(readPin(high, 'retired', { index: 2, balance: 19 }, 85), 'retired', { index: 2, balance: 19 }, 42.9, 85)).toContain('Even the lowest balance with enough lives');
    expect(leadSentence(high, 85, null)).toContain('above 85 of 100 at nearly every balance');
  });

  it('opens just after the middle stopping age, not at the first few lives to stop', () => {
    const map = buildMap(summaryWith((k) => 400 + k * 30));
    const from = (stopAge: number | null) => Number(/ at (\d+)/.exec(leadSentence(map, 85, stopAge))?.[1]);
    const first = from(null);
    expect(from(first + 2)).toBe(first + 3);
    expect(from(200)).toBe(first);
  });

  it('a plan that nearly always holds is not told that no balance is enough', () => {
    const sure = buildMap(summaryWith(() => 990));
    expect(leadSentence(sure, 95, null)).toContain('above 95 of 100 at nearly every balance');
    const doomed = buildMap(summaryWith(() => 100));
    expect(leadSentence(doomed, 70, null)).toContain('hardly any balance on this map');
  });

  it('counts the lives that ran out when it says how many hold', () => {
    const summary = summaryWith((k) => 900 + k * 5);
    summary.standing.retired.ran_out.fill(60_000);
    expect(leadSentence(buildMap(summary), 85, null)).toContain('with money left hold, but 60,000 of 80,000 had already run out');
  });

  it('a hump is uneven, not flat, and gets no line', () => {
    const map = buildMap(summaryWith((k) => 900 - Math.abs(k - 9.5) * 25));
    const pin = { index: 3, balance: 18 };
    const r = readPin(map, 'retired', pin, 85)!;
    expect(r.column.slope).toBe('uneven');
    expect(pinSentence(r, 'retired', pin, 43.9, 85)).toContain('do not rise steadily');
    expect(guidance(r, 'retired', 85, FLEX)).toBeNull();
  });

  it('says so when balance matters only while working', () => {
    expect(tellsSentence(buildMap(summaryWith(() => 900, rising)))).toMatch(/^While you work, your balance says most .* Once you stop, it says little\.$/);
  });

  it('does not pool away a real downturn among the richest working lives', () => {
    // Rises from 40 to 88 of 100, then the top three cells fall to 65.
    const map = buildMap(summaryWith(null, (k) => (k > 16 ? 650 : 400 + k * 30)));
    expect(map.working[5]!.slope).toBe('uneven');
    expect(readPin(map, 'working', { index: 5, balance: 20.9 }, 85)!.room).toBeNull();
  });

  it('claims a side of the line only when every fifth is on it', () => {
    for (const held of [(k: number) => 950 - 25 * Math.abs(k - 9.5), (k: number) => 750 + 27 * Math.abs(k - 9.5), (k: number) => 890 - 8 * Math.abs(k - 9.5)])
      expect(leadSentence(buildMap(summaryWith(held)), 85, null)).toContain('only at some ages and balances');
  });

  it('says balance matters later, or that you could work longer, only when that is so', () => {
    const quiet = buildMap(summaryWith(() => 950, () => 950));
    const r = readPin(quiet, 'working', { index: 5, balance: 18 }, 85)!;
    const trigger = { type: 'when_funded', max_age: 67 };
    expect(guidance(r, 'working', 85, stopRule(trigger, 45, 60, quiet))).toBe('With less, you would mostly work longer.');
    const map = buildMap(summaryWith(null, rising));
    const w = readPin(map, 'working', { index: 5, balance: 20.5 }, 85)!;
    expect(guidance(w, 'working', 85, stopRule(trigger, 45, 67, map))).toContain('stops work at 67 at the latest');
    expect(guidance(w, 'working', 85, stopRule(trigger, 45, 60, map))).toContain('could still work longer');
    expect(tellsSentence(buildMap(summaryWith(() => 950, (k) => 950 - 15 * k)))).toBe('At no age does a bigger balance reliably mean better odds.');
  });

  it('keeps an honest interval when every life in a cell held', () => {
    const [low, high] = interval(1, 100);
    expect(low).toBeCloseTo(0.963, 3);
    expect(high).toBe(1);
  });

  it('describes a 30% fall against where it started', () => {
    const map = buildMap(summaryWith(rising));
    const from = { index: 10, balance: 20.5 };
    const to = { index: 10, balance: 20.5 + Math.log2(0.7) };
    const text = fallSentence(readPin(map, 'retired', from, 85)!, readPin(map, 'retired', to, 85), to, 85);
    expect(text).toMatch(/^After a 30% fall to \$1.04M at 50: \d+ of 100 held, against 93 of 100 before it\./);
    expect(fallSentence(readPin(map, 'retired', from, 85)!, null, to, 85)).toMatch(/to count\. 7 had already run out by then\.$/);
  });

  it('a run with too few lives draws nothing and breaks nothing', () => {
    const map = buildMap(summaryWith(null));
    expect(defaultPin(map, 'retired', [40.9], 45)).toBeNull();
    expect(balanceDomain(map)[1]).toBeGreaterThan(balanceDomain(map)[0]);
    expect(leadSentence(map, 85, null)).toContain('Too few');
    expect(tellsSentence(map)).toContain('Too few lives stop');
  });

  it('rounds to what the lines support', () => {
    expect([roughly(183_400), roughly(1_283_000), roughly(-52_300)]).toEqual(['$180k', '$1.28M', '$52k']);
  });
});

describe('on the real engine', () => {
  let summary: Summary;
  beforeAll(() => {
    wasm.initSync({ module: readFileSync(new URL('../../engine/pkg/firesight_wasm_bg.wasm', import.meta.url)) });
    const profile = JSON.stringify((JSON.parse(wasm.exampleProfiles()) as ExampleProfile[]).find((e) => e.slug === 'early-career-saver')?.profile);
    const merger = new wasm.Merger();
    merger.add(new wasm.Engine(profile).runChunk(0, 4_000));
    summary = JSON.parse(merger.summarize(profile)) as Summary;
  }, 60_000);

  it('the counts agree with the headline and the lines are ordered', () => {
    const { working, retired } = summary.standing;
    const sum = (rows: number[][]) => (rows[0] ?? []).reduce((a, b) => a + b, 0);
    expect((sum(working.held) + sum(retired.held)) / summary.paths).toBeCloseTo(summary.headline.success_rate.value, 4);
    const map = buildMap(summary);
    const stopped = columnsOf(map, 'retired');
    expect(stopped.length).toBeGreaterThan(30);
    for (const c of stopped) for (let i = 1; i < LEVELS.length; i++) expect(c.crossings[LEVELS[i]!].at).toBeGreaterThanOrEqual(c.crossings[LEVELS[i - 1]!].at);
    // The finding the view is built on: once stopped, balance matters a great deal at 55.
    const at55 = stopped.find((c) => Math.floor(c.age) === 55)!;
    expect(at55.slope).toBe('rises');
    expect(at55.gap).toBeGreaterThan(40);
    const pin = defaultPin(map, 'retired', summary.axis.ages, summary.headline.median_retirement_age)!;
    expect(readPin(map, 'retired', pin, 85)).not.toBeNull();
  });
});
