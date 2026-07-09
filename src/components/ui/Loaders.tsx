import React from 'react';
import { Loader } from './Loader';
import { Skeleton } from './Skeleton';

/**
 * Full page loading overlay component with centered spinner
 */
export const FullPageLoader: React.FC = () => {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-50/80 backdrop-blur-sm">
      <Loader size="lg" />
      <span className="mt-4 text-sm font-semibold text-slate-700 animate-pulse">
        Loading PCWyse...
      </span>
    </div>
  );
};

/**
 * Card details placeholder skeleton
 */
export const CardSkeleton: React.FC = () => {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm space-y-4">
      <div className="flex items-center space-x-4">
        <Skeleton className="h-12 w-12 rounded-full" />
        <div className="space-y-2 flex-1">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-3 w-1/4" />
        </div>
      </div>
      <div className="space-y-2 pt-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </div>
    </div>
  );
};

/**
 * Data grid placeholder skeleton
 */
export const TableSkeleton: React.FC<{ rows?: number; cols?: number }> = ({
  rows = 5,
  cols = 4,
}) => {
  return (
    <div className="border border-slate-200 rounded-lg bg-white overflow-hidden shadow-sm space-y-3 p-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-1/4" />
        <Skeleton className="h-8 w-24" />
      </div>
      <div className="space-y-2.5">
        {Array(rows)
          .fill(0)
          .map((_, rIdx) => (
            <div key={rIdx} className="flex items-center justify-between space-x-4 py-2 border-b last:border-b-0">
              {Array(cols)
                .fill(0)
                .map((_, cIdx) => (
                  <Skeleton
                    key={cIdx}
                    className="h-4"
                    style={{ width: `${Math.floor(Math.random() * (100 - 40) + 40)}px` }}
                  />
                ))}
            </div>
          ))}
      </div>
    </div>
  );
};

/**
 * Form element block skeleton
 */
export const FormSkeleton: React.FC = () => {
  return (
    <div className="space-y-4 max-w-md bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
      <Skeleton className="h-6 w-1/3 mb-4" />
      <div className="space-y-2">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-10 w-full" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-full" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-20 w-full" />
      </div>
      <Skeleton className="h-10 w-full mt-6" />
    </div>
  );
};

/**
 * Vertical timeline tracking milestone skeleton
 */
export const TimelineSkeleton: React.FC = () => {
  return (
    <div className="space-y-6 pl-4 border-l border-slate-200 ml-4 py-2">
      {Array(3)
        .fill(0)
        .map((_, idx) => (
          <div key={idx} className="relative space-y-1.5 pl-6">
            <Skeleton className="absolute -left-[27px] top-0.5 h-4 w-4 rounded-full border bg-white" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-2 w-16" />
          </div>
        ))}
    </div>
  );
};
