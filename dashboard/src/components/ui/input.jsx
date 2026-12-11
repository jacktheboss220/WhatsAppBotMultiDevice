import * as React from 'react';
import { cn } from '@/lib/utils';

const field =
  'w-full rounded-md border border-line-hi bg-s2 px-3 text-sm text-ink shadow-sm transition-colors placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50';

const Input = React.forwardRef(({ className, type, ...props }, ref) => (
  <input ref={ref} type={type} className={cn(field, 'h-9 py-1', className)} {...props} />
));
Input.displayName = 'Input';

const Textarea = React.forwardRef(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(field, 'min-h-[80px] py-2 resize-y', className)} {...props} />
));
Textarea.displayName = 'Textarea';

export { Input, Textarea };
