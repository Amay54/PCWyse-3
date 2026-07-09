import React from 'react';
import { ToastContainer } from '@/components/ui/Toast';

export const PublicLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <main className="flex-1 flex items-center justify-center p-4">
        {children}
      </main>
      <ToastContainer />
    </div>
  );
};
