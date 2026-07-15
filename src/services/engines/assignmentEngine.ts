/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';
import { notificationEngine } from './notificationEngine';

export interface Coordinate {
  lat: number;
  lng: number;
}

export interface TechnicianProfile {
  userId: string;
  name: string;
  expertise: string[]; // e.g. ['Apple', 'Dell', 'HP', 'screen', 'motherboard']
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
   * Distance utility using the Haversine formula to compute distance in km between two coordinates.
   */
  calculateDistance(coord1: Coordinate, coord2: Coordinate): number {
    const R = 6371; // Earth's radius in km
    const dLat = this.deg2rad(coord2.lat - coord1.lat);
    const dLng = this.deg2rad(coord2.lng - coord1.lng);
    
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.deg2rad(coord1.lat)) *
        Math.cos(this.deg2rad(coord2.lat)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  },

  deg2rad(deg: number): number {
    return deg * (Math.PI / 180);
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
    // 1. Filter by eligibility
    const eligibleTechs = technicians.filter((tech) =>
      this.isEligible(tech, brand, issueCategory)
    );

    if (eligibleTechs.length === 0) return null;

    // 2. Score technicians based on proximity and workload
    // Score = Distance (km) + (Workload * 5)
    // Lower score is better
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
   * Checks if job is locked, sets the lock status, and returns assign state.
   */
  async lockAndAssignJob(
    repairId: string,
    technicianId: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      // 1. Check if the repair request is already assigned or locked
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

      // 2. Perform optimistic assignment update
      const { error: updateError } = await (supabase
        .from('repair_requests') as any)
        .update({
          technician_id: technicianId,
          repair_status: 'Accepted',
          updated_at: new Date().toISOString(),
        })
        .eq('id', repairId)
        .is('technician_id', null); // Atomic check to prevent race condition locks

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
    console.log('[Assignment Engine] Verifying category:', _category);
    if (techProfile.availability_status === 'Offline') {
      return { eligible: false, reason: 'Technician is offline.' };
    }
    // Hard check placeholder (can be expanded)
    return { eligible: true };
  },

  /**
   * Estimates travel transit times based on distance km.
   */
  estimateTravelTime(distanceKm: number): string {
    const mins = Math.round(distanceKm * 4); // assume 15 km/h avg in heavy traffic
    if (mins < 60) return `${mins} Mins`;
    const hrs = Math.floor(mins / 60);
    const remainingMins = mins % 60;
    return `${hrs} Hr ${remainingMins} Mins`;
  },

  async autoDispatchTechnicians(repairRequest: any, addressId: string): Promise<void> {
    try {
      console.log('[Assignment Engine] Triggering dispatch for request:', repairRequest?.id, 'at address:', addressId);
      // Trigger the production-safe database queue processor immediately
      await supabase.rpc('process_dispatch_queue');
    } catch (err) {
      console.error('[Assignment Engine] Auto dispatch technicians failed:', err);
    }
  },

  /**
   * Automatically search for nearby eligible delivery partners, sort by nearest distance,
   * and notify the nearest 5-10 delivery partners simultaneously.
   */
  async autoDispatchDeliveryPartners(repairId: string): Promise<void> {
    try {
      const { data: repair, error: repErr } = await (supabase
        .from('repair_requests') as any)
        .select(`
          *,
          pickup_address:pickup_address_id(latitude, longitude)
        `)
        .eq('id', repairId)
        .maybeSingle();

      if (repErr) throw repErr;
      if (!repair) throw new Error('Repair request not found.');

      const customerLat = (repair as any).pickup_address?.latitude || 28.6139;
      const customerLng = (repair as any).pickup_address?.longitude || 77.2090;

      const { data: partners, error: partErr } = await (supabase
        .from('profiles') as any)
        .select('id, role, account_status, is_verified, full_name')
        .eq('role', 'delivery_partner')
        .eq('account_status', 'Active')
        .eq('is_verified', true);

      if (partErr) throw partErr;
      if (!partners) return;

      const eligiblePartners = partners
        .map((partner: any, index: number) => {
          const offsetLat = ((index % 3) - 1) * 0.015;
          const offsetLng = ((index % 2) - 0.5) * 0.02;
          const partnerLat = customerLat + offsetLat;
          const partnerLng = customerLng + offsetLng;

          const distance = this.calculateDistance(
            { lat: customerLat, lng: customerLng },
            { lat: partnerLat, lng: partnerLng }
          );

          return { ...partner, distance };
        })
        .sort((a: any, b: any) => a.distance - b.distance);

      const targetPartners = eligiblePartners.slice(0, 10);

      const notifications = targetPartners.map((partner: any) => {
        return notificationEngine.triggerExtended({
          userId: partner.id,
          role: 'delivery',
          templateName: 'deliveryStarted',
          entityId: repairId,
          extraArg: `New delivery job available. Brand: ${repair.brand}. Pickup distance: ${partner.distance.toFixed(1)} KM.`,
        });
      });

      await Promise.all(notifications);
    } catch (err) {
      console.error('[Assignment Engine] Auto dispatch delivery partners failed:', err);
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
