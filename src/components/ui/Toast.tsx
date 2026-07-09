/* eslint-disable react-refresh/only-export-components */
import React from 'react';
import { useToastStore } from '@/store/useToastStore';
import { cn } from '@/lib/utils';

export const ToastContainer: React.FC = () => {
  const toasts = useToastStore((state) => state.toasts);
  const removeToast = useToastStore((state) => state.removeToast);

  if (toasts.length === 0) return null;

  const bgTypes = {
    success: 'bg-success border-success text-white shadow-success/10',
    danger: 'bg-danger border-danger text-white shadow-danger/10',
    warning: 'bg-warning border-warning text-white shadow-warning/10',
    info: 'bg-primary border-primary text-white shadow-primary/10',
  };

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col space-y-2 w-full max-w-sm pointer-events-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cn(
            'flex items-center justify-between border px-4 py-3 rounded-lg shadow-lg pointer-events-auto animate-slide-in-right',
            bgTypes[toast.type]
          )}
          role="alert"
        >
          <span className="text-sm font-semibold">{toast.message}</span>
          <button
            onClick={() => removeToast(toast.id)}
            className="ml-4 text-white/80 hover:text-white focus:outline-none"
            aria-label="Close alert"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      ))}
    </div>
  );
};

export { toast } from '@/store/useToastStore';
