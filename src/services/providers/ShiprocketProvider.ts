/* eslint-disable @typescript-eslint/no-unused-vars */
import type { LogisticsProvider, LogisticsJobRequest, LogisticsJobResult, UnifiedTrackingModel } from './logisticsTypes';

/**
 * Shiprocket Logistics Provider Adapter (Placeholder Mock)
 * TODO: Integrate Shiprocket API. Read credentials from secure vault.
 */
export class ShiprocketProvider implements LogisticsProvider {
  id = 'shiprocket';
  name = 'Shiprocket Express';

  async assignJob(_request: LogisticsJobRequest): Promise<LogisticsJobResult> {
    // API integration disabled at this stage. Throwing Not Implemented.
    throw new Error('[Shiprocket] assignJob not implemented. API credentials missing.');
  }

  async cancelJob(_repairId: string, _trackingId: string): Promise<boolean> {
    throw new Error('[Shiprocket] cancelJob not implemented.');
  }

  async trackShipment(_trackingId: string): Promise<UnifiedTrackingModel> {
    throw new Error('[Shiprocket] trackShipment not implemented.');
  }

  async estimateCost(_request: LogisticsJobRequest): Promise<{ cost: number; providerFee: number; tax: number }> {
    return { cost: 45.00, providerFee: 38.00, tax: 7.00 }; // placeholder TODO cost
  }

  async estimateETA(_request: LogisticsJobRequest): Promise<number> {
    return 180; // placeholder 3 hours
  }

  supportsCOD(): boolean {
    return true;
  }

  supportsInsurance(): boolean {
    return true;
  }

  supportsReversePickup(): boolean {
    return true;
  }
}
export default ShiprocketProvider;
