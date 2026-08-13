/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { authService } from '@/services/api/auth';
import { Avatar } from '@/components/ui/Avatar';
import { Drawer } from '@/components/ui/Drawer';
import { Dropdown } from '@/components/ui/Dropdown';
import { ToastContainer, toast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { assignmentEngine } from '@/services/engines/assignmentEngine';
import { deliveryService } from '@/services/delivery/deliveryService';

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
  const [notifications, setNotifications] = useState<any[]>([]);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission();
      }
    }
  }, []);

  const playChime = () => {
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.setValueAtTime(880.00, ctx.currentTime + 0.15);

      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch (err) {
      console.error('Audio chime failed:', err);
    }
  };

  const fetchNotifications = async () => {
    if (!profile) return;
    try {
      const { data, error } = await (supabase
        .from('notifications') as any)
        .select('*')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setNotifications(data || []);
    } catch (err) {
      console.error('Failed to fetch notifications:', err);
    }
  };

  useEffect(() => {
    if (profile) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchNotifications();

      const chan = supabase
        .channel(`layout-notifications-${profile.id}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${profile.id}`
          },
          (payload: any) => {
            const newNotif = payload.new;
            setNotifications(prev => [newNotif, ...prev]);
            toast.info(`${newNotif.title}: ${newNotif.message}`);
            playChime();

            if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
              new window.Notification(newNotif.title, { body: newNotif.message });
            }
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(chan);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  const handleMarkAllAsRead = async () => {
    if (!profile) return;
    const unreadIds = notifications.filter(n => !n.is_read).map(n => n.id);
    if (unreadIds.length === 0) return;

    try {
      const { error } = await (supabase
        .from('notifications') as any)
        .update({ is_read: true })
        .in('id', unreadIds);

      if (error) throw error;
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      toast.success('All notifications marked as read.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update notifications.');
    }
  };

  const handleMarkAsRead = async (id: string) => {
    try {
      const { error } = await (supabase
        .from('notifications') as any)
        .update({ is_read: true })
        .eq('id', id);

      if (error) throw error;
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
    } catch (err: any) {
      console.error('Failed to mark notification as read:', err);
    }
  };

  const [roleProfileId, setRoleProfileId] = useState<string | null>(null);
  const [activeOffer, setActiveOffer] = useState<any>(null);
  const [offerSecondsLeft, setOfferSecondsLeft] = useState(60);
  const [isProcessingOffer, setIsProcessingOffer] = useState(false);
  const offerTimerRef = useRef<any>(null);

  // Service flow selection popup (shown after technician accepts a repair offer)
  const [showServiceFlowModal, setShowServiceFlowModal] = useState(false);
  const [pendingServiceFlowRepairId, setPendingServiceFlowRepairId] = useState<string | null>(null);
  const [isSelectingServiceFlow, setIsSelectingServiceFlow] = useState(false);

  useEffect(() => {
    const getProfileId = async () => {
      if (!profile || !role) return;
      if (role === 'technician') {
        const { data } = await (supabase
          .from('technician_profiles') as any)
          .select('id')
          .eq('profile_id', profile.id)
          .maybeSingle();
        if (data) setRoleProfileId(data.id);
      } else if (role === 'delivery_partner') {
        setRoleProfileId(profile.id);
      }
    };
    getProfileId();
  }, [profile, role]);

  useEffect(() => {
    if (!profile || !role || !roleProfileId) return;

    let offersChan: any = null;

    if (role === 'technician') {
      offersChan = supabase
        .channel(`tech-offers-${roleProfileId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'technician_offers',
            filter: `technician_id=eq.${roleProfileId}`
          },
          async (payload: any) => {
            const offer = payload.new;
            if (offer.status === 'Pending') {
              const { data: repair } = await (supabase
                .from('repair_requests') as any)
                .select(`
                  *,
                  pickup_address:pickup_address_id(*),
                  customer:customer_id(full_name, phone_number)
                `)
                .eq('id', offer.repair_request_id)
                .maybeSingle();

              if (repair) {
                playChime();
                toast.info('New Repair Offer Received!');
                setActiveOffer({
                  id: offer.id,
                  repair_request_id: offer.repair_request_id,
                  type: 'technician',
                  customer: repair.customer?.full_name || 'Customer',
                  device: `${repair.brand} ${repair.model}`,
                  problem: repair.problem_description || repair.problem_category || '',
                  earnings: repair.estimated_price * 0.7,
                  distance: 5.4,
                  expires_at: offer.expires_at
                });
              }
            }
          }
        )
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'technician_offers',
            filter: `technician_id=eq.${roleProfileId}`
          },
          (payload: any) => {
            const updated = payload.new;
            // If the offer was Expired/Accepted by another/Rejected — auto-dismiss popup
            if (updated.status !== 'Pending') {
              setActiveOffer((prev: any) => {
                if (prev && prev.id === updated.id) return null;
                return prev;
              });
            }
          }
        )
        .subscribe();
    } else if (role === 'delivery_partner') {
      offersChan = supabase
        .channel(`courier-offers-${roleProfileId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'delivery_offers',
            filter: `delivery_partner_id=eq.${roleProfileId}`
          },
          async (payload: any) => {
            const offer = payload.new;
            if (offer.status === 'Pending') {
              const { data: repair } = await (supabase
                .from('repair_requests') as any)
                .select(`
                  *,
                  pickup_address:pickup_address_id(*),
                  customer:customer_id(full_name, phone_number)
                `)
                .eq('id', offer.repair_request_id)
                .maybeSingle();

              if (repair) {
                playChime();
                toast.info('New Delivery Offer Received!');
                setActiveOffer({
                  id: offer.id,
                  repair_request_id: offer.repair_request_id,
                  type: 'delivery',
                  customer: repair.customer?.full_name || 'Customer',
                  device: `${repair.brand} ${repair.model}`,
                  problem: '',
                  earnings: 120.00,
                  distance: 8.2,
                  expires_at: offer.expires_at
                });
              }
            }
          }
        )
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'delivery_offers',
            filter: `delivery_partner_id=eq.${roleProfileId}`
          },
          (payload: any) => {
            const updated = payload.new;
            if (updated.status !== 'Pending') {
              setActiveOffer((prev: any) => {
                if (prev && prev.id === updated.id) return null;
                return prev;
              });
            }
          }
        )
        .subscribe();
    }

    return () => {
      if (offersChan) supabase.removeChannel(offersChan);
    };
  }, [profile, role, roleProfileId]);

  useEffect(() => {
    if (activeOffer) {
      const calculateSeconds = () => {
        const secs = Math.max(0, Math.floor((new Date(activeOffer.expires_at).getTime() - Date.now()) / 1000));
        setOfferSecondsLeft(secs);
        if (secs <= 0) {
          // Mark expired in DB and dispatch to next technician
          const expiredOffer = activeOffer;
          setActiveOffer(null);
          const table = expiredOffer.type === 'technician' ? 'technician_offers' : 'delivery_offers';
          (supabase.from(table) as any)
            .update({ status: 'Expired', updated_at: new Date().toISOString() })
            .eq('id', expiredOffer.id)
            .then(() => {
              if (expiredOffer.type === 'technician') {
                assignmentEngine.dispatchNextTechnicianOffer(expiredOffer.repair_request_id);
              } else {
                assignmentEngine.dispatchNextDeliveryOffer(expiredOffer.repair_request_id);
              }
            });
        }
      };
      
      calculateSeconds();
      offerTimerRef.current = setInterval(calculateSeconds, 1000);
    } else {
      if (offerTimerRef.current) clearInterval(offerTimerRef.current);
    }

    return () => {
      if (offerTimerRef.current) clearInterval(offerTimerRef.current);
    };
  }, [activeOffer]);

  const handleAcceptOffer = async () => {
    if (!activeOffer || !roleProfileId) return;
    setIsProcessingOffer(true);
    try {
      if (activeOffer.type === 'technician') {
        // Step 1: Claim the offer atomically
        const res = await assignmentEngine.claimTechnicianOffer(activeOffer.id);
        if (!res.success) throw new Error(res.error || 'Failed to accept offer');

        // Step 2: Record accepted_at timestamp
        await (supabase.from('repair_requests') as any)
          .update({ accepted_at: new Date().toISOString() })
          .eq('id', activeOffer.repair_request_id);

        const repairId = activeOffer.repair_request_id;
        setActiveOffer(null);

        // Fetch technician profile to check service_mode / technician_type / freelancer
        const { data: techProf } = await (supabase.from('technician_profiles') as any)
          .select('id, service_mode, technician_type, freelancer')
          .or(`id.eq.${roleProfileId},profile_id.eq.${roleProfileId}`)
          .maybeSingle();

        const isOnsiteTech = techProf?.service_mode === 'OnsiteRepair' || techProf?.technician_type === 'freelancer' || techProf?.freelancer === true;

        // Check repair's service flow
        const { data: rep } = await (supabase.from('repair_requests') as any)
          .select('service_flow')
          .eq('id', repairId)
          .maybeSingle();

        if (isOnsiteTech || rep?.service_flow === 'OnsiteRepair') {
          // Lock service_flow to OnsiteRepair directly for onsite/freelance technicians
          await (supabase.from('repair_requests') as any)
            .update({ accepted_at: new Date().toISOString(), service_flow: 'OnsiteRepair' })
            .eq('id', repairId);

          toast.success('Repair request accepted! Opening your workbench.');
          navigate('/technician/dashboard/workbench');
        } else if (rep && rep.service_flow && rep.service_flow !== 'PendingSelection') {
          await (supabase.from('repair_requests') as any)
            .update({ accepted_at: new Date().toISOString() })
            .eq('id', repairId);

          toast.success('Repair request accepted! Opening your workbench.');
          navigate('/technician/dashboard/workbench');
        } else {
          setPendingServiceFlowRepairId(repairId);
          setShowServiceFlowModal(true);
        }
      } else {
        const res = await assignmentEngine.claimDeliveryOffer(activeOffer.id);
        if (!res.success) throw new Error(res.error);

        toast.success('Delivery job accepted! Opening transit sheet.');
        navigate('/delivery/dashboard/sheet');
        setActiveOffer(null);
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to accept offer.');
    } finally {
      setIsProcessingOffer(false);
    }
  };

  const handleSelectServiceFlow = async (flowType: 'OnsiteRepair' | 'PickupRequired') => {
    if (!pendingServiceFlowRepairId) return;
    setIsSelectingServiceFlow(true);
    try {
      const updatePayload = flowType === 'OnsiteRepair'
        ? { service_flow: 'OnsiteRepair', delivery_assignment_status: 'None', delivery_required: false, updated_at: new Date().toISOString() }
        : { service_flow: 'PickupRequired', delivery_assignment_status: 'Searching', delivery_required: true, updated_at: new Date().toISOString() };

      await (supabase.from('repair_requests') as any)
        .update(updatePayload)
        .eq('id', pendingServiceFlowRepairId);

      // Log service flow decision in history
      await (supabase.from('repair_status_history') as any).insert({
        repair_request_id: pendingServiceFlowRepairId,
        status: 'Accepted',
        remarks: flowType === 'OnsiteRepair'
          ? 'Technician selected Onsite Service Flow. Device will be serviced at customer location.'
          : 'Technician requested Device Pickup Service Flow. Dispatched logistics request for courier matching.',
      });

      if (flowType === 'PickupRequired') {
        // Auto-dispatch logistics via provider-agnostic DeliveryService
        await deliveryService.dispatchDelivery({
          repairId: pendingServiceFlowRepairId,
          sourceLocation: { lat: 28.6139, lng: 77.2090 },
          targetLocation: { lat: 28.6139, lng: 77.2090 }
        });
        toast.success('Repair accepted! Searching for a nearby courier partner.');
      } else {
        toast.success('Repair accepted! Opening your workbench to begin.');
      }

      setShowServiceFlowModal(false);
      setPendingServiceFlowRepairId(null);
      navigate('/technician/dashboard/workbench');
    } catch (err: any) {
      toast.error(err.message || 'Failed to set service flow.');
    } finally {
      setIsSelectingServiceFlow(false);
    }
  };


  const handleRejectOffer = async () => {
    if (!activeOffer) return;
    setIsProcessingOffer(true);
    try {
      if (activeOffer.type === 'technician') {
        await (supabase
          .from('technician_offers') as any)
          .update({ status: 'Rejected', updated_at: new Date().toISOString() })
          .eq('id', activeOffer.id);

        await assignmentEngine.dispatchNextTechnicianOffer(activeOffer.repair_request_id);
      } else {
        await (supabase
          .from('delivery_offers') as any)
          .update({ status: 'Rejected', updated_at: new Date().toISOString() })
          .eq('id', activeOffer.id);

        await assignmentEngine.dispatchNextDeliveryOffer(activeOffer.repair_request_id);
      }
      toast.success('Offer rejected.');
      setActiveOffer(null);
    } catch (err: any) {
      toast.error(err.message || 'Failed to reject offer.');
    } finally {
      setIsProcessingOffer(false);
    }
  };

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
      <div className="flex flex-col h-16 justify-center px-6 border-b border-slate-800">
        <span className="text-xl font-black tracking-tight text-white">PCWyse</span>
        <span className="text-[9px] font-bold uppercase tracking-widest text-indigo-400">Smart Service. Simplified.</span>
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
              {notifications.filter(n => !n.is_read).length > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-danger text-[9px] font-extrabold text-white ring-2 ring-white animate-pulse">
                  {notifications.filter(n => !n.is_read).length}
                </span>
              )}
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
          <div className="flex justify-between items-center pb-2 border-b">
            <span className="text-xs text-slate-500 font-bold">
              {notifications.filter(n => !n.is_read).length} Unread
            </span>
            {notifications.filter(n => !n.is_read).length > 0 && (
              <button
                onClick={handleMarkAllAsRead}
                className="text-[10px] text-primary hover:underline font-extrabold uppercase"
              >
                Mark all as read
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-12">
              No notifications yet. You are all caught up!
            </p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[calc(100vh-180px)] overflow-y-auto pr-1">
              {notifications.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => !notif.is_read && handleMarkAsRead(notif.id)}
                  className={cn(
                    "py-3.5 px-2 space-y-1 hover:bg-slate-50 transition-colors rounded-lg cursor-pointer my-1",
                    !notif.is_read ? "bg-primary/[0.02] border-l-2 border-primary" : "opacity-75 border-l-2 border-transparent"
                  )}
                >
                  <div className="flex justify-between items-start">
                    <h4 className={cn("text-xs font-bold", !notif.is_read ? "text-slate-900" : "text-slate-650")}>
                      {notif.title}
                    </h4>
                    <span className={cn(
                      "text-[8px] px-1.5 py-0.5 rounded font-extrabold border uppercase",
                      notif.priority === 'High' ? "bg-rose-50 text-rose-600 border-rose-200" :
                      notif.priority === 'Medium' ? "bg-amber-50 text-amber-600 border-amber-200" :
                      "bg-slate-55 text-slate-500 border-slate-200"
                    )}>
                      {notif.priority || 'Medium'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-normal">{notif.message}</p>
                  <span className="text-[9px] text-slate-400 font-semibold block mt-1">
                    {new Date(notif.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Drawer>

      <ToastContainer />

      {/* GLOBAL REAL-TIME OFFER INCOMING MODAL */}
      <Dialog
        isOpen={activeOffer !== null}
        onClose={() => {
          handleRejectOffer();
        }}
        title={`⚡ Incoming ${activeOffer?.type === 'technician' ? 'Repair' : 'Delivery'} Dispatch Request`}
      >
        {activeOffer && (
          <div className="space-y-4">
            <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 text-center space-y-2 relative overflow-hidden">
              <div className="absolute top-2 right-2 text-xs font-black px-2 py-1 rounded bg-slate-900 text-white animate-pulse">
                {offerSecondsLeft}s left
              </div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Estimated Earnings</p>
              <h2 className="text-3xl font-black text-slate-800">₹{activeOffer.earnings?.toFixed(2)}</h2>
            </div>

            <div className="bg-slate-50 border rounded-lg p-3 text-xs space-y-2 text-slate-700">
              <div className="flex justify-between border-b pb-1.5">
                <span className="font-semibold text-slate-500">Client Name:</span>
                <span className="font-bold text-slate-800">{activeOffer.customer}</span>
              </div>
              <div className="flex justify-between border-b pb-1.5">
                <span className="font-semibold text-slate-500">Device Model:</span>
                <span className="font-bold text-slate-800">{activeOffer.device}</span>
              </div>
              {activeOffer.problem && (
                <div className="flex justify-between border-b pb-1.5">
                  <span className="font-semibold text-slate-500">Problem:</span>
                  <span className="font-bold text-slate-800 text-right max-w-[60%] line-clamp-2">{activeOffer.problem}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="font-semibold text-slate-500">Routing Distance:</span>
                <span className="font-bold text-slate-800">~{activeOffer.distance?.toFixed(1)} KM</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-4">
              <Button
                variant="outline"
                onClick={handleRejectOffer}
                disabled={isProcessingOffer}
                className="w-full text-rose-600 border-rose-200 hover:bg-rose-50"
              >
                Reject / Skip
              </Button>
              <Button
                onClick={handleAcceptOffer}
                loading={isProcessingOffer}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                Accept Offer
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* SERVICE FLOW SELECTION POPUP — mandatory after accepting a repair offer */}
      <Dialog
        isOpen={showServiceFlowModal}
        onClose={() => { /* non-dismissible — force choice */ }}
        title="🔧 Choose Your Service Delivery Mode"
      >
        <div className="space-y-5">
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 font-semibold">
            ⚠️ You must select a service mode before proceeding. This decision cannot be changed once the repair has started.
          </div>

          <div className="grid gap-4">
            <button
              onClick={() => handleSelectServiceFlow('OnsiteRepair')}
              disabled={isSelectingServiceFlow}
              className="w-full p-4 border-2 border-slate-200 rounded-xl hover:border-primary hover:bg-primary/5 transition-all text-left space-y-1 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <div className="flex items-center gap-2">
                <span className="text-2xl">🚗</span>
                <div>
                  <p className="font-extrabold text-slate-800 text-sm">Option A — I Will Visit The Customer</p>
                  <p className="text-xs text-slate-500 mt-0.5">No courier needed. You travel to the customer's address for onsite diagnosis and repair.</p>
                </div>
              </div>
            </button>

            <button
              onClick={() => handleSelectServiceFlow('PickupRequired')}
              disabled={isSelectingServiceFlow}
              className="w-full p-4 border-2 border-slate-200 rounded-xl hover:border-primary hover:bg-primary/5 transition-all text-left space-y-1 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <div className="flex items-center gap-2">
                <span className="text-2xl">📦</span>
                <div>
                  <p className="font-extrabold text-slate-800 text-sm">Option B — Send a Delivery Partner</p>
                  <p className="text-xs text-slate-500 mt-0.5">A courier will pick up the device from the customer and bring it to your workshop.</p>
                </div>
              </div>
            </button>
          </div>

          {isSelectingServiceFlow && (
            <p className="text-xs text-center text-primary font-bold animate-pulse">Processing your selection...</p>
          )}
        </div>
      </Dialog>
    </div>
  );
};
