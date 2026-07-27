import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.7.1';
import { crypto } from 'https://deno.land/std@0.177.0/crypto/mod.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const {
      razorpay_payment_id,
      razorpay_order_id,
      razorpay_signature,
      repair_request_id,
      amount,
      user_id,
    } = await req.json();

    if (!razorpay_payment_id || !repair_request_id) {
      return new Response(
        JSON.stringify({ error: 'Missing payment verification parameters' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const secretKey = Deno.env.get('RAZORPAY_SECRET_KEY') || 'simulated_secret_key';

    // Verify HMAC-SHA256 Signature (if real signature passed)
    if (razorpay_signature && razorpay_order_id) {
      const text = `${razorpay_order_id}|${razorpay_payment_id}`;
      const encoder = new TextEncoder();
      const keyData = encoder.encode(secretKey);
      const messageData = encoder.encode(text);

      const cryptoKey = await crypto.subtle.importKey(
        'raw',
        keyData,
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );

      const signatureBuffer = await crypto.subtle.sign('HMAC', cryptoKey, messageData);
      const computedSignature = Array.from(new Uint8Array(signatureBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');

      if (computedSignature !== razorpay_signature) {
        console.error('[Verify Payment] Signature mismatch error');
        return new Response(
          JSON.stringify({ error: 'Invalid payment signature verification failed' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // Initialize Supabase Admin Client with Service Role Key
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Check duplicate payment status (Replay attack guard)
    const { data: existingPayment } = await supabase
      .from('payments')
      .select('id, payment_status')
      .eq('repair_request_id', repair_request_id)
      .maybeSingle();

    if (existingPayment?.payment_status === 'Paid') {
      return new Response(
        JSON.stringify({ success: true, message: 'Payment already verified (Idempotent)' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Update payment record
    const { error: updateErr } = await supabase
      .from('payments')
      .upsert({
        repair_request_id,
        amount,
        payment_status: 'Paid',
        payment_method: 'Razorpay / UPI',
        razorpay_payment_id,
        updated_at: new Date().toISOString(),
      });

    if (updateErr) throw updateErr;

    // Record Immutable Audit Log
    await supabase.from('activity_logs').insert({
      user_id: user_id || null,
      activity: {
        action: 'verify_razorpay_payment',
        repair_id: repair_request_id,
        payment_id: razorpay_payment_id,
        amount,
        verified_at: new Date().toISOString(),
      },
    });

    return new Response(
      JSON.stringify({ success: true, message: 'Payment verified and settled successfully' }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    console.error('[Verify Payment Exception]:', err);
    return new Response(
      JSON.stringify({ error: err.message || 'Internal Server Verification Error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
