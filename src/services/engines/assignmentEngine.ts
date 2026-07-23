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
  async claimTechnicianOffer(offerId: string): Promise<{ success: boolean; error?: string }> {
    try {
      // 1. Fetch offer details
      const { data: offer, error: offErr } = await (supabase
        .from('technician_offers') as any)
        .select('*')
        .eq('id', offerId)
        .maybeSingle();

      if (offErr || !offer) throw new Error('Offer not found.');
      if (offer.status !== 'Pending') throw new Error('Offer is no longer active.');

      // 2. Query technician details to log profile
      const { data: tech } = await (supabase
        .from('technician_profiles') as any)
        .select('*, profile:profile_id(full_name)')
        .eq('id', offer.technician_id)
        .maybeSingle();

      const techName = tech?.profile?.full_name || 'Technician';

      // 3. Perform atomic assignment update on repair_requests
      const { data: repair, error: updateError } = await (supabase
        .from('repair_requests') as any)
        .update({
          technician_id: offer.technician_id,
          repair_status: 'Accepted',
          assignment_status: 'Accepted',
          accepted_at: new Date().toISOString(),
          service_flow: 'PendingSelection',
          updated_at: new Date().toISOString(),
        })
        .eq('id', offer.repair_request_id)
        .is('technician_id', null)
        .select()
        .maybeSingle();

      if (updateError) throw updateError;
      if (!repair) {
        throw new Error('This repair request has already been assigned.');
      }

      // Update technician availability status to 'Busy'
      await (supabase
        .from('technician_profiles') as any)
        .update({ availability_status: 'Busy', updated_at: new Date().toISOString() })
        .eq('id', offer.technician_id);

      // 4. Mark offer as accepted
      await (supabase
        .from('technician_offers') as any)
        .update({
          status: 'Accepted',
          updated_at: new Date().toISOString()
        })
        .eq('id', offerId);

      // 5. Mark all other pending offers for this repair request as expired
      await (supabase
        .from('technician_offers') as any)
        .update({
          status: 'Expired',
          updated_at: new Date().toISOString()
        })
        .eq('repair_request_id', offer.repair_request_id)
        .eq('status', 'Pending')
        .neq('id', offerId);

      // 6. Create timeline history logs
      await (supabase
        .from('repair_status_history') as any)
        .insert({
          repair_request_id: offer.repair_request_id,
          status: 'Accepted',
          changed_by: offer.technician_id,
          remarks: `Job accepted by technician ${techName}. Status updated to Accepted.`
        });

      // 7. Send alerts to customer and technician
      await Promise.all([
        (supabase.from('notifications') as any).insert({
          user_id: tech.profile_id,
          title: 'Repair Job Confirmed',
          message: `You have successfully accepted the repair request for ${repair.brand} ${repair.model}.`,
          notification_type: 'Repair',
          is_read: false
        }),
        (supabase.from('notifications') as any).insert({
          user_id: repair.customer_id,
          title: 'Technician Assigned',
          message: `Technician ${tech.shop_name || 'Freelancer'} has been assigned to service your device.`,
          notification_type: 'Repair',
          is_read: false
        })
      ]);

      return { success: true };
    } catch (err: any) {
      console.error('[Assignment Engine] Claim offer failed:', err);
      return { success: false, error: err.message || 'Claim request failed.' };
    }
  },

  /**
   * Initialize intelligent technician auto-dispatch loop.
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async autoDispatchTechnicians(repairRequest: any, _addressId: string): Promise<void> {
    try {
      console.log('[Assignment Engine] Starting smart location technician dispatch for request:', repairRequest?.id);

      // Update repair request status
      await (supabase
        .from('repair_requests') as any)
        .update({
          search_radius: 10,
          assignment_status: 'Searching',
          updated_at: new Date().toISOString()
        })
        .eq('id', repairRequest.id);

      // Trigger first round of matching
      await this.dispatchNextTechnicianOffer(repairRequest.id);
    } catch (err) {
      console.error('[Assignment Engine] Auto dispatch technicians failed:', err);
    }
  },

  /**
   * Searches and dispatches a realtime job request offer to the next ranked technician.
   */
  async dispatchNextTechnicianOffer(repairId: string): Promise<void> {
    try {
      console.log('[DIAGNOSTIC] dispatchNextTechnicianOffer START');
      console.log('[DIAGNOSTIC] repair_id:', repairId);
      console.log('[DIAGNOSTIC] timestamp:', new Date().toISOString());

      // 1. Fetch current repair details
      const { data: repair, error: repErr } = await (supabase
        .from('repair_requests') as any)
        .select(`
          *,
          pickup_address:pickup_address_id(*)
        `)
        .eq('id', repairId)
        .maybeSingle();

      if (repErr || !repair) {
        console.error('[DIAGNOSTIC] ABORT: Repair request not found. Error:', repErr);
        throw new Error('Repair request not found.');
      }

      console.log('[DIAGNOSTIC] repair brand:', repair.brand);
      console.log('[DIAGNOSTIC] search_radius:', repair.search_radius);
      console.log('[DIAGNOSTIC] assignment_status:', repair.assignment_status);
      console.log('[DIAGNOSTIC] repair_status:', repair.repair_status);

      const custLat = repair.pickup_address?.latitude || 28.6139;
      const custLng = repair.pickup_address?.longitude || 77.2090;
      const currentRadius = repair.search_radius || 10;

      console.log('[DIAGNOSTIC] customer coordinates: lat =', custLat, ', lng =', custLng);

      // 2. Fetch existing offers to exclude previously attempted technicians
      const { data: existingOffers, error: existErr } = await (supabase
        .from('technician_offers') as any)
        .select('technician_id')
        .eq('repair_request_id', repairId);

      if (existErr) {
        console.error('[DIAGNOSTIC] Error fetching existing offers:', existErr);
      }

      const attemptedTechIds = (existingOffers || []).map((o: any) => o.technician_id);
      console.log('[DIAGNOSTIC] attemptedTechIds:', attemptedTechIds);

      // 3. Search eligible technicians in the current radius step
      console.log('[DIAGNOSTIC] Invoking geoService.searchNearestEligibleTechnicians...');
      const rankedTechs = await geoService.searchNearestEligibleTechnicians({
        customerLocation: { lat: custLat, lng: custLng },
        repairCategory: repair.brand,
        maxDistanceKm: currentRadius
      });

      console.log('[DIAGNOSTIC] Ranked technicians returned count:', rankedTechs?.length || 0);

      // Filter out attempted technicians
      const nextEligible = (rankedTechs || []).filter((t: any) => !attemptedTechIds.includes(t.id));
      console.log('[DIAGNOSTIC] Next eligible technicians count (excluding attempted):', nextEligible.length);

      if (nextEligible.length > 0) {
        const targetTech = nextEligible[0];
        const expiresAtStr = new Date(Date.now() + 30000).toISOString();

        console.log('[DIAGNOSTIC] About to insert technician offer:', {
          repair_id: repairId,
          technician_id: targetTech.id,
          expires_at: expiresAtStr
        });

        // Create pending offer record
        try {
          console.log('[DIAGNOSTIC] Executing INSERT into technician_offers...');
          const { data: insData, error: offErr } = await (supabase
            .from('technician_offers') as any)
            .insert({
              repair_request_id: repairId,
              technician_id: targetTech.id,
              status: 'Pending',
              expires_at: expiresAtStr
            })
            .select();

          if (offErr) {
            console.error('[DIAGNOSTIC] INSERT FAILED via Postgres error object:');
            console.error('  - error.code:', (offErr as any).code);
            console.error('  - error.message:', (offErr as any).message);
            console.error('  - error.details:', (offErr as any).details);
            console.error('  - error.hint:', (offErr as any).hint);
            throw offErr;
          }

          console.log('[DIAGNOSTIC] INSERT SUCCEEDED. Inserted data:', insData);

          // Immediately execute select verification check
          console.log('[DIAGNOSTIC] Verifying insert with immediate SELECT check...');
          const { data: verifyOffers, error: verifyErr } = await (supabase
            .from('technician_offers') as any)
            .select('*')
            .eq('repair_request_id', repairId)
            .eq('technician_id', targetTech.id)
            .eq('status', 'Pending');

          if (verifyErr) {
            console.error('[DIAGNOSTIC] Verification SELECT failed:', verifyErr);
          } else {
            console.log('[DIAGNOSTIC] Verification SELECT returned rows count:', verifyOffers?.length || 0);
            console.log('[DIAGNOSTIC] Verification SELECT rows:', verifyOffers);
          }
        } catch (insCatchErr: any) {
          console.error('[DIAGNOSTIC] Try-catch caught exception during insert:', {
            message: insCatchErr.message,
            stack: insCatchErr.stack,
            code: insCatchErr.code,
            details: insCatchErr.details,
            hint: insCatchErr.hint
          });
          throw insCatchErr;
        }

        // Log status history transition
        await (supabase
          .from('repair_status_history') as any)
          .insert({
            repair_request_id: repairId,
            status: 'Submitted',
            remarks: `Repair offer dispatched to technician ${targetTech.shop_name || 'Freelancer'} within ${currentRadius} KM (Proximity: ${targetTech.distance.toFixed(1)} KM). Waiting for acceptance.`,
            changed_by: targetTech.profile_id
          });

        // Send alert
        await (supabase.from('notifications') as any).insert({
          user_id: targetTech.profile_id,
          title: 'New Repair Offer Available',
          message: `Job Offer: ${repair.brand} ${repair.model}. Estimated earnings: $40. Distance: ${targetTech.distance.toFixed(1)} KM. Response required in 30s. [Repair ID: ${repairId.slice(0, 8)}]`,
          notification_type: 'System',
          is_read: false
        });

        console.log(`[Assignment Engine] Sent offer to technician ${targetTech.profile_id} for repair ${repairId}`);
        return;
      }

      console.log('[DIAGNOSTIC] No eligible candidates found in radius:', currentRadius, 'KM. Moving to escalation path.');

      // 4. Radius expansion loop
      const radiusSteps = [10, 20, 30, 40, 50, 75, 100];
      const nextStepIndex = radiusSteps.indexOf(currentRadius) + 1;

      if (nextStepIndex < radiusSteps.length) {
        const nextRadius = radiusSteps[nextStepIndex];
        console.log(`[Assignment Engine] No technicians found within ${currentRadius} KM. Expanding radius to ${nextRadius} KM.`);

        await (supabase
          .from('repair_requests') as any)
          .update({
            search_radius: nextRadius,
            updated_at: new Date().toISOString()
          })
          .eq('id', repairId);

        await (supabase
          .from('repair_status_history') as any)
          .insert({
            repair_request_id: repairId,
            status: 'Submitted',
            remarks: `No technicians available within ${currentRadius} KM. Expanding search radius to ${nextRadius} KM.`,
            changed_by: repair.customer_id
          });

        // Recurse assignment search
        await this.dispatchNextTechnicianOffer(repairId);
      } else {
        // Exceeded max search radius
        console.warn(`[Assignment Engine] No technicians accepted after reaching maximum search radius of 100 KM.`);

        await (supabase
          .from('repair_requests') as any)
          .update({
            assignment_status: 'WaitingForManualAssignment',
            updated_at: new Date().toISOString()
          })
          .eq('id', repairId);

        await (supabase
          .from('repair_status_history') as any)
          .insert({
            repair_request_id: repairId,
            status: 'Submitted',
            remarks: `No technicians accepted repair request within the maximum search radius of 100 KM. Assigned to queue for manual intervention.`,
            changed_by: repair.customer_id
          });
      }
    } catch (err) {
      console.error('[Assignment Engine] Dispatch technician offer failed:', err);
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

      if (repErr || !repair) throw new Error('Repair request not found.');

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
            expires_at: new Date(Date.now() + 30000).toISOString() // 30s timeout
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
          message: `Delivery Offer: ${repair.brand} ${repair.model}. Distance: ${targetPartner.distance.toFixed(1)} KM. Response required in 30s. [Repair ID: ${repairId.slice(0, 8)}]`,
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
      const isReturnLeg = repair.repair_status === 'Ready for Delivery';
      const repairNextStatus = isReturnLeg ? 'Returning' : 'Pickup Assigned';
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

      // 5. Generate secure OTPs and hashes
      const pickupOtpObj = otpEngine.generateOtp();
      const deliveryOtpObj = otpEngine.generateOtp();
      const hashedPickupOtp = await otpEngine.hashOtp(pickupOtpObj.code);
      const hashedDeliveryOtp = await otpEngine.hashOtp(deliveryOtpObj.code);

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
      await (supabase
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
              pickup_expires_at: pickupOtpObj.expiresAt,
              delivery_expires_at: deliveryOtpObj.expiresAt
            }
          ]
        });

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
          title: 'Delivery Partner Assigned',
          message: `Your courier is ${partnerName}. Pickup Verification OTP code is: ${pickupOtpObj.code} (Expires in 10 minutes).`,
          notification_type: 'System',
          is_read: false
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

      const isPostPickup = ['PickupOTPVerified', 'DeviceCollected', 'TravellingToTechnician', 'DeliveredToTechnician', 'CollectFromTechnician', 'TravellingToCustomerForDelivery', 'ReachedCustomerForDelivery', 'DeliveryOTPVerified', 'Delivered'].includes(assignment.status);

      if (isPostPickup) {
        const { error: updateErr } = await (supabase
          .from('repair_requests') as any)
          .update({
            delivery_assignment_status: 'PendingAdminApproval',
            cancellation_reason: reason,
            cancellation_role: 'Courier',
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
            remarks: `Courier requested cancellation after pickup. Reason: "${reason}". Pending Admin Approval.`,
            changed_by: userId
          });

        await auditEngine.logRepairStatus(repairId, currentStatus, 'PendingAdminApproval', {
          userId,
          role: 'delivery_partner',
          metadata: { reason, request_type: 'courier_cancellation_approval' }
        });

        await notificationEngine.triggerExtended({
          userId: '00000000-0000-0000-0000-000000000000',
          role: 'admin',
          templateName: 'cancellationReviewRequest',
          entityId: repairId,
          extraArg: 'Courier'
        });

        return { success: true, state: 'PendingAdminApproval' };
      }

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
};

export default assignmentEngine;
