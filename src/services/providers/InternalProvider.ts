/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';
import type { LogisticsProvider, LogisticsJobRequest, LogisticsJobResult, UnifiedTrackingModel } from './logisticsTypes';
import { geoService } from '../engines/geoService';
import { assignmentEngine } from '../engines/assignmentEngine';

export class InternalProvider implements LogisticsProvider {
  id = 'internal';
  name = 'PCWyse Internal Delivery';

  async assignJob(request: LogisticsJobRequest): Promise<LogisticsJobResult> {
    try {
      // Trigger the smart delivery dispatch loop containing radius expansion
      await assignmentEngine.autoDispatchDeliveryPartners(request.repairId);
      return {
        success: true,
        carrierName: this.name,
        estimatedCost: 25.00
      };
    } catch (err: any) {
      return {
        success: false,
        carrierName: this.name,
        error: err.message || 'Failed to dispatch internal logistics job.'
      };
    }
  }

  async cancelJob(_repairId: string, trackingId: string): Promise<boolean> {
    try {
      const { error } = await (supabase
        .from('delivery_assignments') as any)
        .update({
          status: 'Cancelled',
          updated_at: new Date().toISOString()
        })
        .eq('id', trackingId);

      if (error) throw error;
      return true;
    } catch {
      return false;
    }
  }

  async trackShipment(trackingId: string): Promise<UnifiedTrackingModel> {
    try {
      const { data: assignment, error } = await (supabase
        .from('delivery_assignments') as any)
        .select(`
          *,
          repair:repair_request_id(brand, model),
          partner:delivery_partner_id(latitude, longitude, updated_at)
        `)
        .eq('id', trackingId)
        .maybeSingle();

      if (error || !assignment) throw new Error('Shipment tracking ID not found.');

      const { data: history } = await (supabase
        .from('repair_status_history') as any)
        .select('*')
        .eq('repair_request_id', assignment.repair_request_id)
        .order('created_at', { ascending: true });

      const events = (history || []).map((h: any) => ({
        status: h.status,
        remarks: h.remarks,
        timestamp: h.created_at
      }));

      return {
        trackingId: assignment.id,
        provider: this.id,
        status: assignment.status,
        latitude: assignment.partner?.latitude,
        longitude: assignment.partner?.longitude,
        eta: assignment.pickup_eta || assignment.delivery_eta,
        updatedAt: assignment.updated_at,
        events
      };
    } catch (err: any) {
      throw new Error(`[Internal Logistics] Track failed: ${err.message}`, { cause: err });
    }
  }

  async estimateCost(request: LogisticsJobRequest): Promise<{ cost: number; providerFee: number; tax: number }> {
    const distance = geoService.calculateDistance(
      { lat: request.pickupAddress.latitude, lng: request.pickupAddress.longitude },
      { lat: request.dropoffAddress.latitude, lng: request.dropoffAddress.longitude }
    );
    
    const providerFee = 15.00 + (distance * 1.5);
    const tax = providerFee * 0.18;
    const platformMargin = 5.00;
    const cost = providerFee + tax + platformMargin;

    return {
      cost: parseFloat(cost.toFixed(2)),
      providerFee: parseFloat(providerFee.toFixed(2)),
      tax: parseFloat(tax.toFixed(2))
    };
  }

  async estimateETA(request: LogisticsJobRequest): Promise<number> {
    const distance = geoService.calculateDistance(
      { lat: request.pickupAddress.latitude, lng: request.pickupAddress.longitude },
      { lat: request.dropoffAddress.latitude, lng: request.dropoffAddress.longitude }
    );
    return geoService.estimateETAMinutes(distance);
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
export default InternalProvider;
