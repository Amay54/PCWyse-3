/* eslint-disable @typescript-eslint/no-explicit-any */
export type LifecycleState =
  | 'Submitted'
  | 'Accepted'
  | 'Travelling'
  | 'PickupAssigned'
  | 'LaptopPicked'
  | 'Diagnosis'
  | 'Repairing'
  | 'Testing'
  | 'Returning'
  | 'Delivered'
  | 'Completed'
  | 'Cancelled'
  | 'Rejected'
  | 'PendingAdminApproval';

export interface LifecycleDetails {
  state: LifecycleState;
  label: string;
  isTerminal: boolean;
  isAwaitingPayment: boolean;
  nextActionLabel: string;
  isUnderRepair: boolean;
  isUnderDelivery: boolean;
}

/**
 * Normalizes repair status history, payment, and cancellations into a single lifecycle state.
 */
export function getCurrentLifecycleState(repair: any): LifecycleDetails {
  if (!repair) {
    return {
      state: 'Submitted',
      label: 'Searching Technician',
      isTerminal: false,
      isAwaitingPayment: false,
      nextActionLabel: 'None',
      isUnderRepair: false,
      isUnderDelivery: false
    };
  }

  // 1. Check if there is a pending cancellation approval request
  if (repair.cancellation_status === 'PendingAdminApproval' || repair.delivery_assignment_status === 'PendingAdminApproval') {
    return {
      state: 'PendingAdminApproval',
      label: 'Pending Cancellation Approval',
      isTerminal: false,
      isAwaitingPayment: false,
      nextActionLabel: 'Admin Review',
      isUnderRepair: false,
      isUnderDelivery: false
    };
  }

  const status = repair.repair_status || 'Submitted';
  let normalizedStatus = status;
  if (status === 'Pickup Assigned') normalizedStatus = 'PickupAssigned';
  if (status === 'Laptop Picked') normalizedStatus = 'LaptopPicked';
  const state: LifecycleState = normalizedStatus as LifecycleState;
  let label = status;
  let isTerminal = false;
  let isAwaitingPayment = false;
  let nextActionLabel = 'None';
  let isUnderRepair = false;
  let isUnderDelivery = false;

  // 2. Map standard states
  if (status === 'Completed') {
    isTerminal = true;
    label = 'Completed';
  } else if (status === 'Cancelled') {
    isTerminal = true;
    label = 'Cancelled';
  } else if (status === 'Rejected') {
    isTerminal = true;
    label = 'Rejected';
  } else if (status === 'Submitted') {
    label = 'Searching Technician';
  } else if (status === 'Travelling') {
    label = 'Technician En Route';
    nextActionLabel = 'Enter Arrival OTP';
  } else if (status === 'Accepted') {
    if (repair.service_flow === 'PendingSelection') {
      label = 'Technician Assigned (Awaiting Selection)';
      nextActionLabel = 'Select Service Flow';
    } else if (repair.service_flow === 'OnsiteRepair') {
      label = 'Technician En Route';
      nextActionLabel = 'Begin Diagnostics';
    } else {
      label = 'Technician Assigned (Awaiting Pickup)';
      nextActionLabel = 'Dispatch Courier';
    }
  } else if (status === 'Pickup Assigned') {
    label = 'Courier En Route for Pickup';
    isUnderDelivery = true;
  } else if (status === 'Laptop Picked') {
    label = 'Device Collected (En Route to Lab)';
    isUnderDelivery = true;
  } else if (status === 'Diagnosis') {
    label = 'Under Diagnosis';
    isUnderRepair = true;
  } else if (status === 'Repairing') {
    label = 'Under Repair';
    isUnderRepair = true;
  } else if (status === 'Testing') {
    label = 'QC Testing';
    isUnderRepair = true;
    if (repair.service_flow === 'OnsiteRepair') {
      nextActionLabel = 'QC Passed: Hand Over To Customer';
    } else {
      nextActionLabel = 'QC Passed: Dispatch Return Courier';
    }
  } else if (status === 'Returning') {
    label = 'Courier En Route for Return';
    isUnderDelivery = true;
  } else if (status === 'Delivered') {
    label = 'Device Delivered (Awaiting Settlement)';
    if (repair.payment_status !== 'Paid') {
      isAwaitingPayment = true;
      nextActionLabel = 'Awaiting Payment Settlement';
    } else {
      nextActionLabel = 'Close Repair Order';
    }
  }

  return {
    state,
    label,
    isTerminal,
    isAwaitingPayment,
    nextActionLabel,
    isUnderRepair,
    isUnderDelivery
  };
}
