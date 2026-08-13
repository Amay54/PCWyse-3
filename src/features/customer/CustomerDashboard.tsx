/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/exhaustive-deps, react-hooks/set-state-in-effect */
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Timeline } from '@/components/ui/Timeline';
import { Dialog } from '@/components/ui/Dialog';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { TableSkeleton } from '@/components/ui/Loaders';
import { NoRepairs } from '@/components/ui/EmptyStates';
import { downloadInvoicePDF } from '@/utils/invoiceGenerator';
const Map = React.lazy(() => import('@/components/ui/Map'));
import { deliveryRouteEngine } from '@/services/engines/deliveryRouteEngine';
import { notificationEngine } from '@/services/engines/notificationEngine';
import { repairEngine } from '@/services/engines/repairEngine';
import { pricingEngine } from '@/services/engines/pricingEngine';
import { paymentEngine } from '@/services/engines/paymentEngine';
import { videoEngine } from '@/services/engines/videoEngine';
import { auditEngine } from '@/utils/auditEngine';
import { ratingEngine } from '@/services/engines/ratingEngine';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { getCurrentLifecycleState } from '@/services/lifecycle/lifecycleHelper';

export const CustomerDashboard: React.FC = () => {
  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const CustomerLiveTrackingMap: React.FC<{ repair: any }> = ({ repair }) => {
    const [courierLocation, setCourierLocation] = useState<{ lat: number; lng: number } | undefined>(undefined);
    const [distanceRemaining, setDistanceRemaining] = useState<number | null>(null);

    const customerLoc = {
      lat: repair.pickup_address?.latitude || 28.6139,
      lng: repair.pickup_address?.longitude || 77.2090,
    };

    const techLoc = repair.technician ? {
      lat: repair.technician.latitude || 28.5706,
      lng: repair.technician.longitude || 77.3272,
    } : undefined;

    useEffect(() => {
      // 1. Fetch latest coordinate to seed starting position
      const fetchLatestCoords = async () => {
        const { data } = await (supabase
          .from('delivery_tracking') as any)
          .select('latitude, longitude')
          .eq('repair_request_id', repair.id)
          .order('timestamp', { ascending: false })
          .limit(1);

        if (data && data.length > 0) {
          setCourierLocation({ lat: data[0].latitude, lng: data[0].longitude });
        }
      };
      fetchLatestCoords();

      // 2. Subscribe to realtime tracking updates by repair_request_id
      const channel = supabase
        .channel(`customer-tracking-${repair.id}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'delivery_tracking',
            filter: `repair_request_id=eq.${repair.id}`,
          },
          (payload: any) => {
            if (payload.new && payload.new.latitude && payload.new.longitude) {
              setCourierLocation({ lat: payload.new.latitude, lng: payload.new.longitude });
            }
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }, [repair.id]);

    // Compute distance remaining dynamically when courierLocation updates
    useEffect(() => {
      if (!courierLocation) return;
      // If delivery is returning back to customer, calculate distance to customer, else to lab
      const dest = ['Out For Delivery', 'Returning'].includes(repair.repair_status) ? customerLoc : techLoc || customerLoc;
      const dist = deliveryRouteEngine.calculateDistance(courierLocation, dest);
      setDistanceRemaining(dist);
    }, [courierLocation, repair.repair_status]);

    const eta = distanceRemaining !== null ? deliveryRouteEngine.calculateETA(distanceRemaining) : null;

    return (
      <div className="space-y-2">
        <React.Suspense fallback={<div className="h-[180px] bg-slate-100 flex items-center justify-center font-bold text-slate-400 text-xs">Loading GIS Map...</div>}>
          <Map
            customerLocation={customerLoc}
            technicianLocation={techLoc}
            deliveryLocation={courierLocation}
            routeDrawing={!!courierLocation}
            className="h-[180px]"
          />
        </React.Suspense>
        {courierLocation && distanceRemaining !== null && (
          <div className="bg-slate-50 border rounded-lg p-2.5 flex justify-between items-center text-xs font-bold text-slate-700 shadow-sm animate-fade-in">
            <div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                {repair.service_flow === 'OnsiteRepair' ? 'Technician Status' : 'Courier Status'}
              </p>
              <p className="text-primary font-black">
                {repair.service_flow === 'OnsiteRepair' ? 'Onsite Transit Active' : 'Courier Transit Active'}
              </p>
            </div>
            <div className="text-right">
              <p className="text-slate-800 font-black">{distanceRemaining.toFixed(2)} KM Remaining</p>
              <p className="text-[10px] text-slate-500 font-semibold">ETA: {eta} Mins</p>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderTrackingTimelineSteps = (repair: any) => {
    const steps = repair.service_flow === 'OnsiteRepair'
      ? [
          { key: 'Booked', label: 'Booked' },
          { key: 'Technician Assigned', label: 'Tech Assigned' },
          { key: 'Technician Accepted', label: 'Accepted' },
          { key: 'Travelling', label: 'Travelling' },
          { key: 'Arrived at Address', label: 'Arrived' },
          { key: 'Arrival Verified', label: 'Arrival Verified' },
          { key: 'Diagnosis', label: 'Diagnosis' },
          { key: 'Repair Started', label: 'Repair Started' },
          { key: 'Repair Finished', label: 'Repair Finished' },
          { key: 'Service Completed', label: 'Service Completed' }
        ]
      : [
          { key: 'Booked', label: 'Booked' },
          { key: 'Technician Assigned', label: 'Tech' },
          { key: 'Courier Assigned', label: 'Courier' },
          { key: 'Picked Up', label: 'Picked' },
          { key: 'Reached Technician', label: 'Hub' },
          { key: 'Diagnosis', label: 'Diagnose' },
          { key: 'Repair Started', label: 'Repair' },
          { key: 'Repair Completed', label: 'Done' },
          { key: 'Out For Delivery', label: 'Out' },
          { key: 'Delivered', label: 'Delivered' }
        ];

    let currentIdx = 0;
    const historyList = repair.history || [];
    const hasTravelling = historyList.some((h: any) => h.status === 'Travelling');

    const lifecycle = getCurrentLifecycleState(repair);
    const rState = lifecycle.state;

    if (repair.service_flow === 'OnsiteRepair') {
      if (rState === 'Submitted') {
        currentIdx = 0;
      } else if (rState === 'Accepted') {
        if (repair.freelance_arrival_otp_verified) {
          currentIdx = 5;
        } else if (hasTravelling) {
          currentIdx = 3;
        } else {
          currentIdx = 2;
        }
      } else if (rState === 'Travelling') {
        currentIdx = repair.freelance_arrival_otp_verified ? 5 : 3;
      } else if (rState === 'Diagnosis') {
        currentIdx = 6;
      } else if (rState === 'Repairing') {
        currentIdx = 7;
      } else if (rState === 'Testing') {
        currentIdx = 8;
      } else if (rState === 'Completed' || rState === 'Delivered') {
        currentIdx = 9;
      }
    } else {
      if (rState === 'Submitted') {
        currentIdx = 0;
      } else if (rState === 'Accepted') {
        currentIdx = 1;
      } else if (rState === 'PickupAssigned') {
        currentIdx = 2;
      } else if (rState === 'LaptopPicked') {
        currentIdx = 3;
      } else if (rState === 'Diagnosis') {
        currentIdx = 5;
      } else if (rState === 'Repairing') {
        currentIdx = 6;
      } else if (rState === 'Testing') {
        currentIdx = 7;
      } else if (rState === 'Returning') {
        currentIdx = 8;
      } else if (rState === 'Completed' || rState === 'Delivered') {
        currentIdx = 9;
      }
      const assignment = Array.isArray(repair.delivery_assignment) 
        ? repair.delivery_assignment[0] 
        : repair.delivery_assignment;

      if (assignment) {
        const dStatus = assignment.status;
        if (dStatus === 'Assigned') {
          currentIdx = Math.max(currentIdx, 2);
        } else if (dStatus === 'Picked') {
          currentIdx = Math.max(currentIdx, 3);
        } else if (dStatus === 'Delivered to Technician') {
          currentIdx = Math.max(currentIdx, 4);
        } else if (dStatus === 'Picked from Technician') {
          currentIdx = Math.max(currentIdx, 8);
        } else if (dStatus === 'Delivered to Customer' || dStatus === 'Completed') {
          currentIdx = Math.max(currentIdx, 9);
        }
      }
    }

    return (
      <div className="flex items-center justify-between mt-4 mb-4 text-[9px] font-bold text-slate-400">
        {steps.map((step, idx) => {
          const isDone = idx <= currentIdx;
          const isCurrent = idx === currentIdx;
          return (
            <div key={step.key} className="flex flex-col items-center flex-1 relative">
              <span className={`h-4.5 w-4.5 rounded-full flex items-center justify-center border-2 transition-all text-[8px] ${
                isDone 
                  ? 'bg-primary border-primary text-white' 
                  : 'bg-white border-slate-200 text-slate-300'
              } ${isCurrent ? 'ring-2 ring-primary/20 animate-pulse' : ''}`}>
                {idx + 1}
              </span>
              <span className={`mt-1 text-[8px] ${isDone ? 'text-primary font-black' : ''}`}>{step.label}</span>
              {idx < steps.length - 1 && (
                <div className={`absolute top-2 -right-1/2 w-full h-[2px] -z-10 ${
                  idx < currentIdx ? 'bg-primary' : 'bg-slate-100'
                }`} />
              )}
            </div>
          );
        })}
      </div>
    );
  };
  
  // State variables
  const [activeTab, setActiveTab] = useState('active-repairs');
  const phoneInputRef = useRef<HTMLInputElement>(null);

  // Synchronize activeTab state with URL path & auto-focus phone input when requested
  useEffect(() => {
    const isProfileRoute = 
      location.pathname === '/customer/profile' ||
      location.pathname === '/customer/dashboard/profile' ||
      location.pathname === '/customer/dashboard/addresses' ||
      location.search.includes('tab=profile') ||
      location.search.includes('from=booking');

    if (location.pathname === '/customer/dashboard/consultations') {
      setActiveTab('consultations');
    } else if (isProfileRoute) {
      setActiveTab('settings');
      setTimeout(() => {
        if (phoneInputRef.current) {
          phoneInputRef.current.focus();
          phoneInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 150);
    } else if (location.pathname === '/customer/dashboard/history') {
      setActiveTab('history');
    } else {
      setActiveTab('active-repairs');
    }
  }, [location.pathname, location.search]);
  const [repairs, setRepairs] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [consultations, setConsultations] = useState<any[]>([]);
  const [customerNotifications, setCustomerNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Selected repair for actions
  const [selectedRepair, setSelectedRepair] = useState<any | null>(null);
  const [repairHistory, setRepairHistory] = useState<any[]>([]);
  const [showTimelineModal, setShowTimelineModal] = useState(false);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<'technician' | 'delivery'>('technician');
  const [submittedTechReviews, setSubmittedTechReviews] = useState<any[]>([]);
  const [submittedDelReviews, setSubmittedDelReviews] = useState<any[]>([]);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [otpModalCode, setOtpModalCode] = useState<string | null>(null);

  const getPickupOtpForRepair = (repair: any) => {
    if (!repair || !profile) return null;

    if (repair.pickup_otp) {
      return repair.pickup_otp;
    }
    if (repair.customer_pickup_otp) {
      return repair.customer_pickup_otp;
    }

    // STRICT UNIQUE MATCH: Must match user_id === profile.id AND repair_id === repair.id
    const matchingNotif = customerNotifications.find((n: any) =>
      n.user_id === profile.id &&
      (n.repair_id === repair.id || (n.message && n.message.includes(repair.id.slice(0, 8)))) &&
      (n.message?.includes('Pickup Verification OTP') || n.metadata?.pickup_otp || n.title?.includes('Pickup'))
    );

    if (matchingNotif?.metadata?.pickup_otp) {
      return matchingNotif.metadata.pickup_otp;
    }

    if (matchingNotif?.message) {
      const match = matchingNotif.message.match(/\b\d{6}\b/);
      if (match) return match[0];
    }

    return null;
  };

  const getDeliveryOtpForRepair = (repair: any) => {
    if (!repair || !profile) return null;

    if (repair.delivery_otp) {
      return repair.delivery_otp;
    }
    if (repair.customer_delivery_otp) {
      return repair.customer_delivery_otp;
    }

    // STRICT UNIQUE MATCH: Must match user_id === profile.id AND repair_id === repair.id
    const matchingNotif = customerNotifications.find((n: any) =>
      n.user_id === profile.id &&
      (n.repair_id === repair.id || (n.message && n.message.includes(repair.id.slice(0, 8)))) &&
      (
        n.title?.includes('Return Delivery OTP') ||
        n.title?.includes('Delivery Verification') ||
        n.message?.includes('Delivery Verification OTP') ||
        n.message?.includes('Return Delivery OTP') ||
        n.metadata?.delivery_otp
      )
    );

    if (matchingNotif?.metadata?.delivery_otp) {
      return matchingNotif.metadata.delivery_otp;
    }

    if (matchingNotif?.message) {
      const match = matchingNotif.message.match(/\b\d{6}\b/);
      if (match) return match[0];
    }

    return null;
  };

  const getFreelanceArrivalOtp = (repair: any) => {
    if (!repair || !profile) return null;
    return repair.freelance_arrival_otp || null;
  };

  const getFreelanceCompletionOtp = (repair: any) => {
    if (!repair || !profile) return null;
    return repair.freelance_completion_otp || null;
  };

  // Form states
  const [addressLine, setAddressLine] = useState('');
  const [phoneNum, setPhoneNum] = useState(profile?.phone_number || '');
  const [custFullName, setCustFullName] = useState(profile?.full_name || '');
  const [savedCustSnapshot, setSavedCustSnapshot] = useState<{ fullName: string; phoneNum: string; addressLine: string } | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  useEffect(() => {
    if (profile && !savedCustSnapshot) {
      if (profile.phone_number) setPhoneNum(profile.phone_number);
      if (profile.full_name) setCustFullName(profile.full_name);
    }
  }, [profile?.id, savedCustSnapshot]);

  const isCustDirty = savedCustSnapshot ? (
    custFullName.trim() !== (savedCustSnapshot.fullName || '') ||
    phoneNum.replace(/[\s\-+]/g, '').replace(/^91/, '') !== (savedCustSnapshot.phoneNum || '') ||
    addressLine.trim() !== (savedCustSnapshot.addressLine || '')
  ) : false;

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isCustDirty) {
        e.preventDefault();
        e.returnValue = 'You have unsaved settings changes. Are you sure you want to leave?';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isCustDirty]);
  
  // Review form states
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // Payment mock states
  const [cardHolder, setCardHolder] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  // Complaint Submission Modal State
  const [showComplaintModal, setShowComplaintModal] = useState(false);
  const [complaintCategory, setComplaintCategory] = useState('Technician');
  const [complaintTitle, setComplaintTitle] = useState('');
  const [complaintDescription, setComplaintDescription] = useState('');
  const [isSubmittingComplaint, setIsSubmittingComplaint] = useState(false);

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRepair || !complaintTitle.trim() || !complaintDescription.trim()) return;

    setIsSubmittingComplaint(true);
    try {
      const targetUserId =
        complaintCategory === 'Technician' ? selectedRepair.technician_id :
        complaintCategory === 'Delivery Partner' ? selectedRepair.delivery_partner_id : null;

      const { error } = await (supabase.from('customer_complaints') as any).insert({
        customer_id: user?.id,
        repair_id: selectedRepair.id,
        target_type: complaintCategory,
        target_user_id: targetUserId,
        title: complaintTitle,
        description: complaintDescription,
        priority: 'Medium',
        status: 'Pending',
      });

      if (error) throw error;

      toast.success('Complaint submitted successfully! Admin Desk will review it immediately.');
      setShowComplaintModal(false);
      setComplaintTitle('');
      setComplaintDescription('');
    } catch (err: any) {
      toast.error(err.message || 'Failed to submit complaint.');
    } finally {
      setIsSubmittingComplaint(false);
    }
  };

  async function fetchDefaultAddress() {
    if (!profile) return;
    try {
      const { data, error } = await (supabase
        .from('customer_addresses') as any)
        .select('*')
        .eq('customer_id', profile.id)
        .eq('is_default', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      if (data) {
        setAddressLine(data.address_line);
        setSavedCustSnapshot({
          fullName: profile.full_name || '',
          phoneNum: profile.phone_number || '',
          addressLine: data.address_line || '',
        });
      }
    } catch (err: any) {
      console.error('Failed to load default address:', err);
    }
  }

  async function fetchCustomerData() {
    if (!profile) return;
    setLoading(true);
    try {
      // 1. Fetch repairs
      const { data: repairsData, error: repError } = await (supabase
        .from('repair_requests') as any)
        .select(`
          *,
          technician:technician_id(
            id,
            shop_name,
            latitude,
            longitude,
            experience_years,
            average_rating,
            availability_status,
            profile:profile_id(full_name, phone_number)
          ),
          delivery:delivery_partner_id(
            id,
            full_name,
            phone_number,
            email
          ),
          pickup_address:pickup_address_id(*),
          delivery_assignment:delivery_assignments(
            *,
            courier:delivery_partner_id(id, full_name, phone_number, email)
          ),
          history:repair_status_history(*)
        `)
        .eq('customer_id', profile.id)
        .is('deleted_at', null)
        .order('created_at', { ascending: false });

      if (repError) throw repError;
      setRepairs(repairsData || []);

      // 2. Fetch payments
      const { data: paymentsData, error: payError } = await (supabase
        .from('payments') as any)
        .select('*')
        .eq('customer_id', profile.id);

      if (payError) throw payError;
      setPayments(paymentsData || []);

      // 3. Fetch consultations
      const { data: consultData, error: conError } = await (supabase
        .from('consultation_bookings') as any)
        .select(`
          *,
          repair:repair_request_id(brand, model)
        `)
        .eq('customer_id', profile.id)
        .order('scheduled_date', { ascending: false });

      if (conError) throw conError;
      setConsultations(consultData || []);

      // 4. Fetch notifications for OTP extraction
      const { data: notifData } = await (supabase
        .from('notifications') as any)
        .select('*')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false });

      setCustomerNotifications(notifData || []);

      // 5. Fetch submitted reviews
      const { data: techRevData } = await (supabase.from('technician_reviews') as any)
        .select('*')
        .eq('customer_id', profile.id);
      setSubmittedTechReviews(techRevData || []);

      const { data: delRevData } = await (supabase.from('delivery_partner_reviews') as any)
        .select('*')
        .eq('customer_id', profile.id);
      setSubmittedDelReviews(delRevData || []);

    } catch (err: any) {
      console.error(err);
      toast.error('Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }

  const fetchRepairHistory = async (repairId: string) => {
    try {
      const { data, error } = await (supabase
        .from('repair_status_history') as any)
        .select('*')
        .eq('repair_request_id', repairId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setRepairHistory(data || []);
    } catch {
      toast.error('Failed to fetch repair history timeline.');
    }
  };

  const handleOpenTimeline = async (repair: any) => {
    setSelectedRepair(repair);
    await fetchRepairHistory(repair.id);
    setShowTimelineModal(true);
  };

  const handleCancelRequest = async () => {
    if (!selectedRepair) return;
    try {
      const historyList = selectedRepair.history || [];
      const hasTravelling = historyList.some((h: any) => h.status === 'Travelling');
      const hasReached = historyList.some((h: any) => h.status === 'Reached');
      const hasFee = selectedRepair.repair_status === 'Accepted' && (hasTravelling || hasReached);

      const cancelFee = hasFee ? 10.00 : 0.00;

      // 1. Update repair_requests status
      const { error: cancelErr } = await (supabase
        .from('repair_requests') as any)
        .update({
          repair_status: 'Cancelled',
          cancellation_role: 'Customer',
          cancellation_reason: 'Cancelled by customer from dashboard.',
          cancellation_fee: cancelFee,
          cancellation_requested_at: new Date().toISOString(),
          cancellation_processed_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', selectedRepair.id);

      if (cancelErr) throw cancelErr;

      // 2. Expire active technician and delivery offers
      await (supabase
        .from('technician_offers') as any)
        .update({ status: 'Expired', updated_at: new Date().toISOString() })
        .eq('repair_request_id', selectedRepair.id)
        .eq('status', 'Pending');

      await (supabase
        .from('delivery_offers') as any)
        .update({ status: 'Expired', updated_at: new Date().toISOString() })
        .eq('repair_request_id', selectedRepair.id)
        .eq('status', 'Pending');

      // 3. Write immutable audit log
      await auditEngine.logRepairStatus(selectedRepair.id, selectedRepair.repair_status, 'Cancelled', {
        userId: user!.id,
        role: 'customer',
        metadata: { cancellation_fee: cancelFee }
      });

      // 4. Write history log
      await (supabase
        .from('repair_status_history') as any)
        .insert({
          repair_request_id: selectedRepair.id,
          status: 'Cancelled',
          remarks: `Order cancelled by customer from dashboard.${hasFee ? ' Cancellation fee of $10.00 charged.' : ''}`,
          changed_by: user!.id
        });

      // 5. Send alerts/notifications to assigned technician/courier/admin immediately
      const notifications: Array<Promise<any>> = [];
      if (selectedRepair.technician_id) {
        const { data: techProf } = await (supabase
          .from('technician_profiles') as any)
          .select('profile_id')
          .eq('id', selectedRepair.technician_id)
          .maybeSingle();

        if (techProf) {
          notifications.push(
            notificationEngine.triggerExtended({
              userId: techProf.profile_id,
              role: 'technician',
              templateName: 'jobCancelledByCustomer',
              entityId: selectedRepair.id
            })
          );
        }
      }

      if (selectedRepair.delivery_partner_id) {
        notifications.push(
          notificationEngine.triggerExtended({
            userId: selectedRepair.delivery_partner_id,
            role: 'delivery',
            templateName: 'deliveryCancelledByCustomer',
            entityId: selectedRepair.id
          })
        );
      }

      // Notify Admin
      notifications.push(
        (supabase.from('notifications') as any).insert({
          user_id: '00000000-0000-0000-0000-000000000000',
          title: 'Order Cancelled by Customer',
          message: `Customer cancelled repair request #${selectedRepair.id.slice(0, 8)}. Fee charged: $${cancelFee.toFixed(2)}.`,
          notification_type: 'System',
          is_read: false
        })
      );

      await Promise.all(notifications);

      toast.success('Order Cancelled successfully.');
      fetchCustomerData();
    } catch (err: any) {
      toast.error(err.message || 'Failed to cancel request.');
    } finally {
      setShowCancelConfirm(false);
    }
  };

  const handleApproveDiagnostics = async () => {
    if (!selectedRepair) return;
    try {
      const res = await repairEngine.transitionStatus(
        selectedRepair.id,
        selectedRepair.repair_status,
        'Repairing',
        user!.id,
        'Diagnostics and pricing approved by customer.'
      );

      if (!res.success) throw new Error(res.error);

      await auditEngine.logRepairStatus(selectedRepair.id, selectedRepair.repair_status, 'Repairing', {
        userId: user!.id,
        role: 'customer',
      });

      toast.success('Inspection quote approved! Repair starting.');
      fetchCustomerData();
    } catch (err: any) {
      toast.error(err.message || 'Failed to approve diagnostics.');
    } finally {
      setShowApprovalModal(false);
    }
  };

  const handleProcessPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRepair) return;

    // Find payment record for this repair
    const repairPayment = payments.find(
      (p) => p.repair_request_id === selectedRepair.id && p.payment_status === 'Pending'
    );

    if (!repairPayment) {
      toast.error('A pending payment was not found for this repair.');
      return;
    }

    setIsProcessingPayment(true);
    try {
      // Gateway processing delay
      await new Promise((resolve) => setTimeout(resolve, 1500));

      const txId = `txn_${Math.random().toString(36).substring(2, 10).toUpperCase()}`;

      // Update payment to paid
      const payRes = await paymentEngine.updatePaymentStatus(repairPayment.id, 'Paid', txId);
      if (!payRes.success) throw new Error(payRes.error);

      // Transition repair status to paid
      const { error: reqUpdateError } = await (supabase
        .from('repair_requests') as any)
        .update({ payment_status: 'Paid' })
        .eq('id', selectedRepair.id);

      if (reqUpdateError) throw reqUpdateError;

      // Log payment audit event
      await auditEngine.logPayment(repairPayment.id, {
        userId: user!.id,
        role: 'customer',
        metadata: { tx_id: txId, amount: repairPayment.amount },
      });

      toast.success('Payment completed successfully!');
      fetchCustomerData();
    } catch (err: any) {
      toast.error(err.message || 'Payment transaction failed.');
    } finally {
      setIsProcessingPayment(false);
      setShowPaymentModal(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!custFullName.trim()) {
      toast.error('Full Name is required.');
      return;
    }

    // Indian mobile phone number validation
    const indianMobileRegex = /^[6-9]\d{9}$/;
    const normalizedPhone = phoneNum.replace(/[\s\-+]/g, '').replace(/^91/, '');
    if (!normalizedPhone || !indianMobileRegex.test(normalizedPhone)) {
      toast.error('A valid 10-digit Indian mobile number starting with 6, 7, 8, or 9 is required.');
      if (phoneInputRef.current) {
        phoneInputRef.current.focus();
      }
      return;
    }

    // --- Dirty State Detection ---
    const isDirty = savedCustSnapshot && (
      custFullName.trim() !== (savedCustSnapshot.fullName || '') ||
      normalizedPhone !== (savedCustSnapshot.phoneNum || '') ||
      addressLine.trim() !== (savedCustSnapshot.addressLine || '')
    );

    if (!isDirty && savedCustSnapshot) {
      toast.info('No changes detected.');
      return;
    }

    setIsSavingProfile(true);
    try {
      const targetUserId = profile?.id || user.id;
      const { data: updatedProf, error: profErr } = await (supabase.from('profiles') as any)
        .update({
          full_name: custFullName.trim(),
          phone_number: normalizedPhone,
          updated_at: new Date().toISOString(),
        })
        .eq('id', targetUserId)
        .select()
        .single();

      if (profErr || !updatedProf) {
        throw new Error(`Failed to update customer profile: ${profErr?.message || 'No row updated'}`);
      }

      // Check if default address exists
      const { data: existingAddr, error: addrError } = await (supabase
        .from('customer_addresses') as any)
        .select('id')
        .eq('customer_id', targetUserId)
        .eq('is_default', true)
        .maybeSingle();

      if (addrError) throw addrError;

      if (existingAddr) {
        const { data: updAddr, error: updError } = await (supabase
          .from('customer_addresses') as any)
          .update({
            address_line: addressLine.trim(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingAddr.id)
          .select()
          .single();

        if (updError || !updAddr) throw new Error(`Failed to update customer address: ${updError?.message || 'No row updated'}`);
      } else {
        const { data: insAddr, error: insError } = await (supabase
          .from('customer_addresses') as any)
          .insert({
            customer_id: targetUserId,
            address_line: addressLine.trim(),
            city: 'Bengaluru',
            state: 'Karnataka',
            postal_code: '560001',
            is_default: true,
          })
          .select()
          .single();

        if (insError || !insAddr) throw new Error(`Failed to create customer address: ${insError?.message || 'No row created'}`);
      }

      await auditEngine.logAdminAction('profile_update', user.id, {
        userId: user.id,
        role: 'customer',
      });

      // Force refresh AuthContext profile state so React memory immediately receives fresh profile data
      await refreshProfile();

      setSavedCustSnapshot({
        fullName: custFullName.trim(),
        phoneNum: normalizedPhone,
        addressLine: addressLine.trim(),
      });

      toast.success('Profile and address details saved successfully.');

      // Automatically return to booking wizard if user navigated from booking
      if (
        location.pathname === '/customer/profile' ||
        location.pathname === '/customer/dashboard/profile' ||
        location.search.includes('from=booking') ||
        location.search.includes('fromBooking=true')
      ) {
        toast.info('Redirecting back to Repair Booking Wizard...');
        setTimeout(() => {
          navigate('/customer/book');
        }, 800);
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to update settings.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRepair) return;

    setIsSubmittingReview(true);
    try {
      if (reviewTarget === 'technician') {
        const techId = selectedRepair.technician_id || selectedRepair.technician?.id;
        if (!techId) {
          toast.error('Assigned technician details missing for this repair.');
          setIsSubmittingReview(false);
          return;
        }
        const res = await ratingEngine.submitTechnicianReview({
          repairId: selectedRepair.id,
          customerId: profile?.id || user!.id,
          targetId: techId,
          rating,
          review: comment,
        });
        if (!res.success) throw new Error(res.error);
        toast.success('⭐ Technician review submitted successfully!');
      } else {
        const courierId = selectedRepair.delivery_partner_id || selectedRepair.delivery?.id || selectedRepair.delivery_assignment?.delivery_partner_id;
        if (!courierId) {
          toast.error('Assigned delivery partner details missing for this repair.');
          setIsSubmittingReview(false);
          return;
        }
        const res = await ratingEngine.submitDeliveryReview({
          repairId: selectedRepair.id,
          customerId: profile?.id || user!.id,
          targetId: courierId,
          rating,
          review: comment,
        });
        if (!res.success) throw new Error(res.error);
        toast.success('🚚 Courier delivery partner review submitted successfully!');
      }

      await auditEngine.logAdminAction('review_submitted', selectedRepair.id, {
        userId: user!.id,
        role: 'customer',
        metadata: { rating, target: reviewTarget },
      });

      fetchCustomerData();
    } catch (err: any) {
      toast.error(err.message || 'Failed to submit review.');
    } finally {
      setIsSubmittingReview(false);
      setShowReviewModal(false);
      setComment('');
    }
  };


  useEffect(() => {
    if (!user || !profile) return;

    fetchCustomerData();
    fetchDefaultAddress();

    // Subscribe to real-time updates on repair requests for this customer
    const repairChannel = supabase
      .channel(`customer-repairs-${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'repair_requests',
          filter: `customer_id=eq.${profile.id}`,
        },
        () => {
          fetchCustomerData();
        }
      )
      .subscribe();

    // Subscribe to notifications updates
    const notificationChannel = supabase
      .channel(`customer-notifications-${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${profile.id}`,
        },
        (payload: any) => {
          if (payload.new) {
            setCustomerNotifications((prev: any[]) => [payload.new, ...prev]);
            if (payload.new.title?.includes('OTP')) {
              toast.info(`📦 ${payload.new.title}: Code ${payload.new.metadata?.delivery_otp || 'Received'}`);
            }
          }
          fetchCustomerData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(repairChannel);
      supabase.removeChannel(notificationChannel);
    };
  }, [profile?.id]);

  const activeRepairsList = repairs.filter(
    (r) => !['Completed', 'Cancelled', 'Rejected'].includes(r.repair_status)
  );
  const pastRepairsList = repairs.filter((r) =>
    ['Completed', 'Cancelled', 'Rejected'].includes(r.repair_status)
  );

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header Panel */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b pb-5">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Customer Dashboard</h1>
            <p className="text-sm text-neutral mt-1">
              Welcome back, <strong>{profile?.full_name || user?.email}</strong>. Track your device repair lifecycle details here.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/customer/consultation">
              <Button variant="outline" size="sm">
                Schedule Consultation
              </Button>
            </Link>
            <Link to="/customer/book">
              <Button size="sm">
                Book a New Repair
              </Button>
            </Link>
          </div>
        </div>

        {/* Main Tabs */}
        <div className="flex border-b border-slate-200">
          <button
            onClick={() => navigate('/customer/dashboard')}
            className={`px-4 py-2.5 font-bold text-sm border-b-2 transition-all ${
              activeTab === 'active-repairs'
                ? 'border-primary text-primary'
                : 'border-transparent text-neutral hover:text-slate-700'
            }`}
          >
            Active Repairs ({activeRepairsList.length})
          </button>
          <button
            onClick={() => navigate('/customer/dashboard/history')}
            className={`px-4 py-2.5 font-bold text-sm border-b-2 transition-all ${
              activeTab === 'history'
                ? 'border-primary text-primary'
                : 'border-transparent text-neutral hover:text-slate-700'
            }`}
          >
            Repair History ({pastRepairsList.length})
          </button>
          <button
            onClick={() => navigate('/customer/dashboard/consultations')}
            className={`px-4 py-2.5 font-bold text-sm border-b-2 transition-all ${
              activeTab === 'consultations'
                ? 'border-primary text-primary'
                : 'border-transparent text-neutral hover:text-slate-700'
            }`}
          >
            Consultations ({consultations.length})
          </button>
          <button
            onClick={() => navigate('/customer/dashboard/addresses')}
            className={`px-4 py-2.5 font-bold text-sm border-b-2 transition-all ${
              activeTab === 'settings'
                ? 'border-primary text-primary'
                : 'border-transparent text-neutral hover:text-slate-700'
            }`}
          >
            Profile & Address Settings
          </button>
        </div>

        {/* Loading Skeletons */}
        {loading ? (
          <TableSkeleton rows={4} cols={5} />
        ) : (
          <div className="mt-4">
            {/* 1. Active Repairs List */}
            {activeTab === 'active-repairs' && (
              activeRepairsList.length === 0 ? (
                <NoRepairs onActionClick={() => navigate('/customer/book')} />
              ) : (
                <div className="grid gap-6 md:grid-cols-2">
                  {activeRepairsList.map((repair) => {
                    const matchingPayment = payments.find(
                      (p) => p.repair_request_id === repair.id && p.payment_status === 'Pending'
                    );
                    
                    return (
                      <Card key={repair.id} className="p-6 flex flex-col justify-between border-slate-200 shadow-md">
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <h3 className="font-bold text-slate-800 text-lg">
                              {repair.brand} {repair.model}
                            </h3>
                            <StatusBadge status={repair.repair_status} type="repair" />
                          </div>
                          <p className="text-xs text-slate-500 mb-2">
                            Request ID: <span className="font-mono">{repair.id.slice(0, 8)}</span>
                          </p>
                          <p className="text-sm text-slate-600 mb-4 line-clamp-2">
                            <strong>Issue:</strong> {repair.problem_description}
                          </p>

                          {renderTrackingTimelineSteps(repair)}

                          {/* Timeline snippet */}
                          <div className="bg-slate-50 p-3 rounded-lg border text-xs text-slate-600 mb-4">
                            <p className="font-bold mb-1 border-b pb-1 text-slate-700">Latest Event</p>
                            <p>Status: <span className="font-semibold text-primary capitalize">{repair.repair_status.replace(/_/g, ' ')}</span></p>
                            <p>Updated: {new Date(repair.updated_at).toLocaleString()}</p>
                          </div>

                          {/* Staff Assignment details */}
                          <div className="grid grid-cols-2 gap-4 border-t pt-4 mb-4 text-xs border-slate-100">
                            <div>
                              <p className="text-slate-400 font-bold mb-1 uppercase tracking-wider text-[10px]">Technician Details</p>
                              {repair.technician ? (
                                <div className="space-y-1 bg-white p-2.5 rounded-lg border border-slate-150 shadow-sm">
                                  <p className="font-extrabold text-slate-800">{repair.technician.profile?.full_name || 'Service Technician'}</p>
                                  <p className="text-slate-500 font-medium">{repair.technician.shop_name || 'Freelancer'}</p>
                                  <div className="flex flex-wrap items-center gap-x-2 text-[10px] text-slate-450 mt-1 pt-1 border-t border-slate-50">
                                    <span>⭐ {repair.technician.average_rating || '5.00'}</span>
                                    <span>•</span>
                                    <span>{repair.technician.experience_years || '5'}+ Yrs Exp</span>
                                  </div>
                                  <div className="text-[10px] text-primary font-bold mt-1">
                                    Distance: {(() => {
                                      const techDistance = deliveryRouteEngine.calculateDistance(
                                        { lat: repair.pickup_address?.latitude || 28.6139, lng: repair.pickup_address?.longitude || 77.2090 },
                                        { lat: repair.technician.latitude, lng: repair.technician.longitude }
                                      );
                                      const techEta = deliveryRouteEngine.calculateETA(techDistance);
                                      return `${techDistance} KM (Est. ${techEta} mins)`;
                                    })()}
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2 text-slate-400 italic font-semibold p-2 bg-slate-50 border rounded-lg">
                                  <span className="w-2 h-2 rounded-full bg-primary animate-ping" />
                                  <span>Assigning technician...</span>
                                </div>
                              )}
                            </div>
                            <div>
                              <p className="text-slate-400 font-bold mb-1 uppercase tracking-wider text-[10px]">Delivery Courier</p>
                              {repair.service_flow === 'OnsiteRepair' ? (
                                <div className="bg-emerald-50/50 border border-emerald-100 p-2.5 rounded-lg text-emerald-700 font-bold text-[10px]">
                                  🚗 Delivery Not Required (Onsite Repair Flow Selected)
                                </div>
                              ) : repair.service_flow === 'PickupRequired' ? (
                                 (() => {
                                   const assignment = Array.isArray(repair.delivery_assignment)
                                     ? repair.delivery_assignment[0]
                                     : repair.delivery_assignment;
                                   const courier = repair.delivery || assignment?.courier;

                                   if (courier) {
                                     const currentStatus = assignment?.status || repair.delivery_assignment_status || 'Assigned';
                                     return (
                                       <div className="space-y-1.5 bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
                                         <div className="flex items-center justify-between">
                                           <p className="font-extrabold text-slate-800 text-xs">{courier.full_name || 'Assigned Courier'}</p>
                                           <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                             {currentStatus}
                                           </span>
                                         </div>
                                         <div className="text-[11px] text-slate-600 space-y-0.5 font-medium">
                                           <p><strong>Phone:</strong> {courier.phone_number || 'N/A'}</p>
                                           <p><strong>Email:</strong> {courier.email || 'N/A'}</p>
                                           <p><strong>Vehicle:</strong> Motorcycle / Bike</p>
                                         </div>
                                         {courier.phone_number && (
                                           <div className="pt-1 border-t border-slate-100 flex items-center justify-between">
                                             <a
                                               href={`tel:${courier.phone_number}`}
                                               className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1 rounded-md transition-colors"
                                             >
                                               📞 Call Courier
                                             </a>
                                             {courier.email && (
                                               <a
                                                 href={`mailto:${courier.email}`}
                                                 className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3 py-1 rounded-md transition-colors"
                                               >
                                                 ✉️ Email Courier
                                               </a>
                                             )}
                                           </div>
                                         )}
                                       </div>
                                     );
                                   }

                                   if (repair.delivery_assignment_status === 'Searching') {
                                     return (
                                       <div className="flex items-center gap-2 text-primary italic font-semibold p-2 bg-primary/5 border border-primary/10 rounded-lg animate-pulse">
                                         <span className="w-2 h-2 rounded-full bg-primary animate-ping" />
                                         <span>Searching nearby courier...</span>
                                       </div>
                                     );
                                   }

                                   return (
                                     <p className="text-slate-400 italic p-2 bg-slate-50 border rounded-lg font-semibold text-xs">Awaiting courier dispatch...</p>
                                   );
                                 })()
                               ) : (
                                 <p className="text-slate-400 italic p-2 bg-slate-50 border rounded-lg font-semibold text-xs">Awaiting service flow decision...</p>
                               )}
                            </div>
                          </div>

                          {/* Live Tracking Map Component */}
                          {repair.repair_status !== 'Submitted' && (
                            <div className="mb-4">
                              <CustomerLiveTrackingMap repair={repair} />
                            </div>
                          )}

                          {/* Prominent Pickup Verification OTP Card */}
                          {(() => {
                            const otpCode = getPickupOtpForRepair(repair);
                            const assignmentStatus = repair.delivery_assignment?.status || (Array.isArray(repair.delivery_assignment) ? repair.delivery_assignment[0]?.status : null);
                            const isReturnLeg = ['Returning', 'Out For Delivery', 'Delivered'].includes(repair.repair_status) ||
                              ['CollectFromTechnician', 'TravellingToCustomerForDelivery', 'ReachedCustomerForDelivery', 'DeliveryOTPVerified'].includes(assignmentStatus);

                            const isPickupActive = !isReturnLeg && (
                              ['Accepted', 'Pickup Assigned', 'PickupAssigned', 'TravellingToCustomer', 'ReachedCustomer'].includes(repair.repair_status) ||
                              ['Assigned', 'TravellingToCustomer', 'ReachedCustomer'].includes(assignmentStatus)
                            );

                            if (otpCode && isPickupActive && repair.service_flow !== 'OnsiteRepair') {
                              return (
                                <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-4 my-4 shadow-md space-y-2 animate-fadeIn">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-black uppercase text-amber-800 tracking-wider flex items-center gap-1.5">
                                      🔐 Pickup Verification OTP Code
                                    </span>
                                    <span className="text-[10px] font-bold text-amber-700 bg-amber-200/60 px-2.5 py-0.5 rounded-full">
                                      Share with Courier
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-amber-200 shadow-inner">
                                    <div>
                                      <p className="text-[10px] font-bold text-slate-400 uppercase">Verification Code</p>
                                      <p className="text-2xl font-black text-amber-900 tracking-widest font-mono">{otpCode}</p>
                                    </div>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        navigator.clipboard.writeText(otpCode);
                                        toast.success('Pickup OTP code copied to clipboard!');
                                      }}
                                    >
                                      📋 Copy Code
                                    </Button>
                                  </div>
                                  <p className="text-[10px] text-amber-700 font-semibold">
                                    Provide this 6-digit code to courier <strong>{repair.delivery?.full_name || 'Partner'}</strong> upon device handoff for physical verification.
                                  </p>
                                </div>
                              );
                            }
                            return null;
                          })()}

                          {/* Prominent Freelance Customer Arrival OTP Card */}
                          {(() => {
                            if (repair.service_flow !== 'OnsiteRepair') return null;
                            const arrivalOtp = getFreelanceArrivalOtp(repair);
                            if (arrivalOtp && !repair.freelance_arrival_otp_verified && ['Accepted', 'Travelling', 'Reached'].includes(repair.repair_status)) {
                              return (
                                <div className="bg-sky-50 border-2 border-sky-300 rounded-xl p-4 my-4 shadow-md space-y-2 animate-fadeIn">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-black uppercase text-sky-800 tracking-wider flex items-center gap-1.5">
                                      🔐 Technician Arrival Verification OTP Code
                                    </span>
                                    <span className="text-[10px] font-bold text-sky-700 bg-sky-200/60 px-2.5 py-0.5 rounded-full">
                                      Share with Freelance Tech
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-sky-200 shadow-inner">
                                    <div>
                                      <p className="text-[10px] font-bold text-slate-400 uppercase">Verification Code</p>
                                      <p className="text-2xl font-black text-sky-900 tracking-widest font-mono">{arrivalOtp}</p>
                                    </div>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        navigator.clipboard.writeText(arrivalOtp);
                                        toast.success('Arrival OTP code copied to clipboard!');
                                      }}
                                    >
                                      📋 Copy Code
                                    </Button>
                                  </div>
                                  <p className="text-[10px] text-sky-700 font-semibold">
                                    Provide this 6-digit code to technician <strong>{repair.technician?.shop_name || repair.technician?.profile?.full_name || 'Freelancer'}</strong> upon doorstep arrival.
                                  </p>
                                </div>
                              );
                            }
                            return null;
                          })()}

                          {/* Prominent Freelance Service Completion OTP Card */}
                          {(() => {
                            if (repair.service_flow !== 'OnsiteRepair') return null;
                            const completionOtp = getFreelanceCompletionOtp(repair);
                            if (completionOtp && !repair.freelance_completion_otp_verified && ['Testing', 'Completed', 'Delivered'].includes(repair.repair_status)) {
                              return (
                                <div className="bg-indigo-50 border-2 border-indigo-300 rounded-xl p-4 my-4 shadow-md space-y-2 animate-fadeIn">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-black uppercase text-indigo-800 tracking-wider flex items-center gap-1.5">
                                      🎉 Service Completion Verification OTP Code
                                    </span>
                                    <span className="text-[10px] font-bold text-indigo-700 bg-indigo-200/60 px-2.5 py-0.5 rounded-full">
                                      Share with Freelance Tech
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-indigo-200 shadow-inner">
                                    <div>
                                      <p className="text-[10px] font-bold text-slate-400 uppercase">Verification Code</p>
                                      <p className="text-2xl font-black text-indigo-900 tracking-widest font-mono">{completionOtp}</p>
                                    </div>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        navigator.clipboard.writeText(completionOtp);
                                        toast.success('Completion OTP code copied to clipboard!');
                                      }}
                                    >
                                      📋 Copy Code
                                    </Button>
                                  </div>
                                  <p className="text-[10px] text-indigo-700 font-semibold">
                                    Provide this 6-digit code to technician <strong>{repair.technician?.shop_name || repair.technician?.profile?.full_name || 'Freelancer'}</strong> upon service completion before departure.
                                  </p>
                                </div>
                              );
                            }
                            return null;
                          })()}

                          {/* Prominent Return Delivery Verification OTP Card */}
                          {(() => {
                            if (['Delivered', 'Completed'].includes(repair.repair_status)) {
                              const isTechRated = submittedTechReviews.some((r: any) => r.repair_id === repair.id);
                              const isDelRated = submittedDelReviews.some((r: any) => r.repair_id === repair.id);
                              const matchingPayment = payments.find((p: any) => p.repair_request_id === repair.id);

                              return (
                                <div className="bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-xl p-5 my-4 shadow-lg space-y-3 animate-fadeIn">
                                  <div className="flex items-center justify-between">
                                    <h4 className="text-base font-black flex items-center gap-2">
                                      🎉 Repair Successfully Delivered
                                    </h4>
                                    <span className="text-[10px] font-extrabold bg-white/20 px-3 py-1 rounded-full uppercase tracking-wider">
                                      Completed
                                    </span>
                                  </div>
                                  <p className="text-xs text-emerald-100 font-medium">
                                    Your device has been repaired, tested, and safely handed back to you!
                                  </p>

                                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/20">
                                    {isTechRated ? (
                                      <span className="text-xs font-black bg-white text-emerald-800 px-3 py-1.5 rounded-lg shadow-sm">
                                        ✓ Technician Rated ⭐⭐⭐⭐⭐
                                      </span>
                                    ) : (
                                      <Button
                                        size="sm"
                                        className="bg-amber-400 hover:bg-amber-500 text-slate-900 font-extrabold border-none shadow-sm"
                                        onClick={() => {
                                          setSelectedRepair(repair);
                                          setReviewTarget('technician');
                                          setShowReviewModal(true);
                                        }}
                                      >
                                        ⭐ Rate Technician
                                      </Button>
                                    )}

                                    {isDelRated ? (
                                      <span className="text-xs font-black bg-white text-teal-800 px-3 py-1.5 rounded-lg shadow-sm">
                                        ✓ Delivery Partner Rated ⭐⭐⭐⭐⭐
                                      </span>
                                    ) : (
                                      <Button
                                        size="sm"
                                        className="bg-blue-400 hover:bg-blue-500 text-slate-900 font-extrabold border-none shadow-sm"
                                        onClick={() => {
                                          setSelectedRepair(repair);
                                          setReviewTarget('delivery');
                                          setShowReviewModal(true);
                                        }}
                                      >
                                        🚚 Rate Delivery Partner
                                      </Button>
                                    )}

                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="bg-white/10 hover:bg-white/20 text-white border-white/30 font-bold"
                                      onClick={() => downloadInvoicePDF(repair, matchingPayment)}
                                    >
                                      📄 Download Invoice
                                    </Button>

                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="bg-white/10 hover:bg-white/20 text-white border-white/30 font-bold"
                                      onClick={() => navigate('/customer/book')}
                                    >
                                      🔁 Book Another Repair
                                    </Button>
                                  </div>
                                </div>
                              );
                            }

                            const delOtpCode = getDeliveryOtpForRepair(repair);
                            const assignmentStatus = repair.delivery_assignment?.status || (Array.isArray(repair.delivery_assignment) ? repair.delivery_assignment[0]?.status : null);
                            const isDeliveryActive = ['Returning', 'Out For Delivery'].includes(repair.repair_status) ||
                              ['CollectFromTechnician', 'TravellingToCustomerForDelivery', 'ReachedCustomerForDelivery'].includes(assignmentStatus);

                            if (delOtpCode && isDeliveryActive) {
                              return (
                                <div className="bg-emerald-50 border-2 border-emerald-300 rounded-xl p-4 my-4 shadow-md space-y-2 animate-fadeIn">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-black uppercase text-emerald-800 tracking-wider flex items-center gap-1.5">
                                      📦 Return Delivery Verification OTP Code
                                    </span>
                                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-200/60 px-2.5 py-0.5 rounded-full">
                                      Share with Courier
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-emerald-200 shadow-inner">
                                    <div>
                                      <p className="text-[10px] font-bold text-slate-400 uppercase">Verification Code</p>
                                      <p className="text-2xl font-black text-emerald-900 tracking-widest font-mono">{delOtpCode}</p>
                                    </div>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        navigator.clipboard.writeText(delOtpCode);
                                        toast.success('Delivery OTP code copied to clipboard!');
                                      }}
                                    >
                                      📋 Copy Code
                                    </Button>
                                  </div>
                                  <p className="text-[10px] text-emerald-700 font-semibold">
                                    Provide this 6-digit code to courier <strong>{repair.delivery?.full_name || 'Partner'}</strong> upon device handback to confirm successful delivery.
                                  </p>
                                </div>
                              );
                            }
                            return null;
                          })()}
                        </div>

                        {/* Interactive Actions Grid */}
                        <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
                          {(() => {
                            if (['Delivered', 'Completed'].includes(repair.repair_status)) {
                              return null; // Hide delivery OTP action buttons when delivered
                            }
                            const assignmentStatus = repair.delivery_assignment?.status || (Array.isArray(repair.delivery_assignment) ? repair.delivery_assignment[0]?.status : null);
                            const isReturnLeg = ['Returning', 'Out For Delivery'].includes(repair.repair_status) ||
                              ['CollectFromTechnician', 'TravellingToCustomerForDelivery', 'ReachedCustomerForDelivery'].includes(assignmentStatus);

                            if (isReturnLeg) {
                              const delOtpCode = getDeliveryOtpForRepair(repair);
                              if (delOtpCode) {
                                return (
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white border-none shadow-sm"
                                    onClick={() => {
                                      setOtpModalCode(delOtpCode);
                                      setSelectedRepair(repair);
                                      setShowOtpModal(true);
                                    }}
                                  >
                                    📦 View Delivery OTP
                                  </Button>
                                );
                              }
                            } else {
                              const pickupOtpCode = getPickupOtpForRepair(repair);
                              if (pickupOtpCode) {
                                return (
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => {
                                      setOtpModalCode(pickupOtpCode);
                                      setSelectedRepair(repair);
                                      setShowOtpModal(true);
                                    }}
                                  >
                                    🔐 View Pickup OTP
                                  </Button>
                                );
                              }
                            }
                            return null;
                          })()}

                          <Button variant="outline" size="sm" onClick={() => handleOpenTimeline(repair)}>
                            Timeline Log
                          </Button>

                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => {
                              setSelectedRepair(repair);
                              setShowComplaintModal(true);
                            }}
                            className="bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200 font-bold"
                          >
                            🚨 File Complaint
                          </Button>

                          {/* Diagnostic quote review approval action */}
                          {repair.repair_status === 'Diagnosis' && (
                            <Button size="sm" onClick={() => {
                              setSelectedRepair(repair);
                              setShowApprovalModal(true);
                            }}>
                              Review & Approve Quote
                            </Button>
                          )}

                          {/* Payment action */}
                          {repair.repair_status === 'Testing' && matchingPayment && (
                            <Button size="sm" onClick={() => {
                              setSelectedRepair(repair);
                              setShowPaymentModal(true);
                            }}>
                              Pay Invoice (${matchingPayment.amount})
                            </Button>
                          )}

                           {/* Cancellation action */}
                           {(() => {
                             const historyList = repair.history || [];
                             const hasTravelling = historyList.some((h: any) => h.status === 'Travelling');
                             const hasReached = historyList.some((h: any) => h.status === 'Reached');
                             const isOndemandTravellingOrReached = repair.repair_status === 'Accepted' && (hasTravelling || hasReached);
                             
                             const canCancelNoFee = ['Submitted'].includes(repair.repair_status) || (repair.repair_status === 'Accepted' && !hasTravelling && !hasReached);
                             const canCancelWithFee = isOndemandTravellingOrReached;
                             const isCancellationAllowed = canCancelNoFee || canCancelWithFee;

                             if (['Completed', 'Cancelled'].includes(repair.repair_status)) {
                               return null;
                             }

                             if (isCancellationAllowed) {
                               return (
                                 <div className="flex flex-col items-end gap-1">
                                   <Button variant="danger" size="sm" onClick={() => {
                                     setSelectedRepair(repair);
                                     setShowCancelConfirm(true);
                                   }}>
                                     Cancel Order
                                   </Button>
                                   {canCancelWithFee && (
                                     <span className="text-[10px] text-amber-650 font-bold animate-pulse">
                                       ⚠️ $10.00 cancellation fee applies
                                     </span>
                                   )}
                                 </div>
                               );
                             }

                             return (
                               <span className="text-[10px] text-slate-400 italic font-semibold bg-slate-50 border px-2 py-1 rounded">
                                 ℹ️ Cancellation unavailable (device in physical repair/transit)
                               </span>
                             );
                           })()}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )
            )}

            {/* 2. Repair History Tab */}
            {activeTab === 'history' && (
              pastRepairsList.length === 0 ? (
                <NoRepairs actionLabel="Create Repair" onActionClick={() => navigate('/customer/book')} />
              ) : (
                <div className="border border-slate-200 bg-white rounded-lg overflow-hidden shadow-sm">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-sm text-slate-700">
                    <thead className="bg-slate-50 font-semibold text-slate-500">
                      <tr>
                        <th className="px-6 py-3">Repair ID</th>
                        <th className="px-6 py-3">Device</th>
                        <th className="px-6 py-3">Completed Date</th>
                        <th className="px-6 py-3">Final Status</th>
                        <th className="px-6 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pastRepairsList.map((repair) => (
                        <tr key={repair.id} className="hover:bg-slate-50">
                          <td className="px-6 py-4 font-mono text-xs">{repair.id.slice(0, 8)}</td>
                          <td className="px-6 py-4 font-bold">{repair.brand} {repair.model}</td>
                          <td className="px-6 py-4 text-slate-500">
                            {new Date(repair.updated_at).toLocaleDateString()}
                          </td>
                          <td className="px-6 py-4">
                            <StatusBadge status={repair.repair_status} type="repair" />
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button variant="outline" size="sm" onClick={() => handleOpenTimeline(repair)}>
                                Timeline
                              </Button>
                              {repair.repair_status === 'Completed' && (
                                <>
                                  {submittedTechReviews.some((r: any) => r.repair_id === repair.id) ? (
                                    <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-md">
                                      ✓ Tech Rated ⭐
                                    </span>
                                  ) : (
                                    <Button size="sm" variant="outline" onClick={() => {
                                      setSelectedRepair(repair);
                                      setReviewTarget('technician');
                                      setShowReviewModal(true);
                                    }}>
                                      ⭐ Rate Tech
                                    </Button>
                                  )}

                                  {submittedDelReviews.some((r: any) => r.repair_id === repair.id) ? (
                                    <span className="text-[10px] font-extrabold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-1 rounded-md">
                                      ✓ Courier Rated 🚚
                                    </span>
                                  ) : (
                                    <Button size="sm" variant="outline" onClick={() => {
                                      setSelectedRepair(repair);
                                      setReviewTarget('delivery');
                                      setShowReviewModal(true);
                                    }}>
                                      🚚 Rate Courier
                                    </Button>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}

            {/* 3. Consultations Tab */}
            {activeTab === 'consultations' && (
              consultations.length === 0 ? (
                <div className="text-center py-10 bg-white border rounded-lg">
                  <p className="text-slate-500 font-semibold mb-3">No consultations booked.</p>
                  <Link to="/customer/consultation">
                    <Button size="sm">Book a consultation slot</Button>
                  </Link>
                </div>
              ) : (
                <div className="grid gap-6 md:grid-cols-2">
                  {consultations.map((booking) => {
                    const countdown = videoEngine.getCountdownText(booking.scheduled_date + 'T' + booking.scheduled_time + ':00.000Z', 30);
                    
                    return (
                      <Card key={booking.id} className="p-5 border-slate-200 shadow-md">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-mono font-semibold text-slate-400">
                            Booking ID: #{booking.id.slice(0, 8)}
                          </span>
                          <Badge
                            variant={
                              booking.consultation_status === 'Completed'
                                ? 'success'
                                : booking.consultation_status === 'Cancelled'
                                ? 'danger'
                                : 'primary'
                            }
                          >
                            {booking.consultation_status}
                          </Badge>
                        </div>
                        <h4 className="font-bold text-slate-800 text-base mb-1">
                          Video Diagnostic Review Call
                        </h4>
                        <p className="text-xs text-slate-500 mb-3">
                          Scheduled: {booking.scheduled_date} at {booking.scheduled_time} (30 Mins)
                        </p>

                        <div className="bg-slate-50 rounded border p-3 mb-4 text-xs font-semibold">
                          <p className="text-slate-400">Live Status</p>
                          <p className="text-slate-800 mt-0.5">{countdown.text}</p>
                        </div>

                        {/* Video actions */}
                        <div className="flex items-center justify-end space-x-2 pt-2 border-t">
                          {booking.consultation_status === 'Booked' && countdown.status === 'active' && (
                            <Button size="sm" variant="success">
                              Join Meeting
                            </Button>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )
            )}

            {/* 4. Profile & Address Settings */}
            {activeTab === 'settings' && (
              <Card className="p-6 max-w-md border-slate-200 shadow-md">
                <h3 className="font-bold text-lg mb-4 text-slate-800">Account Details</h3>
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Account Email</label>
                    <Input value={user?.email || ''} disabled className="bg-slate-100 cursor-not-allowed" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                      Full Name <span className="text-rose-500 font-extrabold">*</span>
                    </label>
                    <Input
                      placeholder="Enter full name"
                      value={custFullName}
                      onChange={(e) => setCustFullName(e.target.value)}
                      className="focus:ring-2 focus:ring-amber-500 border-amber-300 font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                      Phone Contact <span className="text-rose-500 font-extrabold">*</span>
                    </label>
                    <Input
                      ref={phoneInputRef}
                      placeholder="Enter 10-digit Indian mobile number (e.g. 9876543210)"
                      value={phoneNum}
                      onChange={(e) => setPhoneNum(e.target.value)}
                      className="focus:ring-2 focus:ring-amber-500 border-amber-300 font-semibold"
                    />
                    <p className="text-[10px] text-slate-400 font-medium">Must be a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.</p>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Delivery Address</label>
                    <Textarea
                      placeholder="Enter full shipping/billing address details"
                      value={addressLine}
                      onChange={(e) => setAddressLine(e.target.value)}
                    />
                  </div>
                  <Button type="submit" loading={isSavingProfile} className="w-full">
                    Save Settings
                  </Button>
                </form>
              </Card>
            )}
          </div>
        )}

        {/* MODAL 1: Timeline Log Overlay */}
        <Dialog
          isOpen={showTimelineModal}
          onClose={() => setShowTimelineModal(false)}
          title="Repair Lifecycle Tracker"
        >
          {selectedRepair && (
            <div className="space-y-4">
              <div className="border-b pb-3 mb-2">
                <h4 className="font-bold text-slate-800">{selectedRepair.brand} {selectedRepair.model}</h4>
                <p className="text-xs text-neutral">Request ID: {selectedRepair.id}</p>
              </div>
              <Timeline items={repairEngine.generateTimeline(repairHistory)} />
            </div>
          )}
        </Dialog>

        {/* MODAL 2: Diagnosis Review & Approval */}
        <Dialog
          isOpen={showApprovalModal}
          onClose={() => setShowApprovalModal(false)}
          title="Inspection Quote Approval"
        >
          {selectedRepair && (
            <div className="space-y-4">
              <h4 className="font-bold text-slate-800 text-sm border-b pb-2">Diagnostic Summary</h4>
              <div className="bg-slate-50 border rounded-lg p-3 text-xs text-slate-700 space-y-2">
                <p><strong>Findings:</strong> {selectedRepair.diagnostic_notes || 'No issues found.'}</p>
                <div className="border-t pt-2 space-y-1 font-semibold">
                  <div className="flex justify-between">
                    <span>Part Cost:</span>
                    <span>${selectedRepair.part_cost || 0}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Labor Cost:</span>
                    <span>${selectedRepair.labor_cost || 0}</span>
                  </div>
                  <div className="flex justify-between text-slate-900 border-t pt-1 font-bold">
                    <span>Subtotal Quote:</span>
                    <span>${(selectedRepair.part_cost || 0) + (selectedRepair.labor_cost || 0)}</span>
                  </div>
                </div>
              </div>
              <p className="text-xs text-neutral leading-normal">
                By clicking approve, you authorize the technician to order components and initiate diagnostics repair work.
              </p>
              <div className="flex space-x-3 pt-2">
                <Button className="flex-1" onClick={handleApproveDiagnostics}>
                  Approve & Start Repairs
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    setShowApprovalModal(false);
                    setShowCancelConfirm(true);
                  }}
                >
                  Reject & Cancel Request
                </Button>
              </div>
            </div>
          )}
        </Dialog>

        {/* MODAL 3: Payment Checkout simulation */}
        <Dialog
          isOpen={showPaymentModal}
          onClose={() => setShowPaymentModal(false)}
          title="Secure Invoice Checkout"
        >
          {selectedRepair && (
            <form onSubmit={handleProcessPayment} className="space-y-4">
              <div className="bg-slate-50 border rounded-lg p-4 text-xs space-y-1.5 font-bold text-slate-700">
                <div className="flex justify-between border-b pb-1.5 text-slate-800 text-sm">
                  <span>Device Invoice:</span>
                  <span>{selectedRepair.brand} {selectedRepair.model}</span>
                </div>
                <div className="flex justify-between">
                  <span>Base Quote Charge:</span>
                  <span>${(selectedRepair.part_cost || 0) + (selectedRepair.labor_cost || 0)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Platform Service Charge:</span>
                  <span>$5.00</span>
                </div>
                <div className="flex justify-between text-slate-900 border-t pt-2 text-sm font-extrabold">
                  <span>Total Due Payment (Inc. GST):</span>
                  <span>
                    ${
                      pricingEngine.calculatePrice({
                        issueCategory: selectedRepair.problem_category,
                        priority: selectedRepair.priority_type === 'Emergency' ? 'urgent' : selectedRepair.priority_type === 'Express' ? 'express' : 'standard',
                      }).totalPrice + (selectedRepair.part_cost || 0) + (selectedRepair.labor_cost || 0)
                    }
                  </span>
                </div>
              </div>

              <h4 className="text-xs font-bold text-slate-800 border-b pb-1">Payment Method (Online Payment Gateway)</h4>
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-700 uppercase">Cardholder Name</label>
                  <Input
                    required
                    placeholder="John Doe"
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-700 uppercase">Card Number</label>
                  <Input
                    required
                    placeholder="4111 2222 3333 4444"
                    maxLength={19}
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-700 uppercase">Expiration</label>
                    <Input
                      required
                      placeholder="MM/YY"
                      maxLength={5}
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-700 uppercase">CVV</label>
                    <Input
                      required
                      type="password"
                      placeholder="***"
                      maxLength={3}
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <Button type="submit" loading={isProcessingPayment} className="w-full mt-4">
                Authorize Payment Transaction
              </Button>
            </form>
          )}
        </Dialog>

        {/* MODAL 4: Review submission */}
        <Dialog
          isOpen={showReviewModal}
          onClose={() => setShowReviewModal(false)}
          title="Share Your Feedback"
        >
          {selectedRepair && (
            <form onSubmit={handleSubmitReview} className="space-y-4">
              <p className="text-xs text-neutral leading-relaxed">
                We value your experience! Rate the technician repair services and leave feedback.
              </p>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Rating Stars</label>
                <Select
                  options={[
                    { value: '5', label: '★★★★★ (5 Stars)' },
                    { value: '4', label: '★★★★☆ (4 Stars)' },
                    { value: '3', label: '★★★☆☆ (3 Stars)' },
                    { value: '2', label: '★★☆☆☆ (2 Stars)' },
                    { value: '1', label: '★☆☆☆☆ (1 Star)' },
                  ]}
                  value={String(rating)}
                  onChange={(e) => setRating(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Your Comments</label>
                <Textarea
                  required
                  rows={3}
                  placeholder="Write your repair experience review here..."
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
              </div>

              <Button type="submit" loading={isSubmittingReview} className="w-full mt-2">
                Submit Rating & Review
              </Button>
            </form>
          )}
        </Dialog>

        {/* MODAL: Customer Complaint Submission */}
        <Dialog
          isOpen={showComplaintModal}
          onClose={() => setShowComplaintModal(false)}
          title={`File a Complaint / Dispute (#${selectedRepair?.id?.slice(0, 8)})`}
        >
          {selectedRepair && (
            <form onSubmit={handleSubmitComplaint} className="space-y-4">
              <p className="text-xs text-slate-500 leading-relaxed">
                Report an issue regarding technician behavior, delivery delay, repair quality, or payment discrepancy. Our Admin Desk will investigate immediately.
              </p>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Complaint Category / Target</label>
                <Select
                  options={[
                    { value: 'Technician', label: '🛠️ Technician Dispute / Behavior' },
                    { value: 'Delivery Partner', label: '🚚 Delivery Partner / Courier Delay' },
                    { value: 'Repair Quality', label: '🔧 Repair Quality / Defect' },
                    { value: 'Behaviour', label: '💬 Unprofessional Behaviour' },
                    { value: 'Delay', label: '⏱️ SLA Delay / No Show' },
                    { value: 'Payment', label: '💳 Payment Mismatch' },
                    { value: 'Other', label: '📌 Other Issue' },
                  ]}
                  value={complaintCategory}
                  onChange={(e) => setComplaintCategory(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Complaint Title</label>
                <Input
                  required
                  placeholder="E.g. Technician delayed pickup by 3 hours"
                  value={complaintTitle}
                  onChange={(e) => setComplaintTitle(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Detailed Description</label>
                <Textarea
                  required
                  rows={4}
                  placeholder="Provide full details of the incident or dispute..."
                  value={complaintDescription}
                  onChange={(e) => setComplaintDescription(e.target.value)}
                />
              </div>

              <Button type="submit" loading={isSubmittingComplaint} variant="danger" className="w-full mt-2 font-bold">
                🚨 Submit Official Complaint
              </Button>
            </form>
          )}
        </Dialog>

        {/* MODAL 5: Verification OTP Modal (Pickup vs Return Delivery) */}
        {(() => {
          const assignmentStatus = selectedRepair?.delivery_assignment?.status || (Array.isArray(selectedRepair?.delivery_assignment) ? selectedRepair?.delivery_assignment[0]?.status : null);
          const isReturnLeg = ['Returning', 'Out For Delivery', 'Delivered'].includes(selectedRepair?.repair_status) ||
            ['CollectFromTechnician', 'TravellingToCustomerForDelivery', 'ReachedCustomerForDelivery', 'DeliveryOTPVerified'].includes(assignmentStatus);

          const modalTitle = isReturnLeg ? "Return Delivery Verification OTP Code" : "Pickup Verification OTP Code";
          const modalHeader = isReturnLeg ? "📦 6-Digit Return Delivery Verification Code" : "🔐 6-Digit Pickup Verification Code";
          const modalText = isReturnLeg
            ? `Share this code with your courier ${selectedRepair?.delivery?.full_name || 'Partner'} upon device handback to confirm successful return.`
            : `Share this code with your courier ${selectedRepair?.delivery?.full_name || 'Partner'} when they arrive for device pickup.`;

          return (
            <Dialog
              isOpen={showOtpModal}
              onClose={() => setShowOtpModal(false)}
              title={modalTitle}
            >
              {selectedRepair && (
                <div className="space-y-4 text-center py-2">
                  <div className={cn(
                    "border-2 rounded-xl p-6 shadow-inner space-y-3",
                    isReturnLeg ? "bg-emerald-50 border-emerald-300" : "bg-amber-50 border-amber-300"
                  )}>
                    <p className={cn(
                      "text-xs font-bold uppercase tracking-wider",
                      isReturnLeg ? "text-emerald-800" : "text-amber-800"
                    )}>
                      {modalHeader}
                    </p>
                    <h2 className={cn(
                      "text-4xl font-black tracking-widest font-mono select-all",
                      isReturnLeg ? "text-emerald-900" : "text-amber-900"
                    )}>
                      {otpModalCode || '******'}
                    </h2>
                    <p className={cn(
                      "text-xs font-semibold leading-relaxed",
                      isReturnLeg ? "text-emerald-700" : "text-amber-700"
                    )}>
                      {modalText}
                    </p>
                  </div>

                  <div className="bg-slate-50 border p-3 rounded-lg text-left text-xs text-slate-600 space-y-1">
                    <p><strong>Device:</strong> {selectedRepair.brand} {selectedRepair.model}</p>
                    <p><strong>Courier:</strong> {selectedRepair.delivery?.full_name || 'Courier Partner'}</p>
                    <p><strong>Status:</strong> <span className="font-bold text-primary">{selectedRepair.repair_status}</span></p>
                  </div>

                  <div className="flex gap-2 justify-center pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (otpModalCode) {
                          navigator.clipboard.writeText(otpModalCode);
                          toast.success(`${isReturnLeg ? 'Delivery' : 'Pickup'} OTP code copied to clipboard!`);
                        }
                      }}
                    >
                      📋 Copy OTP Code
                    </Button>
                    <Button size="sm" onClick={() => setShowOtpModal(false)}>
                      Close
                    </Button>
                  </div>
                </div>
              )}
            </Dialog>
          );
        })()}

        {/* MODAL 6: Cancel confirmation */}
        <ConfirmDialog
          isOpen={showCancelConfirm}
          onClose={() => setShowCancelConfirm(false)}
          onConfirm={handleCancelRequest}
          action="Cancel"
          title="Cancel Repair Order"
          description={(() => {
            if (!selectedRepair) return "Are you sure you want to cancel this repair request order?";
            const historyList = selectedRepair.history || [];
            const hasTravelling = historyList.some((h: any) => h.status === 'Travelling');
            const hasReached = historyList.some((h: any) => h.status === 'Reached');
            const hasFee = selectedRepair.repair_status === 'Accepted' && (hasTravelling || hasReached);
            return hasFee 
              ? "Warning: Since the technician is already travelling or has arrived at your location, a cancellation fee of $10.00 will be charged to your account. Are you sure you want to cancel?"
              : "Are you sure you want to cancel this repair request order? This action cannot be undone.";
          })()}
        />
      </div>
    </DashboardLayout>
  );
};
export default CustomerDashboard;
