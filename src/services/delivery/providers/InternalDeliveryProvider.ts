import { assignmentEngine } from '@/services/engines/assignmentEngine';
import type { DeliveryProvider, DispatchDeliveryParams, DispatchDeliveryResult } from '../types';

export class InternalDeliveryProvider implements DeliveryProvider {
  readonly name = 'InternalLogisticsEngine';

  async dispatchDelivery(params: DispatchDeliveryParams): Promise<DispatchDeliveryResult> {
    try {
      await assignmentEngine.autoDispatchDeliveryPartners(params.repairId);
      return {
        success: true,
        providerName: this.name,
      };
    } catch (err: any) {
      return {
        success: false,
        providerName: this.name,
        error: err.message || 'Internal logistics dispatch failed.',
      };
    }
  }

  /**
   * Accept a delivery offer by its ID.
   * Delegates to assignmentEngine.claimDeliveryOffer which performs the
   * atomic lock, OTP generation, assignment insert, and notifications.
   * The partnerId is already embedded in the offer row; no need to pass it.
   */
  async acceptDeliveryOffer(offerId: string, _partnerId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const result = await assignmentEngine.claimDeliveryOffer(offerId);
      return result;
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to accept delivery offer.' };
    }
  }

  async updateDeliveryStatus(assignmentId: string, status: string): Promise<{ success: boolean; error?: string }> {
    try {
      const result = await assignmentEngine.updateDeliveryStatus(assignmentId, status as any);
      return result;
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to update delivery status.' };
    }
  }
}

export const internalDeliveryProvider = new InternalDeliveryProvider();
