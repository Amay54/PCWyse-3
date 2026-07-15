/* eslint-disable @typescript-eslint/no-unused-vars */
import type { LogisticsProvider, LogisticsJobRequest, LogisticsJobResult, UnifiedTrackingModel } from './logisticsTypes';

/**
 * DTDC Logistics Provider Adapter (Placeholder Mock)
 * TODO: Integrate DTDC API. Read credentials from secure vault.
 */
export class DtdcProvider implements LogisticsProvider {
  id = 'dtdc';
  name = 'DTDC Courier';

  async assignJob(_request: LogisticsJobRequest): Promise<LogisticsJobResult> {
    throw new Error('[DTDC] assignJob not implemented. API credentials missing.');
  }

  async cancelJob(_repairId: string, _trackingId: string): Promise<boolean> {
    throw new Error('[DTDC] cancelJob not implemented.');
  }

  async trackShipment(_trackingId: string): Promise<UnifiedTrackingModel> {
    throw new Error('[DTDC] trackShipment not implemented.');
  }

  async estimateCost(_request: LogisticsJobRequest): Promise<{ cost: number; providerFee: number; tax: number }> {
    return { cost: 35.00, providerFee: 29.00, tax: 6.00 };
  }

  async estimateETA(_request: LogisticsJobRequest): Promise<number> {
    return 180;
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
export default DtdcProvider;
