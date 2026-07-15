import type { NotificationTemplate } from '../customer/repairTemplates';

export const deliveryTemplates = {
  dispatchRequest: (id: string, pickupAddress: string): NotificationTemplate => ({
    title: 'New Dispatch Assignment',
    message: `Delivery dispatch request active for repair #${id.slice(0, 8)}. Pickup location: ${pickupAddress}.`,
  }),
  transitHandover: (id: string): NotificationTemplate => ({
    title: 'Transit Handover Confirmed',
    message: `Handover successful for device #${id.slice(0, 8)}. Please proceed with routing delivery.`,
  }),
  deliveryCancelledByCustomer: (id: string): NotificationTemplate => ({
    title: 'Delivery Cancelled by Customer',
    message: `The delivery assignment for repair #${id.slice(0, 8)} has been cancelled by the customer.`,
  }),
  cancellationApproved: (id: string): NotificationTemplate => ({
    title: 'Cancellation Approved',
    message: `Your cancellation request for delivery #${id.slice(0, 8)} has been approved.`,
  }),
};
