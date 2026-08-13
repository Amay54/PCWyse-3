/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';
import { geoService } from './geoService';
import { logisticsRegistry } from '../providers/logisticsRegistry';
import { otpEngine } from './otpEngine';
import { auditEngine } from '@/utils/auditEngine';
import { notificationEngine } from './notificationEngine';

export interface Coordinate {
  lat: number;
  lng: number;
}

export interface TechnicianProfile {
  userId: string;
  name: string;
  expertise: string[];
  isApproved: boolean;
  activeJobsCount: number;
  location: Coordinate;
}

export const assignmentEngine = {
  /**
   * Evaluates if a technician satisfies basic expertise, workload, and approval constraints.
   */
  isEligible(
    tech: TechnicianProfile,
    brand: string,
    issueCategory: string,
    maxWorkload: number = 3
  ): boolean {
    if (!tech.isApproved) return false;
    if (tech.activeJobsCount >= maxWorkload) return false;

    const brandMatch = tech.expertise.some(
      (e) => e.toLowerCase() === brand.toLowerCase()
    );
    const issueMatch = tech.expertise.some(
      (e) => e.toLowerCase() === issueCategory.toLowerCase()
    );

    return brandMatch || issueMatch;
  },

  /**
   * Distance utility using GeoService.
   */
  calculateDistance(coord1: Coordinate, coord2: Coordinate): number {
    return geoService.calculateDistance(coord1, coord2);
  },

  /**
   * Estimates travel transit times based on distance km.
   */
  estimateTravelTime(distanceKm: number): string {
    const mins = geoService.estimateETAMinutes(distanceKm);
    if (mins < 60) return `${mins} Mins`;
    const hrs = Math.floor(mins / 60);
    const remainingMins = mins % 60;
    return `${hrs} Hr ${remainingMins} Mins`;
  },

  /**
   * Helper checks if technician is qualified for specific repair categories.
   */
  checkEligibility(techProfile: any, _category: string): { eligible: boolean; reason?: string } {
    void _category;
    if (techProfile.availability_status === 'Offline') {
      return { eligible: false, reason: 'Technician is offline.' };
    }
    return { eligible: true };
  },

  /**
   * Lock and atomically bind a technician to a repair request.
   */
  async lockAndAssignJob(
    repairId: string,
    technicianId: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error: selectError } = await (supabase
        .from('repair_requests') as any)
        .select('repair_status, technician_id')
        .eq('id', repairId)
        .maybeSingle();

      if (selectError) throw selectError;

      if (!data) {
        return {
          success: false,
          error: 'Repair request not found.',
        };
      }

      if (data.technician_id || data.repair_status !== 'Submitted') {
        return {
          success: false,
          error: 'Job has already been claimed or is not in matching queue status.',
        };
      }

      const { error: updateError } = await (supabase
        .from('repair_requests') as any)
        .update({
          technician_id: technicianId,
          repair_status: 'Accepted',
          assignment_status: 'Accepted',
          updated_at: new Date().toISOString(),
        })
        .eq('id', repairId)
        .is('technician_id', null);

      if (updateError) throw updateError;

      return { success: true };
    } catch (err: any) {
      console.error('Job locking failed:', err);
      return { success: false, error: err.message || 'Atomic lock request failed.' };
    }
  },

  /**
   * Claim and atomically bind a technician offer to a repair request.
   */
  async claimTechnicianOffer(offerId: string, _techProfileId?: string): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      console.log('[Assignment Engine] Claiming technician offer atomically:', offerId);

      // 1. Fetch offer to get technician_id
      const { data: offer } = await (supabase
        .from('technician_offers') as any)
        .select('*')
        .eq('id', offerId)
        .maybeSingle();

      const techId = offer?.technician_id || _techProfileId;

      // 2. Execute atomic RPC claim transaction
      const { data: rpcRes, error: rpcErr } = await (supabase as any)
        .rpc('claim_technician_offer', {
          p_offer_id: offerId,
          p_technician_id: techId
        });

      if (!rpcErr && rpcRes && rpcRes.success) {
        console.log('[Assignment Engine] Atomic RPC claim succeeded:', rpcRes);

        // Fetch updated repair
        const { data: repair } = await (supabase.from('repair_requests') as any)
          .select('*, customer:customer_id(*), pickup_address:pickup_address_id(*)')
          .eq('id', rpcRes.repair_id)
          .single();

        return { success: true, data: repair };
      }

      console.warn('[Assignment Engine] RPC claim fallback executing:', rpcErr?.message || rpcRes?.message);

      // Fallback: Perform manual atomic transaction
      if (offer?.status !== 'Pending') {
        return { success: false, error: 'Offer is no longer active or already claimed.' };
      }

      // Read current repair request to preserve service_flow
      const { data: currentRepair } = await (supabase.from('repair_requests') as any)
        .select('service_flow')
        .eq('id', offer.repair_request_id)
        .maybeSingle();

      const preservedFlow = (currentRepair?.service_flow && currentRepair.service_flow !== 'PendingSelection')
        ? currentRepair.service_flow
        : 'OnsiteRepair';

      const { data: repair, error: updateError } = await (supabase
        .from('repair_requests') as any)
        .update({
          technician_id: techId,
          repair_status: 'Accepted',
          assignment_status: 'Accepted',
          accepted_at: new Date().toISOString(),
          service_flow: preservedFlow,
          updated_at: new Date().toISOString(),
        })
        .eq('id', offer.repair_request_id)
        .is('technician_id', null)
        .select()
        .maybeSingle();

      if (updateError) throw updateError;
      if (!repair) {
        return { success: false, error: 'This repair request has already been assigned.' };
      }

      // Mark winning offer Accepted
      await (supabase.from('technician_offers') as any)
        .update({ status: 'Accepted', updated_at: new Date().toISOString() })
        .eq('id', offerId);

      return { success: true, data: repair };
    } catch (err: any) {
      console.error('[Assignment Engine] Claim offer failed:', err);
      return { success: false, error: err.message || 'Failed to claim offer.' };
    }
  },

  /**
   * Initialize intelligent technician auto-dispatch loop.
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async autoDispatchTechnicians(repairRequest: any, _addressId?: string): Promise<void> {
    const id = typeof repairRequest === 'string' ? repairRequest : repairRequest?.id;
    console.log('[TRACE] assignmentEngine.ts:201 autoDispatchTechnicians ENTERED');
    console.log('[TRACE] assignmentEngine.ts:202 repairRequest raw arg:', typeof repairRequest, repairRequest);
    console.log('[TRACE] assignmentEngine.ts:202 resolved id:', id);
    if (!id) {
      console.error('[TRACE] assignmentEngine.ts:202 EARLY RETURN — id is falsy:', id);
      return;
    }
    try {
      console.log('[TRACE] assignmentEngine.ts:207 Updating repair_requests.assignment_status → Searching');
      const { error: updErr } = await (supabase
        .from('repair_requests') as any)
        .update({
          search_radius: 10,
          assignment_status: 'Searching',
          updated_at: new Date().toISOString()
        })
        .eq('id', id);
      if (updErr) {
        console.error('[TRACE] assignmentEngine.ts:214 repair_requests UPDATE failed:', updErr);
      } else {
        console.log('[TRACE] assignmentEngine.ts:214 repair_requests UPDATE succeeded');
      }

      console.log('[TRACE] assignmentEngine.ts:217 Calling this.dispatchNextTechnicianOffer(', id, ')');
      await this.dispatchNextTechnicianOffer(id);
      console.log('[TRACE] assignmentEngine.ts:217 dispatchNextTechnicianOffer RETURNED');
    } catch (err) {
      console.error('[TRACE] assignmentEngine.ts:219 autoDispatchTechnicians CAUGHT ERROR:', err);
    }
  },

  /**
   * Priority-aware technician dispatch.
   *
   * Phase 1 (Onsite — sequential TOP-1):
   *   Searches technicians with service_mode IN ('OnsiteRepair','Both'),
   *   location_sharing_enabled=true, GPS fresh within 5 minutes,
   *   is_verified=true, account_status='Active'.
   *   Sends offer to ONLY the highest-ranked candidate.
   *
   * Phase 2 (Workshop fallback — broadcast top-30):
   *   If no onsite candidates exist, broadcasts to up to 30 workshop/lab
   *   technicians (service_mode IN ('WorkshopRepair','Both')).
   *   No location freshness requirement (fixed shop coordinates).
   */
  async dispatchNextTechnicianOffer(repairId: string): Promise<void> {
    console.log('[TRACE] assignmentEngine.ts:226 dispatchNextTechnicianOffer ENTERED');
    console.log('[TRACE] assignmentEngine.ts:226 repairId:', repairId);
    console.log('[TRACE] assignmentEngine.ts:226 timestamp:', new Date().toISOString());
    try {
      // 1. Fetch repair record — uses pickup_lat/pickup_lng stored at booking to avoid RLS join
      const { data: repair, error: repErr } = await (supabase
        .from('repair_requests') as any)
        .select('*')
        .eq('id', repairId)
        .maybeSingle();

      if (repErr || !repair) {
        console.error('[AssignmentEngine] Repair not found:', repErr);
        return;
      }

      // Resolve customer coordinates — prefer pre-stored values (no secondary RLS join)
      let custLat: number = repair.pickup_lat;
      let custLng: number = repair.pickup_lng;

      if ((!custLat || !custLng) && repair.pickup_address_id) {
        const { data: addr } = await (supabase
          .from('customer_addresses') as any)
          .select('latitude, longitude')
          .eq('id', repair.pickup_address_id)
          .maybeSingle();
        custLat = addr?.latitude;
        custLng = addr?.longitude;
      }

      if (!custLat || !custLng) {
        console.warn('[AssignmentEngine] No valid customer coordinates — cannot dispatch.');
        return;
      }

      const currentRadius = repair.search_radius ?? 10;
      const priorityLabel =
        (repair.priority_type || 'Normal').charAt(0).toUpperCase() +
        (repair.priority_type || 'Normal').slice(1);

      // 2. Collect already-attempted technician IDs to avoid re-sending
      const { data: existingOffers } = await (supabase
        .from('technician_offers') as any)
        .select('technician_id')
        .eq('repair_request_id', repairId);

      const attemptedIds: string[] = (existingOffers ?? []).map((o: any) => o.technician_id);
      console.log('[AssignmentEngine] Attempted IDs so far:', attemptedIds.length);

      const searchParams = {
        customerLocation: { lat: custLat, lng: custLng },
        repairCategory: repair.brand ?? '',
        maxDistanceKm: currentRadius,
        excludeIds: attemptedIds,
      };

      // ════════════════════════════════════════════════════════════════════
      // PHASE 1 — Onsite: sequential TOP-1
      //   • service_mode IN ('OnsiteRepair','Both')
      //   • location_sharing_enabled = true
      //   • location_updated_at within 5 minutes (enforced inside geoService)
      //   • is_verified = true  AND  account_status = 'Active'
      // ════════════════════════════════════════════════════════════════════
      console.log('[AssignmentEngine] Phase 1: searching onsite technicians at radius', currentRadius, 'KM...');
      const onsiteCandidates = await geoService.searchOnsiteTechnicians(searchParams);

      if (onsiteCandidates.length > 0) {
        const top = onsiteCandidates[0]; // TOP-1 only — sequential dispatch
        const expiresAt = new Date(Date.now() + 86_400_000).toISOString(); // 24 h

        const { error: offerErr } = await (supabase
          .from('technician_offers') as any)
          .insert({
            repair_request_id: repairId,
            technician_id: top.id,
            status: 'Pending',
            expires_at: expiresAt,
          });

        if (offerErr) {
          console.error('[AssignmentEngine] Onsite offer INSERT failed:', offerErr);
        } else {
          console.log(`[AssignmentEngine] ✅ Phase 1 — Onsite offer sent to tech ${top.id} | ${top.distance?.toFixed(2)} KM away`);

          await (supabase.from('notifications') as any).insert({
            user_id: top.profile_id,
            title: `[Onsite] ${priorityLabel} Repair Offer`,
            message: `[${priorityLabel} Priority] Onsite Job: ${repair.brand} ${repair.model}. Customer is ${top.distance?.toFixed(1)} KM away. [ID: ${repairId.slice(0, 8)}]`,
            notification_type: 'System',
            is_read: false,
          });
        }
        return; // Phase 1 dispatched — done for this cycle
      }

      console.log('[AssignmentEngine] Phase 1: no eligible onsite technicians. Trying Phase 2 (workshop fallback)...');

      // ════════════════════════════════════════════════════════════════════
      // PHASE 2 — Workshop fallback: broadcast top-30
      //   • service_mode IN ('WorkshopRepair','Both')
      //   • is_verified = true  AND  account_status = 'Active'
      //   • no location freshness constraint (fixed shop coordinates)
      // ════════════════════════════════════════════════════════════════════
      const workshopCandidates = await geoService.searchWorkshopTechnicians(searchParams);

      if (workshopCandidates.length > 0) {
        const expiresAt = new Date(Date.now() + 86_400_000).toISOString();

        const offerPayloads = workshopCandidates.map((tech: any) => ({
          repair_request_id: repairId,
          technician_id: tech.id,
          status: 'Pending',
          expires_at: expiresAt,
        }));

        const { data: inserted, error: offerErr } = await (supabase
          .from('technician_offers') as any)
          .insert(offerPayloads)
          .select('id, technician_id');

        if (offerErr) {
          console.error('[AssignmentEngine] Workshop offer batch INSERT failed:', offerErr);
        } else {
          console.log(`[AssignmentEngine] ✅ Phase 2 — Workshop offers sent to ${inserted?.length} technicians.`);

          const notifPayloads = workshopCandidates.map((tech: any) => ({
            user_id: tech.profile_id,
            title: `[Workshop] ${priorityLabel} Repair Offer`,
            message: `[${priorityLabel} Priority] Workshop Job: ${repair.brand} ${repair.model}. Distance: ${tech.distance?.toFixed(1)} KM. [ID: ${repairId.slice(0, 8)}]`,
            notification_type: 'System',
            is_read: false,
          }));

          await (supabase.from('notifications') as any).insert(notifPayloads);
        }
        return;
      }

      // ── No candidates in either phase — expand radius or escalate ────────
      console.log('[AssignmentEngine] No candidates found at radius', currentRadius, 'KM.');

      const radiusSteps = [10, 20, 30, 40, 50, 75, 100];
      const nextIdx = radiusSteps.indexOf(currentRadius) + 1;

      if (nextIdx < radiusSteps.length) {
        const nextRadius = radiusSteps[nextIdx];
        console.log('[AssignmentEngine] Expanding search radius to', nextRadius, 'KM...');

        await (supabase.from('repair_requests') as any)
          .update({ search_radius: nextRadius, updated_at: new Date().toISOString() })
          .eq('id', repairId);

        await (supabase.from('repair_status_history') as any).insert({
          repair_request_id: repairId,
          status: 'Submitted',
          remarks: `No technicians available within ${currentRadius} KM. Expanding search to ${nextRadius} KM.`,
          changed_by: repair.customer_id,
        });

        await this.dispatchNextTechnicianOffer(repairId);
      } else {
        console.warn('[AssignmentEngine] Max radius (100 KM) reached — escalating to manual assignment.');

        await (supabase.from('repair_requests') as any)
          .update({
            assignment_status: 'WaitingForManualAssignment',
            updated_at: new Date().toISOString(),
          })
          .eq('id', repairId);

        await (supabase.from('repair_status_history') as any).insert({
          repair_request_id: repairId,
          status: 'Submitted',
          remarks: 'No technicians available within 100 KM. Queued for manual admin assignment.',
          changed_by: repair.customer_id,
        });
      }
    } catch (err) {
      console.error('[AssignmentEngine] dispatchNextTechnicianOffer error:', err);
    }
  },

  /**
   * Provider-Independent Logistics Auto Dispatcher.
   */
  async autoDispatchDeliveryPartners(repairId: string): Promise<void> {
    try {
      console.log('[Logistics Engine] Starting intelligent delivery partner auto-dispatch loop for repair:', repairId);

      await (supabase
        .from('repair_requests') as any)
        .update({
          delivery_search_radius: 10,
          delivery_assignment_status: 'Searching',
          updated_at: new Date().toISOString()
        })
        .eq('id', repairId);

      await this.dispatchNextDeliveryOffer(repairId);
    } catch (err) {
      console.error('[Logistics Engine] Auto dispatch delivery partners failed:', err);
    }
  },

  /**
   * Searches and dispatches a realtime delivery offer to the next ranked courier.
   */
  async dispatchNextDeliveryOffer(repairId: string): Promise<void> {
    try {
      // 1. Fetch current repair details
      const { data: repair, error: repErr } = await (supabase
        .from('repair_requests') as any)
        .select(`
          *,
          pickup_address:pickup_address_id(*),
          technician:technician_id(*)
        `)
        .eq('id', repairId)
        .maybeSingle();

      if (repErr || !repair) {
        throw new Error(`Repair request not found for ID ${repairId}. Error: ${JSON.stringify(repErr)}`);
      }

      // Source location depends on the leg direction
      const isReturnLeg = repair.repair_status === 'Ready for Delivery';
      
      const sourceLat = isReturnLeg
        ? (repair.technician?.latitude || 28.6139)
        : (repair.pickup_address?.latitude || 28.6139);

      const sourceLng = isReturnLeg
        ? (repair.technician?.longitude || 77.2090)
        : (repair.pickup_address?.longitude || 77.2090);

      const currentRadius = repair.delivery_search_radius || 10;

      // 2. Fetch existing offers to exclude previously attempted partners
      const { data: existingOffers } = await (supabase
        .from('delivery_offers') as any)
        .select('delivery_partner_id')
        .eq('repair_request_id', repairId);

      const attemptedPartnerIds = (existingOffers || []).map((o: any) => o.delivery_partner_id);

      // 3. Search eligible delivery partners in current radius step
      const rankedPartners = await geoService.searchNearestEligibleDeliveryPartners({
        sourceLocation: { lat: sourceLat, lng: sourceLng },
        targetLocation: {
          lat: isReturnLeg ? (repair.pickup_address?.latitude || 28.6139) : (repair.technician?.latitude || 28.6139),
          lng: isReturnLeg ? (repair.pickup_address?.longitude || 77.2090) : (repair.technician?.longitude || 77.2090)
        },
        maxDistanceKm: currentRadius
      });

      // Filter out attempted partners
      const nextEligible = rankedPartners.filter((p: any) => !attemptedPartnerIds.includes(p.id));

      if (nextEligible.length > 0) {
        const targetPartner = nextEligible[0];

        // Create pending delivery offer record
        const { error: offErr } = await (supabase
          .from('delivery_offers') as any)
          .insert({
            repair_request_id: repairId,
            delivery_partner_id: targetPartner.id,
            status: 'Pending',
            expires_at: new Date(Date.now() + 300000).toISOString() // 5 min timeout
          });

        if (offErr) throw offErr;

        const assignmentNextStatus = isReturnLeg ? 'CollectFromTechnician' : 'Assigned';

        // Log status history transition
        await (supabase
          .from('repair_status_history') as any)
          .insert({
            repair_request_id: repairId,
            status: assignmentNextStatus,
            remarks: `Delivery offer dispatched to courier ${targetPartner.profile.full_name} within ${currentRadius} KM (Proximity: ${targetPartner.distance.toFixed(1)} KM). Waiting for acceptance.`,
            changed_by: targetPartner.id
          });

        // Send alert
        await (supabase.from('notifications') as any).insert({
          user_id: targetPartner.id,
          title: 'New Delivery Offer Available',
          message: `Delivery Offer: ${repair.brand} ${repair.model}. Distance: ${targetPartner.distance.toFixed(1)} KM. Response required in 60s. [Repair ID: ${repairId.slice(0, 8)}]`,
          notification_type: 'System',
          is_read: false
        });

        console.log(`[Logistics Engine] Sent delivery offer to courier ${targetPartner.id} for repair ${repairId}`);
        return;
      }

      // 4. Radius expansion loop
      const radiusSteps = [10, 20, 30, 40, 50, 75, 100];
      const nextStepIndex = radiusSteps.indexOf(currentRadius) + 1;

      if (nextStepIndex < radiusSteps.length) {
        const nextRadius = radiusSteps[nextStepIndex];
        console.log(`[Logistics Engine] No couriers found within ${currentRadius} KM. Expanding radius to ${nextRadius} KM.`);

        await (supabase
          .from('repair_requests') as any)
          .update({
            delivery_search_radius: nextRadius,
            updated_at: new Date().toISOString()
          })
          .eq('id', repairId);

        // Recurse assignment search
        await this.dispatchNextDeliveryOffer(repairId);
      } else {
        // Exceeded max search radius
        console.warn(`[Logistics Engine] No couriers accepted after reaching maximum search radius of 100 KM.`);

        await (supabase
          .from('repair_requests') as any)
          .update({
            delivery_assignment_status: 'WaitingForManualAssignment',
            updated_at: new Date().toISOString()
          })
          .eq('id', repairId);

        const nextStatus = isReturnLeg ? 'CollectFromTechnician' : 'Assigned';
        await (supabase
          .from('repair_status_history') as any)
          .insert({
            repair_request_id: repairId,
            status: nextStatus,
            remarks: `No delivery partners accepted logistics offer within the maximum search radius of 100 KM. Pending manual intervention.`,
            changed_by: repair.customer_id
          });
      }
    } catch (err) {
      console.error('[Logistics Engine] Dispatch delivery offer failed:', err);
    }
  },

  /**
   * Claim and atomically bind a delivery partner offer to a repair request assignment.
   */
  async claimDeliveryOffer(offerId: string): Promise<{ success: boolean; error?: string }> {
    try {
      // 1. Fetch offer details
      const { data: offer, error: offErr } = await (supabase
        .from('delivery_offers') as any)
        .select('*')
        .eq('id', offerId)
        .maybeSingle();

      if (offErr || !offer) throw new Error('Offer not found.');
      if (offer.status !== 'Pending') throw new Error('Offer is no longer active.');

      // 2. Fetch repair details
      const { data: repair, error: repErr } = await (supabase
        .from('repair_requests') as any)
        .select(`
          *,
          pickup_address:pickup_address_id(*),
          technician:technician_id(*),
          customer:customer_id(*)
        `)
        .eq('id', offer.repair_request_id)
        .maybeSingle();

      if (repErr || !repair) throw new Error('Repair request not found.');

      // 3. Query partner profile to get name
      const { data: partnerProfile } = await (supabase
        .from('profiles') as any)
        .select('full_name')
        .eq('id', offer.delivery_partner_id)
        .maybeSingle();

      const partnerName = partnerProfile?.full_name || 'Courier';

      // 4. Perform atomic update on repair_requests
      const isReturnLeg = ['Testing', 'Returning', 'Out For Delivery', 'Ready for Delivery', 'Completed', 'Delivered'].includes(repair.repair_status) ||
        (repair.delivery_assignment && ['Picked', 'Delivered to Technician'].includes(repair.delivery_assignment?.status));

      const statusRank: Record<string, number> = {
        'Submitted': 10, 'Accepted': 20, 'Pickup Assigned': 30, 'Laptop Picked': 40,
        'Diagnosis': 50, 'Repairing': 60, 'Testing': 70, 'Returning': 80,
        'Out For Delivery': 80, 'Delivered': 90, 'Completed': 100, 'Cancelled': 999
      };

      const currentRank = statusRank[repair.repair_status] || 0;
      const targetStatus = isReturnLeg ? 'Returning' : 'Pickup Assigned';
      const targetRank = statusRank[targetStatus] || 0;

      // Preserve existing higher status rank - NEVER revert status!
      const repairNextStatus = targetRank >= currentRank ? targetStatus : repair.repair_status;
      const assignmentNextStatus = isReturnLeg ? 'CollectFromTechnician' : 'Assigned';

      const { data: updatedRepair, error: updateErr } = await (supabase
        .from('repair_requests') as any)
        .update({
          delivery_partner_id: offer.delivery_partner_id,
          repair_status: repairNextStatus,
          delivery_assignment_status: 'Accepted',
          updated_at: new Date().toISOString(),
        })
        .eq('id', offer.repair_request_id)
        .is('delivery_partner_id', null)
        .select()
        .maybeSingle();

      if (updateErr) throw updateErr;
      if (!updatedRepair) {
        throw new Error('This repair request has already been assigned.');
      }

      // Update delivery partner current_status to 'Busy'
      await (supabase
        .from('delivery_partner_profiles') as any)
        .update({ current_status: 'Busy', updated_at: new Date().toISOString() })
        .eq('id', offer.delivery_partner_id);

      // 5. Generate secure OTPs and hashes ONLY IF NOT ALREADY GENERATED
      const { data: existingAssignment } = await (supabase
        .from('delivery_assignments') as any)
        .select('pickup_otp, delivery_otp')
        .eq('repair_request_id', repair.id)
        .maybeSingle();

      let hashedPickupOtp = existingAssignment?.pickup_otp;
      let hashedDeliveryOtp = existingAssignment?.delivery_otp;
      let pickupOtpCode = '******';
      let pickupExpiresAt = new Date(Date.now() + 600000).toISOString();
      let deliveryExpiresAt = new Date(Date.now() + 600000).toISOString();

      if (!hashedPickupOtp) {
        const pickupOtpObj = otpEngine.generateOtp();
        hashedPickupOtp = await otpEngine.hashOtp(pickupOtpObj.code);
        pickupOtpCode = pickupOtpObj.code;
        pickupExpiresAt = pickupOtpObj.expiresAt;
      }

      if (!hashedDeliveryOtp) {
        const deliveryOtpObj = otpEngine.generateOtp();
        hashedDeliveryOtp = await otpEngine.hashOtp(deliveryOtpObj.code);
        deliveryExpiresAt = deliveryOtpObj.expiresAt;
      }

      // Estimate distance and cost
      const sourceLat = isReturnLeg ? (repair.technician?.latitude || 28.6139) : (repair.pickup_address?.latitude || 28.6139);
      const sourceLng = isReturnLeg ? (repair.technician?.longitude || 77.2090) : (repair.pickup_address?.longitude || 77.2090);
      const destLat = isReturnLeg ? (repair.pickup_address?.latitude || 28.6139) : (repair.technician?.latitude || 28.6139);
      const destLng = isReturnLeg ? (repair.pickup_address?.longitude || 77.2090) : (repair.technician?.longitude || 77.2090);

      const distance = geoService.calculateDistance(
        { lat: sourceLat, lng: sourceLng },
        { lat: destLat, lng: destLng }
      );
      const eta = geoService.estimateETAMinutes(distance);
      
      const provider = logisticsRegistry.getProvider('internal');
      const { cost, providerFee, tax } = await provider.estimateCost({
        repairId: repair.id,
        pickupAddress: { latitude: sourceLat, longitude: sourceLng } as any,
        dropoffAddress: { latitude: destLat, longitude: destLng } as any,
        priority: repair.priority_type || 'Normal',
        brand: repair.brand,
        model: repair.model,
        customerId: repair.customer_id,
        customerName: repair.customer?.full_name || '',
        customerPhone: repair.customer?.phone_number || ''
      });

      // 6. Insert delivery assignment
      const { data: assignRes, error: assignErr } = await (supabase
        .from('delivery_assignments') as any)
        .insert({
          repair_request_id: repair.id,
          delivery_partner_id: offer.delivery_partner_id,
          provider: 'internal',
          pickup_otp: hashedPickupOtp,
          delivery_otp: hashedDeliveryOtp,
          status: assignmentNextStatus,
          otp_attempts: 0,
          otp_locked: false,
          pickup_eta: new Date(Date.now() + eta * 60000).toISOString(),
          shipping_cost: cost,
          provider_fee: providerFee,
          platform_margin: cost - providerFee - tax,
          customer_charge: cost,
          otp_logs: [
            {
              event: 'generated',
              timestamp: new Date().toISOString(),
              pickup_expires_at: pickupExpiresAt,
              delivery_expires_at: deliveryExpiresAt
            }
          ]
        })
        .select();

      if (assignErr) {
        console.error('[Assignment Engine] ❌ delivery_assignments INSERT failed:', assignErr);
        throw new Error(`Failed to store delivery assignment & OTP: ${assignErr.message}`);
      }

      if (!assignRes || assignRes.length === 0) {
        console.error('[Assignment Engine] ❌ delivery_assignments INSERT returned 0 rows!');
        throw new Error('Failed to insert delivery assignment. RLS policy blocked the insertion.');
      }

      // Also sync hashed OTPs onto repair_requests table for dual-table compatibility
      await (supabase
        .from('repair_requests') as any)
        .update({
          pickup_otp: hashedPickupOtp,
          delivery_otp: hashedDeliveryOtp,
          updated_at: new Date().toISOString()
        })
        .eq('id', repair.id);

      // 7. Mark offer as accepted
      await (supabase
        .from('delivery_offers') as any)
        .update({
          status: 'Accepted',
          updated_at: new Date().toISOString()
        })
        .eq('id', offerId);

      // 8. Mark other delivery offers as expired
      await (supabase
        .from('delivery_offers') as any)
        .update({
          status: 'Expired',
          updated_at: new Date().toISOString()
        })
        .eq('repair_request_id', offer.repair_request_id)
        .eq('status', 'Pending')
        .neq('id', offerId);

      // 9. Create history log
      await (supabase
        .from('repair_status_history') as any)
        .insert({
          repair_request_id: repair.id,
          status: assignmentNextStatus,
          remarks: isReturnLeg
            ? `Logistics returning leg accepted by courier ${partnerName}.`
            : `Logistics pickup leg accepted by courier ${partnerName}.`,
          changed_by: offer.delivery_partner_id
        });

      // 10. Notifications
      const notifications = [
        (supabase.from('notifications') as any).insert({
          user_id: offer.delivery_partner_id,
          title: 'Delivery Confirmed',
          message: `You have successfully accepted delivery for ${repair.brand} ${repair.model}.`,
          notification_type: 'System',
          is_read: false
        }),
        (supabase.from('notifications') as any).insert({
          user_id: repair.customer_id,
          repair_id: repair.id,
          title: 'Delivery Partner Assigned',
          message: `Your courier is ${partnerName}. Pickup Verification OTP code is: ${pickupOtpCode} (Expires in 10 minutes).`,
          notification_type: 'System',
          priority: 'High',
          is_read: false,
          metadata: {
            pickup_otp: pickupOtpCode,
            pickup_expires_at: pickupExpiresAt,
            courier_name: partnerName
          }
        })
      ];

      if (repair.technician_id) {
        const { data: techProf } = await (supabase
          .from('technician_profiles') as any)
          .select('profile_id')
          .eq('id', repair.technician_id)
          .maybeSingle();

        if (techProf) {
          notifications.push(
            (supabase.from('notifications') as any).insert({
              user_id: techProf.profile_id,
              title: 'Delivery Courier Dispatched',
              message: `Delivery partner ${partnerName} is incoming to handle device logistics.`,
              notification_type: 'System',
              is_read: false
            })
          );
        }
      }

      await Promise.all(notifications);

      return { success: true };
    } catch (err: any) {
      console.error('[Assignment Engine] Claim delivery offer failed:', err);
      return { success: false, error: err.message || 'Claim request failed.' };
    }
  },

  /**
   * Periodically scans and escalates expired dispatch offers (called by frontend clients).
   */
  async checkAndEscalateOffers(): Promise<void> {
    try {
      const nowStr = new Date().toISOString();

      // 1. Scan expired technician offers
      const { data: expiredTechOffers } = await (supabase
        .from('technician_offers') as any)
        .select('*')
        .eq('status', 'Pending')
        .lte('expires_at', nowStr);

      if (expiredTechOffers && expiredTechOffers.length > 0) {
        for (const offer of expiredTechOffers) {
          console.log(`[Assignment Engine] Offer ${offer.id} expired. Escalating...`);
          
          await (supabase
            .from('technician_offers') as any)
            .update({ status: 'Expired', updated_at: nowStr })
            .eq('id', offer.id);

          await this.dispatchNextTechnicianOffer(offer.repair_request_id);
        }
      }

      // 2. Scan expired delivery offers
      const { data: expiredDeliveryOffers } = await (supabase
        .from('delivery_offers') as any)
        .select('*')
        .eq('status', 'Pending')
        .lte('expires_at', nowStr);

      if (expiredDeliveryOffers && expiredDeliveryOffers.length > 0) {
        for (const offer of expiredDeliveryOffers) {
          console.log(`[Logistics Engine] Delivery offer ${offer.id} expired. Escalating...`);

          await (supabase
            .from('delivery_offers') as any)
            .update({ status: 'Expired', updated_at: nowStr })
            .eq('id', offer.id);

          await this.dispatchNextDeliveryOffer(offer.repair_request_id);
        }
      }
    } catch (err) {
      console.error('[Assignment Engine] Check and escalate offers failed:', err);
    }
  },

  /**
   * Cancel/expire notifications containing repair ID for all technicians other than the assigned one.
   */
  async expireOtherTechnicianNotifications(repairId: string, assignedProfileId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('notifications')
        .delete()
        .eq('notification_type', 'System')
        .like('message', `%${repairId}%`)
        .neq('user_id', assignedProfileId);
      
      if (error) console.error('[Assignment Engine] Failed to expire other notifications:', error);
    } catch (err) {
      console.error(err);
    }
  },

  /**
   * Cancel/expire notifications containing repair ID for all couriers other than the assigned one.
   */
  async expireOtherDeliveryNotifications(repairId: string, assignedPartnerId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('notifications')
        .delete()
        .eq('notification_type', 'System')
        .like('message', `%${repairId}%`)
        .neq('user_id', assignedPartnerId);
      
      if (error) console.error('[Assignment Engine] Failed to expire other delivery notifications:', error);
    } catch (err) {
      console.error(err);
    }
  },

  async handleTechnicianCancellation(
    repairId: string,
    reason: string,
    currentStatus: string,
    userId: string
  ): Promise<{ success: boolean; state: string; error?: string }> {
    try {
      if (['Testing', 'Returning', 'Delivered', 'Completed'].includes(currentStatus)) {
        throw new Error('Cancellation is disabled after the repair is completed.');
      }

      const { data: repair, error: repErr } = await (supabase
        .from('repair_requests') as any)
        .select('*')
        .eq('id', repairId)
        .maybeSingle();

      if (repErr || !repair) throw new Error('Repair request not found.');

      const needsApproval = currentStatus === 'Repairing';

      if (needsApproval) {
        const { error: updateErr } = await (supabase
          .from('repair_requests') as any)
          .update({
            cancellation_status: 'PendingAdminApproval',
            cancellation_reason: reason,
            cancellation_role: 'Technician',
            cancellation_requested_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          })
          .eq('id', repairId);

        if (updateErr) throw updateErr;

        await (supabase
          .from('repair_status_history') as any)
          .insert({
            repair_request_id: repairId,
            status: currentStatus,
            remarks: `Technician requested cancellation during repair. Reason: "${reason}". Pending Admin Approval.`,
            changed_by: userId
          });

        await auditEngine.logRepairStatus(repairId, currentStatus, 'PendingAdminApproval', {
          userId,
          role: 'technician',
          metadata: { reason, request_type: 'cancellation_approval' }
        });

        await notificationEngine.triggerExtended({
          userId: '00000000-0000-0000-0000-000000000000',
          role: 'admin',
          templateName: 'cancellationReviewRequest',
          entityId: repairId,
          extraArg: 'Technician'
        });

        return { success: true, state: 'PendingAdminApproval' };
      }

      const isBeforeRepair = ['Accepted', 'Pickup Assigned', 'Laptop Picked'].includes(currentStatus);

      if (isBeforeRepair) {
        // 1. Release technician and reset status to Submitted
        const { error: cancelErr } = await (supabase
          .from('repair_requests') as any)
          .update({
            repair_status: 'Submitted',
            cancellation_status: null,
            cancellation_reason: reason,
            cancellation_role: 'Technician',
            cancellation_requested_at: new Date().toISOString(),
            cancellation_processed_at: new Date().toISOString(),
            technician_id: null,
            search_radius: 10, // reset radius
            updated_at: new Date().toISOString()
          })
          .eq('id', repairId);

        if (cancelErr) throw cancelErr;

        // 2. Set technician availability back to Available
        if (repair.technician_id) {
          await (supabase
            .from('technician_profiles') as any)
            .update({ availability_status: 'Available', updated_at: new Date().toISOString() })
            .eq('id', repair.technician_id);
        }

        // 3. Expire current offers
        await (supabase
          .from('technician_offers') as any)
          .update({ status: 'Expired', updated_at: new Date().toISOString() })
          .eq('repair_request_id', repairId)
          .eq('status', 'Pending');

        // 4. Log history and audit trail
        await (supabase
          .from('repair_status_history') as any)
          .insert({
            repair_request_id: repairId,
            status: 'Submitted',
            remarks: `Job released by technician. Reason: "${reason}". Re-entering dispatch matching pool.`,
            changed_by: userId
          });

        await auditEngine.logRepairStatus(repairId, currentStatus, 'Submitted', {
          userId,
          role: 'technician',
          metadata: { reason, action: 'technician_released' }
        });

        // 5. Notify customer
        await notificationEngine.triggerExtended({
          userId: repair.customer_id,
          role: 'customer',
          templateName: 'cancelled',
          entityId: repairId
        });

        // 6. Search next technician
        console.log('[Reassignment Logic] Searching next technician for repair:', repairId);
        await this.dispatchNextTechnicianOffer(repairId);

        return { success: true, state: 'Submitted' };
      } else {
        // Diagnosis stage: Cancel the repair completely
        const { error: cancelErr } = await (supabase
          .from('repair_requests') as any)
          .update({
            repair_status: 'Cancelled',
            cancellation_status: 'Approved',
            cancellation_reason: reason,
            cancellation_role: 'Technician',
            cancellation_requested_at: new Date().toISOString(),
            cancellation_processed_at: new Date().toISOString(),
            technician_id: null,
            updated_at: new Date().toISOString()
          })
          .eq('id', repairId);

        if (cancelErr) throw cancelErr;

        // Reset technician availability status to 'Available'
        if (repair.technician_id) {
          await (supabase
            .from('technician_profiles') as any)
            .update({ availability_status: 'Available', updated_at: new Date().toISOString() })
            .eq('id', repair.technician_id);
        }

        // Expire offers
        await (supabase
          .from('technician_offers') as any)
          .update({ status: 'Expired', updated_at: new Date().toISOString() })
          .eq('repair_request_id', repairId)
          .eq('status', 'Pending');

        await (supabase
          .from('delivery_offers') as any)
          .update({ status: 'Expired', updated_at: new Date().toISOString() })
          .eq('repair_request_id', repairId)
          .eq('status', 'Pending');

        // Log history and audit trail
        await (supabase
          .from('repair_status_history') as any)
          .insert({
            repair_request_id: repairId,
            status: 'Cancelled',
            remarks: `Job cancelled by technician in Diagnosis. Reason: "${reason}".`,
            changed_by: userId
          });

        await auditEngine.logRepairStatus(repairId, currentStatus, 'Cancelled', {
          userId,
          role: 'technician',
          metadata: { reason, action: 'technician_cancelled_in_diagnosis' }
        });

        // Notify customer
        await notificationEngine.triggerExtended({
          userId: repair.customer_id,
          role: 'customer',
          templateName: 'cancelled',
          entityId: repairId
        });

        return { success: true, state: 'Cancelled' };
      }
    } catch (err: any) {
      console.error('[Assignment Engine] Technician cancellation failed:', err);
      return { success: false, state: currentStatus, error: err.message || 'Cancellation request failed.' };
    }
  },

  async handleDeliveryCancellation(
    repairId: string,
    reason: string,
    currentStatus: string,
    userId: string
  ): Promise<{ success: boolean; state: string; error?: string }> {
    try {
      const { data: repair, error: repErr } = await (supabase
        .from('repair_requests') as any)
        .select('*')
        .eq('id', repairId)
        .maybeSingle();

      if (repErr || !repair) throw new Error('Repair request not found.');

      const { data: assignment, error: assErr } = await (supabase
        .from('delivery_assignments') as any)
        .select('*')
        .eq('repair_request_id', repairId)
        .neq('status', 'Cancelled')
        .neq('status', 'Completed')
        .maybeSingle();

      if (assErr || !assignment) throw new Error('Active delivery assignment not found.');

      // STRICT WORKFLOW RULE: Courier may cancel ONLY before reaching customer ('Assigned', 'Accepted', 'TravellingToCustomer').
      const nonCancellableStates = [
        'ReachedCustomer', 'PickupOTPVerified', 'DeviceCollected', 'TravellingToTechnician',
        'DeliveredToTechnician', 'WaitingForRepair', 'CollectFromTechnician',
        'TravellingToCustomerForDelivery', 'ReachedCustomerForDelivery', 'DeliveryOTPVerified',
        'Completed', 'Delivered', 'Cancelled'
      ];

      if (nonCancellableStates.includes(assignment.status) || nonCancellableStates.includes(currentStatus)) {
        throw new Error('Cancellation is no longer available after reaching the customer.');
      }

      // Clean cancellation before reaching customer ('Assigned', 'Accepted', 'TravellingToCustomer')
      const { error: cancelErr } = await (supabase
        .from('repair_requests') as any)
        .update({
          delivery_partner_id: null,
          delivery_assignment_status: 'None',
          updated_at: new Date().toISOString()
        })
        .eq('id', repairId);

      if (cancelErr) throw cancelErr;

      // Reset delivery partner status to Available
      await (supabase
        .from('delivery_partner_profiles') as any)
        .update({ current_status: 'Available', updated_at: new Date().toISOString() })
        .eq('id', assignment.delivery_partner_id);

      await (supabase
        .from('delivery_assignments') as any)
        .update({
          status: 'Cancelled',
          updated_at: new Date().toISOString()
        })
        .eq('id', assignment.id);

      await (supabase
        .from('delivery_offers') as any)
        .update({ status: 'Expired', updated_at: new Date().toISOString() })
        .eq('repair_request_id', repairId)
        .eq('status', 'Pending');

      await auditEngine.logRepairStatus(repairId, currentStatus, 'Cancelled', {
        userId,
        role: 'delivery_partner',
        metadata: { reason, cancelled_by: userId }
      });

      await (supabase
        .from('repair_status_history') as any)
        .insert({
          repair_request_id: repairId,
          status: 'Cancelled',
          remarks: `Delivery assignment cancelled by courier. Reason: "${reason}".`,
          changed_by: userId
        });

      console.log('[Reassignment Logic] Searching next courier for repair:', repairId);
      await this.dispatchNextDeliveryOffer(repairId);

      return { success: true, state: 'Cancelled' };
    } catch (err: any) {
      console.error('[Assignment Engine] Courier cancellation failed:', err);
      return { success: false, state: currentStatus, error: err.message || 'Courier cancellation request failed.' };
    }
  },

  /**
   * Updates the status of a delivery_assignment row.
   * Also syncs a corresponding repair_requests.repair_status when relevant.
   */
  async updateDeliveryStatus(
    assignmentId: string,
    status: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { data: assignment, error: fetchErr } = await (supabase
        .from('delivery_assignments') as any)
        .select('repair_request_id, delivery_partner_id')
        .eq('id', assignmentId)
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      if (!assignment) throw new Error('Delivery assignment not found.');

      // Update the assignment status
      const { error: updateErr } = await (supabase
        .from('delivery_assignments') as any)
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', assignmentId);

      if (updateErr) throw updateErr;

      // Map assignment status → repair_status
      const repairStatusMap: Record<string, string> = {
        Assigned: 'Pickup Assigned',
        PickupOTPVerified: 'Pickup Verified',
        DeviceCollected: 'Device Collected',
        TravellingToTechnician: 'In Transit',
        DeliveredToTechnician: 'Delivered to Technician',
        CollectFromTechnician: 'Ready for Collection',
        TravellingToCustomerForDelivery: 'Out for Delivery',
        ReachedCustomerForDelivery: 'Reached Customer',
        DeliveryOTPVerified: 'Delivery Verified',
        Delivered: 'Delivered',
        Cancelled: 'Delivery Cancelled',
      };

      const nextRepairStatus = repairStatusMap[status];
      if (nextRepairStatus) {
        await (supabase.from('repair_requests') as any)
          .update({ repair_status: nextRepairStatus, updated_at: new Date().toISOString() })
          .eq('id', assignment.repair_request_id);

        await (supabase.from('repair_status_history') as any).insert({
          repair_request_id: assignment.repair_request_id,
          status: nextRepairStatus,
          remarks: `Delivery assignment status updated to ${status} by courier.`,
          changed_by: assignment.delivery_partner_id,
        });
      }

      return { success: true };
    } catch (err: any) {
      console.error('[Assignment Engine] updateDeliveryStatus failed:', err);
      return { success: false, error: err.message || 'Failed to update delivery status.' };
    }
  },
};

export default assignmentEngine;
