/* eslint-disable @typescript-eslint/no-unused-vars */
import type { LogisticsProvider, LogisticsJobRequest, LogisticsJobResult, UnifiedTrackingModel } from './logisticsTypes';

/**
 * Porter Logistics Provider Adapter (Placeholder Mock)
 * TODO: Integrate Porter API. Read credentials from secure vault.
 */
export class PorterProvider implements LogisticsProvider {
  id = 'porter';
  name = 'Porter Logistics';

  async assignJob(_request: LogisticsJobRequest): Promise<LogisticsJobResult> {
    throw new Error('[Porter] assignJob not implemented. API credentials missing.');
  }

  async cancelJob(_repairId: string, _trackingId: string): Promise<boolean> {
    throw new Error('[Porter] cancelJob not implemented.');
  }

  async trackShipment(_trackingId: string): Promise<UnifiedTrackingModel> {
    throw new Error('[Porter] trackShipment not implemented.');
  }

  async estimateCost(_request: LogisticsJobRequest): Promise<{ cost: number; providerFee: number; tax: number }> {
    return { cost: 60.00, providerFee: 50.00, tax: 10.00 };
  }

  async estimateETA(_request: LogisticsJobRequest): Promise<number> {
    return 120;
  }

  supportsCOD(): boolean {
    return true;
  }

  supportsInsurance(): boolean {
    return false;
  }

  supportsReversePickup(): boolean {
    return false;
  }
}
export default PorterProvider;
