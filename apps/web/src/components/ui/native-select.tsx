import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { ChevronDownIcon } from 'lucide-react';

const nativeSelectVariants = cva(
  'w-full min-w-0 appearance-none rounded-control border border-input bg-transparent transition-colors outline-none select-none selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30 dark:hover:bg-input/50 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
  {
    variants: {
      size: {
        default: 'h-11 min-h-11 py-2 pl-3.5 pr-8 text-sm leading-normal',
        sm: 'h-9 min-h-9 py-1 pl-2.5 pr-7 text-xs leading-normal rounded-[min(var(--radius-md),10px)]',
        lg: 'h-12 min-h-12 py-2.5 pl-4 pr-9 text-base leading-normal',
      },
    },
    defaultVariants: {
      size: 'default',
    },
  },
);

type NativeSelectProps = Omit<React.ComponentProps<'select'>, 'size'> &
  VariantProps<typeof nativeSelectVariants> & {
    wrapperClassName?: string;
  };

function NativeSelect({
  className,
  wrapperClassName,
  size = 'default',
  ...props
}: NativeSelectProps) {
  return (
    <div
      className={cn(
        'group/native-select relative w-full min-w-0 has-[select:disabled]:opacity-50',
        wrapperClassName,
      )}
      data-slot="native-select-wrapper"
      data-size={size}
    >
      <select
        data-slot="native-select"
        data-size={size}
        className={cn(nativeSelectVariants({ size }), className)}
        {...props}
      />
      <ChevronDownIcon
        className={cn(
          'pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground select-none',
          size === 'sm' ? 'right-2 size-3.5' : 'right-2.5 size-4',
        )}
        aria-hidden="true"
        data-slot="native-select-icon"
      />
    </div>
  );
}

function NativeSelectOption({
  className,
  ...props
}: React.ComponentProps<'option'>) {
  return (
    <option
      data-slot="native-select-option"
      className={cn('bg-[Canvas] text-[CanvasText]', className)}
      {...props}
    />
  );
}

function NativeSelectOptGroup({
  className,
  ...props
}: React.ComponentProps<'optgroup'>) {
  return (
    <optgroup
      data-slot="native-select-optgroup"
      className={cn('bg-[Canvas] text-[CanvasText]', className)}
      {...props}
    />
  );
}

export {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
  nativeSelectVariants,
};
