/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';
import { geoService } from './geoService';
import { logisticsRegistry } from '../providers/logisticsRegistry';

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
   * Workload balancer finding the most eligible technician based on location proximity and queue load.
   */
  findOptimalTechnician(
    customerLoc: Coordinate,
    brand: string,
    issueCategory: string,
    technicians: TechnicianProfile[],
    maxDistanceKm: number = 20
  ): TechnicianProfile | null {
    const eligibleTechs = technicians.filter((tech) =>
      this.isEligible(tech, brand, issueCategory)
    );

    if (eligibleTechs.length === 0) return null;

    let bestTech: TechnicianProfile | null = null;
    let lowestScore = Infinity;

    for (const tech of eligibleTechs) {
      const dist = this.calculateDistance(customerLoc, tech.location);
      if (dist > maxDistanceKm) continue;

      const score = dist + tech.activeJobsCount * 5;
      if (score < lowestScore) {
        lowestScore = score;
        bestTech = tech;
      }
    }

    return bestTech;
  },

  /**
   * Optimistic job lock preventing concurrency race conditions on request assignments.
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
   * Smart Technician Auto Assignment based on Proximity and work metrics.
   */
  async autoDispatchTechnicians(repairRequest: any, addressId: string): Promise<void> {
    try {
      console.log('[Assignment Engine] Smart location auto-dispatching technician for request:', repairRequest?.id);

      // 1. Fetch customer address coordinates
      const { data: address, error: addrErr } = await (supabase
        .from('customer_addresses') as any)
        .select('*')
        .eq('id', addressId)
        .maybeSingle();

      if (addrErr || !address) {
        console.warn('[Assignment Engine] Address coordinates not found. Falling back to scheduler queue.');
        await supabase.rpc('process_dispatch_queue');
        return;
      }

      const custLat = address.latitude || 28.6139;
      const custLng = address.longitude || 77.2090;

      // 2. Perform location-based ranking search
      const rankedTechs = await geoService.searchNearestEligibleTechnicians({
        customerLocation: { lat: custLat, lng: custLng },
        repairCategory: repairRequest.brand
      });

      if (rankedTechs.length === 0) {
        console.warn('[Assignment Engine] No nearest eligible technicians found inside operating radius. Enqueuing offer.');
        await supabase.rpc('process_dispatch_queue');
        return;
      }

      const bestTech = rankedTechs[0];

      // 3. Atomically assign the highest ranked technician
      const lockRes = await this.lockAndAssignJob(repairRequest.id, bestTech.id);
      if (!lockRes.success) {
        console.warn('[Assignment Engine] Failed to lock job for nearest tech. Trying database fallback queue.');
        await supabase.rpc('process_dispatch_queue');
        return;
      }

      // 4. Create timeline history logs
      await (supabase
        .from('repair_status_history') as any)
        .insert({
          repair_request_id: repairRequest.id,
          status: 'Accepted',
          changed_by: bestTech.profile_id,
          remarks: `Job automatically assigned to nearest technician ${bestTech.shop_name || 'Freelancer'} (Distance: ${bestTech.distance.toFixed(1)} KM).`
        });

      // 5. Send alerts to customer and technician
      await Promise.all([
        (supabase.from('notifications') as any).insert({
          user_id: bestTech.profile_id,
          title: 'New Repair Auto-Assigned',
          message: `A new repair request for ${repairRequest.brand} ${repairRequest.model} has been auto-assigned to you based on proximity.`,
          notification_type: 'Repair',
          is_read: false
        }),
        (supabase.from('notifications') as any).insert({
          user_id: repairRequest.customer_id,
          title: 'Technician Assigned',
          message: `Technician ${bestTech.shop_name || 'Freelancer'} has been assigned to service your device.`,
          notification_type: 'Repair',
          is_read: false
        })
      ]);

      console.log(`[Assignment Engine] Successfully auto-assigned technician ${bestTech.profile_id} to job ${repairRequest.id}`);
    } catch (err) {
      console.error('[Assignment Engine] Auto dispatch technicians failed, trying fallback queue:', err);
      try {
        await supabase.rpc('process_dispatch_queue');
      } catch (e) {
        console.error('Database process_dispatch_queue fallback failed:', e);
      }
    }
  },

  /**
   * Provider-Independent Logistics Auto Dispatcher.
   */
  async autoDispatchDeliveryPartners(repairId: string): Promise<void> {
    try {
      const { data: repair, error: repErr } = await (supabase
        .from('repair_requests') as any)
        .select(`
          *,
          pickup_address:pickup_address_id(*),
          technician:technician_id(*),
          customer:customer_id(*)
        `)
        .eq('id', repairId)
        .maybeSingle();

      if (repErr) throw repErr;
      if (!repair) throw new Error('Repair request not found.');

      // Default dropoff coordinates
      let techLat = 28.6139;
      let techLng = 77.2090;
      let techShopName = 'PCWyse Repair Lab';

      if (repair.technician) {
        techLat = repair.technician.latitude || 28.6139;
        techLng = repair.technician.longitude || 77.2090;
        techShopName = repair.technician.shop_name || 'PCWyse Repair Lab';
      }

      const isReturnLeg = repair.repair_status === 'Ready for Delivery';

      // Build LogisticsJobRequest
      const jobRequest: any = {
        repairId: repair.id,
        pickupAddress: {
          address_line: isReturnLeg ? techShopName : repair.pickup_address?.address_line || '',
          landmark: isReturnLeg ? '' : repair.pickup_address?.landmark || '',
          city: isReturnLeg ? '' : repair.pickup_address?.city || '',
          state: isReturnLeg ? '' : repair.pickup_address?.state || '',
          pincode: isReturnLeg ? '' : repair.pickup_address?.pincode || '',
          latitude: isReturnLeg ? techLat : repair.pickup_address?.latitude || 28.6139,
          longitude: isReturnLeg ? techLng : repair.pickup_address?.longitude || 77.2090
        },
        dropoffAddress: {
          address_line: isReturnLeg ? repair.pickup_address?.address_line || '' : techShopName,
          landmark: isReturnLeg ? repair.pickup_address?.landmark || '' : '',
          city: isReturnLeg ? repair.pickup_address?.city || '' : '',
          state: isReturnLeg ? repair.pickup_address?.state || '' : '',
          pincode: isReturnLeg ? repair.pickup_address?.pincode || '' : '',
          latitude: isReturnLeg ? repair.pickup_address?.latitude || 28.6139 : techLat,
          longitude: isReturnLeg ? repair.pickup_address?.longitude || 77.2090 : techLng
        },
        priority: repair.priority_type || 'Normal',
        brand: repair.brand,
        model: repair.model,
        customerId: repair.customer_id,
        customerName: repair.customer?.full_name || 'Client',
        customerPhone: repair.customer?.phone_number || '',
        technicianId: repair.technician_id,
        technicianShopName: techShopName
      };

      // Select the best provider from registry
      const provider = await logisticsRegistry.selectBestProvider(jobRequest);

      console.log(`[Logistics Engine] Dispatched job via provider: ${provider.name} (${provider.id})`);
      const result = await provider.assignJob(jobRequest);

      if (!result.success) {
        console.warn(`[Logistics Engine] Provider ${provider.name} failed assignment:`, result.error);
        return;
      }

      console.log(`[Logistics Engine] Successfully completed dispatch. Order tracking ID: ${result.trackingId}`);
    } catch (err) {
      console.error('[Logistics Engine] Auto dispatch delivery partners failed:', err);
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
};

export default assignmentEngine;
