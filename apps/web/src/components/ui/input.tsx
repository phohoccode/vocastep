import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const inputVariants = cva(
  'w-full min-w-0 rounded-control border border-input bg-transparent transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
  {
    variants: {
      size: {
        default: 'h-11 min-h-11 px-3.5 py-2 text-sm leading-normal',
        sm: 'h-9 min-h-9 px-3 py-1 text-xs leading-normal rounded-[min(var(--radius-md),10px)]',
        lg: 'h-12 min-h-12 px-4 py-2.5 text-base leading-normal',
      },
    },
    defaultVariants: {
      size: 'default',
    },
  },
);

export type InputProps = Omit<React.ComponentProps<'input'>, 'size'> &
  VariantProps<typeof inputVariants>;

function Input({ className, type, size = 'default', ...props }: InputProps) {
  // Native radios keep platform keyboard/touch behavior inside the CEFR fieldset.
  if (type === 'radio')
    return <input type={type} className={className} {...props} />;
  return (
    <input
      type={type}
      data-slot="input"
      data-size={size}
      className={cn(inputVariants({ size }), className)}
      {...props}
    />
  );
}

export { Input, inputVariants };
