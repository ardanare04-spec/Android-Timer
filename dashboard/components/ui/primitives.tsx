import * as React from 'react';
import { cn } from '@/lib/utils';

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-xl border border-border bg-card text-white shadow-sm',
        className
      )}
      {...props}
    />
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
      primary: 'bg-accent hover:bg-accent-hover text-white',
      secondary: 'bg-neutral-800 hover:bg-neutral-700 text-white',
      danger: 'bg-red-600/90 hover:bg-red-600 text-white',
      ghost: 'hover:bg-neutral-800 text-neutral-300',
      outline: 'border border-border hover:bg-neutral-800 text-neutral-200',
    };
    const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-8 px-3 text-xs',
      md: 'h-9 px-4 text-sm',
      lg: 'h-11 px-6 text-base',
    };

    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'flex h-9 w-full rounded-lg border border-border bg-[#0B0B0B] px-3 py-1 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-accent',
      className
    )}
    {...props}
  />
));
Input.displayName = 'Input';

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  tone?: 'green' | 'red' | 'orange' | 'neutral';
}) {
  const tones = {
    green: 'bg-green-500/15 text-status-online border-green-500/30',
    red: 'bg-red-500/15 text-status-offline border-red-500/30',
    orange: 'bg-orange-500/15 text-accent border-orange-500/30',
    neutral: 'bg-neutral-800 text-neutral-300 border-neutral-700',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium',
        tones[tone]
      )}
    >
      {children}
    </span>
  );
}
