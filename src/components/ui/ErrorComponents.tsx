import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from './Button';
import { cn } from '@/lib/utils';

export interface ErrorComponentProps {
  onRetry?: () => void;
  className?: string;
}

export const Error401: React.FC<ErrorComponentProps> = ({ className }) => {
  return (
    <div className={cn("flex flex-col items-center justify-center min-h-[400px] p-6 text-center bg-white border border-slate-200 rounded-lg shadow-sm", className)}>
      <h1 className="text-6xl font-extrabold text-primary">401</h1>
      <h2 className="text-xl font-bold text-slate-800 mt-2">Authentication Required</h2>
      <p className="text-sm text-neutral mt-1 max-w-sm">
        Your login session has expired or is invalid. Please sign in again.
      </p>
      <Link to="/login" className="mt-4">
        <Button size="sm">Go to Sign In</Button>
      </Link>
    </div>
  );
};

export const Error403: React.FC<ErrorComponentProps> = ({ className }) => {
  return (
    <div className={cn("flex flex-col items-center justify-center min-h-[400px] p-6 text-center bg-white border border-slate-200 rounded-lg shadow-sm", className)}>
      <h1 className="text-6xl font-extrabold text-danger">403</h1>
      <h2 className="text-xl font-bold text-slate-800 mt-2">Access Denied</h2>
      <p className="text-sm text-neutral mt-1 max-w-sm">
        You do not possess the required user roles to access this dashboard.
      </p>
      <Link to="/" className="mt-4">
        <Button size="sm" variant="outline">Back to Home</Button>
      </Link>
    </div>
  );
};

export const Error404: React.FC<ErrorComponentProps> = ({ className }) => {
  return (
    <div className={cn("flex flex-col items-center justify-center min-h-[400px] p-6 text-center bg-white border border-slate-200 rounded-lg shadow-sm", className)}>
      <h1 className="text-6xl font-extrabold text-slate-700">404</h1>
      <h2 className="text-xl font-bold text-slate-800 mt-2">Page Not Found</h2>
      <p className="text-sm text-neutral mt-1 max-w-sm">
        The resource you are looking for has been relocated or does not exist.
      </p>
      <Link to="/" className="mt-4">
        <Button size="sm">Back to Home</Button>
      </Link>
    </div>
  );
};

export const Error500: React.FC<ErrorComponentProps> = ({ onRetry, className }) => {
  return (
    <div className={cn("flex flex-col items-center justify-center min-h-[400px] p-6 text-center bg-white border border-slate-200 rounded-lg shadow-sm", className)}>
      <h1 className="text-6xl font-extrabold text-danger">500</h1>
      <h2 className="text-xl font-bold text-slate-800 mt-2">Internal Server Error</h2>
      <p className="text-sm text-neutral mt-1 max-w-sm">
        Our backend services encountered an unexpected crash.
      </p>
      {onRetry ? (
        <Button size="sm" className="mt-4" onClick={onRetry}>
          Try Again
        </Button>
      ) : (
        <Link to="/" className="mt-4">
          <Button size="sm" variant="outline">Back to Home</Button>
        </Link>
      )}
    </div>
  );
};

export const OfflineMode: React.FC<ErrorComponentProps> = ({ onRetry, className }) => {
  return (
    <div className={cn("flex flex-col items-center justify-center min-h-[300px] p-6 text-center bg-amber-50 border border-amber-200 rounded-lg shadow-sm", className)}>
      <div className="text-warning mb-3">
        <svg className="h-10 w-10 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M18.364 5.636a9 9 0 010 12.728m0 0l-2.829-2.829m2.829 2.829L21 21M15.536 8.464a5 5 0 010 7.072m0 0l-2.829-2.829m-4.243 2.829a4.978 4.978 0 01-1.414-3.536 4.978 4.978 0 011.414-3.536m0 0L8.536 11.5M3 3l18 18"
          />
        </svg>
      </div>
      <h2 className="text-lg font-bold text-amber-800">Connection Offline</h2>
      <p className="text-xs text-amber-700 mt-1 max-w-sm">
        It looks like you are not connected to the internet. Live sync status updates are paused.
      </p>
      {onRetry && (
        <Button size="sm" variant="outline" className="mt-4 border-amber-300 hover:bg-amber-100" onClick={onRetry}>
          Retry Connection
        </Button>
      )}
    </div>
  );
};
