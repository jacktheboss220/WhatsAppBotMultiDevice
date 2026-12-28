import * as React from 'react';
import { Command as CommandPrimitive } from 'cmdk';
import { Search } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

const Command = React.forwardRef(({ className, ...props }, ref) => (
  <CommandPrimitive ref={ref} className={cn('flex w-full flex-col overflow-hidden', className)} {...props} />
));

const CommandDialog = ({ children, ...props }) => (
  <Dialog {...props}>
    <DialogContent centered>
      <DialogTitle className='sr-only'>Command palette</DialogTitle>
      <Command className='[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted'>
        {children}
      </Command>
    </DialogContent>
  </Dialog>
);

const CommandInput = React.forwardRef(({ className, ...props }, ref) => (
  <div className='flex items-center gap-2 border-b border-line px-4'>
    <Search className='size-4 shrink-0 text-muted' />
    <CommandPrimitive.Input
      ref={ref}
      className={cn('h-14 w-full bg-transparent text-sm text-ink outline-none placeholder:text-muted', className)}
      {...props}
    />
  </div>
));

const CommandList = (props) => (
  <CommandPrimitive.List className='max-h-[320px] overflow-y-auto p-1.5' {...props} />
);
const CommandEmpty = (props) => (
  <CommandPrimitive.Empty className='py-8 text-center text-sm text-muted' {...props} />
);
const CommandGroup = (props) => <CommandPrimitive.Group {...props} />;
const CommandItem = ({ className, ...props }) => (
  <CommandPrimitive.Item
    className={cn(
      'flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-sm text-soft data-[selected=true]:bg-s2 data-[selected=true]:text-ink [&_svg]:size-4',
      className,
    )}
    {...props}
  />
);

export { Command, CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem };
