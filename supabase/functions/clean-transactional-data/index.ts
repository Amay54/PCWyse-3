import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || 'https://ctctmmvbvsfwpgblxktk.supabase.co';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_ANON_KEY') || '';
    
    // Service role client bypasses RLS policies entirely
    const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

    const tables = [
      'notifications',
      'repair_status_history',
      'delivery_offers',
      'delivery_assignments',
      'payment_transactions',
      'payments',
      'consultation_bookings',
      'activity_logs',
      'support_tickets',
      'repair_requests'
    ];

    const results = {};
    for (const t of tables) {
      const { error } = await supabase.from(t).delete().neq('id', '00000000-0000-0000-0000-000000000000');
      results[t] = error ? error.message : 'OK';
    }

    const counts = {};
    let allZero = true;
    for (const t of tables) {
      const { count } = await supabase.from(t).select('*', { count: 'exact', head: true });
      counts[t] = count;
      if (count !== 0) allZero = false;
    }

    return new Response(
      JSON.stringify({ success: allZero, counts, results }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: err.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
