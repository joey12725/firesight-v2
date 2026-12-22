// The words on the From here view, computed from the map.
import { count, moneyCompact } from '@/ui';
import { ofHundred } from '@/ui/charts';
import { columnsOf, type Column, type FromHereMap, type Ground, type Level, type Pin, type Reading } from './model';

/** A dollar amount read off the map: about two significant figures, which is all the lines support. */
export function roughly(value: number): string {
  const a = Math.abs(value);
  const step = a >= 1e7 ? 1e6 : a >= 1e6 ? 1e4 : a >= 1e5 ? 1e4 : 1e3;
  return moneyCompact(Math.round(a / step) * step);
}
export const balanceText = (log2: number) => roughly(2 ** log2);
const wholeAge = (c: Column) => Math.floor(c.age);
const doing = (ground: Ground) => (ground === 'retired' ? 'stopped' : 'still working');

const spreadText = (c: Column) => {
  const lo = Math.round(Math.min(...c.fifths) * 100);
  const hi = Math.round(Math.max(...c.fifths) * 100);
  return lo === hi ? `about ${lo}` : `between ${lo} and ${hi}`;
};

/** The sentence above the map. */
export function pinSentence(r: Reading | null, ground: Ground, pin: Pin, age: number, level: Level): string {
  const here = `At ${Math.floor(age)}, ${doing(ground)}, with ${balanceText(pin.balance)}`;
  if (!r) return `${here}: too few simulated lives came here to say.`;
  const c = r.column;
  if (c.slope === 'flat') return `At ${wholeAge(c)} and ${doing(ground)}, your balance says little about the odds: ${spreadText(c)} of 100 hold, whatever it is.`;
  if (c.slope === 'falls') return `At ${wholeAge(c)} and ${doing(ground)}, a bigger balance does not mean better odds: ${spreadText(c)} of 100 hold across the whole range.`;
  if (c.slope === 'uneven') return `At ${wholeAge(c)} and ${doing(ground)}, the odds do not rise steadily with your balance: ${spreadText(c)} of 100 hold, depending on where in the range you are.`;
  const held = `${here}: ${ofHundred(r.share).text} lives that stood here held.`;
  if (r.crossing.at === Infinity) return `${held} No balance with enough lives to count reaches ${level} of 100 at this age.`;
  if (r.room === null) return `${held} Even the lowest balance with enough lives to count held more often than ${level} of 100.`;
  const gap = roughly(r.room);
  if (Math.abs(r.room) < 1_000) return `${held} That is right on the ${level} of 100 line.`;
  if (r.room < 0) return `${held} That is about ${gap} short of the ${level} of 100 line.`;
  return ground === 'retired' ? `${held} You could lose about ${gap} before that drops below ${level} of 100.` : `${held} The ${level} of 100 line is about ${gap} lower.`;
}

/** The sentence above the map after the "fell 30%" button. */
export function fallSentence(before: Reading, after: Reading | null, pin: Pin, level: Level): string {
  const age = wholeAge(before.column);
  if (!after) {
    const { ranOut } = before.column;
    return `After a 30% fall to ${balanceText(pin.balance)} at ${age}: too few lives with money left stood near this balance to count.${ranOut > 0 ? ` ${count(ranOut)} had already run out by then.` : ''}`;
  }
  const head = `After a 30% fall to ${balanceText(pin.balance)} at ${age}: ${ofHundred(after.share).text} held, against ${ofHundred(before.share).text} before it.`;
  if (after.room === null) return head;
  return after.room >= 0 ? `${head} Still about ${roughly(after.room)} above the ${level} of 100 line.` : `${head} That is about ${roughly(after.room)} short of the ${level} of 100 line.`;
}

/** Under the count: how firm it is and what it is based on. */
export function evidence(r: Reading, ground: Ground): string {
  const age = wholeAge(r.column);
  if (r.column.slope !== 'rises') return `From all ${count(r.lives)} lives ${ground === 'retired' ? 'that had stopped' : 'still working'} at ${age}, whatever their balance.`;
  return `${Math.round(100 * r.low)} to ${Math.round(100 * r.high)} of 100 allowing for chance. From ${count(r.lives)} lives with ${balanceText(r.cell.lo)} to ${balanceText(r.cell.hi)} at ${age}.`;
}

/** How the plan decides when work stops, and whether balance matters after that. */
export interface StopRule {
  /** Work stops when savings allow, so a loss while working mostly means working longer. */
  flexible: boolean;
  /** Set when a flexible plan is up against the age by which it stops anyway. */
  latest: number | null;
  /** Odds rise with balance at some age after stopping. */
  matters: boolean;
}

/** The rule as it applies at `age`. Most lives already reaching the latest age leaves no room to work longer. */
export function stopRule(trigger: { type: string; max_age?: number }, age: number, stopAge: number | null, map: FromHereMap): StopRule {
  const latest = trigger.type === 'when_funded' ? (trigger.max_age ?? 70) : Infinity;
  const capped = Number.isFinite(latest) && (age >= latest - 2 || stopAge === null || stopAge >= latest - 1);
  return { flexible: trigger.type === 'when_funded' || trigger.type === 'fixed_number', latest: capped ? latest : null, matters: columnsOf(map, 'retired').some((c) => c.slope === 'rises') };
}

/** What to do with the reading, where that is not obvious. */
export function guidance(r: Reading, ground: Ground, level: Level, rule: StopRule): string | null {
  const { slope, gap } = r.column;
  if (ground === 'working') {
    if (rule.latest !== null) return slope === 'rises' ? `This plan stops work at ${Math.round(rule.latest)} at the latest, so after a loss here working longer may not be possible.` : null;
    if (!rule.flexible) return slope === 'rises' ? 'This plan stops work at a set time whatever the balance, so working longer does not soften a loss here.' : null;
    if (slope === 'falls') return `Lives with more savings stop sooner and have longer to pay for: the best-off fifth hold in ${Math.round(-gap)} fewer lives of 100 than the worst-off fifth.`;
    if (slope === 'flat') return `With less, you would mostly work longer.${rule.matters ? ' The balance matters once you stop.' : ''}`;
    if (slope === 'uneven') return null;
    return 'Read the distance to the line as a description, not as room to fall: after a loss you could still work longer, so it would hurt less than this suggests.';
  }
  if (slope !== 'rises') return null;
  const { at, lo, hi } = r.crossing;
  if (!Number.isFinite(at)) return null;
  const from = Number.isFinite(lo) ? balanceText(lo) : null;
  const to = Number.isFinite(hi) ? balanceText(hi) : null;
  return `The ${level} of 100 line is at ${balanceText(at)} at this age${from && to && from !== to ? ` (${from} to ${to} allowing for chance)` : ''}.`;
}

/**
 * The view's opening sentence: the balance that keeps the odds, early and late in retirement.
 * It starts just after the middle stopping age: the few lives that stop much sooner are an odd
 * sample (sudden windfalls, forced exits) and not what most readers would be standing in.
 */
export function leadSentence(map: FromHereMap, level: Level, stopAge: number | null): string {
  const stopped = columnsOf(map, 'retired');
  if (stopped.length === 0) return 'Too few simulated lives stop work with money left to say how the odds change with a balance.';
  const crossed = stopped.filter((c) => c.slope === 'rises' && Number.isFinite(c.crossings[level].at));
  const steady = crossed.filter((c, i) => crossed[i + 2]?.index === c.index + 2);
  const first = steady.find((c) => stopAge === null || c.age >= stopAge + 1) ?? steady[0];
  const later = first && (crossed.find((c) => c.age >= first.age + 20) ?? crossed[crossed.length - 1]);
  if (first && later && later.age >= first.age + 5) {
    const [a, b] = [balanceText(first.crossings[level].at), balanceText(later.crossings[level].at)];
    return a === b
      ? `Once work stops, keeping the odds above ${level} of 100 takes about ${a} at ${wholeAge(first)}, and still does at ${wholeAge(later)}.`
      : `Once work stops, keeping the odds above ${level} of 100 takes about ${a} at ${wholeAge(first)} and ${b} at ${wholeAge(later)}.`;
  }
  // No line to quote. Say which side of it the map is on, and never let lives that ran out drop from view.
  const side = (c: Column) => (c.slope !== 'rises' ? (Math.min(...c.fifths) >= level / 100 ? 1 : Math.max(...c.fifths) < level / 100 ? -1 : 0) : c.crossings[level].at === -Infinity ? 1 : c.crossings[level].at === Infinity ? -1 : 0);
  const part = (which: number) => stopped.filter((c) => side(c) === which).length / stopped.length;
  const middle = stopped[Math.floor(stopped.length / 2)]!;
  const everyone = middle.lives + middle.ranOut;
  const ranOut = middle.ranOut >= everyone / 100;
  const start = ranOut ? 'Once work stops, and while the money lasts,' : 'Once work stops,';
  const example = `At ${wholeAge(middle)}, ${ofHundred(middle.held).text} lives ${ranOut ? `with money left hold, but ${count(middle.ranOut)} of ${count(everyone)} had already run out` : 'hold'}.`;
  if (part(1) >= 0.8) return `${start} the odds are above ${level} of 100 at nearly every balance on this map. ${example}`;
  if (part(-1) >= 0.8) return `${start} hardly any balance on this map keeps the odds above ${level} of 100. ${example}`;
  return `${start} the odds are above ${level} of 100 only at some ages and balances. ${example}`;
}

/** The sentence above the strip: when knowing your balance tells you most. */
export function tellsSentence(map: FromHereMap): string {
  const stopped = columnsOf(map, 'retired');
  const working = columnsOf(map, 'working');
  const peakOf = (columns: Column[]) => columns.filter((c) => c.slope === 'rises').reduce<Column | null>((best, c) => (best === null || c.gap > best.gap ? c : best), null);
  const most = (c: Column) => `at about ${wholeAge(c)}: the best-off fifth hold in ${Math.round(c.gap)} more lives of 100 than the worst-off fifth.`;
  const peak = peakOf(stopped);
  if (!peak) {
    const earlier = peakOf(working);
    const flat = (columns: Column[]) => columns.every((c) => c.slope === 'flat');
    if (!earlier) {
      if (stopped.length === 0) return 'Too few lives stop with money left to say what a balance means after that.';
      return flat([...stopped, ...working]) ? 'At no age does your balance, by itself, say much about whether the plan holds.' : 'At no age does a bigger balance reliably mean better odds.';
    }
    return `While you work, your balance says most ${most(earlier)} ${stopped.length > 0 ? (flat(stopped) ? 'Once you stop, it says little.' : 'Once you stop, a bigger balance does not reliably mean better odds.') : 'Too few lives stop with money left to say what it means after that.'}`;
  }
  const after = `Once you stop, your balance says most ${most(peak)}`;
  if (working.length === 0) return after;
  const quiet = working.filter((c) => c.slope !== 'rises').length / working.length;
  return quiet > 0.8 ? `While you work, a bigger balance does not mean better odds. ${after}` : quiet < 0.2 ? `Your balance already matters while you work. ${after}` : after;
}
