/* eslint-disable @typescript-eslint/no-unused-vars */
import type { LogisticsProvider, LogisticsJobRequest, LogisticsJobResult, UnifiedTrackingModel } from './logisticsTypes';

/**
 * Shadowfax Logistics Provider Adapter (Placeholder Mock)
 * TODO: Integrate Shadowfax API. Read credentials from secure vault.
 */
export class ShadowfaxProvider implements LogisticsProvider {
  id = 'shadowfax';
  name = 'Shadowfax Logistics';

  async assignJob(_request: LogisticsJobRequest): Promise<LogisticsJobResult> {
    throw new Error('[Shadowfax] assignJob not implemented. API credentials missing.');
  }

  async cancelJob(_repairId: string, _trackingId: string): Promise<boolean> {
    throw new Error('[Shadowfax] cancelJob not implemented.');
  }

  async trackShipment(_trackingId: string): Promise<UnifiedTrackingModel> {
    throw new Error('[Shadowfax] trackShipment not implemented.');
  }

  async estimateCost(_request: LogisticsJobRequest): Promise<{ cost: number; providerFee: number; tax: number }> {
    return { cost: 40.00, providerFee: 33.00, tax: 7.00 };
  }

  async estimateETA(_request: LogisticsJobRequest): Promise<number> {
    return 150;
  }

  supportsCOD(): boolean {
    return true;
  }

  supportsInsurance(): boolean {
    return false;
  }

  supportsReversePickup(): boolean {
    return true;
  }
}
export default ShadowfaxProvider;
