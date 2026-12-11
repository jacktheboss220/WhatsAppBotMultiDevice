import { cn } from '@/lib/utils';

// Initials circle; no image source exists for WhatsApp contacts here.
export default function Avatar({ name = '', className }) {
  const initials = name.replace(/@.*/, '').trim().slice(0, 2).toUpperCase() || '?';
  return (
    <span
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-full bg-accent/15 text-xs font-semibold text-accent',
        className,
      )}
    >
      {initials}
    </span>
  );
}
