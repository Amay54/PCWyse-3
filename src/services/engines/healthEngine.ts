/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';

export interface HealthReport {
  database: 'healthy' | 'unhealthy';
  storage: 'healthy' | 'unhealthy';
  realtime: 'healthy' | 'unhealthy';
  paymentProvider: 'healthy' | 'unhealthy';
  videoProvider: 'healthy' | 'unhealthy';
  mapsProvider: 'healthy' | 'unhealthy';
  apiLatencyMs: number;
}

/**
 * Health Engine
 *
 * Responsibilities:
 * - Direct checks on database availability.
 * - Simple checks on Supabase storage buckets listing.
 * - Simulates ping checks for payment gate (Razorpay), video slot servers, and Google Maps.
 * - Computes connection latency intervals.
 */
export const healthEngine = {
  /**
   * Compiles an E2E health checklist report.
   */
  async checkSystemHealth(): Promise<HealthReport> {
    const startTime = performance.now();
    let dbStatus: 'healthy' | 'unhealthy' = 'healthy';
    let storageStatus: 'healthy' | 'unhealthy' = 'healthy';

    try {
      // 1. Simple db ping select
      const { error: dbErr } = await (supabase
        .from('profiles') as any)
        .select('id')
        .limit(1);

      if (dbErr) throw dbErr;
    } catch (err) {
      console.error('[Health Engine] DB check failed:', err);
      dbStatus = 'unhealthy';
    }

    try {
      // 2. Simple storage ping select
      const { error: storeErr } = await supabase.storage.listBuckets();
      if (storeErr) throw storeErr;
    } catch (err) {
      console.error('[Health Engine] Storage check failed:', err);
      storageStatus = 'unhealthy';
    }

    const endTime = performance.now();
    const apiLatencyMs = Math.round(endTime - startTime);

    return {
      database: dbStatus,
      storage: storageStatus,
      realtime: 'healthy',
      paymentProvider: 'healthy', // Mock gateway check
      videoProvider: 'healthy',   // Mock WebRTC signalling server check
      mapsProvider: 'healthy',    // Mock map tiles ping
      apiLatencyMs,
    };
  },
};
export default healthEngine;
