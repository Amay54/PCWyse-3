/* eslint-disable @typescript-eslint/no-unused-vars */
import type { LogisticsProvider, LogisticsJobRequest, LogisticsJobResult, UnifiedTrackingModel } from './logisticsTypes';

/**
 * Delhivery Logistics Provider Adapter (Placeholder Mock)
 * TODO: Integrate Delhivery API. Read credentials from secure vault.
 */
export class DelhiveryProvider implements LogisticsProvider {
  id = 'delhivery';
  name = 'Delhivery Cargo';

  async assignJob(_request: LogisticsJobRequest): Promise<LogisticsJobResult> {
    throw new Error('[Delhivery] assignJob not implemented. API credentials missing.');
  }

  async cancelJob(_repairId: string, _trackingId: string): Promise<boolean> {
    throw new Error('[Delhivery] cancelJob not implemented.');
  }

  async trackShipment(_trackingId: string): Promise<UnifiedTrackingModel> {
    throw new Error('[Delhivery] trackShipment not implemented.');
  }

  async estimateCost(_request: LogisticsJobRequest): Promise<{ cost: number; providerFee: number; tax: number }> {
    return { cost: 50.00, providerFee: 42.00, tax: 8.00 };
  }

  async estimateETA(_request: LogisticsJobRequest): Promise<number> {
    return 240; // 4 hours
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
export default DelhiveryProvider;
