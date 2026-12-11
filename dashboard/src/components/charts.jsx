import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

// Tiny inline trend line; no axes, just shape.
export function Sparkline({ values, className }) {
  if (!values?.length || values.every((v) => !v)) return null;
  const max = Math.max(...values, 1);
  const w = 100;
  const h = 28;
  const pts = values.map((v, i) => [(i / (values.length - 1 || 1)) * w, h - 2 - (v / max) * (h - 4)]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio='none' className={cn('h-7 w-full', className)}>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill='currentColor' opacity='0.12' />
      <path d={line} fill='none' stroke='currentColor' strokeWidth='1.5' vectorEffect='non-scaling-stroke' />
    </svg>
  );
}

// +12% / -5% vs a previous value.
export function Delta({ now, before }) {
  if (before == null) return null;
  if (!before && !now) return <Minus className='size-3.5 text-muted' />;
  const pct = before ? Math.round(((now - before) / before) * 100) : 100;
  const up = pct >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn('inline-flex items-center text-xs font-medium', up ? 'text-success' : 'text-danger')}>
      <Icon className='size-3.5' />
      {Math.abs(pct)}%
    </span>
  );
}

// days x 24 grid; cell opacity scales with that hour's message count.
export function Heatmap({ days }) {
  const max = Math.max(...days.flatMap((d) => d.hours), 1);
  return (
    <div className='overflow-x-auto'>
      <div className='min-w-[560px]'>
        <div className='mb-1 ml-14 grid gap-[3px] text-[0.6rem] text-muted' style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}>
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className='text-center'>
              {h % 3 === 0 ? h : ''}
            </span>
          ))}
        </div>
        {days.map((d) => (
          <div key={d.date} className='mb-[3px] flex items-center gap-2'>
            <span className='w-12 shrink-0 text-right text-[0.65rem] text-muted'>{d.date.slice(5)}</span>
            <div className='grid flex-1 gap-[3px]' style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}>
              {d.hours.map((n, h) => (
                <div
                  key={h}
                  title={`${d.date} ${String(h).padStart(2, '0')}:00 — ${n} msgs`}
                  className='h-[18px] rounded-[3px] bg-s2'
                  style={n ? { backgroundColor: `color-mix(in srgb, var(--accent) ${Math.max(14, Math.round((n / max) * 100))}%, transparent)` } : undefined}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export const NoTrendData = () => (
  <p className='p-10 text-center text-[0.84rem] text-muted'>
    No per-day data yet. Counting started when this version was deployed, so charts fill in as the bot
    receives messages.
  </p>
);
