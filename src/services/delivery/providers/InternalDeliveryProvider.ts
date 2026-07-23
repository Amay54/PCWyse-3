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

  async acceptDeliveryOffer(offerId: string, partnerId: string): Promise<{ success: boolean; error?: string }> {
    try {
      await assignmentEngine.acceptDeliveryOffer(offerId, partnerId);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to accept delivery offer.' };
    }
  }

  async updateDeliveryStatus(assignmentId: string, status: string): Promise<{ success: boolean; error?: string }> {
    try {
      await assignmentEngine.updateDeliveryStatus(assignmentId, status as any);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to update delivery status.' };
    }
  }
}

export const internalDeliveryProvider = new InternalDeliveryProvider();
