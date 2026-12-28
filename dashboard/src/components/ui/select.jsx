import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

// Radix forbids an item with value '', so '' travels as this stand-in.
const NONE = '__none__';

// options: [[value, label], ...]
export function Select({ value, onChange, options, className, ...props }) {
  return (
    <SelectPrimitive.Root value={value || NONE} onValueChange={(v) => onChange(v === NONE ? '' : v)}>
      <SelectPrimitive.Trigger
        className={cn(
          'flex h-9 items-center justify-between gap-2 rounded-lg border border-line-hi px-3 text-sm text-ink [&>span:first-child]:truncate',
          className,
        )}
        {...props}
      >
        <SelectPrimitive.Value />
        <ChevronDown className='size-4 shrink-0 text-muted' />
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position='popper'
          sideOffset={6}
          className='z-[202] max-h-64 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-line-hi bg-s1 text-ink shadow-2xl'
        >
          <SelectPrimitive.Viewport className='p-1.5'>
            {options.map(([v, label]) => (
              <SelectPrimitive.Item
                key={v || NONE}
                value={v || NONE}
                className='flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-sm outline-none data-[highlighted]:bg-s2'
              >
                <SelectPrimitive.ItemText>{label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator>
                  <Check className='size-4' />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
