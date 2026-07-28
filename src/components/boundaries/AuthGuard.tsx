import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

import { supabase } from '@/lib/supabase';

interface AuthGuardProps {
  children: React.ReactNode;
}

export const AuthGuard: React.FC<AuthGuardProps> = ({ children }) => {
  const { isAuthenticated, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Phase 5 & 6: Block unapproved technicians and delivery partners from entering dashboard
  const status = profile ? ((profile as any).account_status || (profile as any).accountStatus) : null;
  if (
    profile &&
    ['technician', 'delivery_partner'].includes(profile.role) &&
    status &&
    status !== 'Approved' &&
    status !== 'Active'
  ) {
    const isPending = status === 'Pending';
    const isRejected = status === 'Rejected';

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900 p-4 text-slate-100">
        <div className="max-w-md w-full bg-slate-800 border border-slate-700 rounded-2xl p-8 shadow-2xl text-center space-y-5">
          <div className="w-16 h-16 rounded-full mx-auto flex items-center justify-center text-3xl bg-slate-700/80 border border-slate-600">
            {isPending ? '⏳' : isRejected ? '❌' : '🚫'}
          </div>

          <div>
            <h2 className="text-xl font-extrabold">
              {isPending
                ? 'Application Under Review'
                : isRejected
                ? 'Application Declined'
                : 'Account Suspended'}
            </h2>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
              {isPending
                ? 'Your operating profile application has been submitted and is currently undergoing administrative verification by the PCWyse Operations Team.'
                : isRejected
                ? `Your application was declined during document verification. Reason: "${(profile as any).rejection_reason || 'Document verification incomplete.'}"`
                : 'Your operating account has been suspended by a system administrator.'}
            </p>
          </div>

          <div className="p-4 bg-slate-900/80 rounded-xl border border-slate-700/80 text-left text-xs space-y-1">
            <p><strong className="text-slate-400">Applicant:</strong> {profile.full_name}</p>
            <p><strong className="text-slate-400">Role:</strong> <span className="capitalize">{profile.role.replace(/_/g, ' ')}</span></p>
            <p><strong className="text-slate-400">Status:</strong> <span className="font-extrabold text-amber-400">{status}</span></p>
          </div>

          <button
            onClick={() => {
              supabase.auth.signOut();
              window.location.href = '/login';
            }}
            className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs transition shadow-lg"
          >
            Sign Out & Return to Login
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
