import React from 'react';
import { cn } from '@/lib/utils';

export interface TimelineItem {
  id: string;
  title: string;
  description?: string;
  timestamp: string;
  isActive?: boolean;
  icon?: React.ReactNode;
}

export interface TimelineProps {
  items: TimelineItem[];
  className?: string;
}

export const Timeline: React.FC<TimelineProps> = ({ items, className }) => {
  return (
    <div className={cn('relative border-l border-slate-200 ml-3 space-y-6 py-2', className)}>
      {items.map((item) => (
        <div key={item.id} className="relative pl-6">
          {/* Dot */}
          <span
            className={cn(
              'absolute -left-[11px] top-1 flex h-5 w-5 items-center justify-center rounded-full border bg-white transition-colors',
              item.isActive
                ? 'border-primary text-primary shadow-sm shadow-primary/20'
                : 'border-slate-300 text-slate-400'
            )}
          >
            {item.icon ? (
              <span className="h-3 w-3 flex items-center justify-center">{item.icon}</span>
            ) : (
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  item.isActive ? 'bg-primary' : 'bg-slate-300'
                )}
              />
            )}
          </span>
          
          {/* Content */}
          <div className="flex flex-col space-y-1">
            <h4
              className={cn(
                'text-sm font-semibold leading-none',
                item.isActive ? 'text-primary' : 'text-slate-800'
              )}
            >
              {item.title}
            </h4>
            {item.description && (
              <p className="text-xs text-neutral leading-normal mt-0.5">
                {item.description}
              </p>
            )}
            <span className="text-[10px] font-medium text-slate-400">
              {item.timestamp}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
};
