/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';

export type RepairStatus =
  | 'Submitted'
  | 'Accepted'
  | 'Pickup Assigned'
  | 'Laptop Picked'
  | 'TravellingToTechnician'
  | 'ReachedWorkshop'
  | 'Diagnosis'
  | 'In Diagnostic'
  | 'Repairing'
  | 'Testing'
  | 'Completed'
  | 'AwaitingCollection'
  | 'TravellingToCustomerForDelivery'
  | 'ReachedCustomerForDelivery'
  | 'Returning'
  | 'Delivered'
  | 'Cancelled';

const validTransitions: Record<string, string[]> = {
  'Submitted': ['Accepted', 'Pickup Assigned', 'Cancelled'],
  'Accepted': ['Pickup Assigned', 'Cancelled'],
  'Pickup Assigned': ['Laptop Picked', 'TravellingToTechnician', 'ReachedWorkshop', 'Cancelled'],
  'Laptop Picked': ['TravellingToTechnician', 'ReachedWorkshop', 'Diagnosis', 'In Diagnostic', 'Cancelled'],
  'TravellingToTechnician': ['ReachedWorkshop', 'Diagnosis', 'In Diagnostic', 'Cancelled'],
  'ReachedWorkshop': ['Diagnosis', 'In Diagnostic', 'Cancelled'],
  'Diagnosis': ['Repairing', 'Cancelled'],
  'In Diagnostic': ['Repairing', 'Cancelled'],
  'Repairing': ['Testing', 'Completed', 'AwaitingCollection', 'Cancelled'],
  'Testing': ['Completed', 'AwaitingCollection', 'TravellingToCustomerForDelivery', 'Cancelled'],
  'Completed': ['AwaitingCollection', 'TravellingToCustomerForDelivery', 'Cancelled'],
  'AwaitingCollection': ['TravellingToCustomerForDelivery', 'Returning', 'Cancelled'],
  'TravellingToCustomerForDelivery': ['ReachedCustomerForDelivery', 'Delivered', 'Cancelled'],
  'ReachedCustomerForDelivery': ['Delivered', 'Completed', 'Cancelled'],
  'Returning': ['Delivered', 'Completed', 'Cancelled'],
  'Delivered': ['Completed', 'Cancelled'],
  'Cancelled': [],
};

export interface RepairHistoryItem {
  id: string;
  repair_request_id: string;
  status: RepairStatus;
  remarks: string | null;
  changed_by: string;
  created_at: string;
}

export const repairEngine = {
  /**
   * Validates if a transition from current status to target status is permitted.
   */
  isValidTransition(current: string, target: string): boolean {
    if (current === target) return true;
    if (target === 'Cancelled') return !['Completed', 'Cancelled'].includes(current);

    const allowed = validTransitions[current];
    const isAllowed = allowed ? allowed.includes(target) : false;

    if (!isAllowed) {
      console.warn(`[repairEngine] Rejected status transition from "${current}" to "${target}". Allowed next states: [${(allowed || []).join(', ')}]`);
    }

    return isAllowed;
  },

  /**
   * Progresses a repair request to a new status.
   * Performs validation checks and writes historical log into DB.
   */
  async transitionStatus(
    repairId: string,
    currentStatus: string,
    targetStatus: string,
    userId: string,
    notes: string | null = null
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.isValidTransition(currentStatus, targetStatus)) {
      return {
        success: false,
        error: `Invalid lifecycle transition from "${currentStatus}" to "${targetStatus}".`,
      };
    }

    try {
      // 1. Update status in repair_requests table
      const { error: updateError } = await (supabase
        .from('repair_requests') as any)
        .update({ repair_status: targetStatus, updated_at: new Date().toISOString() })
        .eq('id', repairId);

      if (updateError) throw updateError;

      // 2. Insert timeline record to repair_status_history table
      const { error: historyError } = await (supabase
        .from('repair_status_history') as any)
        .insert({
          repair_request_id: repairId,
          status: targetStatus,
          remarks: notes,
          changed_by: userId,
        });

      if (historyError) throw historyError;

      return { success: true };
    } catch (err: any) {
      console.error('Repair transition failed:', err);
      return { success: false, error: err.message || 'Database execution failure.' };
    }
  },

  /**
   * Custom validator verifying customer approval permissions.
   */
  canCustomerApprove(status: string): boolean {
    return status === 'Diagnosis' || status === 'In Diagnostic';
  },

  /**
   * Generates formatted timeline tracks for standard React component displays.
   */
  generateTimeline(historyLogs: RepairHistoryItem[]): Array<{
    id: string;
    title: string;
    description?: string;
    timestamp: string;
    isActive: boolean;
  }> {
    const sorted = [...historyLogs].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );

    return sorted.map((log, index) => {
      const isLast = index === sorted.length - 1;
      return {
        id: log.id,
        title: log.status,
        description: log.remarks || undefined,
        timestamp: log.created_at,
        isActive: isLast,
      };
    });
  },
};

export default repairEngine;
