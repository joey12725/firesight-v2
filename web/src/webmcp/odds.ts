// "At this age, with this much, am I still all right?" answered from the page's own run:
// the From here view's map, read at one spot, in the view's own words.
import type { Summary } from '@/engine/output-types';
import { buildMap, columnsOf, readPin, type Ground, type Level } from '@/views/from-here/model';
import { pinSentence } from '@/views/from-here/text';

export interface OddsInput {
  age: number;
  savings: number;
  work?: 'stopped' | 'working';
  keep_above?: number;
}

const round = (v: number, dp: number) => Math.round(v * 10 ** dp) / 10 ** dp;
/** Two or three significant figures: all the map supports. */
const dollars = (v: number) => {
  const step = Math.abs(v) >= 1e5 ? 1e4 : 1e3;
  return Math.round(v / step) * step;
};

const SAYS = {
  rises: 'more savings goes with better odds here',
  flat: 'little: the odds are much the same whatever the balance, so held counts every life at this age',
  falls: 'a bigger balance does not go with better odds here (richer lives stop work sooner), so held counts every life at this age',
  uneven: 'the odds do not rise steadily with the balance, so held counts every life at this age',
} as const;

export const ODDS_NOTES =
  "Counted from the simulated lives that stood at this age with about this balance, whatever their markets, health and home had been; it assumes the plan is followed from there on. savings means cash and investments that can be spent, without the home, in today's dollars. held covers the whole of each life, and counts a home sold as a last resort as holding. The interval is sampling error only. room_to_fall is given only for lives that have stopped work: someone still working can answer a loss by working longer.";

/** The age's place on the run's yearly axis, or null when it is off it. */
function indexOfAge(ages: number[], age: number): number | null {
  const i = ages.findIndex((a) => Math.floor(a) === Math.floor(age));
  return i < 0 ? null : i;
}

export function oddsFromHere(summary: Summary, input: OddsInput) {
  const ground: Ground = input.work === 'working' ? 'working' : 'retired';
  const level = (input.keep_above ?? 85) as Level;
  const map = buildMap(summary);
  const at = { age: Math.floor(input.age), savings: input.savings, work: ground === 'retired' ? 'stopped' : 'working' };
  const drawn = columnsOf(map, ground);
  const index = indexOfAge(summary.axis.ages, input.age);
  const column = index === null ? null : map[ground][index];
  const covers = {
    ages: drawn.length > 0 ? [Math.floor(drawn[0]!.age), Math.floor(drawn[drawn.length - 1]!.age)] : null,
    savings_at_this_age: column ? [dollars(2 ** column.lo), dollars(2 ** column.hi)] : null,
  };
  const base = { at, map_covers: covers };
  if (index === null || !column) {
    const why = drawn.length === 0 ? `Too few simulated lives were ever ${ground === 'retired' ? 'stopped with money left' : 'still working'} to say.` : `Too few simulated lives were ${ground === 'retired' ? 'stopped with money left' : 'still working'} at ${at.age} to say.`;
    return { ...base, held: null, line: null, room_to_fall: null, summary: why, notes: ODDS_NOTES };
  }
  const pin = { index, balance: Math.log2(input.savings) };
  const reading = readPin(map, ground, pin, level);
  const rises = column.slope === 'rises';
  const crossing = column.crossings[level];
  const bound = (v: number) => (Number.isFinite(v) ? dollars(2 ** v) : null);
  return {
    ...base,
    held: reading && { p: round(reading.share, 3), lo: round(reading.low, 3), hi: round(reading.high, 3) },
    ...(reading ? { counted: reading.lives } : {}),
    balance_matters: SAYS[column.slope],
    line: rises
      ? {
          keep_above: level,
          savings: bound(crossing.at),
          lo: bound(crossing.lo),
          hi: bound(crossing.hi),
          ...(crossing.at === Infinity ? { note: `No balance with enough lives to count reaches ${level} of 100 at this age.` } : crossing.at === -Infinity ? { note: `Even the lowest balance with enough lives to count is above ${level} of 100 at this age.` } : {}),
        }
      : null,
    // Negative when the balance is already short of the line.
    room_to_fall: ground === 'retired' && reading && reading.room !== null ? dollars(reading.room) : null,
    ran_out_before: column.ranOut,
    summary: pinSentence(reading, ground, pin, column.age, level),
    notes: ODDS_NOTES,
  };
}
