// The map: age across, savings up (log scale), and lines joining the balances from which
// the same share of simulated lives went on to hold. The pin is the reader: drag it, click
// the map, or use the arrow keys. Blank paper means too few lives came there to say.
import { memo, useId, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { moneyCompact } from '@/ui';
import { AgeAxis, ChartFrame, PlotClip, SvgLayer, linearScale, spreadLabels, textWidth, useFrame, withAlpha, type Scale, type TimeAxis } from '@/ui/charts';
import { LEVELS, columnsOf, type Column, type FromHereMap, type Ground, type Level, type Pin, type Reading } from './model';
import { balanceText, roughly } from './text';

/** One simulated life laid over the map. */
export interface OverlayLife {
  title: string;
  /** Investable assets by year index. */
  investable: number[];
  /** Year index at which work stops; null when it never does or is not known yet. */
  stops: number | null;
}

export interface OddsMapProps {
  map: FromHereMap;
  ground: Ground;
  level: Level;
  time: TimeAxis;
  /** Visible ages. */
  domain: [number, number];
  /** Log2 dollars. */
  balances: [number, number];
  pin: Pin;
  /** Where the pin was before a "fell 30%" test. */
  before: Pin | null;
  reading: Reading | null;
  life: OverlayLife | null;
  onMove: (pin: Pin) => void;
  /** The takeaway, read out as the pin's value. */
  sentence: string;
}

/** Neighbouring columns that pass a test, as runs: an area or a line is drawn per run. */
function runs(columns: (Column | null)[], test: (c: Column) => boolean): Column[][] {
  const out: Column[][] = [];
  let run: Column[] = [];
  for (const c of [...columns, null]) {
    if (c && test(c)) run.push(c);
    else if (run.length) {
      out.push(run);
      run = [];
    }
  }
  return out;
}

const point = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** The space between two heights along a run, half a year wider at each end so single years still show. */
function area(run: Column[], x: Scale, y: Scale, lower: (c: Column) => number, upper: (c: Column) => number): string {
  const half = (x(1) - x(0)) / 2;
  const edge = (f: (c: Column) => number) => {
    const pts = run.map((c): [number, number] => [x(c.age), y(f(c))]);
    const [a, b] = [pts[0]!, pts[pts.length - 1]!];
    return [[a[0] - half, a[1]] as [number, number], ...pts, [b[0] + half, b[1]] as [number, number]];
  };
  return `M${[...edge(upper), ...edge(lower).reverse()].map((p) => point(...p)).join('L')}Z`;
}

const TICKS = [1e3, 1e4, 2e4, 5e4, 1e5, 2e5, 5e5, 1e6, 2e6, 5e6, 1e7, 2e7, 5e7, 1e8];

interface GroundLayerProps {
  map: FromHereMap;
  ground: Ground;
  level: Level;
  time: TimeAxis;
  life: OverlayLife | null;
  x: Scale;
  y: Scale;
}

/** Everything that does not move with the pin. */
const GroundLayer = memo(
  function GroundLayer({ map, ground, level, time, life, x, y }: GroundLayerProps) {
    const { plot, theme, width } = useFrame();
    const hatch = `hatch-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
    const narrow = width < 560;
    const all = map[ground];
    const drawn = columnsOf(map, ground);
    const within = (c: Column, v: number) => Math.max(c.lo, Math.min(c.hi, v));
    const rising = runs(all, (c) => c.slope === 'rises');
    const level3 = runs(all, (c) => c.slope !== 'rises');
    const color = theme.baseline.median;
    const ends = LEVELS.flatMap((l) => {
      const longest = runs(all, (c) => c.slope === 'rises' && Number.isFinite(c.crossings[l].at) && c.crossings[l].at > c.lo && c.crossings[l].at <= y.domain[1]).sort((a, b) => b.length - a.length)[0];
      const last = longest && longest.length >= 3 ? longest[longest.length - 1]! : null;
      if (!last || last.age > x.domain[1] || last.age < x.domain[0]) return [];
      return [{ level: l, x: x(last.age), y: y(last.crossings[l].at) }];
    });
    const labelY = spreadLabels(
      ends.map((e) => e.y),
      13,
      plot.y + 6,
      plot.bottom - 4,
    );
    const halo = { stroke: theme.surface, strokeWidth: 3, paintOrder: 'stroke', strokeLinejoin: 'round' } as const;
    const middle = drawn.filter((c) => c.age >= x.domain[0] && c.age <= x.domain[1] && c.median < y.domain[1]);
    const named = middle[Math.floor(middle.length * 0.72)];
    const flat = level3.sort((a, b) => b.length - a.length)[0];
    const flatNote = 'more is not safer here';
    const before = drawn[0] ? x(drawn[0].age) - plot.x : 0;
    const after = drawn.length ? plot.right - x(drawn[drawn.length - 1]!.age) : 0;
    return (
      <SvgLayer>
        <defs>
          <pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke={theme.ink.tertiary} strokeWidth="1" opacity="0.45" />
          </pattern>
        </defs>
        <PlotClip>
          {rising.map((run) => (
            <g key={run[0]!.index}>
              <path d={area(run, x, y, (c) => c.lo, (c) => c.hi)} fill={withAlpha(theme.sequential[0]!, 0.5)} />
              {([95, 85, 70, 50] as const).map((l, step) => (
                <path key={l} d={area(run, x, y, (c) => c.lo, (c) => within(c, c.crossings[l].at))} fill={theme.sequential[step]} />
              ))}
            </g>
          ))}
          {level3.map((run) => (
            <g key={run[0]!.index}>
              <path d={area(run, x, y, (c) => c.lo, (c) => c.hi)} fill={theme.grid} />
              <path d={area(run, x, y, (c) => c.lo, (c) => c.hi)} fill={`url(#${hatch})`} />
            </g>
          ))}
        </PlotClip>
        {TICKS.filter((t) => Math.log2(t) >= y.domain[0] && Math.log2(t) <= y.domain[1]).map((t) => (
          <g key={t}>
            <line x1={plot.x} x2={plot.right} y1={y(Math.log2(t))} y2={y(Math.log2(t))} stroke={theme.axis} strokeWidth={1} opacity={0.5} shapeRendering="crispEdges" />
            <text x={plot.x - 8} y={y(Math.log2(t)) + 3.5} textAnchor="end" fontSize={11} fill={theme.label}>
              {moneyCompact(t)}
            </text>
          </g>
        ))}
        <text x={0} y={plot.y - 10} fontSize={11} fill={theme.label}>
          {narrow ? 'Savings, today’s dollars (log scale)' : 'Savings you can spend, today’s dollars (log scale: each step up is about double)'}
        </text>
        <PlotClip>
          {LEVELS.flatMap((l) =>
            runs(all, (c) => c.slope === 'rises' && Number.isFinite(c.crossings[l].at) && c.crossings[l].at > c.lo)
              .filter((run) => run.length >= 3)
              .map((run) => (
                <g key={`${l}-${run[0]!.index}`}>
                  <path d={area(run, x, y, (c) => within(c, c.crossings[l].lo), (c) => within(c, c.crossings[l].hi))} fill={color} opacity={l === level ? 0.28 : 0.14} />
                  <path d={`M${run.map((c) => point(x(c.age), y(c.crossings[l].at))).join('L')}`} fill="none" stroke={color} strokeWidth={l === level ? 2.25 : 1} opacity={l === level ? 1 : 0.75} />
                </g>
              )),
          )}
          {middle.length > 1 && <path d={`M${middle.map((c) => point(x(c.age), y(c.median))).join('L')}`} fill="none" stroke={theme.ink.secondary} strokeWidth={1.25} opacity={0.75} />}
        </PlotClip>
        {life && (
          <PlotClip>
            {lifePieces(life, time, x, y).map((p) => (
              <g key={String(p.stopped)} fill="none" strokeLinejoin="round">
                <path d={p.d} stroke={theme.surface} strokeWidth={5} opacity={0.75} />
                <path d={p.d} stroke={theme.semantic.cool} strokeWidth={p.stopped ? 2.5 : 1.25} />
              </g>
            ))}
          </PlotClip>
        )}
        <g fontSize={11} fill={theme.ink.primary}>
          {ends.map((e, i) => (
            <text key={e.level} x={e.x + 8} y={(labelY[i] ?? e.y) + 4} fontWeight={e.level === level ? 650 : 450} {...halo}>
              {narrow ? e.level : `${e.level} of 100`}
            </text>
          ))}
          {named && (
            <text x={x(named.age)} y={y(named.median) - 7} textAnchor="middle" fill={theme.ink.secondary} {...halo}>
              middle life
            </text>
          )}
          {flat && flat.length > 4 && textWidth(flatNote, 11) < plot.width - 8 && (
            <text
              x={Math.max(plot.x + textWidth(flatNote, 11) / 2 + 4, Math.min(plot.right - textWidth(flatNote, 11) / 2 - 4, x(flat[Math.floor(flat.length / 2)]!.age)))}
              y={Math.max(plot.y + 14, y(Math.min(y.domain[1], Math.max(...flat.map((c) => c.hi)))) - 7)}
              textAnchor="middle"
              {...halo}
            >
              {flatNote}
            </text>
          )}
          {ground === 'retired' && !life && before > 90 && (
            <text x={plot.x + before / 2} y={plot.y + plot.height * 0.2} textAnchor="middle" fill={theme.ink.tertiary}>
              <tspan>too few lives</tspan>
              <tspan x={plot.x + before / 2} dy="14">
                had stopped yet
              </tspan>
            </text>
          )}
          {ground === 'working' && !life && after > 90 && (
            <text x={plot.right - after / 2} y={plot.y + plot.height * 0.4} textAnchor="middle" fill={theme.ink.tertiary}>
              <tspan>too few lives</tspan>
              <tspan x={plot.right - after / 2} dy="14">
                still working
              </tspan>
            </text>
          )}
        </g>
        <AgeAxis x={x} time={time} />
      </SvgLayer>
    );
  },
  // The scales are rebuilt every render; what they map is what matters.
  (a, b) => a.map === b.map && a.ground === b.ground && a.level === b.level && a.time === b.time && a.life?.investable === b.life?.investable && a.life?.stops === b.life?.stops && a.x.domain.join() === b.x.domain.join() && a.x.range.join() === b.x.range.join() && a.y.domain.join() === b.y.domain.join() && a.y.range.join() === b.y.range.join(),
);

/** The two pieces of a life: while working (thin) and after stopping (heavier). It ends when the money or the life does. */
function lifePieces(life: OverlayLife, time: TimeAxis, x: Scale, y: Scale): { d: string; stopped: boolean }[] {
  const end = life.investable.findIndex((v, i) => i > 0 && v <= 0);
  const last = end < 0 ? life.investable.length - 1 : end;
  const pts = life.investable.slice(0, last + 1).map((v, i) => point(x(time.ages[i] ?? 0), y(Math.max(y.domain[0], Math.log2(Math.max(1, v))))));
  const stop = life.stops === null ? last : Math.min(last, Math.max(0, life.stops));
  return [
    { d: pts.slice(0, stop + 1), stopped: false },
    { d: pts.slice(stop), stopped: true },
  ]
    .filter((p) => p.d.length > 1)
    .map((p) => ({ d: `M${p.d.join('L')}`, stopped: p.stopped }));
}

function PinLayer({ ground, time, pin, before, reading, life, onMove, sentence, x, y }: OddsMapProps & { x: Scale; y: Scale }) {
  const { plot, theme, width } = useFrame();
  const surface = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const narrow = width < 560;
  const px = x(time.ages[pin.index] ?? 0);
  const py = Math.min(plot.bottom, Math.max(plot.y, y(pin.balance)));
  const line = reading && reading.room !== null && reading.crossing.at > reading.column.lo ? y(reading.crossing.at) : null;
  const room = reading?.room ?? 0;
  const amount = roughly(room);
  const long = room < 0 ? `short by ${amount}` : `${ground === 'retired' ? 'room to fall' : 'above the line by'} ${amount}`;
  const short = room < 0 ? `short ${amount}` : ground === 'retired' ? `room ${amount}` : `${amount} above`;
  const [spaceLeft, spaceRight] = [px - 13 - plot.x, plot.right - px - 13];
  const label = textWidth(long, 13) <= Math.max(spaceLeft, spaceRight) ? long : short;
  const labelWidth = textWidth(label, 13);
  const leftward = labelWidth > spaceRight && spaceLeft > spaceRight;
  const labelX = Math.max(2, Math.min(width - labelWidth - 2, leftward ? px - 13 - labelWidth : px + 13));
  const labelY = line === null ? 0 : Math.abs(line - py) < 28 ? Math.min(plot.bottom - 6, Math.max(line, py) + 20) : (line + py) / 2 + 4;

  const moveTo = (e: PointerEvent | React.MouseEvent) => {
    const box = surface.current?.getBoundingClientRect();
    if (!box) return;
    onMove({ index: time.indexAt(x.invert(e.clientX - box.left + plot.x)), balance: y.invert(e.clientY - box.top + plot.y) });
  };
  const start = (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    dragging.current = true;
    press.current = { x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const drag = (e: PointerEvent) => {
    const p = press.current;
    if (!dragging.current || !p) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 3) p.moved = true;
    if (p.moved) moveTo(e);
  };
  const stop = () => {
    dragging.current = false;
  };
  // The pin's grab area is wider than its dot. A tap in it but beside the dot places the pin, as it would anywhere else.
  const releasePin = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const beside = Math.hypot(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2) > 10;
    if (dragging.current && !press.current?.moved && beside) moveTo(e);
    stop();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!step) return;
    e.preventDefault();
    const by = e.shiftKey ? 5 : 1;
    // About 5% of the balance per press.
    onMove({ index: pin.index + step[0]! * by, balance: pin.balance + step[1]! * 0.07 * by });
  };
  const halo = { stroke: theme.surface, strokeWidth: 4, paintOrder: 'stroke', strokeLinejoin: 'round' } as const;

  return (
    <>
      <SvgLayer>
        <line x1={px} x2={px} y1={plot.y} y2={plot.bottom} stroke={theme.ink.tertiary} strokeWidth={1} opacity={0.6} />
        {before && (
          <>
            <circle cx={x(time.ages[before.index] ?? 0)} cy={y(before.balance)} r={7} fill={theme.surface} stroke={theme.ink.primary} strokeWidth={1.5} strokeDasharray="3 2" />
            <text x={x(time.ages[before.index] ?? 0) - 13} y={y(before.balance) + 4} textAnchor="end" fontSize={11} fill={theme.ink.primary} {...halo}>
              before
            </text>
          </>
        )}
        {line !== null && line >= plot.y && line <= plot.bottom && (
          <>
            <line x1={px} x2={px} y1={py} y2={line} stroke={theme.ink.primary} strokeWidth={3} />
            <line x1={px - 7} x2={px + 7} y1={line} y2={line} stroke={theme.ink.primary} strokeWidth={2.5} />
            <text x={labelX} y={labelY} fontSize={13} fontWeight={650} fill={theme.ink.primary} {...halo}>
              {label}
            </text>
          </>
        )}
        <circle cx={px} cy={py} r={9} fill={theme.semantic.accent} stroke={theme.surface} strokeWidth={2.5} />
      </SvgLayer>
      {/* The mouse can grab anywhere. A finger drags the pin itself or taps a spot, so the page still scrolls. */}
      <div
        ref={surface}
        data-testid="from-here-surface"
        className="cursor-crosshair"
        style={{ position: 'absolute', left: plot.x, top: plot.y, width: plot.width, height: plot.height, touchAction: 'pan-y' }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse') return;
          start(e);
          if (e.button === 0) moveTo(e);
        }}
        onPointerMove={drag}
        onPointerUp={stop}
        onPointerCancel={stop}
        onClick={moveTo}
      />
      <div
        role="slider"
        tabIndex={0}
        data-testid="from-here-pin"
        aria-label="You are here. Left and right change the age, up and down change the savings."
        aria-orientation="horizontal"
        aria-valuemin={Math.floor(time.domain[0])}
        aria-valuemax={Math.floor(time.domain[1])}
        aria-valuenow={Math.floor(time.ages[pin.index] ?? 0)}
        aria-valuetext={sentence}
        className="cursor-grab rounded-full active:cursor-grabbing"
        style={{ position: 'absolute', left: px - 22, top: py - 22, width: 44, height: 44, touchAction: 'none' }}
        onPointerDown={start}
        onPointerMove={drag}
        onPointerUp={releasePin}
        onPointerCancel={stop}
        onKeyDown={onKeyDown}
      />
      {narrow && life && <span className="sr-only">{life.title} is drawn over the map.</span>}
    </>
  );
}

export function OddsMap(props: OddsMapProps) {
  const { map, ground, level, time, domain, balances } = props;
  return (
    <ChartFrame
      height={(w) => (w < 560 ? 380 : 500)}
      margin={{ top: 26, right: 66, bottom: 36, left: 52 }}
      aria-label={`Of the simulated lives at each age and balance, how many held. ${ground === 'retired' ? 'Lives that had stopped work' : 'Lives still working'}. ${balanceText(balances[0])} to ${balanceText(balances[1])}.`}
    >
      {({ plot }) => {
        const x = linearScale(domain, [plot.x, plot.right]);
        const y = linearScale(balances, [plot.bottom, plot.y]);
        return (
          <>
            <GroundLayer map={map} ground={ground} level={level} time={time} life={props.life} x={x} y={y} />
            <PinLayer {...props} x={x} y={y} />
          </>
        );
      }}
    </ChartFrame>
  );
}
