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
  /** When specified, technicians with these IDs will be excluded (already attempted) */
  excludeIds?: string[];
}

export interface SmartDeliveryParams {
  sourceLocation: Coordinate; // Technician shop or pickup
  targetLocation: Coordinate; // Customer
  maxDistanceKm?: number;
}

/** Maximum age for an onsite technician's GPS location to be considered fresh */
const ONSITE_LOCATION_STALE_MINUTES = 5;

export const geoService = {
  /**
   * Calculates the distance between two coordinates using the Haversine formula.
   */
  calculateDistance(coord1: Coordinate, coord2: Coordinate): number {
    const R = 6371;
    const dLat = ((coord2.lat - coord1.lat) * Math.PI) / 180;
    const dLng = ((coord2.lng - coord1.lng) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((coord1.lat * Math.PI) / 180) *
        Math.cos((coord2.lat * Math.PI) / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  },

  isWithinRadius(coord1: Coordinate, coord2: Coordinate, radiusKm: number): boolean {
    return this.calculateDistance(coord1, coord2) <= radiusKm;
  },

  /**
   * Searches eligible ONSITE technicians.
   *
   * Eligibility criteria (all enforced server-side, never trusted from client):
   *   • profile.is_verified = true
   *   • profile.account_status = 'Active'
   *   • technician_profiles.service_mode IN ('OnsiteRepair', 'Both')
   *   • technician_profiles.location_sharing_enabled = true
   *   • technician_profiles.location_updated_at within ONSITE_LOCATION_STALE_MINUTES
   *   • technician_profiles.availability_status = 'Available'
   *   • technician_profiles.latitude / longitude present
   *   • within maxDistanceKm AND within their own service_radius
   *   • supports the requested brand (or has no brand restriction)
   *
   * Returns candidates sorted by: distance ASC, rating DESC, workload ASC.
   */
  async searchOnsiteTechnicians(params: SmartTechnicianParams): Promise<any[]> {
    console.log('[GeoService] searchOnsiteTechnicians — params:', {
      lat: params.customerLocation.lat,
      lng: params.customerLocation.lng,
      brand: params.repairCategory,
      radius: params.maxDistanceKm,
    });

    try {
      const stalenessThreshold = new Date(
        Date.now() - ONSITE_LOCATION_STALE_MINUTES * 60 * 1000
      ).toISOString();

      const { data: technicians, error } = await (supabase
        .from('technician_profiles') as any)
        .select(`
          *,
          profile:profile_id(id, full_name, is_verified, account_status)
        `)
        .eq('availability_status', 'Available')
        .eq('location_sharing_enabled', true)
        .in('service_mode', ['OnsiteRepair', 'Both'])
        .gt('location_updated_at', stalenessThreshold)
        .not('latitude', 'is', null)
        .not('longitude', 'is', null);

      if (error) {
        console.error('[GeoService] searchOnsiteTechnicians DB error:', error);
        return [];
      }
      if (!technicians || technicians.length === 0) return [];

      const { lat: custLat, lng: custLng } = params.customerLocation;
      const searchRadius = params.maxDistanceKm ?? 10;
      const excludeIds = new Set(params.excludeIds ?? []);

      const eligible = technicians.filter((tech: any) => {
        // Server-enforced eligibility guards
        if (!tech.profile) return false;
        if (tech.profile.is_verified !== true) return false;
        if (tech.profile.account_status !== 'Active') return false;
        if (excludeIds.has(tech.id)) return false;

        // Brand / skill compatibility
        const brands: string[] = tech.supported_brands ?? [];
        const hasSkill =
          brands.length === 0 ||
          brands.some((b) => b.toLowerCase() === params.repairCategory.toLowerCase());
        if (!hasSkill) return false;

        // Distance check
        const dist = this.calculateDistance(
          { lat: custLat, lng: custLng },
          { lat: tech.latitude, lng: tech.longitude }
        );
        const techRadius = tech.service_radius ?? 10;
        return dist <= techRadius && dist <= searchRadius;
      });

      // Score and sort
      const scored = eligible.map((tech: any) => {
        const distance = this.calculateDistance(
          { lat: custLat, lng: custLng },
          { lat: tech.latitude, lng: tech.longitude }
        );
        return {
          ...tech,
          distance,
          _dispatchMode: 'OnsiteRepair',
          workload: tech.active_jobs_count ?? 0,
          rating: Number(tech.average_rating) || 4.0,
        };
      });

      scored.sort((a: any, b: any) => {
        // Primary: nearest
        if (Math.abs(a.distance - b.distance) > 0.1) return a.distance - b.distance;
        // Secondary: rating (higher first)
        if (b.rating !== a.rating) return b.rating - a.rating;
        // Tertiary: workload (lower first)
        return a.workload - b.workload;
      });

      console.log(`[GeoService] searchOnsiteTechnicians → ${scored.length} eligible candidates`);
      return scored;
    } catch (err) {
      console.error('[GeoService] searchOnsiteTechnicians error:', err);
      return [];
    }
  },

  /**
   * Searches eligible WORKSHOP technicians.
   *
   * Eligibility criteria:
   *   • profile.is_verified = true
   *   • profile.account_status = 'Active'
   *   • technician_profiles.service_mode IN ('WorkshopRepair', 'Both')
   *   • technician_profiles.availability_status = 'Available'
   *   • has latitude / longitude (shop coordinates)
   *   • within maxDistanceKm AND their service_radius
   *   • supports the requested brand (or has no restriction)
   *
   * No location freshness requirement — shop addresses are fixed.
   * Returns up to 30 candidates sorted by: distance ASC, rating DESC.
   */
  async searchWorkshopTechnicians(params: SmartTechnicianParams): Promise<any[]> {
    console.log('[GeoService] searchWorkshopTechnicians — params:', {
      lat: params.customerLocation.lat,
      lng: params.customerLocation.lng,
      brand: params.repairCategory,
      radius: params.maxDistanceKm,
    });

    try {
      const { data: technicians, error } = await (supabase
        .from('technician_profiles') as any)
        .select(`
          *,
          profile:profile_id(id, full_name, is_verified, account_status)
        `)
        .eq('availability_status', 'Available')
        .in('service_mode', ['WorkshopRepair', 'Both'])
        .not('latitude', 'is', null)
        .not('longitude', 'is', null);

      if (error) {
        console.error('[GeoService] searchWorkshopTechnicians DB error:', error);
        return [];
      }
      if (!technicians || technicians.length === 0) return [];

      const { lat: custLat, lng: custLng } = params.customerLocation;
      const searchRadius = params.maxDistanceKm ?? 10;
      const excludeIds = new Set(params.excludeIds ?? []);

      const eligible = technicians.filter((tech: any) => {
        if (!tech.profile) return false;
        if (tech.profile.is_verified !== true) return false;
        if (tech.profile.account_status !== 'Active') return false;
        if (excludeIds.has(tech.id)) return false;

        const brands: string[] = tech.supported_brands ?? [];
        const hasSkill =
          brands.length === 0 ||
          brands.some((b) => b.toLowerCase() === params.repairCategory.toLowerCase());
        if (!hasSkill) return false;

        const dist = this.calculateDistance(
          { lat: custLat, lng: custLng },
          { lat: tech.latitude, lng: tech.longitude }
        );
        const techRadius = tech.service_radius ?? 10;
        return dist <= techRadius && dist <= searchRadius;
      });

      const scored = eligible.map((tech: any) => {
        const distance = this.calculateDistance(
          { lat: custLat, lng: custLng },
          { lat: tech.latitude, lng: tech.longitude }
        );
        return {
          ...tech,
          distance,
          _dispatchMode: 'WorkshopRepair',
          workload: tech.active_jobs_count ?? 0,
          rating: Number(tech.average_rating) || 4.0,
        };
      });

      scored.sort((a: any, b: any) => {
        if (Math.abs(a.distance - b.distance) > 0.1) return a.distance - b.distance;
        if (b.rating !== a.rating) return b.rating - a.rating;
        return a.workload - b.workload;
      });

      // Cap at 30 (broadcast limit)
      const top30 = scored.slice(0, 30);
      console.log(`[GeoService] searchWorkshopTechnicians → ${top30.length} candidates (from ${scored.length})`);
      return top30;
    } catch (err) {
      console.error('[GeoService] searchWorkshopTechnicians error:', err);
      return [];
    }
  },

  /**
   * Legacy combined search — used by some existing call sites.
   * Tries onsite first, then workshop. Returns tagged results.
   * @deprecated Prefer calling searchOnsiteTechnicians / searchWorkshopTechnicians directly.
   */
  async searchNearestEligibleTechnicians(params: SmartTechnicianParams): Promise<any[]> {
    const onsite = await this.searchOnsiteTechnicians(params);
    if (onsite.length > 0) return onsite;
    return this.searchWorkshopTechnicians(params);
  },

  /**
   * Searches and ranks online available delivery partners.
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
        .neq('current_status', 'Offline');

      if (error) throw error;
      if (!partners) return [];

      const searchRadius = params.maxDistanceKm ?? 10;

      const eligible = partners.filter((p: any) => {
        const isVerified =
          p.profile &&
          p.profile.is_verified === true &&
          p.profile.account_status === 'Active';
        const hasGeo = p.latitude !== null && p.longitude !== null;
        if (!isVerified || !hasGeo) return false;

        const distance = this.calculateDistance(
          params.sourceLocation,
          { lat: p.latitude, lng: p.longitude }
        );
        const pRadius = p.operating_radius ?? 10;
        return distance <= pRadius && distance <= searchRadius;
      });

      const scoredPartners = eligible.map((p: any) => ({
        ...p,
        distance: this.calculateDistance(
          params.sourceLocation,
          { lat: p.latitude, lng: p.longitude }
        ),
      }));

      scoredPartners.sort((a: any, b: any) => a.distance - b.distance);
      return scoredPartners;
    } catch (err) {
      console.error('[GeoService] searchNearestEligibleDeliveryPartners failed:', err);
      return [];
    }
  },

  estimateETAMinutes(distanceKm: number, avgSpeedKmh = 30): number {
    if (distanceKm <= 0) return 5;
    return Math.round((distanceKm / avgSpeedKmh) * 60) + 10;
  },
};

export default geoService;
