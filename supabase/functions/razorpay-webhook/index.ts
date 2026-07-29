// Supabase Edge Function: razorpay-webhook
// Handles server-to-server Razorpay Webhooks (payment.captured, payment.failed, order.paid)
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-razorpay-signature',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const signature = req.headers.get('x-razorpay-signature');
    const webhookSecret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET')?.trim() || Deno.env.get('RAZORPAY_KEY_SECRET')?.trim();

    const bodyText = await req.text();
    const event = JSON.parse(bodyText);

    // 1. Verify Webhook Signature if secret is provided
    if (webhookSecret && signature) {
      const encoder = new TextEncoder();
      const keyData = encoder.encode(webhookSecret);
      const msgData = encoder.encode(bodyText);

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

      if (expectedSignature !== signature) {
        console.error('[razorpay-webhook] Invalid Webhook Signature');
        return new Response(
          JSON.stringify({ success: false, error: 'Invalid Webhook Signature' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
        );
      }
    }

    console.log(`[razorpay-webhook] Received event: ${event.event}`);

    const supabaseUrl = Deno.env.get('SUPABASE_URL') || 'https://ctctmmvbvsfwpgblxktk.supabase.co';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_ANON_KEY') || '';

    // Handle payment.captured / order.paid
    if (event.event === 'payment.captured' || event.event === 'order.paid') {
      const paymentEntity = event.payload?.payment?.entity || event.payload?.order?.entity;
      const repairRequestId = paymentEntity?.notes?.repair_request_id;

      if (repairRequestId && supabaseUrl && supabaseServiceKey) {
        await fetch(`${supabaseUrl}/rest/v1/payments?repair_request_id=eq.${repairRequestId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'apikey': supabaseServiceKey,
            'Authorization': `Bearer ${supabaseServiceKey}`,
            'Prefer': 'return=minimal'
          },
          body: JSON.stringify({
            payment_status: 'Paid',
            razorpay_order_id: paymentEntity.order_id || null,
            razorpay_payment_id: paymentEntity.id || null,
            paid_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          })
        });
      }
    } else if (event.event === 'payment.failed') {
      const paymentEntity = event.payload?.payment?.entity;
      const repairRequestId = paymentEntity?.notes?.repair_request_id;

      if (repairRequestId && supabaseUrl && supabaseServiceKey) {
        await fetch(`${supabaseUrl}/rest/v1/payments?repair_request_id=eq.${repairRequestId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'apikey': supabaseServiceKey,
            'Authorization': `Bearer ${supabaseServiceKey}`,
            'Prefer': 'return=minimal'
          },
          body: JSON.stringify({
            payment_status: 'Failed',
            updated_at: new Date().toISOString()
          })
        });
      }
    }

    return new Response(
      JSON.stringify({ success: true, status: 'processed' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (error: any) {
    console.error('[razorpay-webhook] Error processing webhook:', error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
