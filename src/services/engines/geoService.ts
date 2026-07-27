/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';

export interface Coordinate {
  lat: number;
  lng: number;
}

export interface SmartTechnicianParams {
  customerLocation: Coordinate;
  repairCategory: string;
  maxDistanceKm?: number;
}

export interface SmartDeliveryParams {
  sourceLocation: Coordinate; // Technician shop or pickup
  targetLocation: Coordinate; // Customer
  maxDistanceKm?: number;
}

export const geoService = {
  /**
   * Calculates the distance between two coordinates using the Haversine Formula.
   * Ready to be replaced by PostGIS (using ST_DistanceSphere or ST_DWithin) without changing signatures.
   */
  calculateDistance(coord1: Coordinate, coord2: Coordinate): number {
    const R = 6371; // Earth's radius in kilometers
    const dLat = ((coord2.lat - coord1.lat) * Math.PI) / 180;
    const dLng = ((coord2.lng - coord1.lng) * Math.PI) / 180;
    
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((coord1.lat * Math.PI) / 180) *
        Math.cos((coord2.lat * Math.PI) / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
        
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // Distance in kilometers
  },

  /**
   * Check if a coordinates pair is within an operating radius boundary.
   */
  isWithinRadius(coord1: Coordinate, coord2: Coordinate, radiusKm: number): boolean {
    const distance = this.calculateDistance(coord1, coord2);
    return distance <= radiusKm;
  },

  /**
   * Searches and ranks technicians based on distance, active workload, ratings, and skills.
   */
  async searchNearestEligibleTechnicians(params: SmartTechnicianParams): Promise<any[]> {
    console.log('[TRACE] geoService.ts:53 searchNearestEligibleTechnicians ENTERED');
    console.log('[TRACE] geoService.ts:53 params:', JSON.stringify({ lat: params.customerLocation.lat, lng: params.customerLocation.lng, brand: params.repairCategory, radius: params.maxDistanceKm }));
    try {
      // 1. Fetch online, available, verified, active technicians who have approved KYC
      console.log('[TRACE] geoService.ts:56 Fetching ALL technician_profiles...');
      const { data: technicians, error } = await (supabase
        .from('technician_profiles') as any)
        .select(`
          *,
          profile:profile_id(id, full_name, is_verified, account_status)
        `);

      if (error) {
        console.error('[TRACE] geoService.ts:63 technician_profiles SELECT error:', JSON.stringify(error));
        throw error;
      }
      console.log('[TRACE] geoService.ts:64 technician_profiles rows returned:', technicians?.length || 0);
      if (!technicians || technicians.length === 0) {
        console.log('[TRACE] geoService.ts:64 EARLY RETURN — no technician_profiles rows');
        return [];
      }

      const customerLat = params.customerLocation.lat;
      const customerLng = params.customerLocation.lng;
      const searchRadius = params.maxDistanceKm || 10.0;

      // 2. Filter using smart parameters: skills, KYC, and operating radius
      let filtered_noSkill = 0;
      let filtered_notActive = 0;
      let filtered_noGeo = 0;
      let filtered_tooFar = 0;

      const eligible = technicians.filter((tech: any) => {
        const hasSkill = !Array.isArray(tech.supported_brands) ||
          tech.supported_brands.length === 0 ||
          tech.supported_brands.some((b: string) => b.toLowerCase() === params.repairCategory.toLowerCase());
          
        const isProfileActive =
          tech.profile &&
          tech.profile.is_verified === true &&
          tech.profile.account_status === 'Active';

        const hasGeo = tech.latitude !== null && tech.longitude !== null;
        
        if (!hasSkill) { filtered_noSkill++; return false; }
        if (!isProfileActive) { filtered_notActive++; return false; }
        if (!hasGeo) { filtered_noGeo++; return false; }

        const distance = this.calculateDistance(
          { lat: customerLat, lng: customerLng },
          { lat: tech.latitude, lng: tech.longitude }
        );

        // Must be within BOTH technician's operating radius and current search radius
        const techRadius = tech.service_radius || 10.0;
        if (distance > techRadius || distance > searchRadius) {
          filtered_tooFar++;
          return false;
        }
        return true;
      });

      console.log('[TRACE] geoService.ts:93 Filter results: total=' + technicians.length + ' eligible=' + eligible.length + ' noSkill=' + filtered_noSkill + ' notActive=' + filtered_notActive + ' noGeo=' + filtered_noGeo + ' tooFar=' + filtered_tooFar);

      // 3. Compute distances and map scores
      const scoredTechs = eligible.map((tech: any) => {
        const distance = this.calculateDistance(
          params.customerLocation,
          { lat: tech.latitude, lng: tech.longitude }
        );
        
        const workload = tech.active_jobs_count || 0;
        const rating = Number(tech.average_rating) || Number(tech.rating) || 4.0;
        const speed = tech.avg_response_minutes || 60;
        const exp = tech.experience_years || 0;
        
        return {
          ...tech,
          distance,
          workload,
          rating,
          speed,
          exp
        };
      });

      // 4. Sort
      scoredTechs.sort((a: any, b: any) => {
        if (Math.abs(a.distance - b.distance) > 0.1) return a.distance - b.distance;
        if (a.workload !== b.workload) return a.workload - b.workload;
        if (b.rating !== a.rating) return b.rating - a.rating;
        if (b.exp !== a.exp) return b.exp - a.exp;
        return a.speed - b.speed;
      });

      console.log('[TRACE] geoService.ts:131 Returning', scoredTechs.length, 'scored technicians');
      return scoredTechs;
    } catch (err) {
      console.error('[TRACE] geoService.ts:133 searchNearestEligibleTechnicians CAUGHT ERROR:', err);
      return [];
    }
  },

  /**
   * Searches and ranks online available delivery partners using geographic proximity.
   */
  async searchNearestEligibleDeliveryPartners(params: SmartDeliveryParams): Promise<any[]> {
    try {
      const { data: partners, error } = await (supabase
        .from('delivery_partner_profiles') as any)
        .select(`
          *,
          profile:id(full_name, account_status, is_verified, is_test_account)
        `)
        .eq('availability', 'Online')
        .eq('current_status', 'Available');

      if (error) throw error;
      if (!partners) return [];

      const searchRadius = params.maxDistanceKm || 10.0;

      // Filter verified, production (non-test), and geographically active couriers
      const eligible = partners.filter((p: any) => {
        const isVerified =
          p.profile &&
          p.profile.is_verified === true &&
          p.profile.account_status === 'Active' &&
          p.profile.is_test_account !== true;

        const hasGeo = p.latitude !== null && p.longitude !== null;
        if (!isVerified || !hasGeo) return false;

        const distance = this.calculateDistance(
          params.sourceLocation,
          { lat: p.latitude, lng: p.longitude }
        );

        // Must be within BOTH operating radius and search radius
        const pRadius = p.operating_radius || 10.0;
        return distance <= pRadius && distance <= searchRadius;
      });

      // Map distances from partner to pickup source location
      const scoredPartners = eligible.map((p: any) => {
        const distance = this.calculateDistance(
          params.sourceLocation,
          { lat: p.latitude, lng: p.longitude }
        );
        return {
          ...p,
          distance
        };
      });

      // Sort by shortest distance
      scoredPartners.sort((a: any, b: any) => a.distance - b.distance);
      return scoredPartners;
    } catch (err) {
      console.error('[GeoService] Smart delivery partner search failed:', err);
      return [];
    }
  },

  /**
   * Helper to estimate ETA based on distance.
   */
  estimateETAMinutes(distanceKm: number, avgSpeedKmh: number = 30): number {
    if (distanceKm <= 0) return 5;
    const hours = distanceKm / avgSpeedKmh;
    const buffer = 10; // 10 minutes buffer for traffic/pickup delays
    return Math.round(hours * 60) + buffer;
  }
};

export default geoService;
