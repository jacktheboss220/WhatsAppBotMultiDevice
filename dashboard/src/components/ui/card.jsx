import * as React from 'react';
import { cn } from '@/lib/utils';

const part = (name, base) => {
  const C = React.forwardRef(({ className, ...props }, ref) => (
    <div ref={ref} className={cn(base, className)} {...props} />
  ));
  C.displayName = name;
  return C;
};

const Card = part('Card', 'relative rounded-2xl border border-line bg-s1 text-ink shadow-card');
const CardHeader = part('CardHeader', 'flex flex-col gap-1.5 p-5');
const CardTitle = part('CardTitle', 'font-semibold leading-none tracking-tight');
const CardDescription = part('CardDescription', 'text-sm text-soft');
const CardContent = part('CardContent', 'p-5 pt-0');
const CardFooter = part('CardFooter', 'flex items-center p-5 pt-0');

export { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter };
