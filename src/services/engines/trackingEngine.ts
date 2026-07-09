/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';
import type { RouteCoordinate } from './deliveryRouteEngine';

export interface TrackingHistoryItem {
  latitude: number;
  longitude: number;
  timestamp: string;
}

export interface DeliveryTimelineStep {
  title: string;
  description: string;
  status: 'completed' | 'current' | 'pending';
  timestamp?: string;
}

/**
 * Tracking Engine
 *
 * Responsibilities:
 * - Direct simulation steps for live GPS updates.
 * - Logs GPS coordinate history to the `delivery_tracking` table.
 * - Compiles delivery timelines and updates ETA intervals.
 */
export const trackingEngine = {
  /**
   * Logs a new coordinate ping for an active delivery assignment.
   */
  async logCoordinate(
    assignmentId: string,
    lat: number,
    lng: number
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await (supabase
        .from('delivery_tracking') as any)
        .insert({
          assignment_id: assignmentId,
          latitude: lat,
          longitude: lng,
          timestamp: new Date().toISOString(),
        });

      if (error) throw error;
      return { success: true };
    } catch (err: any) {
      console.error('Tracking log failed:', err);
      return { success: false, error: err.message || 'Tracking insert error' };
    }
  },

  /**
   * Retrieves past tracking coordinate paths for an assignment.
   */
  async getTrackingHistory(assignmentId: string): Promise<TrackingHistoryItem[]> {
    try {
      const { data, error } = await (supabase
        .from('delivery_tracking') as any)
        .select('latitude, longitude, timestamp')
        .eq('assignment_id', assignmentId)
        .order('timestamp', { ascending: true });

      if (error) throw error;
      return data || [];
    } catch (err: any) {
      console.error(err);
      return [];
    }
  },

  /**
   * Generates a structural delivery tracking checklist timeline.
   */
  generateTimeline(status: string, updatedAt?: string): DeliveryTimelineStep[] {
    const formattedTime = updatedAt ? new Date(updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined;
    
    const steps: DeliveryTimelineStep[] = [
      {
        title: 'Courier Assigned',
        description: 'Delivery partner has been assigned to pick up device.',
        status: 'pending',
      },
      {
        title: 'Picked Up',
        description: 'Courier picked up device from customer and is en-route.',
        status: 'pending',
      },
      {
        title: 'Delivered to Hub',
        description: 'Device safely delivered to the technician lab.',
        status: 'pending',
      },
      {
        title: 'Repairs Completed',
        description: 'Device repaired, passed QA testing, and awaits packaging.',
        status: 'pending',
      },
      {
        title: 'Out for Return',
        description: 'Courier is delivering the device back to customer.',
        status: 'pending',
      },
      {
        title: 'Returned',
        description: 'Device returned. Customer OTP verified.',
        status: 'pending',
      },
    ];

    // Progress updates based on DB state enum
    if (status === 'Assigned') {
      steps[0].status = 'current';
      steps[0].timestamp = formattedTime;
    } else if (status === 'Picked') {
      steps[0].status = 'completed';
      steps[1].status = 'current';
      steps[1].timestamp = formattedTime;
    } else if (status === 'Delivered to Technician') {
      steps[0].status = 'completed';
      steps[1].status = 'completed';
      steps[2].status = 'current';
      steps[2].timestamp = formattedTime;
    } else if (status === 'Picked from Technician') {
      steps[0].status = 'completed';
      steps[1].status = 'completed';
      steps[2].status = 'completed';
      steps[3].status = 'completed';
      steps[4].status = 'current';
      steps[4].timestamp = formattedTime;
    } else if (status === 'Delivered to Customer' || status === 'Completed') {
      steps.forEach((s) => (s.status = 'completed'));
      steps[5].timestamp = formattedTime;
    }

    return steps;
  },

  /**
   * Simulates linear steps along route waypoints.
   */
  simulateStep(
    waypoints: RouteCoordinate[],
    currentIndex: number
  ): { current: RouteCoordinate; nextIndex: number; finished: boolean } {
    if (waypoints.length === 0) {
      return { current: { lat: 0, lng: 0 }, nextIndex: 0, finished: true };
    }
    
    const finished = currentIndex >= waypoints.length - 1;
    const nextIndex = finished ? currentIndex : currentIndex + 1;
    
    return {
      current: waypoints[nextIndex],
      nextIndex,
      finished,
    };
  },
};
export default trackingEngine;
