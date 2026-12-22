// From here: "I am this old and have this much. Am I still all right, and how far could
// it fall before I should act?" Every other view looks out from today; this one lets the
// reader stand at any later age and balance and counts what became of the simulated lives
// that stood there. Reads only `summary.standing`, so it refines with the run.
import { useMemo, useState, type ReactNode } from 'react';
import type { Summary } from '@/engine/output-types';
import { useProfileStore } from '@/state/profile-store';
import { navigateToLife, type LifePick } from '@/state/route';
import { Button, EmptyState, NumberInput, SegmentedControl, Select, count } from '@/ui';
import { ChartCard, Legend, ChartSyncProvider, ofHundred, summaryTime, useChartTheme, type TableData } from '@/ui/charts';
import { useTrace } from '../life-stories/useTrace';
import { Sharpness, ViewSkeleton } from '../outcomes/shared';
import type { ViewProps } from '../types';
import { OddsMap, type OverlayLife } from './OddsMap';
import { TellsStrip, stripTable, useStripLegend } from './TellsStrip';
import { balanceDomain, buildMap, columnsOf, defaultPin, readPin, type FromHereMap, type Ground, type Level, type Pin } from './model';
import { evidence, fallSentence, guidance, leadSentence, pinSentence, roughly, stopRule, tellsSentence } from './text';

const FALL = 0.3;
const LIVES: { why: LifePick; title: string }[] = [
  { why: 'p10', title: 'An unlucky life' },
  { why: 'median', title: 'A middling life' },
  { why: 'p90', title: 'A lucky life' },
  { why: 'failing', title: 'A life that ran short' },
];

/** 100 dots, as many filled as lives held. */
function HundredDots({ share }: { share: number }) {
  const theme = useChartTheme();
  const filled = Math.round(share * 100);
  return (
    <svg viewBox="0 0 100 100" className="w-28" aria-hidden>
      {Array.from({ length: 100 }, (_, i) => (
        <circle key={i} cx={5 + (i % 10) * 10} cy={5 + Math.floor(i / 10) * 10} r={3.2} fill={i < filled ? theme.ink.primary : 'none'} stroke={i < filled ? 'none' : theme.ink.tertiary} strokeWidth={1} />
      ))}
    </svg>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-xs text-ink-2">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

function mapTable(map: FromHereMap, ground: Ground): TableData {
  return {
    caption: `Lives ${ground === 'retired' ? 'that had stopped work' : 'still working'}, by age and savings, and how many of them held`,
    columns: [
      { key: 'age', label: 'Age' },
      { key: 'from', label: 'Savings from', format: roughly },
      { key: 'to', label: 'to', format: roughly },
      { key: 'lives', label: 'Lives that stood here' },
      { key: 'held', label: 'Held' },
      { key: 'share', label: 'Held, of 100' },
    ],
    rows: columnsOf(map, ground).flatMap((c) => c.cells.map((x) => ({ age: Math.floor(c.age), from: Math.round(2 ** x.lo), to: Math.round(2 ** x.hi), lives: x.lives, held: x.held, share: Math.round((x.held / x.lives) * 1000) / 10 }))),
  };
}

/** The reader's spot, kept as an age: year positions shift when the plan's first person or start changes. */
interface Spot {
  age: number;
  /** Log2 dollars. */
  balance: number;
}

/** A spot belongs to one household, so opening another starts afresh. */
export default function FromHereView(props: ViewProps) {
  const household = useProfileStore((s) => s.meta?.id);
  return <FromHere key={household} {...props} />;
}

function FromHere({ profile, summary: latest, run, pool }: ViewProps) {
  const [chosenGround, setGround] = useState<Ground>('retired');
  const [level, setLevel] = useState<Level>(85);
  const [pins, setPins] = useState<Record<Ground, Spot | null>>({ working: null, retired: null });
  const [before, setBefore] = useState<Spot | null>(null);
  const [lifeWhy, setLifeWhy] = useState<LifePick | 'none'>('none');

  // Every re-run first reports a few dozen lives, far too few for a map. Until there are enough,
  // the last map that could be drawn stays up, dimmed, so an edit does not blank the page.
  const running = run.status === 'running' || run.status === 'queued';
  const latestMap = useMemo(() => (latest ? buildMap(latest) : null), [latest]);
  const [kept, setKept] = useState<{ summary: Summary; map: FromHereMap } | null>(null);
  const has = (m: FromHereMap | null | undefined, g: Ground) => !!m && columnsOf(m, g).length > 0;
  const hasAny = (m: FromHereMap | null | undefined) => has(m, 'retired') || has(m, 'working');
  // Good enough to show: draws the chosen lives, or anything at all if the last map did not draw them either.
  const usable = has(latestMap, chosenGround) || (hasAny(latestMap) && !has(kept?.map, chosenGround));
  const finished = run.status === 'done';
  if (latest && latestMap && kept?.summary !== latest && (usable || finished)) setKept({ summary: latest, map: latestMap });
  const waiting = !finished && latest !== null && !usable && hasAny(kept?.map);
  const summary = waiting ? kept!.summary : latest;
  const map = waiting ? kept!.map : latestMap;
  const dimmed = run.stale || waiting;

  const time = useMemo(() => (summary ? summaryTime(summary) : null), [summary]);
  const balances = useMemo(() => (map ? balanceDomain(map) : null), [map]);
  const legend = useStripLegend();

  const lives = useMemo(
    () =>
      LIVES.flatMap((l) => {
        const pick = summary?.picks.find((p) => p.label === l.why);
        const path = summary?.pick_paths.find((p) => p.path_index === pick?.path_index);
        return path && path.investable.length > 1 ? [{ ...l, path: path.path_index, investable: path.investable }] : [];
      }),
    [summary],
  );
  const life = lives.find((l) => l.why === lifeWhy) ?? null;
  const trace = useTrace(pool, profile, run.seed, life?.path ?? null);

  if (!summary || !time || !map || !balances) return running ? <ViewSkeleton /> : null;

  const drawn = { working: columnsOf(map, 'working'), retired: columnsOf(map, 'retired') };
  const other: Ground = chosenGround === 'retired' ? 'working' : 'retired';
  if (running && drawn.working.length + drawn.retired.length === 0) return <ViewSkeleton />;
  const ground = drawn[chosenGround].length > 0 || drawn[other].length === 0 ? chosenGround : other;
  const columns = drawn[ground];
  const stopAge = summary.headline.median_retirement_age;

  const header = (lead: string) => (
    <header>
      <div className="flex min-h-5 flex-wrap items-center gap-2">
        <p className="eyebrow">Some years from now I am this old and have this much. Am I still all right?</p>
        <Sharpness run={run} summary={summary} />
      </div>
      <p data-testid="from-here-lead" className="mt-3 max-w-[46rem] text-2xl font-medium tracking-tight text-pretty text-ink-1 @4xl:text-[1.75rem] @4xl:leading-[2.25rem]">
        {lead}
      </p>
      <p className="mt-3 max-w-[46rem] text-xs leading-relaxed text-pretty text-ink-3">
        {count(summary.paths)} lives simulated. Savings means cash and investments you can spend, without the home, in today’s dollars. Ages are {profile.household.people[0]?.name ? `${profile.household.people[0].name}’s` : 'the first person’s'}.
      </p>
    </header>
  );

  const within = (index: number) => Math.min(columns[columns.length - 1]!.index, Math.max(columns[0]!.index, index));
  const place = (spot: Spot): Pin => ({ index: within(time.indexAt(spot.age)), balance: spot.balance });
  const spotOf = (p: Pin): Spot => ({ age: time.ages[p.index] ?? time.ages[0] ?? 0, balance: p.balance });
  const chosen = pins[ground];
  const pin = columns.length === 0 ? null : chosen ? place(chosen) : defaultPin(map, ground, time.ages, stopAge);
  if (!pin)
    return (
      <div className="@container mx-auto max-w-[76rem] pb-10 pt-7">
        {header('Too few lives have been simulated to map the odds yet.')}
        <EmptyState icon="info" title="This map needs more lives" className="mt-10">
          It counts what became of the lives that stood at each age and balance, so it needs a few thousand of them. Pick a larger number of lives at the top of the page.
        </EmptyState>
      </div>
    );

  const move = (next: Pin) => {
    setPins((p) => ({ ...p, [ground]: spotOf({ index: within(next.index), balance: Math.min(balances[1], Math.max(balances[0], next.balance)) }) }));
    setBefore(null);
  };
  const choose = (g: Ground) => {
    setGround(g);
    setBefore(null);
  };

  const age = time.ages[pin.index] ?? time.ages[0] ?? 0;
  const reading = readPin(map, ground, pin, level);
  // The 30% test belongs to lives that have stopped. An edit can leave none of those to show.
  const beforePin = ground === 'retired' && before ? place(before) : null;
  const earlier = beforePin && readPin(map, ground, beforePin, level);
  const sentence = earlier ? fallSentence(earlier, reading, pin, level) : pinSentence(reading, ground, pin, age, level);
  const column = map[ground][pin.index];
  const hint = reading && guidance(reading, ground, level, stopRule(profile.retirement.trigger, age, stopAge, map));
  const canFall = ground === 'retired' && (before !== null || reading?.column.slope === 'rises');
  const domain: [number, number] = [time.domain[0], Math.max(...drawn.working.map((c) => c.age), ...drawn.retired.map((c) => c.age)) + 0.5];

  const stops = trace.trace && trace.path === life?.path ? (trace.trace.scalars.find((s) => s.scalar === 'retirement_age')?.value ?? null) : null;
  const overlay: OverlayLife | null = life && { title: life.title, investable: life.investable, stops: stops === null ? null : time.indexAt(stops) };

  return (
    <ChartSyncProvider>
      <div className="@container mx-auto max-w-[76rem] pb-10 pt-7">
        {header(leadSentence(map, level, stopAge))}

        <ChartCard
          className="mt-10"
          title="Where you stand, and what became of the lives that stood there"
          takeaway={sentence}
          caption={
            <>
              Along each line the same number of lives held; stronger colour means fewer. Held means the plan held to the end of that life. Lives at one spot differ in markets, health and home, so this is their average, and it assumes you go on following this plan. Shading beside a line is its sampling error, which does not cover the model being wrong. Blank areas had fewer than 100 lives.
              {column && column.ranOut > 0 ? ` Not on the map: ${count(column.ranOut)} ${ground === 'retired' ? 'stopped' : 'working'} lives that had already run out of money by ${Math.floor(age)}.` : ''}
            </>
          }
          controls={
            <>
              <SegmentedControl
                aria-label="Which lives"
                size="sm"
                value={ground}
                onChange={choose}
                options={(['retired', 'working'] as const).filter((g) => drawn[g].length > 0).map((g) => ({ value: g, label: g === 'retired' ? 'Stopped work' : 'Still working' }))}
              />
              <span className="flex items-center gap-2 text-xs text-ink-2">
                Stay above
                <SegmentedControl aria-label="Line to stay above, in lives of 100" size="sm" value={String(level)} onChange={(v) => setLevel(Number(v) as Level)} options={['70', '85', '95'].map((v) => ({ value: v, label: v }))} />
                of 100
              </span>
              {lives.length > 0 && (
                <Select
                  aria-label="Lay one life over the map"
                  className="w-44"
                  value={life ? lifeWhy : 'none'}
                  onChange={setLifeWhy}
                  options={[{ value: 'none', label: 'Follow one life…' }, ...lives.map((l) => ({ value: l.why, label: l.title }))]}
                />
              )}
            </>
          }
          table={() => mapTable(map, ground)}
          filename="odds-from-here"
          explain={{ context: () => ({ age: Math.floor(age), work: ground === 'retired' ? 'stopped' : 'still working', savings: Math.round(2 ** pin.balance), line: `${level} of 100`, share_held: reading?.share ?? null, room_to_line: reading?.room == null ? null : Math.round(reading.room), what_balance_says: reading?.column.slope ?? null, lives: reading?.lives ?? 0 }) }}
          dimmed={dimmed}
        >
          <div className="grid grid-cols-1 gap-x-8 gap-y-6 @3xl:grid-cols-[minmax(0,1fr)_15rem]">
            <OddsMap map={map} ground={ground} level={level} time={time} domain={domain} balances={balances} pin={pin} before={beforePin} reading={reading} life={overlay} onMove={move} sentence={sentence} />
            <div data-testid="from-here-readout" className="grid content-start gap-4 @lg:grid-cols-2 @3xl:grid-cols-1">
              <div>
                {reading ? (
                  <>
                    <p className="mb-3 text-ink-2">
                      <span className="num text-3xl font-semibold tracking-tight text-ink-1">{ofHundred(reading.share).n}</span> of {ofHundred(reading.share).of} lives held
                    </p>
                    <HundredDots share={reading.share} />
                    <p className="mt-3 text-xs leading-relaxed text-pretty text-ink-2">{evidence(reading, ground)}</p>
                  </>
                ) : (
                  <p className="text-sm text-ink-2">Too few lives stood at this spot to count. Move the pin back onto the coloured ground.</p>
                )}
              </div>
              <div className="space-y-3">
                <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
                  <Field label="Age">
                    <NumberInput aria-label="Age" kind="integer" commit="blur" value={Math.floor(age)} onChange={(v) => v !== null && move({ index: time.ages.reduce((best, a, i) => (Math.abs(Math.floor(a) - v) < Math.abs(Math.floor(time.ages[best]!) - v) ? i : best), 0), balance: pin.balance })} />
                  </Field>
                  <Field label="Savings">
                    <NumberInput aria-label="Savings" kind="money" commit="blur" step={10_000} min={1_000} value={Math.round(2 ** pin.balance / 1_000) * 1_000} onChange={(v) => v !== null && v > 0 && move({ index: pin.index, balance: Math.log2(v) })} />
                  </Field>
                </div>
                {canFall && (
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      if (beforePin) return move(beforePin);
                      setBefore(spotOf(pin));
                      setPins((p) => ({ ...p, retired: spotOf({ index: pin.index, balance: pin.balance + Math.log2(1 - FALL) }) }));
                    }}
                  >
                    {before ? 'Put it back' : 'What if it fell 30%?'}
                  </Button>
                )}
                {hint && <p className="text-xs leading-relaxed text-pretty text-ink-2">{hint}</p>}
                {life && (
                  <p className="text-xs leading-relaxed text-pretty text-ink-2">
                    The blue line is life #{life.path}: {life.why === 'failing' ? 'the middle one of those that ran out of money, by when' : `ranked ${life.why === 'p10' ? '10th' : life.why === 'p90' ? '90th' : '50th'} of 100 by wealth at the end`}. It gets heavier once work stops.{' '}
                    <button type="button" className="font-medium text-accent-ink hover:underline" onClick={() => navigateToLife(life.path, life.why)}>
                      Read this life
                    </button>
                  </p>
                )}
              </div>
            </div>
          </div>
        </ChartCard>

        <ChartCard
          className="mt-14"
          title="How much your balance tells you, by age"
          takeaway={tellsSentence(map)}
          caption="At each age, lives are ranked by savings and split into fifths. The line is how many more lives of 100 hold in the best-off fifth than in the worst-off fifth, with its 95% interval. Near zero, knowing your balance tells you little."
          table={() => stripTable(map)}
          filename="how-much-your-balance-tells-you"
          explain={{ context: () => ({ peak: drawn.retired.reduce<{ age: number; gap: number } | null>((best, c) => (best === null || c.gap > best.gap ? { age: Math.floor(c.age), gap: Math.round(c.gap) } : best), null) }) }}
          dimmed={dimmed}
        >
          <TellsStrip map={map} time={time} domain={domain} />
          <div data-chart-legend className="mt-2">
            <Legend items={legend} />
          </div>
        </ChartCard>
      </div>
    </ChartSyncProvider>
  );
}
