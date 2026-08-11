/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/exhaustive-deps */
import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { DashboardLayout } from '@/layouts/DashboardLayout';
const Map = React.lazy(() => import('@/components/ui/Map'));
import { otpEngine } from '@/services/engines/otpEngine';
import { otpRateLimiter } from '@/utils/otpRateLimiter';
import { deliveryRouteEngine } from '@/services/engines/deliveryRouteEngine';
import { trackingEngine } from '@/services/engines/trackingEngine';
import { assignmentEngine } from '@/services/engines/assignmentEngine';
import { DeliveryProfile } from './DeliveryProfile';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { getCurrentLifecycleState } from '@/services/lifecycle/lifecycleHelper';

// Strict state machine dictionary
// CRITICAL: CollectFromTechnician MUST go to TravellingToCustomerForDelivery (return leg),
// NOT TravellingToCustomer (which is the pickup leg and triggers Pickup OTP).
const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  'Assigned': ['TravellingToCustomer'],
  'TravellingToCustomer': ['ReachedCustomer'],
  'ReachedCustomer': ['PickupOTPVerified'],
  'PickupOTPVerified': ['DeviceCollected'],
  'DeviceCollected': ['TravellingToTechnician'],
  'TravellingToTechnician': ['DeliveredToTechnician'],
  'DeliveredToTechnician': ['WaitingForRepair'],
  'WaitingForRepair': ['CollectFromTechnician', 'TravellingToCustomerForDelivery'],
  'CollectFromTechnician': ['TravellingToCustomerForDelivery'],
  'TravellingToCustomerForDelivery': ['ReachedCustomerForDelivery'],
  'ReachedCustomerForDelivery': ['DeliveryOTPVerified'],
  'DeliveryOTPVerified': ['Delivered'],
  'Delivered': ['Completed'],
};

export const DeliveryDashboard: React.FC = () => {
  const { user, profile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  
  // Tabs
  const activeTab = location.pathname.split('/').pop() || 'sheet';

  // Data states
  const [activeJobs, setActiveJobs] = useState<any[]>([]);
  const [completedJobs, setCompletedJobs] = useState<any[]>([]);
  const [availableJobs, setAvailableJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedJob, setSelectedJob] = useState<any | null>(null);

  // OTP Verification dialog states
  const [showOtpDialog, setShowOtpDialog] = useState(false);
  const [otpType, setOtpType] = useState<'pickup' | 'delivery'>('pickup');
  const [otpInput, setOtpInput] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  // Phase 2: Lab Receive Custody OTP states (Delivery Partner -> Technician)
  const [showLabReceiveOtpDialog, setShowLabReceiveOtpDialog] = useState(false);
  const [labReceiveOtpInput, setLabReceiveOtpInput] = useState('');
  const [isVerifyingLabReceiveOtp, setIsVerifyingLabReceiveOtp] = useState(false);

  // Phase 2: Lab Return Custody OTP states (Technician -> Delivery Partner)
  const [showLabReturnOtpDialog, setShowLabReturnOtpDialog] = useState(false);
  const [labReturnOtpInput, setLabReturnOtpInput] = useState('');
  const [isVerifyingLabOtp, setIsVerifyingLabOtp] = useState(false);

  // Profile status check
  const [gpsPermissionDenied, setGpsPermissionDenied] = useState(false);
  const [gpsLost, setGpsLost] = useState(false);

  // Cancellation variables
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('Personal Emergency');
  const [cancelCustomText, setCancelCustomText] = useState('');
  const [submittingCancellation, setSubmittingCancellation] = useState(false);
  const [customerCancelledJob, setCustomerCancelledJob] = useState<any>(null);

  const selectedJobRef = useRef<any>(null);
  useEffect(() => {
    selectedJobRef.current = selectedJob;
  }, [selectedJob]);

  // GPS Movement Simulation & Hardware Tracking states
  const [courierLocation, setCourierLocation] = useState({ lat: 28.6139, lng: 77.2090 }); // Delhi Default
  const [isLiveTracking, setIsLiveTracking] = useState(false);
  const [isSimulatingGps, setIsSimulatingGps] = useState(false);
  const [simulationIndex, setSimulationIndex] = useState(0);

  const watchIdRef = useRef<number | null>(null);
  const gpsRetryTimerRef = useRef<any>(null);
  const lastLocationTimeRef = useRef<number>(0);
  const isSyncingRef = useRef(false);

  // 1. Fetch profile and verify eligibility
  async function checkProfileAndKyc() {
    if (!user) return;
    try {
      const { data, error } = await (supabase
        .from('delivery_partner_profiles') as any)
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (error) throw error;

      if (data && data.latitude && data.longitude) {
        setCourierLocation({ lat: data.latitude, lng: data.longitude });
      }
    } catch (err) {
      console.error('Failed to query delivery profile:', err);
    }
  }

  // 2. Fetch jobs list
  async function fetchDeliveryAssignments(isBackground = false) {
    if (!user) {
      setLoading(false);
      return;
    }
    if (!isBackground) {
      setLoading(true);
    }
    try {
      const { data, error } = await (supabase
        .from('delivery_assignments') as any)
        .select(`
          *,
          repair:repair_request_id(
            *,
            pickup_address:pickup_address_id(address_line, landmark, city, state, postal_code, latitude, longitude),
            customer:customer_id(id, full_name, phone_number),
            technician:technician_id(shop_name, shop_address, latitude, longitude, profile:profile_id(full_name, phone_number))
          )
        `)
        .eq('delivery_partner_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const active = (data || []).filter((j: any) => j.status !== 'Completed' && j.status !== 'Delivered' && j.status !== 'Cancelled');
      const completed = (data || []).filter((j: any) => j.status === 'Completed' || j.status === 'Delivered');

      setActiveJobs(active);
      setCompletedJobs(completed);

      // Auto-sync database status to Available when courier has 0 active transit jobs
      if (user?.id) {
        const targetStatus = active.length > 0 ? 'Busy' : 'Available';
        await (supabase.from('delivery_partner_profiles') as any)
          .update({
            current_status: targetStatus,
            availability: 'Online',
            updated_at: new Date().toISOString()
          })
          .eq('id', user.id);
      }

      // Query available delivery jobs from active offers
      const { data: offersData, error: offersErr } = await (supabase
        .from('delivery_offers') as any)
        .select(`
          *,
          repair:repair_request_id(
            *,
            pickup_address:pickup_address_id(*),
            customer:customer_id(full_name, phone_number),
            technician:technician_id(shop_name, shop_address, latitude, longitude, profile:profile_id(phone_number))
          )
        `)
        .eq('delivery_partner_id', user.id)
        .eq('status', 'Pending')
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false });

      if (offersErr) throw offersErr;

      const activeOffers = (offersData || [])
        .map((off: any) => {
          if (!off.repair) return null;
          return {
            ...off.repair,
            offer_id: off.id,
            expires_at: off.expires_at,
            secondsLeft: Math.max(0, Math.floor((new Date(off.expires_at).getTime() - Date.now()) / 1000))
          };
        })
        .filter((r: any) => r !== null && r.secondsLeft > 0);

      setAvailableJobs(activeOffers);

      // Default active selected job (do not overwrite if already selected)
      if (!selectedJobRef.current) {
        if (active.length > 0) {
          setSelectedJob(active[0]);
          const lat = active[0].repair?.pickup_address?.latitude || 28.6139;
          const lng = active[0].repair?.pickup_address?.longitude || 77.2090;
          setCourierLocation({ lat, lng });
        } else if (completed.length > 0) {
          setSelectedJob(completed[0]);
        }
      }
    } catch {
      if (!isBackground) toast.error('Failed to load delivery assignments.');
    } finally {
      if (!isBackground) setLoading(false);
    }
  }

  // 3. Offline tracking queue synchronization
  const syncOfflineCoordinates = async () => {
    if (!navigator.onLine || isSyncingRef.current || !user) return;
    isSyncingRef.current = true;
    try {
      const queueJson = localStorage.getItem('pcwyse_offline_delivery_coordinates');
      if (!queueJson) return;
      const queue: any[] = JSON.parse(queueJson);
      if (queue.length === 0) return;

      console.log(`[Offline Sync] Syncing ${queue.length} coordinates...`);
      let successCount = 0;
      for (const item of queue) {
        const res = await trackingEngine.logCoordinate(
          item.assignmentId,
          item.lat,
          item.lng,
          item.deliveryPartnerId,
          item.repairRequestId,
          item.speed,
          item.heading
        );
        if (res.success) successCount++;
      }
      
      const remaining = queue.slice(successCount);
      if (remaining.length === 0) {
        localStorage.removeItem('pcwyse_offline_delivery_coordinates');
        console.log('[Offline Sync] All coordinates synchronized successfully.');
      } else {
        localStorage.setItem('pcwyse_offline_delivery_coordinates', JSON.stringify(remaining));
      }
    } catch (err) {
      console.error('[Offline Sync] Synchronization error:', err);
    } finally {
      isSyncingRef.current = false;
    }
  };

  // 4. Log coordinate ping
  const logLocationUpdate = async (assignmentId: string, lat: number, lng: number, speed?: number, heading?: number) => {
    if (!user || !selectedJob) return;

    // Throttle: Log pings at most once every 10 seconds
    const now = Date.now();
    if (now - lastLocationTimeRef.current < 9000) return;
    lastLocationTimeRef.current = now;

    // Update coordinate state in the database delivery_partner_profiles table
    await (supabase
      .from('delivery_partner_profiles') as any)
      .update({
        latitude: lat,
        longitude: lng,
        updated_at: new Date().toISOString()
      })
      .eq('id', user.id);

    const payload = {
      assignmentId,
      lat,
      lng,
      deliveryPartnerId: user.id,
      repairRequestId: selectedJob.repair_request_id,
      speed,
      heading,
      timestamp: new Date().toISOString()
    };

    if (!navigator.onLine) {
      const queueJson = localStorage.getItem('pcwyse_offline_delivery_coordinates') || '[]';
      const queue = JSON.parse(queueJson);
      // Prevent duplicate coordinate inserts
      if (!queue.some((q: any) => Math.abs(q.lat - lat) < 0.00001 && Math.abs(q.lng - lng) < 0.00001)) {
        queue.push(payload);
        localStorage.setItem('pcwyse_offline_delivery_coordinates', JSON.stringify(queue));
      }
      return;
    }

    await trackingEngine.logCoordinate(
      assignmentId,
      lat,
      lng,
      user.id,
      selectedJob.repair_request_id,
      speed,
      heading
    );
  };

  // 5. GPS Hardware Location Tracker
  const startLiveTracking = () => {
    if (!selectedJob || !user) return;

    if (!navigator.geolocation) {
      toast.warning('Geolocation API not supported by browser.');
      return;
    }

    // Verify permission
    navigator.geolocation.getCurrentPosition(
      () => {
        setGpsPermissionDenied(false);
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          setGpsPermissionDenied(true);
          toast.error('GPS permission denied. Please enable location settings.');
          // Automatically set offline
          (supabase.from('delivery_partner_profiles') as any)
            .update({ availability: 'Offline' })
            .eq('id', user.id)
            .then(checkProfileAndKyc);
        }
      }
    );

    if (gpsPermissionDenied) return;

    setIsLiveTracking(true);
    setGpsLost(false);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        setGpsLost(false);
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const speed = position.coords.speed !== null ? position.coords.speed * 3.6 : 0;
        const heading = position.coords.heading !== null ? position.coords.heading : 0;

        setCourierLocation({ lat, lng });
        logLocationUpdate(selectedJob.id, lat, lng, speed, heading);
      },
      (error) => {
        console.error('watchPosition failure:', error);
        setGpsLost(true);
        // Start retry loop
        if (gpsRetryTimerRef.current) clearInterval(gpsRetryTimerRef.current);
        gpsRetryTimerRef.current = setInterval(() => {
          console.log('[GPS Retry] Reconnecting tracking signal...');
          startLiveTracking();
        }, 30000);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    );
  };

  const stopLiveTracking = () => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (gpsRetryTimerRef.current) {
      clearInterval(gpsRetryTimerRef.current);
      gpsRetryTimerRef.current = null;
    }
    setIsLiveTracking(false);
  };

  // Effect hooks for sync loops and cleanup
  useEffect(() => {
    if (!user?.id) return;
    checkProfileAndKyc();
    fetchDeliveryAssignments();
    window.addEventListener('online', syncOfflineCoordinates);
    const offlineSyncInterval = setInterval(syncOfflineCoordinates, 30000);

    return () => {
      window.removeEventListener('online', syncOfflineCoordinates);
      clearInterval(offlineSyncInterval);
      stopLiveTracking();
    };
  }, [user?.id]);

  // Real-time dispatch offer countdown tick (pure local UI timer, no DB queries)
  useEffect(() => {
    const timer = setInterval(() => {
      setAvailableJobs((prev) => {
        return prev
          .map((job) => {
            const secs = Math.max(0, Math.floor((new Date(job.expires_at).getTime() - Date.now()) / 1000));
            return { ...job, secondsLeft: secs };
          })
          .filter((job) => job.secondsLeft > 0);
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Stop tracking on complete or unmount
  useEffect(() => {
    if (selectedJob && ['Completed', 'Cancelled', 'Rejected'].includes(selectedJob.status)) {
      stopLiveTracking();
    }
  }, [selectedJob?.status]);

  // Realtime Supabase change hooks (stable user.id dependency, targeted filters only)
  useEffect(() => {
    if (!user?.id) return;

    const deliveryChan = supabase
      .channel(`delivery-dashboard-channel-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'delivery_assignments', filter: `delivery_partner_id=eq.${user.id}` },
        () => {
          fetchDeliveryAssignments(true);
          checkProfileAndKyc();
        }
      )
      .subscribe();

    const offersChan = supabase
      .channel(`delivery-offers-channel-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'delivery_offers',
          filter: `delivery_partner_id=eq.${user.id}`
        },
        () => {
          fetchDeliveryAssignments(true);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'delivery_offers',
          filter: `delivery_partner_id=eq.${user.id}`
        },
        () => {
          fetchDeliveryAssignments(true);
        }
      )
      .subscribe();

    const notifsChan = supabase
      .channel(`delivery-notifications-channel-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`
        },
        (payload: any) => {
          const newNotif = payload.new;
          if (newNotif) {
            toast.info(`🔔 ${newNotif.title || 'Dispatch Alert'}: ${newNotif.message}`);
          }
          fetchDeliveryAssignments(true);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(deliveryChan);
      supabase.removeChannel(offersChan);
      supabase.removeChannel(notifsChan);
    };
  }, [user?.id]);


  const triggerCancellationClick = () => {
    if (!selectedJob) return;
    const currentStatus = selectedJob.status;
    const canCancel = ['Assigned', 'Accepted', 'TravellingToCustomer'].includes(currentStatus);

    if (!canCancel) {
      toast.error('Cancellation is no longer available after reaching the customer.');
      return;
    }

    if (window.confirm('Are you sure you want to cancel this delivery job? It will be re-routed immediately.')) {
      performCancellation('Courier cancelled before reaching customer.');
    }
  };

  const performCancellation = async (reasonText: string) => {
    if (!selectedJob) return;
    try {
      const res = await assignmentEngine.handleDeliveryCancellation(
        selectedJob.repair_request_id,
        reasonText,
        selectedJob.status,
        user!.id
      );

      if (!res.success) throw new Error(res.error);

      toast.success(
        res.state === 'PendingAdminApproval'
          ? 'Cancellation request submitted to Admin for approval.'
          : 'Delivery assignment cancelled successfully.'
      );

      setShowCancelModal(false);
      stopLiveTracking();
      setSelectedJob(null);
      fetchDeliveryAssignments();
    } catch (err: any) {
      toast.error(err.message || 'Failed to cancel delivery.');
    }
  };

  const handleCancelJob = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalReason = cancelReason === 'Other' ? cancelCustomText : cancelReason;
    if (!finalReason || finalReason.trim().length < 5) {
      toast.error('Please specify a valid cancellation reason.');
      return;
    }
    setSubmittingCancellation(true);
    await performCancellation(finalReason);
    setSubmittingCancellation(false);
  };

  // Strict state transition trigger
  const handleTransitionState = async (job: any, nextState: string, customRemarks?: string) => {
    const currentStatus = job.status;
    const allowed = ALLOWED_TRANSITIONS[currentStatus];
    
    if (!allowed || !allowed.includes(nextState)) {
      toast.error(`Logistics transition rejected. Cannot move from ${currentStatus} to ${nextState}.`);
      return;
    }

    // Phase 2: Require Lab Return Custody OTP verification before departure from workshop
    if (nextState === 'TravellingToCustomerForDelivery' && !job.repair?.lab_return_otp_verified) {
      setSelectedJob(job);
      setShowLabReturnOtpDialog(true);
      return;
    }

    try {
      // 1. Update delivery status in table
      const { error: delErr } = await (supabase
        .from('delivery_assignments') as any)
        .update({
          status: nextState,
          updated_at: new Date().toISOString()
        })
        .eq('id', job.id);

      if (delErr) throw delErr;

      // 2. Map logistics status to closest repair status
      let repairStatus = job.repair.repair_status;
      let remarks = customRemarks || `State transitioned to ${nextState}`;

      if (nextState === 'TravellingToCustomer') {
        repairStatus = job.repair.repair_status === 'Returning' ? 'Returning' : 'Pickup Assigned';
        remarks = 'Delivery partner is travelling to customer location.';
      } else if (nextState === 'ReachedCustomer') {
        repairStatus = job.repair.repair_status === 'Returning' ? 'Returning' : 'Pickup Assigned';
        remarks = 'Delivery partner has reached the customer location.';
      } else if (nextState === 'DeviceCollected') {
        repairStatus = 'Laptop Picked';
        remarks = 'Delivery partner has collected the device from client.';
      } else if (nextState === 'TravellingToTechnician') {
        repairStatus = 'Laptop Picked';
        remarks = 'Delivery partner is travelling to technician lab.';
      } else if (nextState === 'DeliveredToTechnician') {
        repairStatus = 'Diagnosis';
        remarks = 'Device delivered to tech lab. Diagnostic tests started.';
      } else if (nextState === 'WaitingForRepair') {
        repairStatus = 'Diagnosis';
        remarks = 'Device is with the technician lab undergoing diagnostics and repair.';
      } else if (nextState === 'CollectFromTechnician') {
        repairStatus = 'Returning';
        remarks = 'Courier has arrived at lab to collect serviced device.';
      } else if (nextState === 'TravellingToCustomerForDelivery') {
        repairStatus = 'Returning';
        remarks = 'Courier collected repaired device and is travelling to customer for return delivery.';
      } else if (nextState === 'ReachedCustomerForDelivery') {
        repairStatus = 'Returning';
        remarks = 'Courier reached customer address for final return handback.';
      } else if (nextState === 'Delivered') {
        repairStatus = 'Delivered';
        remarks = 'Device handback completed. Serviced laptop delivered.';
      } else if (nextState === 'Completed') {
        repairStatus = 'Completed';
        remarks = 'Logistics assignment fully closed and completed.';
      }

      // Update repair request status
      const { error: repErr } = await (supabase
        .from('repair_requests') as any)
        .update({
          repair_status: repairStatus,
          updated_at: new Date().toISOString()
        })
        .eq('id', job.repair_request_id);

      if (repErr) throw repErr;

      // 3. Write immutable repair_status_history
      await (supabase.from('repair_status_history') as any).insert({
        repair_request_id: job.repair_request_id,
        status: nextState,
        remarks,
        changed_by: user!.id
      });

      // 4. Send Notifications & Delivery OTP Generation on Return Delivery Leg
      const targetCustomerId = job.repair?.customer_id || job.repair?.customer?.id || job.customer_id;

      if ((nextState === 'TravellingToCustomerForDelivery' || nextState === 'ReachedCustomerForDelivery') && targetCustomerId) {
        const otpObj = otpEngine.generateOtp();
        const hashedDelOtp = await otpEngine.hashOtp(otpObj.code);

        await (supabase.from('delivery_assignments') as any)
          .update({
            delivery_otp: hashedDelOtp,
            updated_at: new Date().toISOString()
          })
          .eq('id', job.id);

        await (supabase.from('notifications') as any).insert({
          user_id: targetCustomerId,
          repair_id: job.repair_request_id,
          title: 'Return Delivery OTP',
          message: `Your Return Delivery OTP is: ${otpObj.code}. Provide this 6-digit code to courier ${profile?.full_name || 'Partner'} upon device handback to confirm successful return. Valid for 10 minutes. [Repair ID: ${job.repair_request_id.slice(0, 8)}]`,
          metadata: {
            delivery_otp: otpObj.code,
            delivery_expires_at: otpObj.expiresAt,
            repair_id: job.repair_request_id,
            customer_id: targetCustomerId
          },
          notification_type: 'System',
          priority: 'High',
          is_read: false
        });
      } else if (targetCustomerId) {
        await (supabase.from('notifications') as any).insert({
          user_id: targetCustomerId,
          repair_id: job.repair_request_id,
          title: `Logistics Update: ${nextState}`,
          message: remarks,
          notification_type: 'System',
          is_read: false
        });
      }

      toast.success(`Logistics status moved to: ${nextState}`);
      fetchDeliveryAssignments();
    } catch (err: any) {
      toast.error(err.message || 'Logistics state transition failed.');
    }
  };

  const handleClaimJob = async (job: any) => {
    if (!user) return;
    if (!profile?.is_verified) {
      toast.warning('Operating Profile and KYC approvals must be verified before claiming jobs.');
      return;
    }

    try {
      if (job.offer_id) {
        const res = await assignmentEngine.claimDeliveryOffer(job.offer_id);
        if (!res.success) {
          toast.error(res.error || 'This repair request has already been assigned.');
          fetchDeliveryAssignments();
          return;
        }
      } else {
        const isReturnLeg = ['Testing', 'Returning', 'Out For Delivery', 'Ready for Delivery', 'Completed', 'Delivered'].includes(job.repair_status) ||
          (job.delivery_assignment && ['Picked', 'Delivered to Technician'].includes(job.delivery_assignment?.status));

        const statusRank: Record<string, number> = {
          'Submitted': 10, 'Accepted': 20, 'Pickup Assigned': 30, 'Laptop Picked': 40,
          'Diagnosis': 50, 'Repairing': 60, 'Testing': 70, 'Returning': 80,
          'Out For Delivery': 80, 'Delivered': 90, 'Completed': 100, 'Cancelled': 999
        };

        const currentRank = statusRank[job.repair_status] || 0;
        const targetStatus = isReturnLeg ? 'Returning' : 'Pickup Assigned';
        const targetRank = statusRank[targetStatus] || 0;

        // Preserve higher status rank - NEVER revert status!
        const repairNextStatus = targetRank >= currentRank ? targetStatus : job.repair_status;
        const assignmentNextStatus = isReturnLeg ? 'CollectFromTechnician' : 'Assigned';

        // Atomic lock setting delivery partner id
        const { data: updatedRepair, error: updateErr } = await (supabase
          .from('repair_requests') as any)
          .update({
            delivery_partner_id: user.id,
            repair_status: repairNextStatus,
            updated_at: new Date().toISOString()
          })
          .eq('id', job.id)
          .is('delivery_partner_id', null)
          .select()
          .maybeSingle();

        if (updateErr) throw updateErr;
        if (!updatedRepair) {
          toast.error('This repair request has already been assigned.');
          fetchDeliveryAssignments();
          return;
        }

        // Check if delivery assignment or OTPs already exist
        const { data: existingAssignment } = await (supabase
          .from('delivery_assignments') as any)
          .select('pickup_otp, delivery_otp')
          .eq('repair_request_id', job.id)
          .maybeSingle();

        let hashedPickupOtp = existingAssignment?.pickup_otp;
        let hashedDeliveryOtp = existingAssignment?.delivery_otp;
        let pickupOtpCode = '******';

        if (!hashedPickupOtp) {
          const pickupOtpObj = otpEngine.generateOtp();
          hashedPickupOtp = await otpEngine.hashOtp(pickupOtpObj.code);
          pickupOtpCode = pickupOtpObj.code;
        }

        if (!hashedDeliveryOtp) {
          const deliveryOtpObj = otpEngine.generateOtp();
          hashedDeliveryOtp = await otpEngine.hashOtp(deliveryOtpObj.code);
        }

        // Insert or update delivery assignment
        if (existingAssignment) {
          await (supabase
            .from('delivery_assignments') as any)
            .update({
              delivery_partner_id: user.id,
              status: assignmentNextStatus,
              updated_at: new Date().toISOString()
            })
            .eq('repair_request_id', job.id);
        } else {
          const { error: insertErr } = await (supabase
            .from('delivery_assignments') as any)
            .insert({
              repair_request_id: job.id,
              delivery_partner_id: user.id,
              pickup_otp: hashedPickupOtp,
              delivery_otp: hashedDeliveryOtp,
              status: assignmentNextStatus,
              otp_attempts: 0,
              otp_locked: false,
              otp_logs: [{
                event: 'generated',
                timestamp: new Date().toISOString()
              }]
            });

          if (insertErr) throw insertErr;
        }

        await (supabase
          .from('delivery_partner_profiles') as any)
          .update({ current_status: 'Busy', updated_at: new Date().toISOString() })
          .eq('id', user.id);

        // History log
        await (supabase.from('repair_status_history') as any).insert({
          repair_request_id: job.id,
          status: assignmentNextStatus,
          remarks: `Logistics offer claimed by delivery partner ${profile.full_name}.`,
          changed_by: user.id
        });

        // Notification
        await (supabase.from('notifications') as any).insert({
          user_id: job.customer_id,
          title: 'Courier Claimed Order',
          message: `Logistics courier ${profile.full_name} is arriving to handle device transfer. OTP code is: ${pickupOtpCode}`,
          notification_type: 'System',
          is_read: false
        });
      }

      toast.success('Logistics offer claimed successfully!');
      fetchDeliveryAssignments();
      navigate('/delivery/dashboard/sheet');
    } catch (err: any) {
      toast.error(err.message || 'Logistics job claim failed.');
    }
  };

  const handleRejectJob = async (job: any) => {
    if (!user) return;
    try {
      if (job.offer_id) {
        await (supabase
          .from('delivery_offers') as any)
          .update({
            status: 'Rejected',
            updated_at: new Date().toISOString()
          })
          .eq('id', job.offer_id);

        await assignmentEngine.dispatchNextDeliveryOffer(job.id);
      }
      toast.success('Logistics job offer rejected.');
      fetchDeliveryAssignments();
    } catch (err: any) {
      console.error('Reject delivery job failed:', err);
    }
  };

  const handleStartOtpVerification = (type: 'pickup' | 'delivery') => {
    setOtpType(type);
    setOtpInput('');
    setShowOtpDialog(true);
  };

  const handleResendOtp = async () => {
    if (!selectedJob || !user) return;
    const targetCustomerId = selectedJob.repair?.customer_id || selectedJob.repair?.customer?.id;
    if (!targetCustomerId) {
      toast.error('Customer profile ID not found for OTP dispatch.');
      return;
    }

    try {
      const rateLimit = await otpRateLimiter.checkRateLimit(selectedJob.repair_request_id, user.id);
      if (!rateLimit.allowed) {
        toast.error(rateLimit.error || 'OTP rate limit exceeded.');
        return;
      }

      const newOtpObj = otpEngine.generateOtp();
      const hashedOtp = await otpEngine.hashOtp(newOtpObj.code);

      const fieldToUpdate = otpType === 'pickup' ? 'pickup_otp' : 'delivery_otp';
      await (supabase.from('delivery_assignments') as any)
        .update({
          [fieldToUpdate]: hashedOtp,
          updated_at: new Date().toISOString()
        })
        .eq('id', selectedJob.id);

      const isReturnLeg = otpType === 'delivery' || selectedJob.status === 'ReachedCustomerForDelivery';
      const notifTitle = isReturnLeg ? 'Return Delivery OTP' : 'Pickup Verification OTP Code';

      await (supabase.from('notifications') as any).insert({
        user_id: targetCustomerId,
        repair_id: selectedJob.repair_request_id,
        title: notifTitle,
        message: `Your ${isReturnLeg ? 'Return Delivery' : 'Pickup Verification'} OTP is: ${newOtpObj.code}. Provide this 6-digit code to courier ${profile?.full_name || 'Partner'} to confirm ${isReturnLeg ? 'return delivery' : 'pickup'}. Valid for 10 minutes. [Repair ID: ${selectedJob.repair_request_id.slice(0, 8)}]`,
        metadata: {
          [otpType === 'pickup' ? 'pickup_otp' : 'delivery_otp']: newOtpObj.code,
          [otpType === 'pickup' ? 'pickup_expires_at' : 'delivery_expires_at']: newOtpObj.expiresAt,
          repair_id: selectedJob.repair_request_id,
          customer_id: targetCustomerId
        },
        notification_type: 'System',
        priority: 'High',
        is_read: false
      });

      toast.success(`${isReturnLeg ? 'Delivery' : 'Pickup'} OTP sent to customer.`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to send OTP.');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJob || !user) return;

    setIsVerifying(true);
    try {
      // 1. Fetch current assignment attempts and hash logs from database to prevent duplicate counts or mock checks
      const { data: assignment, error: fetchErr } = await (supabase
        .from('delivery_assignments') as any)
        .select('*')
        .eq('id', selectedJob.id)
        .maybeSingle();

      if (fetchErr || !assignment) throw new Error('Logistics assignment data not found.');

      if (assignment.otp_locked) {
        toast.error('Logistics OTP verification is locked due to too many failed attempts.');
        setIsVerifying(false);
        return;
      }

      const attempts = (assignment.otp_attempts || 0) + 1;
      const dbHash = otpType === 'pickup' ? assignment.pickup_otp : assignment.delivery_otp;

      // Check max retry limit: 5 attempts
      if (attempts > 5) {
        await (supabase
          .from('delivery_assignments') as any)
          .update({
            otp_attempts: attempts,
            otp_locked: true
          })
          .eq('id', selectedJob.id);

        toast.error('Logistics verification locked. 5 failed attempts exceeded.');
        setIsVerifying(false);
        return;
      }

      // Hash the entered raw OTP code and compare with the database stored hash value
      const hashedInput = await otpEngine.hashOtp(otpInput);
      const isMatch = hashedInput === dbHash;

      // Update attempt count in database
      const updatedLogs = [...(assignment.otp_logs || []), {
        event: 'verify_attempt',
        otp_type: otpType,
        attempt: attempts,
        success: isMatch,
        timestamp: new Date().toISOString()
      }];

      await (supabase
        .from('delivery_assignments') as any)
        .update({
          otp_attempts: attempts,
          otp_logs: updatedLogs
        })
        .eq('id', selectedJob.id);

      if (!isMatch) {
        toast.error(`Invalid OTP code entered. Attempt ${attempts} of 5.`);
        setIsVerifying(false);
        return;
      }

      // Successful OTP Verification!
      const nextLogisticsStatus = otpType === 'pickup' ? 'PickupOTPVerified' : 'DeliveryOTPVerified';
      const repairNextStatus = otpType === 'pickup' ? 'Laptop Picked' : 'Delivered';

      // Update assignment
      const payload: any = {
        status: nextLogisticsStatus,
        otp_attempts: 0, // reset on success
        updated_at: new Date().toISOString()
      };
      if (otpType === 'pickup') {
        payload.pickup_time = new Date().toISOString();
      } else {
        payload.drop_time = new Date().toISOString();
        payload.status = 'Completed'; // Handback OTP verified completes the overall logistics
      }

      await (supabase
        .from('delivery_assignments') as any)
        .update(payload)
        .eq('id', selectedJob.id);

      if (otpType !== 'pickup') {
        await (supabase
          .from('delivery_partner_profiles') as any)
          .update({ current_status: 'Available', updated_at: new Date().toISOString() })
          .eq('id', selectedJob.delivery_partner_id);
      }

      // Update repair status
      await (supabase
        .from('repair_requests') as any)
        .update({
          repair_status: repairNextStatus,
          updated_at: new Date().toISOString()
        })
        .eq('id', selectedJob.repair_request_id);

      // Status history timeline log
      await (supabase.from('repair_status_history') as any).insert({
        repair_request_id: selectedJob.repair_request_id,
        status: nextLogisticsStatus,
        remarks: otpType === 'pickup'
          ? 'Pickup verification OTP successfully validated. Device collected by logistics partner.'
          : 'Delivery verification OTP successfully validated. Device returned to client.',
        changed_by: user.id
      });

      // Notifications
      await (supabase.from('notifications') as any).insert({
        user_id: selectedJob.repair.customer_id,
        title: otpType === 'pickup' ? 'Device Collected' : 'Device Delivered',
        message: otpType === 'pickup' ? 'Courier has collected your device.' : 'Logistics partner successfully delivered your device. Thank you!',
        notification_type: 'System',
        is_read: false
      });

      toast.success(otpType === 'pickup' ? 'Pickup OTP verified!' : 'Delivery OTP verified!');
      setShowOtpDialog(false);
      setOtpInput('');
      fetchDeliveryAssignments();
    } catch (err: any) {
      toast.error(err.message || 'OTP validation failed.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSimulateGPS = () => {
    if (!selectedJob) return;

    const pickup = selectedJob.repair.pickup_address;
    const tech = selectedJob.repair.technician || { latitude: 28.6139, longitude: 77.2090 };

    const waypoints = deliveryRouteEngine.generateWaypoints(
      { lat: pickup.latitude || 28.6139, lng: pickup.longitude || 77.2090 },
      { lat: tech.latitude || 28.6139, lng: tech.longitude || 77.2090 },
      10
    );

    setIsSimulatingGps(true);
    setSimulationIndex(0);

    const interval = setInterval(async () => {
      setSimulationIndex((prev) => {
        const step = trackingEngine.simulateStep(waypoints, prev);
        setCourierLocation(step.current);
        logLocationUpdate(selectedJob.id, step.current.lat, step.current.lng, 30, 0);

        if (step.finished) {
          clearInterval(interval);
          setIsSimulatingGps(false);
          toast.success('Route simulation completed.');
          return prev;
        }
        return step.nextIndex;
      });
    }, 2000);
  };

  // 6. Database-driven wallet aggregates
  const calculateWallet = () => {
    // Distance bonus: $1.50 per KM. flat delivery fee: $15.00
    let totalEarnings = 0;
    let distanceBonus = 0;
    const completedCount = completedJobs.length;

    completedJobs.forEach((job) => {
      const pickupLoc = { lat: job.repair?.pickup_address?.latitude || 28.6139, lng: job.repair?.pickup_address?.longitude || 77.2090 };
      const dropoffLoc = { lat: job.repair?.technician?.latitude || 28.5706, lng: job.repair?.technician?.longitude || 77.3272 };
      const calculatedDist = deliveryRouteEngine.calculateDistance(pickupLoc, dropoffLoc);
      const distance = job.distance_travelled || (calculatedDist > 0 ? calculatedDist : 0);
      const bonus = distance * 1.5;
      distanceBonus += bonus;
      totalEarnings += 15.00 + bonus;
    });

    const platformCommission = totalEarnings * 0.15; // 15% platform split commission
    const gst = totalEarnings * 0.18; // 18% GST deduction
    const netPayout = totalEarnings - platformCommission - gst;

    return {
      totalEarnings,
      distanceBonus,
      completedCount,
      platformCommission,
      gst,
      netPayout
    };
  };

  const wallet = calculateWallet();

  // Helper views
  const renderSheetTab = () => {
    return (
      <div className="grid gap-8 lg:grid-cols-5 animate-fadeIn">
        {/* Available Pool Offers */}
        <div className="lg:col-span-2 space-y-6">
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-800 flex items-center justify-between">
              <span>Incoming Dispatch Offers</span>
              <span className="bg-primary/10 text-primary text-xs px-2.5 py-0.5 rounded-full font-black">
                {availableJobs.length} Offers
              </span>
            </h2>

            {availableJobs.length === 0 ? (
              <div className="text-center py-10 bg-white border border-slate-200 rounded-xl shadow-sm">
                <p className="text-xs text-slate-400 font-bold">No incoming dispatch offers nearby.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {availableJobs.map((job) => {
                  const pickup = job.pickup_address;
                  const distance = deliveryRouteEngine.calculateDistance(
                    { lat: pickup?.latitude || 28.6139, lng: pickup?.longitude || 77.2090 },
                    { lat: job.technician?.latitude || 28.6139, lng: job.technician?.longitude || 77.2090 }
                  );
                  const eta = deliveryRouteEngine.calculateETA(distance);

                  return (
                    <Card key={job.id} className="p-4 border-slate-200 shadow-md space-y-3">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-mono text-slate-400 font-bold">Offer ID: #{job.id.slice(0, 8)}</span>
                        <span className="bg-primary/5 text-primary border border-primary/10 px-2 py-0.5 rounded text-[10px] font-black uppercase">
                          {job.problem_category}
                        </span>
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-800 text-sm">{job.brand} {job.model}</h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">Priority: {job.priority_type}</p>
                      </div>
                      <div className="text-[11px] text-slate-500 space-y-1.5 border-t border-dashed pt-2 font-semibold">
                        <p className="truncate"><strong>Pickup:</strong> {pickup?.address_line}, {pickup?.city}</p>
                        {job.technician && <p className="truncate"><strong>Lab:</strong> {job.technician.shop_address}</p>}
                        <div className="flex justify-between text-slate-700 pt-1">
                          <span>Est. Distance: <strong>{distance} KM</strong></span>
                          <span>Est. Transit: <strong>{eta} Mins</strong></span>
                        </div>
                      </div>
                      <div className="pt-2 border-t flex justify-between items-center text-xs">
                        <div>
                          <p className="text-[9px] font-bold text-slate-400 uppercase">Payout Split</p>
                          <p className="font-black text-success text-sm">$15.00 + Bonus</p>
                          {job.secondsLeft !== undefined && (
                            <p className="text-[10px] text-rose-550 font-bold animate-pulse mt-0.5">
                              Auto-rejects in {job.secondsLeft}s
                            </p>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <Button size="sm" variant="outline" onClick={() => handleRejectJob(job)}>
                            Reject
                          </Button>
                          <Button size="sm" onClick={() => handleClaimJob(job)}>
                            Claim Delivery
                          </Button>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Operational Queue */}
        <div className="lg:col-span-3 space-y-6">
          <h2 className="text-lg font-bold text-slate-800">Operational Queue ({activeJobs.length} Active)</h2>
          {activeJobs.length === 0 ? (
            <div className="text-center py-16 bg-white border border-slate-200 rounded-xl shadow-sm">
              <p className="text-sm text-slate-400 font-bold">No active logistics assignments assigned to your queue today.</p>
              <Link to="/delivery/dashboard/profile">
                <Button variant="outline" className="mt-4 text-xs">Configure Availability Status</Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-4 animate-fadeIn">
              {activeJobs.map((job) => {
                const isSelected = selectedJob?.id === job.id;
                const lifecycle = getCurrentLifecycleState(job.repair);
                const rState = lifecycle ? lifecycle.state : job.repair?.repair_status;
                const pickup = job.repair.pickup_address;
                const distance = deliveryRouteEngine.calculateDistance(
                  { lat: courierLocation.lat, lng: courierLocation.lng },
                  { lat: pickup.latitude || 28.6139, lng: pickup.longitude || 77.2090 }
                );

                return (
                  <Card
                    key={job.id}
                    onClick={() => {
                      setSelectedJob(job);
                      setCourierLocation({ lat: pickup.latitude || 28.6139, lng: pickup.longitude || 77.2090 });
                    }}
                    className={cn(
                      "p-4 border transition-all cursor-pointer shadow-md",
                      isSelected ? "border-primary ring-2 ring-primary/10 bg-primary/[0.01]" : "border-slate-200 hover:bg-slate-50"
                    )}
                  >
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-mono font-bold text-slate-400">Order ID: #{job.repair_request_id.slice(0, 8)}</span>
                      <StatusBadge status={job.status} type="delivery" />
                    </div>
                    
                    <div className="mt-2">
                      <h4 className="font-bold text-slate-800 text-sm">{job.repair.brand} {job.repair.model}</h4>
                      <p className="text-[11px] text-slate-500">Client: {job.repair.customer?.full_name} | {job.repair.customer?.phone_number}</p>
                    </div>

                    <div className="mt-3 text-[11px] text-slate-500 space-y-1 border-t border-dashed pt-2.5 font-semibold">
                      <p className="truncate"><strong>Pickup:</strong> {pickup.address_line}, {pickup.city}</p>
                      {job.repair.technician && <p className="truncate"><strong>Lab:</strong> {job.repair.technician.shop_address}</p>}
                    </div>

                    {/* Operational state transitions */}
                    <div className="mt-4 pt-3 border-t flex flex-wrap justify-between items-center gap-2">
                      <div className="text-[10px] text-slate-400 font-bold">
                        Distance remaining: {distance.toFixed(1)} KM
                      </div>
                      
                      {job.repair?.delivery_assignment_status === 'PendingAdminApproval' && (
                        <div className="mt-3 bg-rose-50 border border-rose-100 rounded-lg p-3 text-[10px] text-rose-800 space-y-1 w-full">
                          <p className="font-bold">⚠️ Cancellation Request Pending Admin Approval</p>
                          <p className="text-slate-650">Since the device has been collected, your cancellation request is pending administrator review.</p>
                        </div>
                      )}

                      <div className="flex gap-2 mt-2 w-full justify-end">
                        {job.repair?.delivery_assignment_status !== 'PendingAdminApproval' && (
                          <>
                            {job.status === 'Assigned' && (
                              <Button size="sm" onClick={() => handleTransitionState(job, 'TravellingToCustomer')}>
                                Start Travel
                              </Button>
                            )}
                            {job.status === 'TravellingToCustomer' && (
                              <Button size="sm" onClick={() => handleTransitionState(job, 'ReachedCustomer')}>
                                Arrived at Address
                              </Button>
                            )}
                            {job.status === 'ReachedCustomer' && (
                              <Button size="sm" onClick={() => handleStartOtpVerification('pickup')}>
                                Verify Pickup OTP
                              </Button>
                            )}
                            {job.status === 'PickupOTPVerified' && (
                              <Button size="sm" onClick={() => handleTransitionState(job, 'DeviceCollected')}>
                                Device Collected
                              </Button>
                            )}
                            {job.status === 'DeviceCollected' && (
                              <Button size="sm" onClick={() => handleTransitionState(job, 'TravellingToTechnician')}>
                                Deliver to Workshop
                              </Button>
                            )}
                            {job.status === 'TravellingToTechnician' && (
                              <Button size="sm" onClick={() => {
                                setSelectedJob(job);
                                setLabReceiveOtpInput('');
                                setShowLabReceiveOtpDialog(true);
                              }} className="bg-sky-600 hover:bg-sky-700 text-white font-bold">
                                🔐 Enter Lab Receive OTP
                              </Button>
                            )}
                            {job.status === 'DeliveredToTechnician' && (
                              <Button size="sm" onClick={() => handleTransitionState(job, 'WaitingForRepair')}>
                                Awaiting Repair
                              </Button>
                            )}

                            {job.status === 'WaitingForRepair' && rState === 'Testing' && (
                              <span className="text-[11px] font-extrabold text-warning animate-pulse py-1">
                                Technician is running Quality checks...
                              </span>
                            )}
                            
                            {['WaitingForRepair', 'CollectFromTechnician'].includes(job.status) &&
                              (job.repair?.lab_return_otp || ['Testing', 'Completed', 'AwaitingCollection', 'Awaiting Collection', 'Ready for Delivery', 'Returning'].includes(rState)) && (
                               <Button size="sm" onClick={() => {
                                 setSelectedJob(job);
                                 setLabReturnOtpInput('');
                                 setShowLabReturnOtpDialog(true);
                               }} className="bg-amber-600 hover:bg-amber-700 text-white font-bold animate-bounce">
                                 🔐 Enter Technician Return OTP
                               </Button>
                             )}

                             {job.status === 'WaitingForRepair' && ['Testing', 'Completed', 'AwaitingCollection', 'Awaiting Collection', 'Ready for Delivery', 'Returning'].includes(rState) && (
                               <Button size="sm" variant="outline" onClick={() => handleTransitionState(job, 'CollectFromTechnician')}>
                                 Arrived at Workshop for Collection
                               </Button>
                             )}

                            {/* Return leg: TravellingToCustomerForDelivery → ReachedCustomerForDelivery */}
                            {job.status === 'TravellingToCustomerForDelivery' && (
                              <Button size="sm" onClick={() => handleTransitionState(job, 'ReachedCustomerForDelivery')}>
                                Reached Customer Address
                              </Button>
                            )}

                            {/* Return leg: ReachedCustomerForDelivery → Delivery OTP (NEVER Pickup OTP) */}
                            {job.status === 'ReachedCustomerForDelivery' && (
                              <Button size="sm" onClick={() => handleStartOtpVerification('delivery')}>
                                Verify Delivery OTP
                              </Button>
                            )}
                          </>
                        )}

                        {/* Cancel Job Action */}
                        {!['Completed', 'Cancelled', 'Rejected'].includes(job.status) && (
                          <div className="flex flex-col items-end gap-1">
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => {
                                setSelectedJob(job);
                                setTimeout(() => triggerCancellationClick(), 0);
                              }}
                              disabled={
                                job.repair?.delivery_assignment_status === 'PendingAdminApproval' ||
                                !['Assigned', 'Accepted', 'TravellingToCustomer'].includes(job.status)
                              }
                              title={
                                !['Assigned', 'Accepted', 'TravellingToCustomer'].includes(job.status)
                                  ? 'Cancellation is no longer available after reaching the customer.'
                                  : undefined
                              }
                            >
                              {job.repair?.delivery_assignment_status === 'PendingAdminApproval'
                                ? 'Pending Admin Cancel'
                                : 'Cancel Job'}
                            </Button>
                            {!['Assigned', 'Accepted', 'TravellingToCustomer'].includes(job.status) && (
                              <span className="text-[9px] text-slate-400 font-semibold italic text-right max-w-[200px]">
                                Cancellation is no longer available after reaching the customer.
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderTransitTab = () => {
    if (!selectedJob) {
      return (
        <div className="h-96 flex items-center justify-center border border-dashed rounded-xl bg-slate-50 text-slate-400 font-semibold">
          Select an active logistics job from Delivery Sheet to view real-time maps.
        </div>
      );
    }

    const pickup = selectedJob.repair.pickup_address;
    const tech = selectedJob.repair.technician || { latitude: 28.6139, longitude: 77.2090 };
    const distanceRemaining = deliveryRouteEngine.calculateDistance(courierLocation, {
      lat: selectedJob.repair.repair_status === 'Returning' ? pickup.latitude : tech.latitude,
      lng: selectedJob.repair.repair_status === 'Returning' ? pickup.longitude : tech.longitude
    });

    return (
      <div className="grid gap-8 lg:grid-cols-5 animate-fadeIn">
        {/* Map visualization canvas */}
        <div className="lg:col-span-3 space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-slate-800">Route Map Tracking</h2>
            <Button size="sm" disabled={isSimulatingGps} onClick={handleSimulateGPS}>
              {isSimulatingGps ? `Simulating... (Index ${simulationIndex})` : 'Simulate GPS Route'}
            </Button>
          </div>

          <div className="relative rounded-xl overflow-hidden border shadow-inner h-96">
            <React.Suspense fallback={<div className="h-96 bg-slate-100 flex items-center justify-center font-bold text-slate-400">Loading Map GIS Engine...</div>}>
              <Map
                deliveryLocation={courierLocation}
                customerLocation={{
                  lat: pickup.latitude || 28.6139,
                  lng: pickup.longitude || 77.2090,
                }}
                technicianLocation={selectedJob.repair.technician ? {
                  lat: selectedJob.repair.technician.latitude || 28.6139,
                  lng: selectedJob.repair.technician.longitude || 77.2090,
                } : undefined}
                routeDrawing={isSimulatingGps}
              />
            </React.Suspense>

            {/* Map HUD Overlay */}
            <div className="absolute bottom-4 left-4 right-4 bg-white/95 backdrop-blur p-3 rounded-lg border shadow flex justify-between items-center text-xs">
              <div>
                <p className="font-bold text-slate-800">
                  {isLiveTracking ? '📡 Live Hardware Tracking Active' : 'Simulated Logistics Location'}
                  {gpsLost && <span className="text-danger ml-1 font-black animate-pulse">[GPS Lost]</span>}
                </p>
                <p className="text-[10px] text-slate-500">Lat: {courierLocation.lat.toFixed(5)}, Lng: {courierLocation.lng.toFixed(5)}</p>
              </div>
              <div className="text-right">
                <p className="font-bold text-primary">{distanceRemaining.toFixed(2)} KM Remaining</p>
                <p className="text-[10px] text-slate-500">ETA: {deliveryRouteEngine.calculateETA(distanceRemaining)} mins</p>
              </div>
            </div>
          </div>

          {/* Action Row */}
          <div className="bg-slate-50 border rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 shadow-sm">
            <Button
              type="button"
              onClick={isLiveTracking ? stopLiveTracking : startLiveTracking}
              variant={isLiveTracking ? 'danger' : 'primary'}
              className="w-full text-xs font-bold"
            >
              {isLiveTracking ? '🔴 Stop Tracking' : '📡 Start Tracking'}
            </Button>

            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${pickup?.latitude || 28.6139},${pickup?.longitude || 77.2090}`}
              target="_blank"
              rel="noreferrer"
              className="no-underline block"
            >
              <Button type="button" variant="outline" className="w-full text-xs font-bold">
                🗺️ Google Maps
              </Button>
            </a>

            <a href={`tel:${selectedJob.repair.customer?.phone_number || ''}`} className="no-underline block">
              <Button type="button" variant="outline" className="w-full text-xs font-bold">
                📞 Call Client
              </Button>
            </a>

            <a href={`tel:${selectedJob.repair.technician?.profile?.phone_number || '9876543210'}`} className="no-underline block">
              <Button type="button" variant="outline" className="w-full text-xs font-bold">
                🛠️ Call Lab
              </Button>
            </a>
          </div>
        </div>

        {/* Order Details & Contact Cards */}
        <div className="lg:col-span-2 space-y-4">
          {/* Order Summary */}
          <Card className="p-4 border-slate-200 shadow-md space-y-3">
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2">Active Order Details</h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400 font-bold">Device:</span>
                <span className="font-bold text-slate-700">{selectedJob.repair.brand} {selectedJob.repair.model}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-bold">Problem:</span>
                <span className="font-bold text-slate-700">{selectedJob.repair.problem_category}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-bold">Priority:</span>
                <span className="font-bold text-primary uppercase">{selectedJob.repair.priority_type}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-bold">Status:</span>
                <StatusBadge status={selectedJob.status} type="delivery" />
              </div>
            </div>
          </Card>

          {/* Customer Information Card */}
          <Card className="p-4 border-slate-200 shadow-md space-y-3">
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2 flex items-center gap-2">
              <span>👤</span> Customer Information
            </h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400 font-bold">Name:</span>
                <span className="font-bold text-slate-700">{selectedJob.repair.customer?.full_name || 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-bold">Phone:</span>
                <span className="font-bold text-slate-700">{selectedJob.repair.customer?.phone_number || 'N/A'}</span>
              </div>
              <div className="pt-2 border-t">
                <p className="text-[10px] font-bold text-slate-400 uppercase mb-1.5">Pickup Address</p>
                <div className="bg-slate-50 p-2.5 rounded border text-[11px] text-slate-600 font-semibold space-y-0.5">
                  <p>{pickup?.address_line || 'N/A'}</p>
                  {pickup?.landmark && <p className="text-slate-500">Landmark: {pickup.landmark}</p>}
                  <p>{[pickup?.city, pickup?.state].filter(Boolean).join(', ')}{pickup?.postal_code ? ` - ${pickup.postal_code}` : ''}</p>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t">
              <a href={`tel:${selectedJob.repair.customer?.phone_number || ''}`} className="no-underline block">
                <Button type="button" variant="outline" className="w-full text-xs font-bold">
                  📞 Call Customer
                </Button>
              </a>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${pickup?.latitude || 28.6139},${pickup?.longitude || 77.2090}`}
                target="_blank"
                rel="noreferrer"
                className="no-underline block"
              >
                <Button type="button" variant="outline" className="w-full text-xs font-bold">
                  📍 Navigate to Pickup
                </Button>
              </a>
            </div>
          </Card>

          {/* Technician Information Card */}
          <Card className="p-4 border-slate-200 shadow-md space-y-3">
            <h3 className="font-bold text-slate-800 text-sm border-b pb-2 flex items-center gap-2">
              <span>🔧</span> Technician Information
            </h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400 font-bold">Shop Name:</span>
                <span className="font-bold text-slate-700">{selectedJob.repair.technician?.shop_name || 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-bold">Technician:</span>
                <span className="font-bold text-slate-700">{selectedJob.repair.technician?.profile?.full_name || 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-bold">Phone:</span>
                <span className="font-bold text-slate-700">{selectedJob.repair.technician?.profile?.phone_number || 'N/A'}</span>
              </div>
              <div className="pt-2 border-t">
                <p className="text-[10px] font-bold text-slate-400 uppercase mb-1.5">Lab Address</p>
                <div className="bg-slate-50 p-2.5 rounded border text-[11px] text-slate-600 font-semibold">
                  <p>{selectedJob.repair.technician?.shop_address || 'Address not available'}</p>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t">
              <a href={`tel:${selectedJob.repair.technician?.profile?.phone_number || ''}`} className="no-underline block">
                <Button type="button" variant="outline" className="w-full text-xs font-bold">
                  📞 Call Technician
                </Button>
              </a>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${selectedJob.repair.technician?.latitude || 28.6139},${selectedJob.repair.technician?.longitude || 77.2090}`}
                target="_blank"
                rel="noreferrer"
                className="no-underline block"
              >
                <Button type="button" variant="outline" className="w-full text-xs font-bold">
                  📍 Navigate to Lab
                </Button>
              </a>
            </div>
          </Card>
        </div>
      </div>
    );
  };

  const renderHistoryTab = () => {
    return (
      <Card className="p-5 border-slate-200 shadow-md space-y-4 animate-fadeIn">
        <h2 className="text-lg font-bold text-slate-800 border-b pb-2">Logistics History Logs</h2>
        {completedJobs.length === 0 ? (
          <div className="text-center py-10">
            <p className="text-xs text-slate-400 font-bold">No completed deliveries found in history files.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-400 font-bold uppercase text-[10px]">
                  <th className="py-3 px-2">Order ID</th>
                  <th className="py-3 px-2">Client Details</th>
                  <th className="py-3 px-2">Pickup Time</th>
                  <th className="py-3 px-2">Dropoff Time</th>
                  <th className="py-3 px-2">Distance</th>
                  <th className="py-3 px-2">Payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-semibold text-slate-700">
                {completedJobs.map((job) => {
                  const pickup = job.repair?.pickup_address;
                  const distance = job.distance_travelled || 5.2;
                  const payout = 15.00 + (distance * 1.5);
                  
                  return (
                    <tr key={job.id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-2 font-mono font-bold text-slate-400">#{job.repair_request_id.slice(0, 8)}</td>
                      <td className="py-3 px-2">
                        <p className="font-bold">{job.repair?.customer?.full_name}</p>
                        <p className="text-[10px] text-slate-400">{pickup?.city || ''}</p>
                      </td>
                      <td className="py-3 px-2 text-slate-500">{job.pickup_time ? new Date(job.pickup_time).toLocaleString() : 'N/A'}</td>
                      <td className="py-3 px-2 text-slate-500">{job.drop_time ? new Date(job.drop_time).toLocaleString() : 'N/A'}</td>
                      <td className="py-3 px-2 font-bold">{distance.toFixed(1)} KM</td>
                      <td className="py-3 px-2 text-success font-black">${payout.toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    );
  };

  const renderWalletTab = () => {
    return (
      <div className="space-y-8 animate-fadeIn">
        <h2 className="text-xl font-bold text-slate-800">Database-Driven Wallet & Earnings</h2>
        
        {/* Grid Stats */}
        <div className="grid gap-6 sm:grid-cols-2 md:grid-cols-4">
          <Card className="p-5 border-slate-200 shadow-md">
            <p className="text-xs font-bold text-slate-400 uppercase">Gross Revenue</p>
            <h3 className="text-2xl font-black text-slate-800 mt-1">${wallet.totalEarnings.toFixed(2)}</h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Flat split + distance bonuses</p>
          </Card>
          <Card className="p-5 border-slate-200 shadow-md">
            <p className="text-xs font-bold text-slate-400 uppercase">Platform Splits (15%)</p>
            <h3 className="text-2xl font-black text-danger mt-1">-${wallet.platformCommission.toFixed(2)}</h3>
            <p className="text-[10px] text-slate-400 mt-0.5">15% admin fee</p>
          </Card>
          <Card className="p-5 border-slate-200 shadow-md">
            <p className="text-xs font-bold text-slate-400 uppercase">GST Deduction (18%)</p>
            <h3 className="text-2xl font-black text-danger mt-1">-${wallet.gst.toFixed(2)}</h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Govt tax</p>
          </Card>
          <Card className="p-5 border-slate-200 shadow-md bg-success/[0.02] border-success/20">
            <p className="text-xs font-bold text-slate-400 uppercase">Net Payout</p>
            <h3 className="text-2xl font-black text-success mt-1">${wallet.netPayout.toFixed(2)}</h3>
            <p className="text-[10px] text-success/60 mt-0.5">Available for transfer</p>
          </Card>
        </div>

        {/* Ledger Details */}
        <Card className="p-5 border-slate-200 shadow-md space-y-4">
          <h3 className="font-bold text-slate-800 text-sm border-b pb-2">Logistics Split Breakdowns</h3>
          <div className="space-y-3 text-xs font-semibold">
            <div className="flex justify-between">
              <span className="text-slate-400 font-bold">Total completed deliveries:</span>
              <span className="text-slate-700">{wallet.completedCount} Jobs</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400 font-bold">Base payout ($15 per delivery):</span>
              <span className="text-slate-700">${(wallet.completedCount * 15).toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400 font-bold">Accumulated distance bonus ($1.50/KM):</span>
              <span className="text-slate-700">${wallet.distanceBonus.toFixed(2)}</span>
            </div>
            <div className="flex justify-between border-t pt-3 font-black text-sm">
              <span className="text-slate-800">Net payout balance:</span>
              <span className="text-success">${wallet.netPayout.toFixed(2)}</span>
            </div>
          </div>
        </Card>
      </div>
    );
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="h-64 flex items-center justify-center">
          <span className="text-slate-400 font-bold animate-pulse">Loading logistics console...</span>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-8">
        {/* Header Panel */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b pb-5">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Logistics Console</h1>
            <p className="text-sm text-neutral mt-1">
              Verify client pickup/delivery OTPs, trace location pings, and track completed earnings.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/delivery/dashboard/profile">
              <Button variant="outline" size="sm">
                Logistics Profile
              </Button>
            </Link>
          </div>
        </div>

        {gpsPermissionDenied && (
          <div className="bg-danger/10 border border-danger/20 text-danger text-xs font-extrabold p-3 rounded-lg flex items-center justify-between">
            <span>⚠️ GPS permission denied. You must enable location services to go Online or accept jobs.</span>
          </div>
        )}

        {/* Tab content rendering */}
        {activeTab === 'sheet' && renderSheetTab()}
        {activeTab === 'transit' && renderTransitTab()}
        {activeTab === 'history' && renderHistoryTab()}
        {activeTab === 'profile' && <DeliveryProfile />}
        {activeTab === 'wallet' && renderWalletTab()}
      </div>

      {/* OTP VERIFICATION DIALOG */}
      <Dialog
        isOpen={showOtpDialog}
        onClose={() => setShowOtpDialog(false)}
        title={otpType === 'pickup' ? 'Enter Pickup Verification OTP' : 'Enter Return Handback OTP'}
      >
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <p className="text-xs text-neutral leading-relaxed">
            Please ask the client for the secure 6-digit OTP code sent to their registered device/email to verify custody.
          </p>

          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">Verification OTP Code</label>
            <Input
              required
              maxLength={6}
              placeholder="e.g. 123456"
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value)}
            />
          </div>

          <div className="flex gap-2 mt-4">
            <Button type="button" variant="outline" size="sm" onClick={handleResendOtp} className="w-1/2 text-xs">
              📩 Resend OTP
            </Button>
            <Button type="submit" loading={isVerifying} size="sm" className="w-1/2 text-xs">
              Verify & Proceed
            </Button>
          </div>
        </form>
      </Dialog>

      {/* CANCELLATION REASON DIALOG */}
      <Dialog
        isOpen={showCancelModal}
        onClose={() => setShowCancelModal(false)}
        title="Cancel Delivery Assignment"
      >
        {selectedJob && (
          <form onSubmit={handleCancelJob} className="space-y-4">
            <p className="text-xs text-neutral leading-relaxed">
              Please specify the reason for cancelling this delivery. Reasons will be recorded in the audit trail.
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Cancellation Reason</label>
              <Select
                options={[
                  { value: 'Personal Emergency', label: 'Personal Emergency' },
                  { value: 'Vehicle Breakdown', label: 'Vehicle Breakdown' },
                  { value: 'Accident', label: 'Accident' },
                  { value: 'Customer Unavailable', label: 'Customer Unavailable' },
                  { value: 'Wrong Address Details', label: 'Wrong Address Details' },
                  { value: 'Other', label: 'Other' },
                ]}
                value={cancelReason}
                onChange={(e: any) => setCancelReason(e.target.value)}
              />
            </div>

            {cancelReason === 'Other' && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Custom Reason Details (Required, min 10 chars)</label>
                <Textarea
                  required
                  rows={2}
                  placeholder="Explain why you need to cancel this delivery..."
                  value={cancelCustomText}
                  onChange={(e: any) => setCancelCustomText(e.target.value)}
                />
              </div>
            )}

            <Button
              type="submit"
              loading={submittingCancellation}
              disabled={cancelReason === 'Other' && cancelCustomText.trim().length < 10}
              className="w-full mt-4 bg-rose-600 hover:bg-rose-700 text-white"
            >
              Submit Cancellation
            </Button>
          </form>
        )}
      </Dialog>

      {/* CUSTOMER CANCELLATION DIALOG */}
      <Dialog
        isOpen={customerCancelledJob !== null}
        onClose={() => {
          setCustomerCancelledJob(null);
          setSelectedJob(null);
          navigate('/delivery/dashboard/sheet');
        }}
        title="⚠️ Active Delivery Cancelled by Customer"
      >
        <div className="space-y-4">
          <p className="text-xs text-rose-705 font-semibold bg-rose-50 border p-3 rounded-lg leading-relaxed">
            This delivery order has been cancelled by the customer. All active courier navigation and lifecycle controls have been disabled, GPS movement simulations have been terminated, and this job has been removed from your active workbench.
          </p>
          <div className="bg-slate-50 border rounded-lg p-3 text-xs space-y-1 text-slate-700">
            <p><strong>Device:</strong> {customerCancelledJob?.brand} {customerCancelledJob?.model}</p>
            <p><strong>Status:</strong> Cancelled</p>
            {customerCancelledJob?.cancellation_reason && (
              <p><strong>Reason:</strong> "{customerCancelledJob.cancellation_reason}"</p>
            )}
          </div>
          <Button
            onClick={() => {
              setCustomerCancelledJob(null);
              setSelectedJob(null);
              navigate('/delivery/dashboard/sheet');
            }}
            className="w-full mt-2"
          >
            Acknowledge & Return to Jobs Board
          </Button>
        </div>
      </Dialog>

      {/* PHASE 2: LAB RECEIVE CUSTODY OTP VERIFICATION DIALOG */}
      <Dialog
        isOpen={showLabReceiveOtpDialog}
        onClose={() => {
          setShowLabReceiveOtpDialog(false);
          setLabReceiveOtpInput('');
        }}
        title="📦 Workshop Intake Custody OTP Verification"
      >
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (!selectedJob) return;

          setIsVerifyingLabReceiveOtp(true);
          try {
            const repairId = selectedJob.repair_request_id;
            const res = await otpEngine.verifyOtp(repairId, 'lab_receive', labReceiveOtpInput);

            if (!res.success) {
              toast.error(res.error || 'Invalid Lab Receive OTP.');
              setIsVerifyingLabReceiveOtp(false);
              return;
            }

            toast.success('🎉 Lab Receive OTP Verified! Custody successfully transferred to Workshop Technician.');
            setShowLabReceiveOtpDialog(false);
            setLabReceiveOtpInput('');

            await handleTransitionState(selectedJob, 'DeliveredToTechnician', 'Lab Receive Custody OTP verified at workshop intake.');
          } catch (err: any) {
            toast.error(err.message || 'Lab Receive OTP Verification failed.');
          } finally {
            setIsVerifyingLabReceiveOtp(false);
          }
        }} className="space-y-4">
          <div className="bg-sky-50 border border-sky-200 p-3 rounded-lg text-xs space-y-1 text-sky-900">
            <p className="font-extrabold uppercase text-[10px]">Workshop Intake Custody Protocol</p>
            <p>Please enter the 6-digit <strong>Lab Receive OTP</strong> code to transfer custody of the device to the workshop technician for diagnostic evaluation.</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">Enter 6-Digit Lab Receive OTP</label>
            <Input
              required
              maxLength={6}
              placeholder="e.g. 123456"
              value={labReceiveOtpInput}
              onChange={(e) => setLabReceiveOtpInput(e.target.value)}
              className="text-center text-lg font-mono tracking-widest"
            />
          </div>

          <div className="flex gap-2 border-t pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowLabReceiveOtpDialog(false)}
              className="w-1/2 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={isVerifyingLabReceiveOtp}
              disabled={labReceiveOtpInput.trim().length !== 6}
              className="w-1/2 text-xs bg-sky-600 hover:bg-sky-700 text-white font-bold"
            >
              Verify & Transfer Custody
            </Button>
          </div>
        </form>
      </Dialog>

      {/* PHASE 2: LAB RETURN CUSTODY OTP VERIFICATION DIALOG */}
      <Dialog
        isOpen={showLabReturnOtpDialog}
        onClose={() => {
          setShowLabReturnOtpDialog(false);
          setLabReturnOtpInput('');
        }}
        title="📦 Workshop Lab Return Custody OTP Verification"
      >
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (!selectedJob) return;

          setIsVerifyingLabOtp(true);
          try {
            const repairId = selectedJob.repair_request_id;
            const res = await otpEngine.verifyOtp(repairId, 'lab_return', labReturnOtpInput);

            if (!res.success) {
              toast.error(res.error || 'Invalid Lab Return OTP.');
              setIsVerifyingLabOtp(false);
              return;
            }

            toast.success('🎉 Lab Return Custody OTP Verified! Repaired device custody collected.');
            setShowLabReturnOtpDialog(false);
            setLabReturnOtpInput('');

            const updatedJob = {
              ...selectedJob,
              status: 'CollectFromTechnician',
              repair: { ...selectedJob.repair, lab_return_otp_verified: true }
            };
            await handleTransitionState(updatedJob, 'TravellingToCustomerForDelivery', 'Technician Return Custody OTP verified at workshop.');
          } catch (err: any) {
            toast.error(err.message || 'OTP Verification failed.');
          } finally {
            setIsVerifyingLabOtp(false);
          }
        }} className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg text-xs space-y-1 text-amber-900">
            <p className="font-extrabold uppercase text-[10px]">Workshop Custody Transfer Protocol</p>
            <p>Please request the 6-digit <strong>Lab Return OTP</strong> from the technician at the workshop to verify custody transfer before departing with the repaired device.</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">Enter 6-Digit Lab Return OTP</label>
            <Input
              required
              maxLength={6}
              placeholder="e.g. 789123"
              value={labReturnOtpInput}
              onChange={(e) => setLabReturnOtpInput(e.target.value)}
              className="text-center text-lg font-mono tracking-widest"
            />
          </div>

          <div className="flex gap-2 border-t pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowLabReturnOtpDialog(false)}
              className="w-1/2 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={isVerifyingLabOtp}
              disabled={labReturnOtpInput.trim().length !== 6}
              className="w-1/2 text-xs bg-amber-600 hover:bg-amber-700 text-white font-bold"
            >
              Verify & Depart
            </Button>
          </div>
        </form>
      </Dialog>
    </DashboardLayout>
  );
};
export default DeliveryDashboard;
