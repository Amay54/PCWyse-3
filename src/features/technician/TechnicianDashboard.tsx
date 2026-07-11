/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/exhaustive-deps */
import React, { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { TableSkeleton } from '@/components/ui/Loaders';
import { NoJobs } from '@/components/ui/EmptyStates';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { repairEngine } from '@/services/engines/repairEngine';
import { assignmentEngine } from '@/services/engines/assignmentEngine';
import { pricingEngine } from '@/services/engines/pricingEngine';
import { videoEngine } from '@/services/engines/videoEngine';
import { auditEngine } from '@/utils/auditEngine';
import { notificationEngine } from '@/services/engines/notificationEngine';
import { Link } from 'react-router-dom';
import { paymentEngine } from '@/services/engines/paymentEngine';
import { Map } from '@/components/ui/Map';
import { deliveryRouteEngine } from '@/services/engines/deliveryRouteEngine';

export const TechnicianDashboard: React.FC = () => {
  const { user } = useAuth();

  const TechnicianLiveTrackingMap: React.FC<{ repair: any }> = ({ repair }) => {
    const [courierLocation, setCourierLocation] = useState<{ lat: number; lng: number } | undefined>(undefined);
    const [distanceRemaining, setDistanceRemaining] = useState<number | null>(null);

    const customerLoc = {
      lat: repair.pickup_address?.latitude || 12.9716,
      lng: repair.pickup_address?.longitude || 77.5946,
    };

    const techLoc = techProfile ? {
      lat: techProfile.latitude || 12.9279,
      lng: techProfile.longitude || 77.6271,
    } : undefined;

    const assignment = Array.isArray(repair.delivery_assignment)
      ? repair.delivery_assignment[0]
      : repair.delivery_assignment;

    useEffect(() => {
      if (!assignment) return;

      const fetchLatestCoords = async () => {
        const { data } = await (supabase
          .from('delivery_tracking') as any)
          .select('latitude, longitude')
          .eq('assignment_id', assignment.id)
          .order('timestamp', { ascending: false })
          .limit(1);

        if (data && data.length > 0) {
          setCourierLocation({ lat: data[0].latitude, lng: data[0].longitude });
        }
      };
      fetchLatestCoords();

      const channel = supabase
        .channel(`tech-tracking-${assignment.id}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'delivery_tracking',
            filter: `assignment_id=eq.${assignment.id}`,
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
    }, [assignment?.id]);

    useEffect(() => {
      if (!courierLocation) return;
      const dest = ['Out For Delivery', 'Returning'].includes(repair.repair_status) ? customerLoc : techLoc || customerLoc;
      const dist = deliveryRouteEngine.calculateDistance(courierLocation, dest);
      setDistanceRemaining(dist);
    }, [courierLocation, repair.repair_status]);

    const eta = distanceRemaining !== null ? deliveryRouteEngine.calculateETA(distanceRemaining) : null;

    return (
      <div className="space-y-2 mt-4">
        <Map
          customerLocation={customerLoc}
          technicianLocation={techLoc}
          deliveryLocation={courierLocation}
          routeDrawing={!!courierLocation}
          className="h-[180px]"
        />
        {courierLocation && distanceRemaining !== null && (
          <div className="bg-slate-50 border rounded-lg p-2.5 flex justify-between items-center text-xs font-bold text-slate-700 shadow-sm">
            <div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Courier Dispatch</p>
              <p className="text-primary font-black">Live Tracking Active</p>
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
  
  // Dashboard data lists
  const [techProfile, setTechProfile] = useState<any | null>(null);
  const [availableJobs, setAvailableJobs] = useState<any[]>([]);
  const [activeRepairs, setActiveRepairs] = useState<any[]>([]);
  const [completedRepairs, setCompletedRepairs] = useState<any[]>([]);
  const [consultations, setConsultations] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Active modal operations
  const [selectedRepair, setSelectedRepair] = useState<any | null>(null);
  const [showDiagnosisModal, setShowDiagnosisModal] = useState(false);
  
  // Quote diagnosis form state
  const [diagnosticNotes, setDiagnosticNotes] = useState('');
  const [partCost, setPartCost] = useState(0);
  const [laborCost, setLaborCost] = useState(0);
  const [submittingQuote, setSubmittingQuote] = useState(false);
  const [acceptingJobId, setAcceptingJobId] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      loadTechnicianData();
    }
  }, [user]);

  useEffect(() => {
    if (techProfile) {
      // Setup Realtime listeners for available jobs & active repairs updates
      const repairsChannel = supabase
        .channel(`tech-dashboard-${techProfile.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'repair_requests',
          },
          () => {
            fetchDashboardJobs(techProfile.id);
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(repairsChannel);
      };
    }
  }, [techProfile]);

  async function loadTechnicianData() {
    setLoading(true);
    try {
      // 1. Fetch technician profile
      const { data: profileData, error: profError } = await (supabase
        .from('technician_profiles') as any)
        .select('*')
        .eq('profile_id', user?.id)
        .maybeSingle();

      if (profError) throw profError;

      if (!profileData) {
        // Redirect to setup profile or show setup alert
        setTechProfile(null);
        setLoading(false);
        return;
      }

      setTechProfile(profileData);
      await fetchDashboardJobs(profileData.id);
      
    } catch {
      toast.error('Failed to load dashboard parameters.');
    } finally {
      setLoading(false);
    }
  }

  async function fetchDashboardJobs(techId: string) {
    try {
      // 1. Fetch available jobs (Submitted repairs without technician)
      const { data: availData, error: availErr } = await (supabase
        .from('repair_requests') as any)
        .select(`
          *,
          customer:customer_id(full_name, email, phone_number)
        `)
        .eq('repair_status', 'Submitted')
        .is('technician_id', null)
        .order('created_at', { ascending: false });

      if (availErr) throw availErr;
      setAvailableJobs(availData || []);

      // 2. Fetch assigned active repairs (Accepted, Pickup Assigned, Laptop Picked, Diagnosis, Repairing, Testing, Returning, Delivered)
      const { data: activeData, error: activeErr } = await (supabase
        .from('repair_requests') as any)
        .select(`
          *,
          customer:customer_id(full_name, email, phone_number),
          pickup_address:pickup_address_id(*),
          delivery:delivery_partner_id(id, full_name, phone_number),
          delivery_assignment:delivery_assignments(*)
        `)
        .eq('technician_id', techId)
        .not('repair_status', 'in', '("Completed","Cancelled")')
        .order('updated_at', { ascending: false });

      if (activeErr) throw activeErr;
      setActiveRepairs(activeData || []);

      // 3. Fetch completed repairs
      const { data: compData, error: compErr } = await (supabase
        .from('repair_requests') as any)
        .select(`
          *,
          customer:customer_id(full_name)
        `)
        .eq('technician_id', techId)
        .eq('repair_status', 'Completed')
        .order('updated_at', { ascending: false });

      if (compErr) throw compErr;
      setCompletedRepairs(compData || []);

      // 4. Fetch consultation calendar bookings
      const { data: conData, error: conErr } = await (supabase
        .from('consultation_bookings') as any)
        .select(`
          *,
          customer:customer_id(full_name),
          repair:repair_request_id(brand, model)
        `)
        .eq('technician_id', techId)
        .order('scheduled_date', { ascending: false });

      if (conErr) throw conErr;
      setConsultations(conData || []);

      // 5. Fetch payment records to calculate earnings splits
      const { data: payData, error: payErr } = await (supabase
        .from('payments') as any)
        .select('*')
        .eq('payment_status', 'Paid');

      if (payErr) throw payErr;
      setPayments(payData || []);

    } catch (err: any) {
      console.error(err);
    }
  }

  const handleAcceptJob = async (job: any) => {
    if (!techProfile) return;
    setAcceptingJobId(job.id);
    
    try {
      // 1. Perform job locking check and assignment
      const lockRes = await assignmentEngine.lockAndAssignJob(job.id, techProfile.id);
      if (!lockRes.success) {
        toast.error(lockRes.error || 'This job has already been accepted by another technician.');
        fetchDashboardJobs(techProfile.id);
        return;
      }

      // 2. Perform technician profile qualification checks
      const eligibility = assignmentEngine.checkEligibility(techProfile, job.problem_category);
      if (!eligibility.eligible) {
        toast.warning(`Eligibility Warning: ${eligibility.reason}`);
      }

      // 3. Insert milestone history log
      const { error: histError } = await (supabase
        .from('repair_status_history') as any)
        .insert({
          repair_request_id: job.id,
          status: 'Accepted',
          remarks: `Job accepted by technician shop: ${techProfile.shop_name || 'Freelancer'}`,
          changed_by: user?.id,
        });

      if (histError) throw histError;

      // 4. Log audit action
      await auditEngine.logAssignment(job.id, {
        userId: user!.id,
        role: 'technician',
      });

      // 6. Trigger client in-app notification alerts
      await notificationEngine.triggerExtended({
        userId: job.customer_id,
        role: 'customer',
        templateName: 'technicianAssigned',
        entityId: job.id,
      });

      // Expire other technician notifications
      await assignmentEngine.expireOtherTechnicianNotifications(job.id, techProfile.id);

      // Auto-dispatch nearby delivery partners automatically
      await assignmentEngine.autoDispatchDeliveryPartners(job.id);

      toast.success('Job accepted successfully! Awaiting pickup logistics.');
      fetchDashboardJobs(techProfile.id);
    } catch (err: any) {
      toast.error(err.message || 'Job acceptance failed.');
    } finally {
      setAcceptingJobId(null);
    }
  };

  const handleOpenDiagnosis = (repair: any) => {
    setSelectedRepair(repair);
    setDiagnosticNotes(repair.diagnostic_notes || '');
    setPartCost(repair.part_cost || 0);
    setLaborCost(repair.labor_cost || 0);
    setShowDiagnosisModal(true);
  };

  const handleSubmitRevisedQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRepair || !techProfile) return;

    setSubmittingQuote(true);
    try {
      // 1. Calculate revised quote price including multipliers & surcharges
      const pricingBreakdown = pricingEngine.calculatePrice({
        issueCategory: selectedRepair.problem_category,
        priority: selectedRepair.priority_type === 'Emergency' ? 'urgent' : selectedRepair.priority_type === 'Express' ? 'express' : 'standard',
      });

      const totalRevisedAmount = pricingBreakdown.totalPrice + Number(partCost) + Number(laborCost);

      // 2. Update repair_requests fields
      const { error: updateErr } = await (supabase
        .from('repair_requests') as any)
        .update({
          diagnostic_notes: diagnosticNotes,
          part_cost: Number(partCost),
          labor_cost: Number(laborCost),
          estimated_price: totalRevisedAmount,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedRepair.id);

      if (updateErr) throw updateErr;

      // 3. Update or create the pending payment invoice amount
      const { data: existingPayment } = await (supabase
        .from('payments') as any)
        .select('id')
        .eq('repair_request_id', selectedRepair.id)
        .eq('payment_status', 'Pending')
        .maybeSingle();

      if (existingPayment) {
        const { error: payUpdateErr } = await (supabase
          .from('payments') as any)
          .update({
            amount: totalRevisedAmount,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingPayment.id);

        if (payUpdateErr) throw payUpdateErr;
      }

      // 4. Dispatch quote alerts to customer
      await notificationEngine.triggerExtended({
        userId: selectedRepair.customer_id,
        role: 'customer',
        templateName: 'quoteReady',
        entityId: selectedRepair.id,
      });

      toast.success('Revised diagnostic quotation dispatched to customer for approval.');
      setShowDiagnosisModal(false);
      fetchDashboardJobs(techProfile.id);
    } catch (err: any) {
      toast.error(err.message || 'Quotation submission failed.');
    } finally {
      setSubmittingQuote(false);
    }
  };

  const handleProgressRepair = async (repair: any, nextStatus: any) => {
    if (!techProfile) return;
    try {
      const res = await repairEngine.transitionStatus(
        repair.id,
        repair.repair_status,
        nextStatus,
        user!.id,
        `Repairs progressed to ${nextStatus} stage by technician.`
      );

      if (!res.success) throw new Error(res.error);

      await auditEngine.logRepairStatus(repair.id, repair.repair_status, nextStatus, {
        userId: user!.id,
        role: 'technician',
      });

      toast.success(`Job status updated to: ${nextStatus}`);
      if (nextStatus === 'Returning') {
        await assignmentEngine.autoDispatchDeliveryPartners(repair.id);
      }
      fetchDashboardJobs(techProfile.id);
    } catch (err: any) {
      toast.error(err.message || 'Failed to update repair progress.');
    }
  };

  // Calculate earnings split summary: technician receives 80% split of payment subtotal
  const totalEarnings = payments.reduce((acc, pay) => {
    const isThisTech = activeRepairs.concat(completedRepairs).some((r) => r.id === pay.repair_request_id);
    if (!isThisTech) return acc;
    // Calculate 80% technician share
    const splits = paymentEngine.calculatePayout(pay.amount / 1.18, 0); // exclude 18% GST share
    return acc + splits.technicianAmount;
  }, 0);

  if (loading) {
    return (
      <DashboardLayout>
        <TableSkeleton rows={4} cols={5} />
      </DashboardLayout>
    );
  }

  if (!techProfile) {
    return (
      <DashboardLayout>
        <div className="max-w-md mx-auto text-center space-y-4 py-16">
          <h2 className="text-2xl font-bold text-slate-800">Profile Setup Required</h2>
          <p className="text-xs text-neutral leading-relaxed">
            You must configure your operating shop/freelancer details and upload Aadhaar credentials before accepting jobs.
          </p>
          <Link to="/technician/profile">
            <Button>Configure Operating Profile</Button>
          </Link>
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
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Technician Console</h1>
            <p className="text-sm text-neutral mt-1">
              Manage incoming repair requests, construct diagnostic quote breakdowns, and track wallet balances.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/technician/profile">
              <Button variant="outline" size="sm">
                Profile & Settings
              </Button>
            </Link>
          </div>
        </div>

        {/* Stats widgets */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-5 border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Earnings Wallet</p>
              <h3 className="text-2xl font-extrabold text-slate-800 mt-1">${totalEarnings.toFixed(2)}</h3>
            </div>
            <span className="p-2.5 rounded-full bg-success/10 text-success text-sm font-bold">$</span>
          </Card>
          <Card className="p-5 border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Repairs Completed</p>
              <h3 className="text-2xl font-extrabold text-slate-800 mt-1">{completedRepairs.length} Devices</h3>
            </div>
            <span className="p-2.5 rounded-full bg-primary/10 text-primary text-sm font-bold">✓</span>
          </Card>
          <Card className="p-5 border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Average Rating</p>
              <h3 className="text-2xl font-extrabold text-slate-800 mt-1">{techProfile.average_rating || '5.00'} / 5</h3>
            </div>
            <span className="p-2.5 rounded-full bg-warning/10 text-warning text-sm font-bold">★</span>
          </Card>
        </div>

        {/* Available Jobs list */}
        <div>
          <h2 className="text-lg font-bold text-slate-800 mb-4">Incoming Pool Jobs ({availableJobs.length})</h2>
          {availableJobs.length === 0 ? (
            <NoJobs />
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              {availableJobs.map((job) => {
                // Calculate travel & difficulty estimations
                const dist = assignmentEngine.calculateDistance(
                  { lat: techProfile.latitude || 12.9716, lng: techProfile.longitude || 77.5946 }, // Bengaluru hub
                  { lat: 12.9279, lng: 77.6271 }
                );
                
                const timeText = assignmentEngine.estimateTravelTime(dist);
                const payoutSplits = paymentEngine.calculatePayout(job.estimated_price / 1.18, 0);

                return (
                  <Card key={job.id} className="p-5 border-slate-200 shadow-md flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-primary uppercase">{job.problem_category}</span>
                        <Badge variant="primary">{job.priority_type}</Badge>
                      </div>
                      <h4 className="font-bold text-slate-800 text-lg">{job.brand} {job.model}</h4>
                      <p className="text-[11px] text-slate-400 mb-2">Request ID: #{job.id.slice(0, 8)}</p>
                      
                      <p className="text-xs text-slate-600 line-clamp-3 mb-4 leading-normal">
                        <strong>Customer Description:</strong> {job.problem_description}
                      </p>

                      <div className="grid grid-cols-2 gap-3 text-[11px] border-t pt-3 mb-4 text-slate-500 font-semibold">
                        <div>Pickup Distance: <span className="font-bold text-slate-700">{dist} KM</span></div>
                        <div>Estimated Travel: <span className="font-bold text-slate-700">{timeText}</span></div>
                        <div>Duration Estimate: <span className="font-bold text-slate-700">2-3 Hours</span></div>
                        <div>Difficulty Level: <span className="font-bold text-slate-700">Medium</span></div>
                      </div>
                    </div>

                    <div className="border-t pt-3 flex items-center justify-between mt-3">
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Payout Split (80%)</p>
                        <p className="font-extrabold text-success text-base">${payoutSplits.technicianAmount}</p>
                      </div>
                      <Button
                        size="sm"
                        loading={acceptingJobId === job.id}
                        onClick={() => handleAcceptJob(job)}
                      >
                        Accept Job Request
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Active repairs queue */}
        <div>
          <h2 className="text-lg font-bold text-slate-800 mb-4">Active Repairs Queue ({activeRepairs.length})</h2>
          {activeRepairs.length === 0 ? (
            <div className="text-center py-10 bg-white border border-slate-200 rounded-lg">
              <p className="text-xs text-slate-400 font-bold">No active repairs in progress. Accept pool jobs above to start.</p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              {activeRepairs.map((repair) => (
                <Card key={repair.id} className="p-5 border-slate-200 shadow-md flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-bold text-slate-800 text-base">{repair.brand} {repair.model}</h4>
                      <StatusBadge status={repair.repair_status} type="repair" />
                    </div>
                    <p className="text-xs text-slate-500 mb-2">Request ID: #{repair.id.slice(0, 8)}</p>
                    <p className="text-xs text-slate-600 mb-2">
                      <strong>Client:</strong> {repair.customer?.full_name || 'PCWyse Customer'} ({repair.customer?.phone_number})
                    </p>

                    {/* Geolocation Details & Address */}
                    <div className="text-xs text-slate-500 space-y-1 mb-3 bg-slate-50 p-2.5 rounded border font-semibold">
                      <p className="truncate">📍 <strong>Customer Address:</strong> {repair.pickup_address?.address_line || 'Customer Address'}, {repair.pickup_address?.city || ''}</p>
                      {repair.delivery && (
                        <p>🚚 <strong>Courier Partner:</strong> {repair.delivery.full_name} ({repair.delivery.phone_number})</p>
                      )}
                    </div>

                    {/* Live Courier Tracking Map */}
                    {repair.delivery_assignment && (
                      <TechnicianLiveTrackingMap repair={repair} />
                    )}

                    {/* Operational alerts */}
                    {repair.repair_status === 'Diagnosis' && !repair.diagnostic_notes && (
                      <div className="bg-warning/5 border border-warning/20 p-2.5 rounded text-[11px] text-warning font-bold mb-4 animate-pulse">
                        ⚠ Diagnostics & part quotes setup required to proceed with repair.
                      </div>
                    )}

                    {repair.repair_status === 'Diagnosis' && repair.diagnostic_notes && (
                      <div className="bg-slate-50 border p-2.5 rounded text-[11px] text-slate-600 font-semibold mb-4">
                        ℹ Revised quote sent. Awaiting Customer approval checklist.
                      </div>
                    )}
                  </div>

                  <div className="border-t pt-3 flex items-center justify-end gap-2 mt-4">
                    {/* Diagnosis trigger */}
                    {repair.repair_status === 'Diagnosis' && (
                      <Button size="sm" onClick={() => handleOpenDiagnosis(repair)}>
                        {repair.diagnostic_notes ? 'Edit Quote Details' : 'Configure Diagnostics Sheet'}
                      </Button>
                    )}

                    {/* Repairing status triggers */}
                    {repair.repair_status === 'Repairing' && (
                      <Button size="sm" onClick={() => handleProgressRepair(repair, 'Testing')}>
                        Repairs Done (Begin QC Test)
                      </Button>
                    )}

                    {/* Testing status trigger */}
                    {repair.repair_status === 'Testing' && (
                      <Button
                        size="sm"
                        disabled={repair.payment_status !== 'Paid'}
                        onClick={() => handleProgressRepair(repair, 'Returning')}
                      >
                        {repair.payment_status === 'Paid' ? 'QC Passed (Dispatch Return)' : 'Awaiting Payment Settlement'}
                      </Button>
                    )}

                    {/* Returning transit status triggers */}
                    {repair.repair_status === 'Returning' && (
                      <Button size="sm" onClick={() => handleProgressRepair(repair, 'Delivered')}>
                        Mark Returned
                      </Button>
                    )}

                    {/* Delivered status trigger */}
                    {repair.repair_status === 'Delivered' && (
                      <Button size="sm" onClick={() => handleProgressRepair(repair, 'Completed')}>
                        Close Order
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* Video Consultations calendar */}
        <div>
          <h2 className="text-lg font-bold text-slate-800 mb-4">Scheduled Consultations Call list ({consultations.length})</h2>
          {consultations.length === 0 ? (
            <div className="text-center py-6 bg-white border border-slate-200 rounded-lg">
              <p className="text-xs text-slate-400 font-bold">No consultation appointments booked.</p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              {consultations.map((booking) => {
                const countdown = videoEngine.getCountdownText(booking.scheduled_date + 'T' + booking.scheduled_time + ':00.000Z', 30);
                
                return (
                  <Card key={booking.id} className="p-4 border-slate-200 shadow-md">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-xs font-mono font-bold text-slate-400">Call ID: #{booking.id.slice(0, 8)}</span>
                      <Badge variant={booking.consultation_status === 'Completed' ? 'success' : 'primary'}>
                        {booking.consultation_status}
                      </Badge>
                    </div>
                    <h4 className="font-bold text-slate-800 text-sm">Diagnostic Call: {booking.repair?.brand} {booking.repair?.model}</h4>
                    <p className="text-[11px] text-slate-500 mb-3">
                      Client: {booking.customer?.full_name} | {booking.scheduled_date} at {booking.scheduled_time}
                    </p>

                    <div className="flex items-center justify-between border-t pt-2 mt-2">
                      <span className="text-[10px] font-bold text-primary">{countdown.text}</span>
                      {booking.consultation_status === 'Booked' && countdown.status === 'active' && (
                        <Button size="sm" variant="success">
                          Join Video Call
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* DIAGNOSIS MODAL: revision quote worksheet */}
      <Dialog
        isOpen={showDiagnosisModal}
        onClose={() => setShowDiagnosisModal(false)}
        title="Revised Quote Diagnostics worksheet"
      >
        {selectedRepair && (
          <form onSubmit={handleSubmitRevisedQuote} className="space-y-4">
            <p className="text-xs text-neutral leading-relaxed">
              Verify component failures and specify necessary part replacement costs and labor charges.
            </p>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Diagnostic findings & notes</label>
              <Textarea
                required
                rows={3}
                placeholder="Describe diagnostic tests and components requiring replacements..."
                value={diagnosticNotes}
                onChange={(e) => setDiagnosticNotes(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Part Replacements Cost ($)</label>
                <Input
                  type="number"
                  min="0"
                  value={partCost}
                  onChange={(e) => setPartCost(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Labor Charge ($)</label>
                <Input
                  type="number"
                  min="0"
                  value={laborCost}
                  onChange={(e) => setLaborCost(Number(e.target.value))}
                />
              </div>
            </div>

            <Button type="submit" loading={submittingQuote} className="w-full mt-4">
              Submit revised quotation
            </Button>
          </form>
        )}
      </Dialog>
    </DashboardLayout>
  );
};
export default TechnicianDashboard;
