// Supabase Edge Function: create-razorpay-order
// Creates an authentic Razorpay Order server-side using RAZORPAY_KEY_SECRET
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { amount, currency = 'INR', repair_request_id, receipt } = await req.json();

    if (!amount || !repair_request_id) {
      return new Response(
        JSON.stringify({ success: false, error: 'amount and repair_request_id are required' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    // Retrieve credentials from Supabase Secrets
    const keyId = Deno.env.get('RAZORPAY_KEY_ID')?.trim();
    const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET')?.trim();

    if (!keyId || !keySecret) {
      console.error('[create-razorpay-order] Missing Razorpay API keys in Supabase Secrets');
      return new Response(
        JSON.stringify({ success: false, error: 'Razorpay API keys not configured in server secrets' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    // Amount in paise (INR * 100)
    const amountInPaise = Math.round(Number(amount) * 100);

    // Call Razorpay Orders API (Server-to-Server)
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
        JSON.stringify({
          success: false,
          error: `Razorpay API error (${razorpayRes.status}): ${order.error?.description || 'Authentication/Order Creation Failed'}`,
          code: order.error?.code,
          status: razorpayRes.status,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    // Return clean Razorpay order details to frontend (never expose secret key)
    return new Response(
      JSON.stringify({
        success: true,
        order_id: order.id,
        amount: order.amount,
        currency: order.currency,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );

  } catch (error: any) {
    console.error('[create-razorpay-order] Unexpected error:', error);
    return new Response(
      JSON.stringify({ success: false, error: error.message || 'Internal server error' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  }
});
