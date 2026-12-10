import { useMemo, useRef, useState, type PointerEvent } from 'react';

export interface ChartPoint {
  /** label shown in the readout for this point, e.g. "vor 2 Std." */
  label: string;
  value: number;
}

interface ChartProps {
  title: string;
  points: ChartPoint[];
  format: (v: number) => string;
  /** CSS colour of the series (single series – no legend needed). */
  color: string;
  kind?: 'line' | 'bar';
  /** Fixed y-range (e.g. 0 … 1 for percentages); otherwise from the data incl. 0. */
  domain?: [number, number];
  testId?: string;
  empty?: string;
}

const W = 320;
const H = 112;
const PAD_T = 8;
const PAD_B = 6;

/**
 * Small, dependency-free SVG chart for phones. Touch or move over it to read a
 * value; without interaction the latest value is shown (no hover required).
 */
export function Chart({ title, points, format, color, kind = 'line', domain, testId, empty }: ChartProps) {
  const [sel, setSel] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const geo = useMemo(() => {
    if (points.length === 0) return null;
    let lo = domain ? domain[0] : Math.min(0, ...points.map((p) => p.value));
    let hi = domain ? domain[1] : Math.max(0, ...points.map((p) => p.value));
    if (hi - lo < 1e-9) hi = lo + 1;
    const pad = domain ? 0 : (hi - lo) * 0.08;
    hi += pad;
    if (lo < 0) lo -= pad;
    const n = points.length;
    const step = W / Math.max(1, kind === 'bar' ? n : n - 1);
    const x = (i: number) => (kind === 'bar' ? step * (i + 0.5) : n === 1 ? W / 2 : i * step);
    const y = (v: number) => PAD_T + (1 - (v - lo) / (hi - lo)) * (H - PAD_T - PAD_B);
    return { lo, hi, step, x, y, zero: y(0) };
  }, [points, domain, kind]);

  if (!geo || points.length === 0) {
    return (
      <figure className="chart" data-testid={testId}>
        <figcaption className="chart__head">
          <span className="chart__title">{title}</span>
        </figcaption>
        <p className="chart__empty">{empty ?? 'Noch keine Daten – der Verlauf füllt sich, während das Skigebiet läuft.'}</p>
      </figure>
    );
  }

  const index = sel ?? points.length - 1;
  const current = points[index];

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const fx = ((e.clientX - rect.left) / rect.width) * W;
    const i = kind === 'bar' ? Math.floor(fx / geo.step) : Math.round(fx / geo.step);
    setSel(Math.max(0, Math.min(points.length - 1, i)));
  };

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${geo.x(i).toFixed(1)},${geo.y(p.value).toFixed(1)}`).join(' ');
  const area = `${line} L${geo.x(points.length - 1).toFixed(1)},${geo.zero.toFixed(1)} L${geo.x(0).toFixed(1)},${geo.zero.toFixed(1)} Z`;
  const barW = Math.max(2, Math.min(28, geo.step - 2));

  return (
    <figure className="chart" data-testid={testId}>
      <figcaption className="chart__head">
        <span className="chart__title">{title}</span>
        <span className="chart__readout">
          <span className="chart__when">{current.label}</span> <strong>{format(current.value)}</strong>
        </span>
      </figcaption>
      <svg
        ref={ref}
        className="chart__svg"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${title}: aktuell ${format(points[points.length - 1].value)}`}
        onPointerDown={pick}
        onPointerMove={(e) => (e.buttons || e.pointerType === 'mouse' ? pick(e) : undefined)}
        onPointerLeave={() => setSel(null)}
      >
        <line className="chart__zero" x1={0} x2={W} y1={geo.zero} y2={geo.zero} />
        {kind === 'line' ? (
          <>
            <path d={area} fill={color} opacity={0.14} />
            <path d={line} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </>
        ) : (
          points.map((p, i) => {
            const top = Math.min(geo.y(p.value), geo.zero);
            const h = Math.max(1, Math.abs(geo.y(p.value) - geo.zero));
            return <rect key={i} x={geo.x(i) - barW / 2} y={top} width={barW} height={h} rx={2} fill={color} opacity={i === index ? 1 : 0.7} />;
          })
        )}
        <line className="chart__cursor" x1={geo.x(index)} x2={geo.x(index)} y1={0} y2={H} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="chart__axis">
        <span>{points[0].label}</span>
        <span>{points[points.length - 1].label}</span>
      </div>
    </figure>
  );
}
