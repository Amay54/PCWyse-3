/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/exhaustive-deps */
import React, { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

import { StatusBadge } from '@/components/ui/StatusBadge';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { TableSkeleton } from '@/components/ui/Loaders';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { Map } from '@/components/ui/Map';
import { otpEngine } from '@/services/engines/otpEngine';
import { deliveryRouteEngine } from '@/services/engines/deliveryRouteEngine';
import { trackingEngine } from '@/services/engines/trackingEngine';

import { auditEngine } from '@/utils/auditEngine';
import { notificationEngine } from '@/services/engines/notificationEngine';
import { assignmentEngine } from '@/services/engines/assignmentEngine';

export const DeliveryDashboard: React.FC = () => {
  const { user } = useAuth();

  // Assignments & tracking data states
  const [activeJobs, setActiveJobs] = useState<any[]>([]);
  const [completedJobs, setCompletedJobs] = useState<any[]>([]);
  const [availableJobs, setAvailableJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Active delivery operation
  const [selectedJob, setSelectedJob] = useState<any | null>(null);

  // OTP Verification dialog states
  const [showOtpDialog, setShowOtpDialog] = useState(false);
  const [otpType, setOtpType] = useState<'pickup' | 'delivery'>('pickup');
  const [otpInput, setOtpInput] = useState('');
  const [otpAttempts, setOtpAttempts] = useState(0);
  const [currentOtpData, setCurrentOtpData] = useState<{ code: string; expiresAt: string } | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  // GPS Movement Simulation states
  const [simulationIndex, setSimulationIndex] = useState(0);
  const [isSimulatingGps, setIsSimulatingGps] = useState(false);
  const [courierLocation, setCourierLocation] = useState({ lat: 12.9716, lng: 77.5946 }); // Bangalore center default

  // Geolocation tracking & offline queue sync states
  const [isLiveTracking, setIsLiveTracking] = useState(false);
  const watchIdRef = React.useRef<number | null>(null);
  const isSyncingRef = React.useRef(false);

  // Synchronize offline coordinates queued in localStorage
  const syncOfflineCoordinates = async () => {
    if (!navigator.onLine || isSyncingRef.current) return;
    isSyncingRef.current = true;
    try {
      const queueJson = localStorage.getItem('pcwyse_offline_coordinates');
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
        localStorage.removeItem('pcwyse_offline_coordinates');
        console.log('[Offline Sync] All coordinates synchronized successfully.');
      } else {
        localStorage.setItem('pcwyse_offline_coordinates', JSON.stringify(remaining));
      }
    } catch (err) {
      console.error('[Offline Sync] Synchronization error:', err);
    } finally {
      isSyncingRef.current = false;
    }
  };

  // Add coordinate update (logs directly or queues if offline)
  const logLocationUpdate = async (assignmentId: string, lat: number, lng: number, speed?: number, heading?: number) => {
    const payload = {
      assignmentId,
      lat,
      lng,
      deliveryPartnerId: user?.id,
      repairRequestId: selectedJob?.repair_request_id,
      speed,
      heading,
      timestamp: new Date().toISOString()
    };

    if (!navigator.onLine) {
      console.log('[Offline Tracking] Network offline. Queueing location updates...');
      const queueJson = localStorage.getItem('pcwyse_offline_coordinates') || '[]';
      const queue = JSON.parse(queueJson);
      queue.push(payload);
      localStorage.setItem('pcwyse_offline_coordinates', JSON.stringify(queue));
      return;
    }

    // Network is online, log directly
    const res = await trackingEngine.logCoordinate(
      assignmentId,
      lat,
      lng,
      user?.id,
      selectedJob?.repair_request_id,
      speed,
      heading
    );

    if (!res.success) {
      // Write failed, queue it
      const queueJson = localStorage.getItem('pcwyse_offline_coordinates') || '[]';
      const queue = JSON.parse(queueJson);
      queue.push(payload);
      localStorage.setItem('pcwyse_offline_coordinates', JSON.stringify(queue));
    }
  };

  // Start/Stop Geolocation Watch Hook
  const toggleLiveTracking = () => {
    if (!selectedJob) return;

    if (isLiveTracking) {
      // Stop tracking
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setIsLiveTracking(false);
      localStorage.removeItem(`pcwyse_courier_tracking_active_${selectedJob.id}`);
      toast.info('Hardware GPS tracking disabled.');
      return;
    }

    // Start tracking
    if (!navigator.geolocation) {
      toast.warning('Geolocation API not supported. Falling back to simulation mode...');
      handleSimulateGPS();
      return;
    }

    setIsLiveTracking(true);
    localStorage.setItem(`pcwyse_courier_tracking_active_${selectedJob.id}`, 'true');

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const speed = position.coords.speed !== null ? position.coords.speed * 3.6 : 0; // m/s to km/h
        const heading = position.coords.heading !== null ? position.coords.heading : 0;

        setCourierLocation({ lat, lng });
        logLocationUpdate(selectedJob.id, lat, lng, speed, heading);
      },
      (error) => {
        console.error('watchPosition failed:', error);
        toast.warning('GPS hardware signal failed. Switching to Route Simulation mode...');
        if (watchIdRef.current !== null) {
          navigator.geolocation.clearWatch(watchIdRef.current);
          watchIdRef.current = null;
        }
        setIsLiveTracking(false);
        localStorage.removeItem(`pcwyse_courier_tracking_active_${selectedJob.id}`);
        handleSimulateGPS();
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    );
    toast.success('Live GPS hardware tracking initialized!');
  };

  // Sync loop effects
  useEffect(() => {
    window.addEventListener('online', syncOfflineCoordinates);
    const syncInterval = setInterval(syncOfflineCoordinates, 30000);
    return () => {
      window.removeEventListener('online', syncOfflineCoordinates);
      clearInterval(syncInterval);
    };
  }, []);

  // Stop any active tracking watch and reset state when the selectedJob changes
  useEffect(() => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsLiveTracking(false);
  }, [selectedJob?.id]);

  // Restore active GPS tracking state on reloads/renders
  useEffect(() => {
    if (!selectedJob) return;
    const isTrackingPersisted = localStorage.getItem(`pcwyse_courier_tracking_active_${selectedJob.id}`) === 'true';
    if (isTrackingPersisted && !isLiveTracking && !isSimulatingGps) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      toggleLiveTracking();
    }
  }, [selectedJob, isLiveTracking, isSimulatingGps]);

  // Clean up tracking on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (user) {
      fetchDeliveryAssignments();
    }
  }, [user]);

  // Set up Supabase Realtime listeners for active delivery updates
  useEffect(() => {
    if (!user) return;

    const deliveryChannel = supabase
      .channel(`delivery-dashboard-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'delivery_assignments',
          filter: `delivery_partner_id=eq.${user.id}`,
        },
        () => {
          fetchDeliveryAssignments();
        }
      )
      .subscribe();

    const repairRequestsChannel = supabase
      .channel('delivery-repair-requests')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'repair_requests',
        },
        () => {
          fetchDeliveryAssignments();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(deliveryChannel);
      supabase.removeChannel(repairRequestsChannel);
    };
  }, [user]);

  async function fetchDeliveryAssignments() {
    setLoading(true);
    try {
      // Query delivery assignments with details of repair request & customer addresses
      const { data, error } = await (supabase
        .from('delivery_assignments') as any)
        .select(`
          *,
          repair:repair_request_id(
            id,
            brand,
            model,
            problem_category,
            repair_status,
            priority_type,
            pickup_address:pickup_address_id(*),
            customer:customer_id(full_name, phone_number),
            technician:technician_id(shop_name, shop_address, latitude, longitude, profile:profile_id(phone_number))
          )
        `)
        .eq('delivery_partner_id', user?.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const active = (data || []).filter((j: any) => j.status !== 'Completed');
      const completed = (data || []).filter((j: any) => j.status === 'Completed');

      setActiveJobs(active);
      setCompletedJobs(completed);

      // Query available delivery jobs (Technician assigned, Delivery partner not assigned)
      const { data: availData, error: availErr } = await (supabase
        .from('repair_requests') as any)
        .select(`
          *,
          pickup_address:pickup_address_id(*),
          customer:customer_id(full_name, phone_number),
          technician:technician_id(shop_name, shop_address, latitude, longitude, profile:profile_id(phone_number))
        `)
        .is('delivery_partner_id', null)
        .not('technician_id', 'is', null)
        .in('repair_status', ['Accepted', 'Returning'])
        .order('created_at', { ascending: false });

      if (availErr) throw availErr;
      setAvailableJobs(availData || []);

      // Default active selected job
      if (active.length > 0) {
        setSelectedJob(active[0]);
        // Set starting courier location near pickup
        const lat = active[0].repair?.pickup_address?.latitude || 12.9716;
        const lng = active[0].repair?.pickup_address?.longitude || 77.5946;
        setCourierLocation({ lat, lng });
      } else if (completed.length > 0) {
        setSelectedJob(completed[0]);
      }
    } catch {
      toast.error('Failed to load delivery assignments queue.');
    } finally {
      setLoading(false);
    }
  }

  const handleAcceptDelivery = async (job: any) => {
    try {
      // 1. Perform atomic update on repair_requests setting delivery_partner_id
      const isReturnLeg = job.repair_status === 'Returning';
      const { data, error: updateErr } = await (supabase
        .from('repair_requests') as any)
        .update({
          delivery_partner_id: user?.id,
          repair_status: isReturnLeg ? 'Returning' : 'Pickup Assigned',
        })
        .eq('id', job.id)
        .is('delivery_partner_id', null)
        .select()
        .maybeSingle();

      if (updateErr || !data) {
        toast.error('This delivery job has already been claimed by another partner.');
        fetchDeliveryAssignments();
        return;
      }

      // 2. Insert corresponding delivery_assignments row
      const { error: insertErr } = await (supabase
        .from('delivery_assignments') as any)
        .insert({
          repair_request_id: job.id,
          delivery_partner_id: user?.id,
          pickup_otp: 'Pending',
          delivery_otp: 'Pending',
          status: isReturnLeg ? 'Picked from Technician' : 'Assigned',
        });

      if (insertErr) throw insertErr;

      // 3. Log status history transition
      await (supabase.from('repair_status_history') as any).insert({
        repair_request_id: job.id,
        status: isReturnLeg ? 'Returning' : 'Pickup Assigned',
        remarks: isReturnLeg
          ? 'Delivery partner accepted return dispatch assignment. Delivery handback route initiated.'
          : 'Delivery partner accepted assignment. Pickup route initiated.',
        changed_by: user?.id,
      });

      // 4. Cancel/expire other delivery notifications for this job
      await assignmentEngine.expireOtherDeliveryNotifications(job.id, user!.id);

      // 5. Trigger notifications for customer and technician
      await notificationEngine.triggerExtended({
        userId: job.customer_id,
        role: 'customer',
        templateName: 'deliveryStarted',
        entityId: job.id,
      });

      toast.success('Delivery assignment accepted successfully!');
      fetchDeliveryAssignments();
    } catch (err: any) {
      toast.error(err.message || 'Failed to accept delivery.');
    }
  };

  const handleStartPickup = async (job: any) => {
    // Generate secure 6-digit OTP code using otpEngine
    const otp = otpEngine.generateOtp();
    setCurrentOtpData(otp);
    setOtpAttempts(0);
    setOtpType('pickup');
    setShowOtpDialog(true);

    // Update delivery assignment with generated OTP
    try {
      const { error } = await (supabase
        .from('delivery_assignments') as any)
        .update({
          pickup_otp: otp.code,
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id);

      if (error) throw error;

      // Simulate sending OTP SMS/Email notification to Customer
      await notificationEngine.triggerExtended({
        userId: job.repair.customer_id || user!.id,
        role: 'customer',
        templateName: 'repairSubmitted', // Mock OTP template carrier trigger
        entityId: job.repair_request_id,
        extraArg: `Your PCWyse Pickup verification OTP is: ${otp.code}. Expires in 5 minutes.`,
      });

      // Dispatch "Pickup Started" notification
      await notificationEngine.triggerExtended({
        userId: job.repair.customer_id,
        role: 'customer',
        templateName: 'deliveryStarted',
        entityId: job.repair_request_id,
      });

      toast.info(`OTP generated: ${otp.code} (Simulated SMS sent to customer).`);
    } catch {
      toast.error('Failed to register OTP on assignment.');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJob || !currentOtpData) return;

    setIsVerifying(true);
    const verifyRes = otpEngine.verifyOtp({
      inputCode: otpInput,
      actualCode: currentOtpData.code,
      expiresAt: currentOtpData.expiresAt,
      attemptsSoFar: otpAttempts,
      userId: user!.id,
    });

    setOtpAttempts(verifyRes.attemptsUsed);

    if (!verifyRes.isValid) {
      toast.error(verifyRes.error || 'Invalid OTP code.');
      setIsVerifying(false);
      return;
    }

    // OTP Verified successfully! Transition status
    try {
      const nextStatus = otpType === 'pickup' ? 'Picked' : 'Completed';
      const repairNextStatus = otpType === 'pickup' ? 'Laptop Picked' : 'Delivered';

      // 1. Update delivery assignment status
      const { error: delErr } = await (supabase
        .from('delivery_assignments') as any)
        .update({
          status: nextStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedJob.id);

      if (delErr) throw delErr;

      // 2. Update repair request status
      const { error: repErr } = await (supabase
        .from('repair_requests') as any)
        .update({
          repair_status: repairNextStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedJob.repair_request_id);

      if (repErr) throw repErr;

      // 3. Log history timelines
      await (supabase.from('repair_status_history') as any).insert({
        repair_request_id: selectedJob.repair_request_id,
        status: repairNextStatus,
        remarks: otpType === 'pickup' ? 'Device picked up from customer.' : 'Device returned successfully. Completed.',
        changed_by: user?.id,
      });

      // 4. Log audit log
      await auditEngine.logDeliveryAction(
        otpType === 'pickup' ? 'pickup_otp_verified' : 'delivery_otp_verified',
        {
          userId: user!.id,
          role: 'delivery_partner',
          metadata: { assignment_id: selectedJob.id, attempts: verifyRes.attemptsUsed },
        }
      );

      // 5. Trigger notifications
      await notificationEngine.triggerExtended({
        userId: selectedJob.repair.customer_id,
        role: 'customer',
        templateName: otpType === 'pickup' ? 'pickupCompleted' : 'deliveredSuccessfully',
        entityId: selectedJob.repair_request_id,
      });

      toast.success(otpType === 'pickup' ? 'Pickup OTP verified! Device picked up.' : 'Delivery OTP verified! Job completed.');
      setShowOtpDialog(false);
      setOtpInput('');
      fetchDeliveryAssignments();
    } catch {
      toast.error('Failed to complete OTP validation updates.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleHandoverToTechnician = async (job: any) => {
    try {
      // 1. Update delivery status
      const { error: delErr } = await (supabase
        .from('delivery_assignments') as any)
        .update({
          status: 'Delivered to Technician',
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id);

      if (delErr) throw delErr;

      // 2. Update repair request to Diagnosis
      const { error: repErr } = await (supabase
        .from('repair_requests') as any)
        .update({
          repair_status: 'Diagnosis',
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.repair_request_id);

      if (repErr) throw repErr;

      // 3. Log history timelines
      await (supabase.from('repair_status_history') as any).insert({
        repair_request_id: job.repair_request_id,
        status: 'Diagnosis',
        remarks: 'Courier delivered device to technician lab. Undergoing diagnostics.',
        changed_by: user?.id,
      });

      await auditEngine.logDeliveryAction('handover_to_tech', {
        userId: user!.id,
        role: 'delivery_partner',
        metadata: { assignment_id: job.id },
      });

      await notificationEngine.triggerExtended({
        userId: job.repair.customer_id,
        role: 'customer',
        templateName: 'reachedTechnician',
        entityId: job.repair_request_id,
      });

      toast.success('Device delivered to technician lab.');
      fetchDeliveryAssignments();
    } catch {
      toast.error('Failed to execute handover updates.');
    }
  };

  const handlePickupFromTechnician = async (job: any) => {
    try {
      // 1. Update delivery status
      const { error: delErr } = await (supabase
        .from('delivery_assignments') as any)
        .update({
          status: 'Picked from Technician',
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id);

      if (delErr) throw delErr;

      // 2. Update repair request to Returning
      const { error: repErr } = await (supabase
        .from('repair_requests') as any)
        .update({
          repair_status: 'Returning',
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.repair_request_id);

      if (repErr) throw repErr;

      // 3. Log history
      await (supabase.from('repair_status_history') as any).insert({
        repair_request_id: job.repair_request_id,
        status: 'Returning',
        remarks: 'Courier picked up device from technician and is returning it.',
        changed_by: user?.id,
      });

      await notificationEngine.triggerExtended({
        userId: job.repair.customer_id,
        role: 'customer',
        templateName: 'returning',
        entityId: job.repair_request_id,
      });

      toast.success('Return transit initiated.');
      fetchDeliveryAssignments();
    } catch {
      toast.error('Failed to execute pickup from technician.');
    }
  };

  const handleStartDelivery = async (job: any) => {
    // Generate secure 6-digit OTP code using otpEngine
    const otp = otpEngine.generateOtp();
    setCurrentOtpData(otp);
    setOtpAttempts(0);
    setOtpType('delivery');
    setShowOtpDialog(true);

    try {
      const { error } = await (supabase
        .from('delivery_assignments') as any)
        .update({
          delivery_otp: otp.code,
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id);

      if (error) throw error;

      // Simulate sending OTP SMS/Email notification to Customer
      await notificationEngine.triggerExtended({
        userId: job.repair.customer_id,
        role: 'customer',
        templateName: 'repairSubmitted',
        entityId: job.repair_request_id,
        extraArg: `Your PCWyse Delivery verification OTP is: ${otp.code}. Expires in 5 minutes.`,
      });

      toast.info(`OTP generated: ${otp.code} (Simulated SMS sent to customer).`);
    } catch {
      toast.error('Failed to register delivery OTP.');
    }
  };

  // Run live GPS tracking simulation: moves marker step by step and logs coordinate pings
  const handleSimulateGPS = () => {
    if (!selectedJob) return;

    const pickup = selectedJob.repair.pickup_address;
    const tech = selectedJob.repair.technician || { latitude: 12.9716, longitude: 77.5946 };
    
    // Generate route waypoints from pickup coordinates to technician hub
    const waypoints = deliveryRouteEngine.generateWaypoints(
      { lat: pickup.latitude || 12.9716, lng: pickup.longitude || 77.5946 },
      { lat: tech.latitude || 12.9716, lng: tech.longitude || 77.5946 },
      10
    );

    setIsSimulatingGps(true);
    setSimulationIndex(0);

    const interval = setInterval(async () => {
      setSimulationIndex((prevIndex) => {
        const step = trackingEngine.simulateStep(waypoints, prevIndex);
        setCourierLocation(step.current);

        // Log GPS ping to delivery_tracking db using local robust handler
        logLocationUpdate(selectedJob.id, step.current.lat, step.current.lng, 30, 0);

        if (step.finished) {
          clearInterval(interval);
          setIsSimulatingGps(false);
          toast.success('GPS Route movement simulation completed.');
          return prevIndex;
        }
        return step.nextIndex;
      });
    }, 2000);
  };

  const calculateRemainingDistance = () => {
    if (!selectedJob) return 0;
    const tech = selectedJob.repair.technician || { latitude: 12.9716, longitude: 77.5946 };
    return deliveryRouteEngine.calculateDistance(
      courierLocation,
      { lat: tech.latitude || 12.9716, lng: tech.longitude || 77.5946 }
    );
  };

  const totalEarnings = completedJobs.length * 15.0; // flat $15 delivery split split payout

  if (loading) {
    return (
      <DashboardLayout>
        <TableSkeleton rows={4} cols={5} />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-8 pb-10">
        {/* Header Panel */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b pb-5">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Logistics Portal</h1>
            <p className="text-sm text-neutral mt-1">
              Verify client pickup/delivery OTPs, trace location pings, and track completed earnings.
            </p>
          </div>
        </div>

        {/* Stats Summary */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-5 border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Completed Deliveries</p>
              <h3 className="text-2xl font-extrabold text-slate-800 mt-1">{completedJobs.length} Jobs</h3>
            </div>
            <span className="p-2.5 rounded-full bg-success/10 text-success text-sm font-bold">✓</span>
          </Card>
          <Card className="p-5 border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Today's Earnings</p>
              <h3 className="text-2xl font-extrabold text-slate-800 mt-1">${totalEarnings.toFixed(2)}</h3>
            </div>
            <span className="p-2.5 rounded-full bg-primary/10 text-primary text-sm font-bold">$</span>
          </Card>
          <Card className="p-5 border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Active Assignments</p>
              <h3 className="text-2xl font-extrabold text-slate-800 mt-1">{activeJobs.length} Active</h3>
            </div>
            <span className="p-2.5 rounded-full bg-warning/10 text-warning text-sm font-bold">⛟</span>
          </Card>
        </div>

        {/* Two-Column split workspace */}
        <div className="grid gap-8 lg:grid-cols-5">
          {/* Left Pane: Job List & Active Actions */}
          <div className="lg:col-span-2 space-y-8">
            
            {/* Incoming Dispatch Offers */}
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-800">Incoming Dispatch Offers ({availableJobs.length})</h2>
              {availableJobs.length === 0 ? (
                <div className="text-center py-10 bg-white border border-slate-200 rounded-lg">
                  <p className="text-xs text-slate-400 font-bold">No incoming dispatch requests nearby.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {availableJobs.map((job) => {
                    const pickup = job.pickup_address;
                    const distanceKm = deliveryRouteEngine.calculateDistance(
                      { lat: pickup?.latitude || 12.9716, lng: pickup?.longitude || 77.5946 },
                      { lat: job.technician?.latitude || 12.9716, lng: job.technician?.longitude || 77.5946 }
                    );
                    const etaText = `${deliveryRouteEngine.calculateETA(distanceKm)} Mins`;

                    return (
                      <Card key={job.id} className="p-4 border border-slate-200 shadow-md flex flex-col justify-between">
                        <div>
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-xs font-mono font-bold text-slate-400">Request ID: #{job.id.slice(0, 8)}</span>
                            <span className="text-xs font-bold text-primary uppercase">{job.problem_category}</span>
                          </div>
                          <h4 className="font-bold text-slate-800 text-sm">
                            {job.brand} {job.model}
                          </h4>
                          <p className="text-[11px] text-slate-500 mb-2">
                            Customer: {job.customer?.full_name} | Priority: {job.priority_type}
                          </p>

                          <div className="text-[11px] text-slate-500 space-y-1 mt-3 border-t pt-2 font-semibold">
                            <p className="truncate"><strong>Pickup:</strong> [Masked - Claim job to view], {pickup?.city || ''}</p>
                            {job.technician && (
                              <p className="truncate"><strong>Lab:</strong> {job.technician.shop_address}</p>
                            )}
                            <div className="flex justify-between pt-1 text-slate-600">
                              <span>Distance: <strong>{distanceKm} KM</strong></span>
                              <span>Transit: <strong>{etaText}</strong></span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 pt-3 border-t flex justify-between items-center">
                          <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase">Payout Split</p>
                            <p className="font-extrabold text-success text-sm">$15.00</p>
                          </div>
                          <Button size="sm" onClick={() => handleAcceptDelivery(job)}>
                            Claim Dispatch Offer
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>

            <h2 className="text-lg font-bold text-slate-800">Operational Queue ({activeJobs.length})</h2>

            {activeJobs.length === 0 ? (
              <div className="text-center py-10 bg-white border border-slate-200 rounded-lg">
                <p className="text-xs text-slate-400 font-bold">No active deliveries assigned to your queue today.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {activeJobs.map((job) => {
                  const isSelected = selectedJob?.id === job.id;
                  const pickup = job.repair.pickup_address;
                  const distanceKm = deliveryRouteEngine.calculateDistance(
                    { lat: pickup.latitude || 12.9716, lng: pickup.longitude || 77.5946 },
                    { lat: job.repair.technician?.latitude || 12.9716, lng: job.repair.technician?.longitude || 77.5946 }
                  );
                  const etaText = `${deliveryRouteEngine.calculateETA(distanceKm)} Mins`;

                  return (
                    <Card
                      key={job.id}
                      onClick={() => {
                        setSelectedJob(job);
                        setCourierLocation({ lat: pickup.latitude || 12.9716, lng: pickup.longitude || 77.5946 });
                      }}
                      className={`p-4 border shadow-md cursor-pointer transition-all ${
                        isSelected ? 'border-primary ring-2 ring-primary/10' : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-xs font-mono font-bold text-slate-400">Order ID: #{job.repair_request_id.slice(0, 8)}</span>
                        <StatusBadge status={job.status} type="delivery" />
                      </div>
                      <h4 className="font-bold text-slate-800 text-sm">
                        {job.repair.brand} {job.repair.model}
                      </h4>
                      <p className="text-[11px] text-slate-500 mb-2">
                        Client: {job.repair.customer?.full_name} | {job.repair.customer?.phone_number}
                      </p>

                      <div className="text-[11px] text-slate-500 space-y-1 mt-3 border-t pt-2 font-semibold">
                        <p className="truncate"><strong>Pickup address:</strong> {pickup.address_line}, {pickup.city}</p>
                        {job.repair.technician && (
                          <p className="truncate"><strong>Lab hub address:</strong> {job.repair.technician.shop_address}</p>
                        )}
                        <div className="flex justify-between pt-1 text-slate-600">
                          <span>Est. Distance: <strong>{distanceKm} KM</strong></span>
                          <span>Est. Transit: <strong>{etaText}</strong></span>
                        </div>
                      </div>

                      {/* Active actions depending on status */}
                      <div className="mt-4 pt-3 border-t flex justify-end gap-2">
                        {job.status === 'Assigned' && (
                          <Button size="sm" onClick={() => handleStartPickup(job)}>
                            Verify Pickup OTP
                          </Button>
                        )}

                        {job.status === 'Picked' && (
                          <Button size="sm" onClick={() => handleHandoverToTechnician(job)}>
                            Handover to Tech Lab
                          </Button>
                        )}

                        {job.status === 'Delivered to Technician' && job.repair.repair_status === 'Testing' && (
                          <span className="text-[11px] font-bold text-warning animate-pulse py-1">
                            Awaiting customer diagnostic payment settlement...
                          </span>
                        )}

                        {job.status === 'Delivered to Technician' && ['Testing', 'Returning'].includes(job.repair.repair_status) && job.repair.payment_status === 'Paid' && (
                          <Button size="sm" onClick={() => handlePickupFromTechnician(job)}>
                            Pickup Return from Lab
                          </Button>
                        )}

                        {job.status === 'Picked from Technician' && (
                          <Button size="sm" onClick={() => handleStartDelivery(job)}>
                            Verify Handback Delivery OTP
                          </Button>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Pane: Live Map Tracking */}
          <div className="lg:col-span-3 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-bold text-slate-800">Live Delivery Route tracking</h2>
              {selectedJob && selectedJob.status !== 'Completed' && (
                <Button size="sm" disabled={isSimulatingGps} onClick={handleSimulateGPS}>
                  {isSimulatingGps ? `Simulating Route... (Step ${simulationIndex})` : 'Simulate GPS movement'}
                </Button>
              )}
            </div>

            {selectedJob ? (
              <div className="space-y-4">
                {/* Embedded Map */}
                <div className="relative rounded-xl overflow-hidden border shadow-inner bg-slate-100 h-96">
                  <Map
                    deliveryLocation={courierLocation}
                    customerLocation={{
                      lat: selectedJob.repair.pickup_address.latitude || 12.9716,
                      lng: selectedJob.repair.pickup_address.longitude || 77.5946,
                    }}
                    technicianLocation={selectedJob.repair.technician ? {
                      lat: selectedJob.repair.technician.latitude || 12.9716,
                      lng: selectedJob.repair.technician.longitude || 77.5946,
                    } : undefined}
                    routeDrawing={isSimulatingGps}
                  />
                  
                  {/* Dynamic tracking HUD overlay */}
                  <div className="absolute bottom-4 left-4 right-4 bg-white/95 backdrop-blur p-3 rounded-lg border shadow flex justify-between items-center text-xs">
                    <div>
                      <p className="font-bold text-slate-800">{isLiveTracking ? '📡 Live Hardware GPS Active' : 'Simulated Courier Location'}</p>
                      <p className="text-[10px] text-slate-500">Lat: {courierLocation.lat.toFixed(5)}, Lng: {courierLocation.lng.toFixed(5)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-primary">{calculateRemainingDistance().toFixed(2)} KM Remaining</p>
                      <p className="text-[10px] text-slate-500">ETA: {deliveryRouteEngine.calculateETA(calculateRemainingDistance())} mins</p>
                    </div>
                  </div>
                </div>

                {/* Control Action Buttons */}
                <div className="bg-slate-50 border rounded-xl p-4 grid grid-cols-2 md:grid-cols-4 gap-3 shadow-sm">
                  {/* Start / Stop Tracking Button */}
                  <Button
                    type="button"
                    onClick={toggleLiveTracking}
                    variant={isLiveTracking ? 'danger' : 'primary'}
                    className="w-full text-xs font-bold"
                  >
                    {isLiveTracking ? '🔴 Stop Tracking' : '📡 Start Tracking'}
                  </Button>

                  {/* Navigate Deep Links Menu */}
                  <div className="relative group">
                    <Button type="button" variant="outline" className="w-full text-xs font-bold flex items-center justify-center gap-1">
                      🗺️ Navigate ▾
                    </Button>
                    <div className="absolute left-0 bottom-full mb-1 w-full bg-white border rounded-lg shadow-lg hidden group-hover:block z-50 text-xs py-1">
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${selectedJob.repair.pickup_address?.latitude || 12.9716},${selectedJob.repair.pickup_address?.longitude || 77.5946}`}
                        target="_blank"
                        rel="noreferrer"
                        className="block px-3 py-2 hover:bg-slate-100 font-semibold text-slate-700 no-underline"
                      >
                        Google Maps (Android)
                      </a>
                      <a
                        href={`maps://?daddr=${selectedJob.repair.pickup_address?.latitude || 12.9716},${selectedJob.repair.pickup_address?.longitude || 77.5946}`}
                        className="block px-3 py-2 hover:bg-slate-100 font-semibold text-slate-700 no-underline"
                      >
                        Apple Maps (iOS)
                      </a>
                      <a
                        href={`https://www.openstreetmap.org/directions?route=;${selectedJob.repair.pickup_address?.latitude || 12.9716},${selectedJob.repair.pickup_address?.longitude || 77.5946}`}
                        target="_blank"
                        rel="noreferrer"
                        className="block px-3 py-2 hover:bg-slate-100 font-semibold text-slate-700 no-underline"
                      >
                        OpenStreetMap (Desktop)
                      </a>
                    </div>
                  </div>

                  {/* Call Customer Button */}
                  <a
                    href={`tel:${selectedJob.repair.customer?.phone_number || ''}`}
                    className="no-underline w-full block"
                  >
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full text-xs font-bold"
                      disabled={!selectedJob.repair.customer?.phone_number}
                    >
                      📞 Call Customer
                    </Button>
                  </a>

                  {/* Call Technician Button */}
                  <a
                    href={`tel:${selectedJob.repair.technician?.profile?.phone_number || '9876543210'}`}
                    className="no-underline w-full block"
                  >
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full text-xs font-bold"
                    >
                      🛠️ Call Tech Lab
                    </Button>
                  </a>
                </div>
              </div>
            ) : (
              <div className="h-96 flex items-center justify-center border border-dashed rounded-xl bg-slate-50 text-slate-400 font-semibold">
                Select an active job to view live GPS tracking route pings.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* OTP VERIFICATION DIALOG */}
      <Dialog
        isOpen={showOtpDialog}
        onClose={() => setShowOtpDialog(false)}
        title={otpType === 'pickup' ? 'Enter Pickup Verification OTP' : 'Enter Return Delivery Verification OTP'}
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

          {otpAttempts > 0 && (
            <p className="text-[11px] text-danger font-semibold">
              Attempt {otpAttempts} of {otpEngine.MAX_RETRY_LIMIT} limits used.
            </p>
          )}

          <Button type="submit" loading={isVerifying} className="w-full mt-4">
            Verify & Proceed Handover
          </Button>
        </form>
      </Dialog>
    </DashboardLayout>
  );
};
export default DeliveryDashboard;
