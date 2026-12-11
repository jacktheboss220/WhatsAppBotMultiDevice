// Page-level building blocks, built on the shadcn primitives in ./ui/.
// Pages keep importing from here; only the look changed.
import { Loader2, Search } from 'lucide-react';
import { Clock, Users, User, UserX, CheckCircle2, MessageSquare, Settings } from 'lucide-react';
import { Badge as ShBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card as ShCard } from '@/components/ui/card';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input as ShInput, Textarea as ShTextarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

export const cx = cn;

/* ── Layout ─────────────────────────────────────────────────────────────────── */
export function PageHeader({ title, sub, children }) {
  return (
    <div className='mb-6 flex flex-wrap items-start justify-between gap-3'>
      <div>
        <h2 className='text-xl font-semibold tracking-tight 2xl:text-2xl'>{title}</h2>
        {sub && <p className='mt-1 text-[0.82rem] text-soft'>{sub}</p>}
      </div>
      {children && <div className='flex flex-wrap items-center gap-2'>{children}</div>}
    </div>
  );
}

export function Card({ className, children, ...p }) {
  return (
    <ShCard className={cn('p-5', className)} {...p}>
      {children}
    </ShCard>
  );
}

export function CardTitle({ children, sub, right }) {
  return (
    <div className='mb-4 flex items-center justify-between gap-2'>
      <div>
        <p className='text-[0.92rem] font-semibold'>{children}</p>
        {sub && <p className='mt-0.5 text-xs text-muted'>{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function ChartTitle({ children }) {
  return <p className='mb-4 text-[0.88rem] font-semibold'>{children}</p>;
}

export function SectionLabel({ children, className }) {
  return (
    <p
      className={cn(
        'mb-2.5 mt-6 text-[0.7rem] font-semibold uppercase tracking-widest text-muted',
        className,
      )}
    >
      {children}
    </p>
  );
}

export function StatGrid({ children, className }) {
  return (
    <div
      className={cn(
        'mb-6 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]',
        className,
      )}
    >
      {children}
    </div>
  );
}

// Pages pass emoji; the common ones render as icons, anything else shows as given.
const STAT_ICONS = {
  '⏱': Clock,
  '👥': Users,
  '👤': User,
  '🚫': UserX,
  '✅': CheckCircle2,
  '💬': MessageSquare,
  '⚙️': Settings,
};

export function StatCard({ icon, value, label, color = 'text-ink' }) {
  const Icon = STAT_ICONS[icon];
  return (
    <ShCard className='flex items-center gap-3.5 px-[18px] py-4 transition hover:-translate-y-1 hover:border-line-hi'>
      {icon && (
        <span className='grid size-10 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent'>
          {Icon ? <Icon className='size-5' /> : <span className='text-xl'>{icon}</span>}
        </span>
      )}
      <div className='min-w-0'>
        <strong className={cn('block text-[1.45rem] font-semibold leading-none tabular-nums', color)}>
          {value ?? '—'}
        </strong>
        <span className='mt-1.5 block text-[0.7rem] font-medium uppercase tracking-wider text-muted'>
          {label}
        </span>
      </div>
    </ShCard>
  );
}

/* ── Controls ───────────────────────────────────────────────────────────────── */
const BTN = {
  primary: {},
  ghost: { variant: 'outline' },
  danger: { variant: 'dangerOutline' },
  sm: { variant: 'secondary', size: 'sm' },
  smDanger: { variant: 'dangerOutline', size: 'sm' },
  smAccent: { variant: 'soft', size: 'sm' },
};

export function Btn({ variant = 'primary', className, children, ...p }) {
  return (
    <Button className={className} {...BTN[variant]} {...p}>
      {children}
    </Button>
  );
}

export function Chip({ active, children, ...p }) {
  return (
    <button
      className={cn(
        'whitespace-nowrap rounded-full border px-3 py-[5px] text-xs font-medium transition',
        active
          ? 'border-accent/30 bg-accent/10 text-accent'
          : 'border-line bg-s1 text-soft hover:bg-s2 hover:text-ink',
      )}
      {...p}
    >
      {children}
    </button>
  );
}

export function Chips({ children }) {
  return <div className='mb-4 flex flex-wrap gap-1.5'>{children}</div>;
}

const BADGE = {
  public: 'bg-success/10 text-success',
  group: 'bg-accent/10 text-accent',
  admin: 'bg-purple/10 text-purple',
  owner: 'bg-warning/10 text-warning',
  on: 'bg-success/10 text-success',
  off: 'bg-s2 text-muted',
  err: 'bg-danger/10 text-danger',
};

export function Badge({ tone = 'off', children, className }) {
  return (
    <ShBadge
      variant='secondary'
      className={cn('rounded-full text-[0.67rem] uppercase tracking-wide', BADGE[tone], className)}
    >
      {children}
    </ShBadge>
  );
}

// Keeps the old checkbox-style API: onChange receives { target: { checked } }.
export function Toggle({ checked, onChange }) {
  return (
    <Switch checked={checked} onCheckedChange={(c) => onChange({ target: { checked: c } })} />
  );
}

export const Input = ShInput;
export const Textarea = ({ className, ...p }) => (
  <ShTextarea className={cn('min-h-[120px]', className)} {...p} />
);

export function Field({ label, hint, children, className }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label className='text-[0.72rem] font-semibold uppercase tracking-wider text-soft'>
        {label}{' '}
        {hint && <span className='font-normal normal-case tracking-normal text-muted'>{hint}</span>}
      </Label>
      {children}
    </div>
  );
}

export function SearchInput({ className, ...p }) {
  return (
    <div className={cn('relative w-56 max-w-full 2xl:w-72', className)}>
      <Search className='pointer-events-none absolute left-3 top-2.5 size-4 text-muted' />
      <ShInput className='rounded-full pl-9' {...p} />
    </div>
  );
}

/* ── Feedback / states ──────────────────────────────────────────────────────── */
export function Spinner({ size = 'size-6', className }) {
  return <Loader2 className={cn('animate-spin text-accent', size, className)} />;
}

// Page-shaped placeholder instead of a lone spinner.
export const Loading = () => (
  <div className='flex flex-col gap-4'>
    <Skeleton className='h-7 w-48' />
    <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className='h-[74px] rounded-xl' />
      ))}
    </div>
    <Skeleton className='h-64 rounded-xl' />
  </div>
);
export const Empty = ({ children }) => (
  <p className='p-12 text-center text-[0.84rem] text-muted'>{children}</p>
);
export const ErrorState = ({ children }) => (
  <p className='p-12 text-center text-[0.84rem] text-danger'>{children}</p>
);

export function ErrorBox({ children, className }) {
  return (
    <div
      className={cn(
        'rounded-md border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-[0.8rem] text-danger',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function ProgressBar({ pct, tone = 'bg-accent', className }) {
  return (
    <div className={cn('h-[5px] overflow-hidden rounded-full bg-s3', className)}>
      <div
        className={cn('h-full rounded-full transition-[width] duration-500', tone)}
        style={{ width: `${Math.min(pct, 100)}%` }}
      />
    </div>
  );
}

export const Code = ({ className, children }) => (
  <code className={cn('rounded bg-s2 px-1.5 py-0.5 font-mono text-[0.74rem]', className)}>
    {children}
  </code>
);
export const Jid = ({ children, className }) => (
  <span className={cn('break-all font-mono text-[0.66rem] text-muted', className)}>{children}</span>
);

/* ── Table ──────────────────────────────────────────────────────────────────── */
export const TableWrap = ({ children }) => (
  <div className='overflow-auto rounded-2xl border border-line bg-s1 shadow-lg'>{children}</div>
);
export const Table = ({ children }) => (
  <table className='w-full min-w-[560px] border-collapse'>{children}</table>
);
export const Th = ({ className, children, ...p }) => (
  <th
    className={cn(
      'whitespace-nowrap bg-s2/60 px-4 py-3 text-left text-[0.68rem] font-semibold uppercase tracking-wider text-muted 2xl:text-xs',
      className,
    )}
    {...p}
  >
    {children}
  </th>
);
export const Tr = ({ className, children, ...p }) => (
  <tr className={cn('border-t border-line transition-colors hover:bg-s2/60', className)} {...p}>
    {children}
  </tr>
);
export const Td = ({ className, children, ...p }) => (
  <td className={cn('px-4 py-2.5 align-middle text-[0.83rem] 2xl:text-[0.9rem]', className)} {...p}>
    {children}
  </td>
);

/* ── Modal ──────────────────────────────────────────────────────────────────── */
// Pages mount a Modal only while it is open, so it is always open here; Radix handles Esc / overlay click.
export function Modal({ onClose, maxWidth = 'max-w-[540px]', children }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={maxWidth}>{children}</DialogContent>
    </Dialog>
  );
}

// onClose unused: DialogContent already renders the close button.
export function ModalHeader({ title, sub }) {
  return (
    <div className='mb-4 min-w-0 pr-6'>
      <DialogTitle className='mb-1 text-base font-semibold'>{title}</DialogTitle>
      {sub}
    </div>
  );
}
