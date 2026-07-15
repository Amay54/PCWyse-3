export interface NotificationTemplate {
  title: string;
  message: string;
}

export const customerTemplates = {
  repairSubmitted: (id: string): NotificationTemplate => ({
    title: 'Repair Request Logged',
    message: `Your laptop repair request #${id.slice(0, 8)} has been received and added to the diagnostics queue.`,
  }),
  technicianAssigned: (id: string): NotificationTemplate => ({
    title: 'Technician Dispatched',
    message: `A PCWyse technician has been assigned to inspect repair #${id.slice(0, 8)}.`,
  }),
  diagnosed: (id: string): NotificationTemplate => ({
    title: 'Diagnosis Report Ready',
    message: `Inspection complete for request #${id.slice(0, 8)}. Action is required to review quotes and approve.`,
  }),
  repaired: (id: string): NotificationTemplate => ({
    title: 'Device Repaired',
    message: `Repair complete for device #${id.slice(0, 8)}. Please review invoice charges and complete payment.`,
  }),
  deliveryStarted: (id: string): NotificationTemplate => ({
    title: 'Out for Delivery',
    message: `Your laptop for order #${id.slice(0, 8)} is in transit and on its way back to your address.`,
  }),
  completed: (id: string): NotificationTemplate => ({
    title: 'Service Completed',
    message: `Your device #${id.slice(0, 8)} has been safely delivered. Thank you for choosing PCWyse.`,
  }),
  cancellationRequested: (id: string): NotificationTemplate => ({
    title: 'Cancellation Pending Approval',
    message: `Your cancellation request for repair #${id.slice(0, 8)} is awaiting administrator approval.`,
  }),
  cancelled: (id: string): NotificationTemplate => ({
    title: 'Order Cancelled',
    message: `Your repair request #${id.slice(0, 8)} has been cancelled.`,
  }),
  refundStatusUpdate: (id: string, status: string): NotificationTemplate => ({
    title: 'Refund Status Update',
    message: `Refund status for repair #${id.slice(0, 8)}: ${status}.`,
  }),
};
