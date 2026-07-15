/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';
import type { LogisticsProvider, LogisticsJobRequest, LogisticsJobResult, UnifiedTrackingModel } from './logisticsTypes';
import { geoService } from '../engines/geoService';
import { otpEngine } from '../engines/otpEngine';

export class InternalProvider implements LogisticsProvider {
  id = 'internal';
  name = 'PCWyse Internal Delivery';

  async assignJob(request: LogisticsJobRequest): Promise<LogisticsJobResult> {
    try {
      // 1. Fetch nearest eligible delivery partner from GeoService
      const partners = await geoService.searchNearestEligibleDeliveryPartners({
        sourceLocation: { lat: request.pickupAddress.latitude, lng: request.pickupAddress.longitude },
        targetLocation: { lat: request.dropoffAddress.latitude, lng: request.dropoffAddress.longitude }
      });

      if (partners.length === 0) {
        return {
          success: false,
          carrierName: this.name,
          error: 'No active online delivery partners available within operating radius.'
        };
      }

      const nearestPartner = partners[0];

      // 2. Query repair status to determine leg direction
      const { data: repair, error: repErr } = await (supabase
        .from('repair_requests') as any)
        .select('repair_status')
        .eq('id', request.repairId)
        .maybeSingle();

      if (repErr) throw repErr;

      const isReturnLeg = repair && repair.repair_status === 'Ready for Delivery';
      const repairNextStatus = isReturnLeg ? 'Returning' : 'Pickup Assigned';
      const assignmentNextStatus = isReturnLeg ? 'CollectFromTechnician' : 'Assigned';

      // 3. Perform atomic lock on repair request
      const { data: updatedRepair, error: updateErr } = await (supabase
        .from('repair_requests') as any)
        .update({
          delivery_partner_id: nearestPartner.id,
          repair_status: repairNextStatus,
          updated_at: new Date().toISOString()
        })
        .eq('id', request.repairId)
        .is('delivery_partner_id', null)
        .select()
        .maybeSingle();

      if (updateErr) throw updateErr;
      if (!updatedRepair) {
        return {
          success: false,
          carrierName: this.name,
          error: 'Logistics job already claimed or locked.'
        };
      }

      // 4. Generate secure OTPs and store SHA-256 hashes
      const pickupOtpObj = otpEngine.generateOtp();
      const deliveryOtpObj = otpEngine.generateOtp();
      const hashedPickupOtp = await otpEngine.hashOtp(pickupOtpObj.code);
      const hashedDeliveryOtp = await otpEngine.hashOtp(deliveryOtpObj.code);

      // 5. Estimate transit cost and ETA details
      const distance = geoService.calculateDistance(
        { lat: request.pickupAddress.latitude, lng: request.pickupAddress.longitude },
        { lat: request.dropoffAddress.latitude, lng: request.dropoffAddress.longitude }
      );
      const eta = geoService.estimateETAMinutes(distance);
      const { cost, providerFee, tax } = await this.estimateCost(request);

      // 6. Insert delivery assignment record into DB
      const { data: assignment, error: insertErr } = await (supabase
        .from('delivery_assignments') as any)
        .insert({
          repair_request_id: request.repairId,
          delivery_partner_id: nearestPartner.id,
          provider: this.id,
          pickup_otp: hashedPickupOtp,
          delivery_otp: hashedDeliveryOtp,
          status: assignmentNextStatus,
          otp_attempts: 0,
          otp_locked: false,
          pickup_eta: new Date(Date.now() + eta * 60000).toISOString(),
          shipping_cost: cost,
          provider_fee: providerFee,
          platform_margin: cost - providerFee - tax,
          customer_charge: cost,
          otp_logs: [
            {
              event: 'generated',
              timestamp: new Date().toISOString(),
              pickup_expires_at: pickupOtpObj.expiresAt,
              delivery_expires_at: deliveryOtpObj.expiresAt
            }
          ]
        })
        .select()
        .maybeSingle();

      if (insertErr) throw insertErr;

      // 7. Log timeline history records
      await (supabase
        .from('repair_status_history') as any)
        .insert({
          repair_request_id: request.repairId,
          status: assignmentNextStatus,
          remarks: isReturnLeg
            ? `Logistics returning leg initiated. Assigned automatically to nearest courier ${nearestPartner.profile.full_name} via ${this.name}.`
            : `Logistics pickup leg initiated. Assigned automatically to nearest courier ${nearestPartner.profile.full_name} via ${this.name}.`,
          changed_by: nearestPartner.id
        });

      // 8. Insert notifications for all participants
      const notifications = [
        (supabase.from('notifications') as any).insert({
          user_id: nearestPartner.id,
          title: 'New Delivery Assigned',
          message: `You have been automatically assigned to a new repair delivery. Brand: ${request.brand}, Model: ${request.model}.`,
          notification_type: 'System',
          is_read: false
        }),
        (supabase.from('notifications') as any).insert({
          user_id: request.customerId,
          title: 'Delivery Partner Assigned',
          message: `Your courier is ${nearestPartner.profile.full_name}. Pickup Verification OTP code is: ${pickupOtpObj.code} (Expires in 10 minutes).`,
          notification_type: 'System',
          is_read: false
        })
      ];

      if (request.technicianId) {
        notifications.push(
          (supabase.from('notifications') as any).insert({
            user_id: request.technicianId,
            title: 'Delivery Courier Dispatched',
            message: `Delivery partner ${nearestPartner.profile.full_name} is incoming to handle device logistics.`,
            notification_type: 'System',
            is_read: false
          })
        );
      }

      await Promise.all(notifications);

      return {
        success: true,
        trackingId: assignment.id,
        carrierName: this.name,
        estimatedCost: cost,
        estimatedETAMinutes: eta,
        providerResponse: assignment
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

      // Fetch tracking events logs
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
    
    // Flat delivery fee: $15.00 + Distance bonus $1.50 per KM
    const providerFee = 15.00 + (distance * 1.5);
    const tax = providerFee * 0.18; // 18% GST
    const platformMargin = 5.00; // Flat platform commission margin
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
