// Supabase Edge Function: create-razorpay-order
// Creates a Razorpay Order server-side using Secret Key
// Frontend calls this FIRST, gets order_id, THEN opens Checkout
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { amount, currency = 'INR', repair_request_id, receipt } = await req.json();

    if (!amount || !repair_request_id) {
      return new Response(
        JSON.stringify({ success: false, error: 'amount and repair_request_id are required' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      );
    }

    // Secret Key — ONLY available server-side, never exposed to frontend
    const keyId     = Deno.env.get('RAZORPAY_KEY_ID')     || 'rzp_test_TIYngr6b5EQzDL';
    const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET')  || '6UayZlz2qG4zF3mnmp1BioRg';

    // Amount must be in paise (INR × 100)
    const amountInPaise = Math.round(Number(amount) * 100);

    // Create order via Razorpay Orders API (server-to-server)
    const credentials = btoa(`${keyId}:${keySecret}`);
    const razorpayRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Basic ${credentials}`,
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency,
        receipt: receipt || `rcpt_${repair_request_id.slice(0, 20)}`,
        notes: {
          repair_request_id,
        },
      }),
    });

    const order = await razorpayRes.json();

    if (!razorpayRes.ok) {
      console.error('[create-razorpay-order] Razorpay API error:', order);
      return new Response(
        JSON.stringify({ success: false, error: order.error?.description || 'Razorpay order creation failed' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
      );
    }

    // Return ONLY what the frontend needs — never expose secret key
    return new Response(
      JSON.stringify({
        success: true,
        order_id: order.id,
        amount: order.amount,
        currency: order.currency,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );

  } catch (error) {
    console.error('[create-razorpay-order] Unexpected error:', error);
    return new Response(
      JSON.stringify({ success: false, error: error.message || 'Internal server error' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
