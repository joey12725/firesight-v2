// How much knowing your balance tells you, by age: lives of 100 that hold among the
// best-off fifth, less the worst-off fifth. One line for lives still working, one for
// lives that have stopped. Near zero, the balance is no guide.
import { AgeAxis, ChartFrame, Cursor, SvgLayer, TipNote, TipRow, TipTitle, ValueAxis, linearScale, useChartTheme, type LegendItem, type TableData, type TimeAxis } from '@/ui/charts';
import { count } from '@/ui';
import type { Column, FromHereMap, Ground } from './model';

const NAME: Record<Ground, string> = { working: 'Still working', retired: 'Stopped' };
const GROUNDS: Ground[] = ['retired', 'working'];

export function useStripLegend(): LegendItem[] {
  const theme = useChartTheme();
  return [
    { key: 'retired', label: NAME.retired, color: theme.status.retired_on_plan, swatch: 'line' },
    { key: 'working', label: NAME.working, color: theme.status.working, swatch: 'line' },
  ];
}

const signed = (v: number) => (Math.round(v) === 0 ? '0' : `${v < 0 ? '−' : ''}${Math.abs(Math.round(v))}`);

export function TellsStrip({ map, time, domain }: { map: FromHereMap; time: TimeAxis; domain: [number, number] }) {
  const all = [...map.working, ...map.retired].filter((c): c is Column => c !== null);
  const lo = Math.min(-14, ...all.map((c) => c.gap - c.gapError));
  const hi = Math.max(30, ...all.map((c) => c.gap + c.gapError));
  const first = time.indexAt(domain[0]);
  const last = time.indexAt(domain[1]);
  return (
    <ChartFrame height={200} margin={{ top: 26, right: 66, bottom: 36, left: 52 }} aria-label="How many more lives of 100 hold among the best-off fifth than the worst-off fifth, by age">
      {({ plot, theme }) => {
        const x = linearScale(domain, [plot.x, plot.right]);
        const y = linearScale([lo, hi], [plot.bottom, plot.y]);
        const color = { retired: theme.status.retired_on_plan, working: theme.status.working };
        // Consecutive years only: a break in the data is a break in the line.
        const pieces = GROUNDS.flatMap((g) => {
          const out: { ground: Ground; run: Column[] }[] = [];
          for (const c of map[g].slice(first, last + 1)) {
            const open = out[out.length - 1];
            if (!c) continue;
            if (open && open.run[open.run.length - 1]!.index === c.index - 1) open.run.push(c);
            else out.push({ ground: g, run: [c] });
          }
          return out;
        });
        return (
          <>
            <SvgLayer>
              <ValueAxis y={y} format={signed} count={4} title="More lives of 100 that hold, best-off fifth over worst-off" />
              <AgeAxis x={x} time={time} rule={false} />
              {pieces.map(({ ground, run }) => (
                <g key={`${ground}-${run[0]!.index}`}>
                  <path d={`M${[...run.map((c) => [c.age, c.gap + c.gapError]), ...[...run].reverse().map((c) => [c.age, c.gap - c.gapError])].map(([a, v]) => `${x(a!).toFixed(1)} ${y(v!).toFixed(1)}`).join('L')}Z`} fill={color[ground]} opacity={0.2} />
                  <path d={`M${run.map((c) => `${x(c.age).toFixed(1)} ${y(c.gap).toFixed(1)}`).join('L')}`} fill="none" stroke={color[ground]} strokeWidth={2} />
                </g>
              ))}
            </SvgLayer>
            <Cursor
              count={last - first + 1}
              xOf={(k) => x(time.ages[first + k] ?? 0)}
              label="How much your balance tells you, by age"
              describe={(k) => {
                const parts = GROUNDS.flatMap((g) => {
                  const c = map[g][first + k];
                  return c ? [`${NAME[g].toLowerCase()}: ${signed(c.gap)} more of 100`] : [];
                });
                return `Age ${Math.floor(time.ages[first + k] ?? 0)}: ${parts.join('; ') || 'too few lives to say'}.`;
              }}
              tooltip={(k) => {
                const i = first + k;
                return (
                  <>
                    <TipTitle detail={String(time.years[i])}>Age {Math.floor(time.ages[i] ?? 0)}</TipTitle>
                    {GROUNDS.map((g) => {
                      const c = map[g][i];
                      return <TipRow key={g} color={color[g]} label={NAME[g]} value={c ? `${signed(c.gap)} ± ${Math.round(c.gapError)}` : 'too few lives'} strong />;
                    })}
                    <TipNote>
                      {GROUNDS.flatMap((g) => {
                        const c = map[g][i];
                        return c ? [`${count(c.lives)} ${NAME[g].toLowerCase()}`] : [];
                      }).join(', ')}
                    </TipNote>
                  </>
                );
              }}
            />
          </>
        );
      }}
    </ChartFrame>
  );
}

export function stripTable(map: FromHereMap): TableData {
  return {
    caption: 'Lives of 100 that hold among the worst-off and best-off fifth by balance, by age',
    columns: [
      { key: 'age', label: 'Age' },
      { key: 'ground', label: 'Work', align: 'left' },
      { key: 'lives', label: 'Lives' },
      { key: 'worst', label: 'Worst-off fifth, of 100' },
      { key: 'best', label: 'Best-off fifth, of 100' },
      { key: 'gap', label: 'Difference' },
      { key: 'error', label: '± (95%)' },
    ],
    rows: GROUNDS.flatMap((g) =>
      map[g].flatMap((c) =>
        c ? [{ age: Math.floor(c.age), ground: NAME[g], lives: c.lives, worst: Math.round(c.fifths[0]! * 1000) / 10, best: Math.round(c.fifths[4]! * 1000) / 10, gap: Math.round(c.gap * 10) / 10, error: Math.round(c.gapError * 10) / 10 }] : [],
      ),
    ),
  };
}
