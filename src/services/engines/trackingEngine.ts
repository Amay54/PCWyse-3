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
    lng: number,
    deliveryPartnerId?: string,
    repairRequestId?: string,
    speed?: number,
    heading?: number
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const payload: any = {
        assignment_id: assignmentId,
        latitude: lat,
        longitude: lng,
        timestamp: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      if (deliveryPartnerId) payload.delivery_partner_id = deliveryPartnerId;
      if (repairRequestId) payload.repair_request_id = repairRequestId;
      if (speed !== undefined) payload.speed = speed;
      if (heading !== undefined) payload.heading = heading;

      const { error } = await (supabase
        .from('delivery_tracking') as any)
        .insert(payload);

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
  generateTimeline(
    repairStatus: string,
    deliveryStatus?: string,
    updatedAt?: string,
    serviceFlow?: string,
    arrivalOtpVerified?: boolean,
    completionOtpVerified?: boolean
  ): DeliveryTimelineStep[] {
    const formattedTime = updatedAt ? new Date(updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined;

    // 1. ONSITEREPAIR TIMELINE (Zero Courier / Delivery steps)
    if (serviceFlow === 'OnsiteRepair') {
      const steps: DeliveryTimelineStep[] = [
        { title: 'BOOKED', description: 'Repair request submitted by customer.', status: 'pending' },
        { title: 'TECHNICIAN ASSIGNED', description: 'Technician assigned to the request.', status: 'pending' },
        { title: 'TECHNICIAN ACCEPTED', description: 'Technician accepted the request.', status: 'pending' },
        { title: 'TRAVELLING', description: 'Technician is travelling to the customer.', status: 'pending' },
        { title: 'ARRIVED AT ADDRESS', description: 'Technician reached the customer\'s address.', status: 'pending' },
        { title: 'ARRIVAL VERIFIED', description: 'Customer arrival OTP verified.', status: 'pending' },
        { title: 'DIAGNOSIS', description: 'Technician is diagnosing the issue.', status: 'pending' },
        { title: 'REPAIR STARTED', description: 'Technician started repairing the device.', status: 'pending' },
        { title: 'REPAIR FINISHED', description: 'Repair completed and device passed testing/QA.', status: 'pending' },
        { title: 'SERVICE COMPLETED', description: 'Completion OTP verified and service completed.', status: 'pending' },
      ];

      let currentIdx = 0;
      if (repairStatus === 'Submitted') {
        currentIdx = 0;
      } else if (repairStatus === 'Accepted') {
        if (arrivalOtpVerified) {
          currentIdx = 5; // ARRIVAL VERIFIED
        } else {
          currentIdx = 2; // TECHNICIAN ACCEPTED
        }
      } else if (repairStatus === 'Travelling' || repairStatus === 'Traveling' || repairStatus === 'TravellingToCustomer') {
        currentIdx = 3; // TRAVELLING
      } else if (repairStatus === 'ArrivalPendingVerification') {
        currentIdx = 4; // ARRIVED AT ADDRESS
      } else if (repairStatus === 'ArrivalVerified') {
        currentIdx = 5; // ARRIVAL VERIFIED
      } else if (repairStatus === 'Diagnosis') {
        currentIdx = 6; // DIAGNOSIS
      } else if (repairStatus === 'Repairing' || repairStatus === 'RepairStarted') {
        currentIdx = 7; // REPAIR STARTED
      } else if (repairStatus === 'Testing' || repairStatus === 'RepairCompleted') {
        currentIdx = 8; // REPAIR FINISHED
      } else if (repairStatus === 'Completed' || repairStatus === 'Delivered' || repairStatus === 'ServiceCompleted') {
        currentIdx = 9; // SERVICE COMPLETED
      }

      if (completionOtpVerified) {
        currentIdx = 9;
      }

      for (let i = 0; i < steps.length; i++) {
        if (i < currentIdx) {
          steps[i].status = 'completed';
        } else if (i === currentIdx) {
          steps[i].status = 'current';
          steps[i].timestamp = formattedTime;
        } else {
          steps[i].status = 'pending';
        }
      }

      return steps;
    }

    // 2. WORKSHOPREPAIR / PICKUPREQUIRED TIMELINE (Original Courier Flow)
    const steps: DeliveryTimelineStep[] = [
      { title: 'Booked', description: 'Repair request submitted by customer.', status: 'pending' },
      { title: 'Technician Assigned', description: 'Technician has accepted the request.', status: 'pending' },
      { title: 'Courier Assigned', description: 'Courier assigned to pick up device.', status: 'pending' },
      { title: 'Picked Up', description: 'Courier picked up device from customer.', status: 'pending' },
      { title: 'Reached Technician', description: 'Device delivered to technician shop.', status: 'pending' },
      { title: 'Diagnosis', description: 'Technician is diagnosing the issue.', status: 'pending' },
      { title: 'Repair Started', description: 'Technician started repairing the device.', status: 'pending' },
      { title: 'Repair Completed', description: 'Repair completed and passed QA checks.', status: 'pending' },
      { title: 'Out For Delivery', description: 'Courier is returning device to customer.', status: 'pending' },
      { title: 'Delivered', description: 'Device returned safely. OTP verified.', status: 'pending' },
    ];

    // Compute progress index (0 to 9)
    let currentIdx = 0;
    if (repairStatus === 'Submitted') {
      currentIdx = 0;
    } else if (repairStatus === 'Accepted' || repairStatus === 'Travelling' || repairStatus === 'TravellingToCustomer') {
      currentIdx = 1;
    } else if (repairStatus === 'Pickup Assigned' || repairStatus === 'PickupAssigned') {
      currentIdx = 2;
    } else if (repairStatus === 'Laptop Picked' || repairStatus === 'LaptopPicked') {
      currentIdx = 3;
    } else if (repairStatus === 'Diagnosis') {
      currentIdx = 5;
    } else if (repairStatus === 'Repairing') {
      currentIdx = 6;
    } else if (repairStatus === 'Testing') {
      currentIdx = 7;
    } else if (repairStatus === 'Returning' || repairStatus === 'Out For Delivery') {
      currentIdx = 8;
    } else if (repairStatus === 'Completed' || repairStatus === 'Delivered') {
      currentIdx = 9;
    }

    if (deliveryStatus) {
      if (deliveryStatus === 'Assigned') {
        currentIdx = Math.max(currentIdx, 2);
      } else if (deliveryStatus === 'Picked') {
        currentIdx = Math.max(currentIdx, 3);
      } else if (deliveryStatus === 'Delivered to Technician') {
        currentIdx = Math.max(currentIdx, 4);
      } else if (deliveryStatus === 'Picked from Technician') {
        currentIdx = Math.max(currentIdx, 8);
      } else if (deliveryStatus === 'Delivered to Customer' || deliveryStatus === 'Completed') {
        currentIdx = Math.max(currentIdx, 9);
      }
    }

    // Set statuses
    for (let i = 0; i < steps.length; i++) {
      if (i < currentIdx) {
        steps[i].status = 'completed';
      } else if (i === currentIdx) {
        steps[i].status = 'current';
        steps[i].timestamp = formattedTime;
      } else {
        steps[i].status = 'pending';
      }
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
