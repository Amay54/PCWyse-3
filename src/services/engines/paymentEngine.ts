/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';

export type PaymentStatus = 'Pending' | 'Paid' | 'Failed' | 'Refunded';

export interface PayoutBreakdown {
  technicianAmount: number;
  platformAmount: number;
  gstAmount: number;
  total: number;
}

export interface ReconcileResult {
  invoiceId: string;
  dbStatus: string;
  gatewayStatus: string;
  isMatched: boolean;
}

export interface RazorpayOrderResult {
  success: boolean;
  order_id?: string;
  amount?: number;
  currency?: string;
  error?: string;
}

/**
 * Payment Engine
 *
 * Responsibilities:
 * - Payment status updates and database invoice records mapping.
 * - Razorpay Checkout SDK loading.
 * - Razorpay Order creation via Supabase Edge Function (server-side — Secret Key never in frontend).
 * - Payment verification delegated to Edge Function (HMAC SHA256 on backend only).
 * - Refunds calculation logic based on status.
 * - Technician payout splits.
 * - Escrow holding/release placeholders.
 * - Transaction data reconciliation.
 *
 * SECURITY RULES (enforced here):
 * - Frontend NEVER calls api.razorpay.com directly.
 * - Secret Key NEVER stored in frontend code or env vars exposed to browser.
 * - HMAC SHA256 signature verification ONLY happens in Supabase Edge Function.
 *
 * Dependencies:
 * - Supabase Client (for Edge Function invocation and DB updates)
 * - Razorpay Checkout SDK (loaded dynamically from checkout.razorpay.com)
 */
export const paymentEngine = {
  /**
   * Dynamically loads the Razorpay Checkout SDK script if not already present.
   * Loads from official CDN — checkout.razorpay.com only. Never api.razorpay.com.
   */
  loadRazorpayScript(): Promise<boolean> {
    return new Promise((resolve) => {
      if ((window as any).Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  },

  /**
   * Creates a Razorpay Order via Supabase Edge Function (server-side).
   *
   * Architecture:
   *   Frontend → Supabase Edge Function (create-razorpay-order)
   *            → Razorpay API (api.razorpay.com) [backend only]
   *            → returns { order_id, amount, currency }
   *   Frontend → new Razorpay({ order_id }) → Checkout modal opens
   *
   * The Secret Key NEVER leaves the Edge Function.
   */
  async createOrderViaEdgeFunction(
    amountInRupees: number,
    repairRequestId: string,
  ): Promise<RazorpayOrderResult> {
    try {
      const { data, error } = await supabase.functions.invoke('create-razorpay-order', {
        body: {
          amount: amountInRupees,
          currency: 'INR',
          repair_request_id: repairRequestId,
          receipt: `pcwyse_${repairRequestId.slice(0, 16)}`,
        },
      });

      if (error) throw error;
      if (!data?.success) {
        return { success: false, error: data?.error || 'Edge Function returned failure' };
      }

      return {
        success: true,
        order_id: data.order_id,
        amount: data.amount,
        currency: data.currency,
      };
    } catch (err: any) {
      console.error('[paymentEngine] createOrderViaEdgeFunction failed:', err.message);
      return { success: false, error: err.message || 'Order creation failed' };
    }
  },

  /**
   * Sends payment details to the backend Edge Function for HMAC SHA256 verification.
   * Signature verification NEVER happens in React — backend only.
   */
  async verifyPaymentViaEdgeFunction(params: {
    razorpay_payment_id: string;
    razorpay_order_id: string;
    razorpay_signature: string;
    repair_request_id: string;
    amount: number;
    user_id?: string;
  }): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const { data, error } = await supabase.functions.invoke('verify-razorpay-payment', {
        body: params,
      });

      if (error) throw error;
      if (data?.error) return { success: false, error: data.error };

      return { success: true, message: data?.message };
    } catch (err: any) {
      console.error('[paymentEngine] verifyPaymentViaEdgeFunction failed:', err.message);
      return { success: false, error: err.message || 'Payment verification failed' };
    }
  },

  /**
   * Updates payment record status in database.
   */
  async updatePaymentStatus(
    repairRequestId: string,
    status: PaymentStatus,
    paymentId?: string,
    orderId?: string,
    signature?: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await (supabase.from('payments') as any)
        .update({
          payment_status: status,
          razorpay_payment_id: paymentId || null,
          razorpay_order_id: orderId || null,
          razorpay_signature: signature || null,
          provider_reference: paymentId || null,
          updated_at: new Date().toISOString(),
        })
        .eq('repair_request_id', repairRequestId);

      if (error) throw error;
      return { success: true };
    } catch (err: any) {
      console.error('Payment record update failed:', err);
      return { success: false, error: err.message || 'Database error' };
    }
  },

  /**
   * Calculates eligible refund amounts based on cancellations at different lifecycle stages.
   * - Awaiting pickup: 100% refund.
   * - Diagnosing device: 50% refund (surcharges apply).
   * - Under active repairs: 0% refund.
   */
  calculateRefund(amountPaid: number, repairStatus: string): number {
    switch (repairStatus) {
      case 'Submitted':
      case 'Accepted':
        return amountPaid; // 100% refund
      case 'Diagnosis':
        return Math.round(amountPaid * 0.5 * 100) / 100; // 50% refund
      case 'Repairing':
      case 'Testing':
      case 'Completed':
      default:
        return 0.0; // No refund
    }
  },

  /**
   * Calculates payouts splits between technician queue and platform share.
   * Platform takes 20% of subtotal; technician gets 80%.
   */
  calculatePayout(subtotal: number, gstAmount: number): PayoutBreakdown {
    const technicianAmount = Math.round(subtotal * 0.8 * 100) / 100;
    const platformAmount = Math.round(subtotal * 0.2 * 100) / 100;

    return {
      technicianAmount,
      platformAmount,
      gstAmount,
      total: Math.round((technicianAmount + platformAmount + gstAmount) * 100) / 100,
    };
  },

  /**
   * Escrow lock placeholder.
   */
  holdInEscrow(repairId: string): void {
    console.log(`[Escrow Engine] Funds locked in escrow for repair request #${repairId}`);
  },

  /**
   * Escrow release payout helper.
   */
  releaseEscrow(repairId: string, technicianId: string): void {
    console.log(`[Escrow Engine] Escrow released. Funds dispatched to Technician(${technicianId}) for Repair(${repairId})`);
  },

  /**
   * Reconciles database logs against payment gateway lists.
   */
  reconcileTransactions(
    dbPayments: Array<{ id: string; payment_status: string; amount: number }>,
    gatewayLogs: Array<{ invoiceId: string; status: string; amount: number }>
  ): ReconcileResult[] {
    return dbPayments.map((inv) => {
      const match = gatewayLogs.find((g) => g.invoiceId === inv.id);
      const isMatched = match ? match.status === inv.payment_status && match.amount === inv.amount : false;
      return {
        invoiceId: inv.id,
        dbStatus: inv.payment_status,
        gatewayStatus: match ? match.status : 'not_found',
        isMatched,
      };
    });
  },
};

export default paymentEngine;
