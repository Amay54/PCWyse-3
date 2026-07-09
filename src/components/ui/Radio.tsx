import React, { forwardRef } from 'react';
import { cn } from '@/lib/utils';

export interface RadioProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  error?: string;
}

export const Radio = forwardRef<HTMLInputElement, RadioProps>(
  ({ className, label, error, ...props }, ref) => {
    return (
      <div className="flex flex-col space-y-1">
        <label className="flex items-center space-x-2 cursor-pointer select-none">
          <input
            type="radio"
            className={cn(
              'h-4 w-4 border-slate-300 text-primary focus:ring-primary focus:ring-offset-2',
              className
            )}
            ref={ref}
            {...props}
          />
          {label && <span className="text-sm font-medium text-slate-700">{label}</span>}
        </label>
        {error && <span className="text-xs text-danger">{error}</span>}
      </div>
    );
  }
);

Radio.displayName = 'Radio';
