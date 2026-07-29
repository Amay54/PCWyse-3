// Supabase Edge Function: verify-razorpay-payment
// Performs server-side HMAC SHA256 signature verification for Razorpay payments
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, repair_request_id, amount, user_id } = await req.json();

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !repair_request_id) {
      return new Response(
        JSON.stringify({ success: false, error: 'Missing required parameters for payment verification' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    const secretKey = Deno.env.get('RAZORPAY_KEY_SECRET')?.trim();

    if (!secretKey) {
      console.error('[verify-razorpay-payment] Missing RAZORPAY_KEY_SECRET in Supabase Secrets');
      return new Response(
        JSON.stringify({ success: false, error: 'Server configuration error: missing secret key' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    // 1. Compute HMAC SHA256 Signature using Web Crypto API
    const text = `${razorpay_order_id}|${razorpay_payment_id}`;
    const encoder = new TextEncoder();
    const keyData = encoder.encode(secretKey);
    const msgData = encoder.encode(text);

    const key = await crypto.subtle.importKey(
      "raw",
      keyData,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );

    const signatureBuffer = await crypto.subtle.sign("HMAC", key, msgData);
    const expectedSignature = Array.from(new Uint8Array(signatureBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    const isValid = (expectedSignature === razorpay_signature);

    if (!isValid) {
      console.error('[verify-razorpay-payment] Invalid Razorpay Signature:', {
        expected: expectedSignature,
        received: razorpay_signature,
      });
      return new Response(
        JSON.stringify({ success: false, error: 'Invalid Razorpay HMAC SHA256 Signature' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    // 2. Idempotent DB Update: Update DB payments table to 'Paid'
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || 'https://ctctmmvbvsfwpgblxktk.supabase.co';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_ANON_KEY') || '';

    if (supabaseUrl && supabaseServiceKey) {
      try {
        const patchRes = await fetch(`${supabaseUrl}/rest/v1/payments?repair_request_id=eq.${repair_request_id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'apikey': supabaseServiceKey,
            'Authorization': `Bearer ${supabaseServiceKey}`,
            'Prefer': 'return=minimal'
          },
          body: JSON.stringify({
            payment_status: 'Paid',
            razorpay_order_id: razorpay_order_id,
            razorpay_payment_id: razorpay_payment_id,
            razorpay_signature: razorpay_signature,
            paid_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          })
        });

        if (!patchRes.ok) {
          console.error('[verify-razorpay-payment] Database update warning:', patchRes.status, await patchRes.text());
        }
      } catch (dbErr) {
        console.error('[verify-razorpay-payment] Database fetch error:', dbErr);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Razorpay Payment Verified & Updated Successfully',
        payment_id: razorpay_payment_id,
        order_id: razorpay_order_id
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (error: any) {
    console.error('[verify-razorpay-payment] Unexpected error:', error);
    return new Response(
      JSON.stringify({ success: false, error: error.message || 'Verification error' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  }
});
