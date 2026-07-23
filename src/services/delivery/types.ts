export interface DeliveryLocation {
  lat: number;
  lng: number;
  addressLine?: string;
  city?: string;
  postalCode?: string;
}

export interface DispatchDeliveryParams {
  repairId: string;
  sourceLocation: DeliveryLocation;
  targetLocation: DeliveryLocation;
  pickupAddressId?: string;
  technicianId?: string;
  isReturnLeg?: boolean;
}

export interface DispatchDeliveryResult {
  success: boolean;
  providerName: string;
  assignmentId?: string;
  offerId?: string;
  trackingUrl?: string;
  error?: string;
}

export interface DeliveryProvider {
  name: string;
  dispatchDelivery(params: DispatchDeliveryParams): Promise<DispatchDeliveryResult>;
  acceptDeliveryOffer(offerId: string, partnerId: string): Promise<{ success: boolean; error?: string }>;
  updateDeliveryStatus(assignmentId: string, status: string): Promise<{ success: boolean; error?: string }>;
}
