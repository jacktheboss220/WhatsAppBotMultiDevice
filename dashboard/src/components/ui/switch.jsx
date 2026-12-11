import * as React from 'react';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { cn } from '@/lib/utils';

const Switch = React.forwardRef(({ className, ...props }, ref) => (
  <SwitchPrimitive.Root
    ref={ref}
    className={cn(
      'peer inline-flex h-[22px] w-10 shrink-0 items-center rounded-full border border-line-hi bg-s3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-success/40 data-[state=checked]:bg-success',
      className,
    )}
    {...props}
  >
    <SwitchPrimitive.Thumb className='pointer-events-none block size-4 translate-x-[3px] rounded-full bg-soft shadow transition-transform data-[state=checked]:translate-x-[20px] data-[state=checked]:bg-white' />
  </SwitchPrimitive.Root>
));
Switch.displayName = 'Switch';

export { Switch };
