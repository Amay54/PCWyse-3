/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';

export type RepairStatus =
  | 'Submitted'
  | 'Accepted'
  | 'Pickup Assigned'
  | 'Laptop Picked'
  | 'Diagnosis'
  | 'Repairing'
  | 'Testing'
  | 'Returning'
  | 'Delivered'
  | 'Completed'
  | 'Cancelled';

const validTransitions: Record<RepairStatus, RepairStatus[]> = {
  'Submitted': ['Accepted', 'Cancelled'],
  'Accepted': ['Pickup Assigned', 'Cancelled'],
  'Pickup Assigned': ['Laptop Picked', 'Cancelled'],
  'Laptop Picked': ['Diagnosis', 'Cancelled'],
  'Diagnosis': ['Repairing', 'Cancelled'],
  'Repairing': ['Testing', 'Cancelled'],
  'Testing': ['Returning', 'Completed', 'Cancelled'],
  'Returning': ['Delivered', 'Cancelled'],
  'Delivered': ['Completed', 'Cancelled'],
  'Completed': [],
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
  isValidTransition(current: RepairStatus, target: RepairStatus): boolean {
    if (current === target) return true;
    if (target === 'Cancelled') return !['Completed', 'Cancelled'].includes(current);

    const statusRank: Record<string, number> = {
      'Submitted': 10, 'Accepted': 20, 'Pickup Assigned': 30, 'Laptop Picked': 40,
      'Diagnosis': 50, 'Repairing': 60, 'Testing': 70, 'Returning': 80,
      'Delivered': 90, 'Completed': 100, 'Cancelled': 999
    };

    const currentRank = statusRank[current] || 0;
    const targetRank = statusRank[target] || 0;

    // 1. Block any attempt to regress/revert status to a lower rank
    if (targetRank < currentRank) {
      console.warn(`[repairEngine] Rejected invalid status regression from "${current}" (rank ${currentRank}) to "${target}" (rank ${targetRank})`);
      return false;
    }

    // 2. Enforce explicit valid forward transitions
    const allowed = validTransitions[current];
    const isAllowed = allowed ? allowed.includes(target) : false;

    if (!isAllowed) {
      console.warn(`[repairEngine] Rejected invalid status skip transition from "${current}" to "${target}". Allowed next states: [${(allowed || []).join(', ')}]`);
    }

    return isAllowed;
  },

  /**
   * Progresses a repair request to a new status.
   * Performs validation checks and writes historical log into DB.
   */
  async transitionStatus(
    repairId: string,
    currentStatus: RepairStatus,
    targetStatus: RepairStatus,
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
        .update({ repair_status: targetStatus })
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
  canCustomerApprove(status: RepairStatus): boolean {
    return status === 'Diagnosis';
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
