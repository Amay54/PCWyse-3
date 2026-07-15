/* eslint-disable @typescript-eslint/no-unused-vars */
import type { LogisticsProvider, LogisticsJobRequest, LogisticsJobResult, UnifiedTrackingModel } from './logisticsTypes';

/**
 * Borzo Logistics Provider Adapter (Placeholder Mock)
 * TODO: Integrate Borzo API. Read credentials from secure vault.
 */
export class BorzoProvider implements LogisticsProvider {
  id = 'borzo';
  name = 'Borzo Courier';

  async assignJob(_request: LogisticsJobRequest): Promise<LogisticsJobResult> {
    throw new Error('[Borzo] assignJob not implemented. API credentials missing.');
  }

  async cancelJob(_repairId: string, _trackingId: string): Promise<boolean> {
    throw new Error('[Borzo] cancelJob not implemented.');
  }

  async trackShipment(_trackingId: string): Promise<UnifiedTrackingModel> {
    throw new Error('[Borzo] trackShipment not implemented.');
  }

  async estimateCost(_request: LogisticsJobRequest): Promise<{ cost: number; providerFee: number; tax: number }> {
    return { cost: 30.00, providerFee: 25.00, tax: 5.00 };
  }

  async estimateETA(_request: LogisticsJobRequest): Promise<number> {
    return 90;
  }

  supportsCOD(): boolean {
    return false;
  }

  supportsInsurance(): boolean {
    return false;
  }

  supportsReversePickup(): boolean {
    return false;
  }
}
export default BorzoProvider;
