import React, { useState } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { authService } from '@/services/api/auth';
import { Avatar } from '@/components/ui/Avatar';
import { Drawer } from '@/components/ui/Drawer';
import { Dropdown } from '@/components/ui/Dropdown';
import { ToastContainer } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';

interface NavItem {
  label: string;
  path: string;
  icon: React.ReactNode;
}

export const DashboardLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, role } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  // Setup navigation items dynamically based on active role
  const getNavItems = (): NavItem[] => {
    const defaultIcon = (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
      </svg>
    );

    if (role === 'customer') {
      return [
        { label: 'My Repairs', path: '/customer/dashboard', icon: defaultIcon },
        { label: 'Book a Repair', path: '/customer/book', icon: defaultIcon },
        { label: 'Consultations', path: '/customer/dashboard/consultations', icon: defaultIcon },
        { label: 'My Addresses', path: '/customer/dashboard/addresses', icon: defaultIcon },
      ];
    }
    if (role === 'technician') {
      return [
        { label: 'Jobs Board', path: '/technician/dashboard/jobs', icon: defaultIcon },
        { label: 'Workbench', path: '/technician/dashboard/workbench', icon: defaultIcon },
        { label: 'Credentials & KYC', path: '/technician/dashboard/kyc', icon: defaultIcon },
        { label: 'Wallet & Earnings', path: '/technician/dashboard/wallet', icon: defaultIcon },
      ];
    }
    if (role === 'delivery_partner') {
      return [
        { label: 'Delivery Sheet', path: '/delivery/dashboard/sheet', icon: defaultIcon },
        { label: 'Active Transit', path: '/delivery/dashboard/transit', icon: defaultIcon },
        { label: 'Logistics History', path: '/delivery/dashboard/history', icon: defaultIcon },
        { label: 'Operating Profile', path: '/delivery/dashboard/profile', icon: defaultIcon },
        { label: 'Wallet & Earnings', path: '/delivery/dashboard/wallet', icon: defaultIcon },
      ];
    }
    if (role === 'admin') {
      return [
        { label: 'Console Home', path: '/admin', icon: defaultIcon },
        { label: 'Approvals Desk', path: '/admin/approvals', icon: defaultIcon },
        { label: 'Dispute Desk', path: '/admin/disputes', icon: defaultIcon },
        { label: 'Immutable Audit Logs', path: '/admin/audit', icon: defaultIcon },
      ];
    }
    return [];
  };

  const navItems = getNavItems();

  const handleLogout = async () => {
    try {
      await authService.signOut();
      navigate('/login', { replace: true });
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };
  const profileMenuItems = [
    { label: 'My Profile', onClick: () => navigate('/settings') },
    { label: 'Support Tickets', onClick: () => navigate('/support') },
    { label: 'Sign Out', onClick: handleLogout, danger: true },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-slate-900 text-slate-300">
      <div className="flex h-16 items-center px-6 border-b border-slate-800">
        <span className="text-xl font-bold tracking-tight text-white">PCWyse</span>
      </div>
      <nav className="flex-1 px-4 py-6 space-y-1">
        {navItems.map((item) => {
          const isActive = item.path === '/customer/dashboard'
            ? (location.pathname === '/customer/dashboard' || location.pathname === '/customer/dashboard/history')
            : location.pathname === item.path;
          return (
            <Link
              key={item.label}
              to={item.path}
              onClick={() => setMobileMenuOpen(false)}
              className={cn(
                'flex items-center px-4 py-2.5 text-sm font-semibold rounded-md transition-colors',
                isActive
                  ? 'bg-slate-800 text-white font-bold'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              )}
            >
              <span className="mr-3 text-current">{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="p-4 border-t border-slate-800 text-xs text-slate-500 font-medium text-center">
        Logged in as: {role}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden md:block w-64 border-r border-slate-200">
        {sidebarContent}
      </aside>

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-16 flex items-center justify-between border-b border-slate-200 bg-white px-6 shadow-sm">
          {/* Mobile Hamburguer */}
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="md:hidden p-2 rounded-md hover:bg-slate-100 text-slate-600 focus:outline-none focus:ring-2 focus:ring-primary"
            aria-label="Open navigation menu"
          >
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          {/* User Specific Dashboard Title */}
          <div className="hidden sm:block text-sm font-bold text-slate-800 capitalize">
            {role} Portal
          </div>

          {/* Right Header Navigation Panel / Profile Menu */}
          <div className="flex items-center space-x-4 ml-auto">
            {/* Notifications Toggle */}
            <button
              onClick={() => setNotificationsOpen(true)}
              className="relative p-2 rounded-md hover:bg-slate-100 text-slate-600 focus:outline-none focus:ring-2 focus:ring-primary"
              aria-label="Notifications"
            >
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                />
              </svg>
              {/* Optional Active Dot */}
              <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 bg-danger rounded-full ring-2 ring-white" />
            </button>

            {/* Profile Dropdown */}
            <Dropdown
              trigger={
                <button className="flex items-center space-x-2 rounded-full focus:outline-none focus:ring-2 focus:ring-primary">
                  <Avatar
                    src={profile?.profile_photo}
                    fallback={profile?.full_name || 'User'}
                    size="sm"
                  />
                </button>
              }
              items={profileMenuItems}
            />
          </div>
        </header>

        {/* Dashboard Content */}
        <main className="flex-1 overflow-y-auto p-6 md:p-8">
          {children}
        </main>
      </div>

      {/* Mobile Sidebar Navigation Drawer */}
      <Drawer
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        title="Navigation"
        side="left"
        className="w-72 p-0"
      >
        {sidebarContent}
      </Drawer>

      {/* Notifications Side Drawer */}
      <Drawer
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        title="Notifications"
        side="right"
      >
        <div className="space-y-4">
          <p className="text-sm text-neutral text-center py-8">
            No unread notifications. You are all caught up!
          </p>
        </div>
      </Drawer>

      <ToastContainer />
    </div>
  );
};
