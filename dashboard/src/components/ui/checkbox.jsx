import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import { Check } from 'lucide-react';

export const Checkbox = (props) => (
  <CheckboxPrimitive.Root
    className='grid size-4 shrink-0 place-items-center rounded border border-line-hi data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=checked]:text-accent-fg'
    {...props}
  >
    <CheckboxPrimitive.Indicator>
      <Check className='size-3' />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
);
