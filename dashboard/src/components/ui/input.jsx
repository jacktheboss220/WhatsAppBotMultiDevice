import * as React from 'react';
import { cn } from '@/lib/utils';

const field =
  'w-full rounded-lg border border-line-hi bg-transparent px-3 text-sm text-ink transition placeholder:text-muted focus-visible:border-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-50';

const Input = React.forwardRef(({ className, type, ...props }, ref) => (
  <input ref={ref} type={type} className={cn(field, 'h-9 py-1', className)} {...props} />
));
Input.displayName = 'Input';

const Textarea = React.forwardRef(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(field, 'min-h-[80px] py-2 resize-y', className)} {...props} />
));
Textarea.displayName = 'Textarea';

export { Input, Textarea };
