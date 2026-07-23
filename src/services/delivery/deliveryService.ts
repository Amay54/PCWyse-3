import type { DeliveryProvider, DispatchDeliveryParams, DispatchDeliveryResult } from './types';
import { internalDeliveryProvider } from './providers/InternalDeliveryProvider';
import { nimbusDeliveryProvider } from './providers/NimbusDeliveryProvider';

export class DeliveryService {
  private activeProvider: DeliveryProvider;

  constructor(provider: DeliveryProvider = internalDeliveryProvider) {
    this.activeProvider = provider;
  }

  setProvider(providerName: 'internal' | 'nimbus') {
    if (providerName === 'nimbus') {
      this.activeProvider = nimbusDeliveryProvider;
    } else {
      this.activeProvider = internalDeliveryProvider;
    }
  }

  getProviderName(): string {
    return this.activeProvider.name;
  }

  async dispatchDelivery(params: DispatchDeliveryParams): Promise<DispatchDeliveryResult> {
    return this.activeProvider.dispatchDelivery(params);
  }

  async acceptDeliveryOffer(offerId: string, partnerId: string): Promise<{ success: boolean; error?: string }> {
    return this.activeProvider.acceptDeliveryOffer(offerId, partnerId);
  }

  async updateDeliveryStatus(assignmentId: string, status: string): Promise<{ success: boolean; error?: string }> {
    return this.activeProvider.updateDeliveryStatus(assignmentId, status);
  }
}

export const deliveryService = new DeliveryService(internalDeliveryProvider);
