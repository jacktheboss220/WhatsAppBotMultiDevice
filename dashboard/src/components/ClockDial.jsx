// Clock face for picking an hour (1-12) or a minute: click or drag anywhere on it, or use arrow keys.
const R = 40; // radius of the numbers, in % of the face

export default function ClockDial({ mode, value, onChange, onDone }) {
  const steps = mode === 'hour' ? 12 : 60;
  const wrap = (n) => (mode === 'hour' ? ((n + 11) % 12) + 1 : (n + 60) % 60);
  const angle = (n) => (n / steps) * 2 * Math.PI;
  const at = (n) => ({ left: `${50 + R * Math.sin(angle(n))}%`, top: `${50 - R * Math.cos(angle(n))}%` });

  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left - box.width / 2;
    const y = e.clientY - box.top - box.height / 2;
    const turn = Math.atan2(x, -y) / (2 * Math.PI); // 0 at 12 o'clock, clockwise
    onChange(wrap(Math.round((turn + 1) * steps) % steps));
  };

  return (
    <div
      role='slider'
      tabIndex={0}
      aria-label={mode === 'hour' ? 'Hour' : 'Minute'}
      aria-valuenow={value}
      aria-valuemin={mode === 'hour' ? 1 : 0}
      aria-valuemax={mode === 'hour' ? 12 : 59}
      className='relative mx-auto aspect-square w-64 max-w-full cursor-pointer touch-none select-none rounded-full bg-s2'
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        pick(e);
      }}
      onPointerMove={(e) => e.buttons === 1 && pick(e)}
      onPointerUp={onDone}
      onKeyDown={(e) => {
        const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
        if (step) onChange(wrap(value + step));
        else if (e.key === 'Enter') onDone();
        else return;
        e.preventDefault();
      }}
    >
      {/* hand */}
      <span
        className='pointer-events-none absolute bottom-1/2 left-1/2 w-0.5 origin-bottom -translate-x-1/2 bg-accent'
        style={{ height: `${R}%`, rotate: `${angle(value)}rad` }}
      />
      <span className='pointer-events-none absolute left-1/2 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent' />
      <span className='pointer-events-none absolute size-9 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent' style={at(value)} />
      {Array.from({ length: 12 }, (_, i) => {
        const n = mode === 'hour' ? i + 1 : i * 5;
        return (
          <span
            key={n}
            className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-sm ${n === value ? 'font-semibold text-accent-fg' : 'text-ink'}`}
            style={at(n)}
          >
            {mode === 'hour' ? n : String(n).padStart(2, '0')}
          </span>
        );
      })}
    </div>
  );
}
