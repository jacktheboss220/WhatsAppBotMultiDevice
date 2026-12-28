import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogClose = DialogPrimitive.Close;
const DialogTitle = DialogPrimitive.Title;
const DialogDescription = DialogPrimitive.Description;

const Overlay = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    data-overlay
    className={cn('fixed inset-0 z-[200] bg-black/50', className)}
    {...props}
  />
));

// Default: a right-hand side sheet. `centered` is a small top-centred panel (command palette).
const DialogContent = React.forwardRef(({ className, children, centered = false, ...props }, ref) => (
  <DialogPrimitive.Portal>
    <Overlay />
    <DialogPrimitive.Content
      ref={ref}
      aria-describedby={undefined}
      data-sheet={centered ? undefined : ''}
      className={cn(
        'fixed z-[201] overflow-y-auto rounded-xl border border-line-hi bg-s1 shadow-2xl',
        centered
          ? 'left-1/2 top-[16%] w-[calc(100%-2rem)] max-w-[560px] -translate-x-1/2 overflow-hidden'
          : 'inset-y-3 right-3 w-[calc(100%-1.5rem)] max-w-[540px] p-6',
        className,
      )}
      {...props}
    >
      {children}
      {!centered && (
        <DialogPrimitive.Close className='absolute right-4 top-4 rounded-full p-1.5 text-muted transition-colors hover:bg-s3 hover:text-ink'>
          <X className='size-4' />
          <span className='sr-only'>Close</span>
        </DialogPrimitive.Close>
      )}
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
));

export { Dialog, DialogTrigger, DialogClose, DialogContent, DialogTitle, DialogDescription };

// Side drawer (mobile nav), same primitive as Dialog.
export const SheetContent = React.forwardRef(({ className, children, ...props }, ref) => (
  <DialogPrimitive.Portal>
    <Overlay />
    <DialogPrimitive.Content
      ref={ref}
      aria-describedby={undefined}
      className={cn(
        'fixed inset-y-0 left-0 z-[201] flex w-[270px] max-w-[85vw] flex-col overflow-y-auto border-r border-line bg-bg p-3.5 shadow-2xl',
        className,
      )}
      {...props}
    >
      {children}
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
));
