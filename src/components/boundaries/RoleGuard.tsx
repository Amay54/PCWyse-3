import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

interface RoleGuardProps {
  children: React.ReactNode;
  allowedRoles: Array<'customer' | 'technician' | 'delivery_partner' | 'admin'>;
  requireVerification?: boolean;
}

export const RoleGuard: React.FC<RoleGuardProps> = ({
  children,
  allowedRoles,
  requireVerification = false,
}) => {
  const { loading, isAuthenticated, role, accountStatus, isVerified } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  // Double check auth
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // 1. Verify Role
  if (!role || !allowedRoles.includes(role)) {
    return <Navigate to="/403" replace />;
  }

  // 2. Check Account Status (Active, Pending, Suspended, Blocked)
  if ((accountStatus || '').toLowerCase() === 'suspended') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <h1 className="text-3xl font-bold text-danger">Account Suspended</h1>
        <p className="mt-4 max-w-md text-neutral">
          Your PCWyse account has been temporarily suspended. Please contact the administrative support team at support@pcwyse.com.
        </p>
      </div>
    );
  }

  if (accountStatus === 'Blocked') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <h1 className="text-3xl font-bold text-danger">Account Blocked</h1>
        <p className="mt-4 max-w-md text-neutral">
          Your PCWyse account has been blocked due to policy violations. This decision is permanent until admin review.
        </p>
      </div>
    );
  }

  // 3. Verify manual role approvals (for Technicians & Deliveries)
  if (requireVerification && !isVerified) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <h1 className="text-3xl font-bold text-warning">Pending Verification</h1>
        <p className="mt-4 max-w-md text-neutral">
          Your professional credentials and documents are currently undergoing manual review by our team.
          You will automatically receive dashboard privileges once approved.
        </p>
      </div>
    );
  }

  return <>{children}</>;
};
