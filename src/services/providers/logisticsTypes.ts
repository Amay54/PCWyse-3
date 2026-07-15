/* eslint-disable @typescript-eslint/no-explicit-any */

export interface LogisticsJobRequest {
  repairId: string;
  pickupAddress: {
    address_line: string;
    landmark?: string;
    city: string;
    state: string;
    pincode: string;
    latitude: number;
    longitude: number;
  };
  dropoffAddress: {
    address_line: string;
    landmark?: string;
    city: string;
    state: string;
    pincode: string;
    latitude: number;
    longitude: number;
  };
  priority: 'Normal' | 'Express' | 'Emergency';
  brand: string;
  model: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  technicianId?: string;
  technicianShopName?: string;
}

export interface LogisticsJobResult {
  success: boolean;
  trackingId?: string;
  carrierName: string;
  estimatedCost?: number;
  estimatedETAMinutes?: number;
  providerResponse?: any;
  error?: string;
}

export interface LogisticsTrackingEvent {
  status: string;
  remarks: string;
  timestamp: string;
}

export interface UnifiedTrackingModel {
  trackingId: string;
  provider: string;
  status: string;
  latitude?: number;
  longitude?: number;
  eta?: string;
  updatedAt: string;
  speed?: number;
  heading?: number;
  accuracy?: number;
  events: LogisticsTrackingEvent[];
}

export interface LogisticsProvider {
  id: string;
  name: string;
  
  assignJob(request: LogisticsJobRequest): Promise<LogisticsJobResult>;
  cancelJob(repairId: string, trackingId: string): Promise<boolean>;
  trackShipment(trackingId: string): Promise<UnifiedTrackingModel>;
  estimateCost(request: LogisticsJobRequest): Promise<{ cost: number; providerFee: number; tax: number }>;
  estimateETA(request: LogisticsJobRequest): Promise<number>; // returns minutes
  
  generateLabel?(trackingId: string): Promise<{ labelUrl: string }>;
  supportsCOD(): boolean;
  supportsInsurance(): boolean;
  supportsReversePickup(): boolean;
  syncWebhook?(payload: any): Promise<void>;
  completeDelivery?(trackingId: string): Promise<void>;
}
