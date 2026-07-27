process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const REPAIR_ID = 'a60d1135-5eac-4605-af3b-93b1c339095b'; // User's actual live repair request
const TARGET_PROFILE_ID = 'f946c28a-3523-4f06-9111-db16c177d128'; // amay86167@gmail.com
const PW = 'Password123!';
const rand = Math.floor(Math.random() * 999999);

async function main() {
  const client = createClient(SUPABASE_URL, ANON_KEY);
  const readerEmail = `disp_test3_${rand}@pcwyse.com`;
  const signUpRes = await client.auth.signUp({
    email: readerEmail,
    password: PW,
    options: { data: { full_name: 'Dispatch Tester 3', role: 'admin' } }
  });

  const userId = signUpRes.data.user.id;
  const adminClient = createClient(SUPABASE_URL, ANON_KEY);
  await adminClient.auth.setSession({
    access_token: signUpRes.data.session.access_token,
    refresh_token: signUpRes.data.session.refresh_token
  });

  await adminClient.from('profiles').update({ role: 'admin', is_verified: true, account_status: 'Active' }).eq('id', userId);

  // Check repair request details
  const { data: rep } = await adminClient
    .from('repair_requests')
    .select('*, pickup_address:pickup_address_id(*)')
    .eq('id', REPAIR_ID)
    .single();

  console.log('REPAIR REQUEST DETAILS:', {
    id: rep?.id,
    created_at: rep?.created_at,
    repair_status: rep?.repair_status,
    assignment_status: rep?.assignment_status,
    technician_id: rep?.technician_id,
    brand: rep?.brand,
    pickup_address_id: rep?.pickup_address_id,
    lat: rep?.pickup_address?.latitude,
    lng: rep?.pickup_address?.longitude
  });

  // Reset dispatch_queue for repair REPAIR_ID
  const { data: dqReset, error: dqErr } = await adminClient
    .from('dispatch_queue')
    .update({ processed: false })
    .eq('repair_request_id', REPAIR_ID)
    .select();

  console.log('DISPATCH QUEUE RESET RESULT:', dqReset?.length, 'rows reset. error:', dqErr);

  // Call RPC process_dispatch_queue
  const { data: rpcRes, error: rpcErr } = await adminClient.rpc('process_dispatch_queue');
  console.log('RPC process_dispatch_queue RESULT:', rpcRes, 'error:', rpcErr);

  // Check technician_offers
  const { data: offers } = await adminClient
    .from('technician_offers')
    .select('*, technician:technician_id(*, profile:profile_id(*))')
    .eq('repair_request_id', REPAIR_ID)
    .order('created_at', { ascending: false });

  console.log(`\nTECHNICIAN OFFERS FOR REPAIR ${REPAIR_ID} (${offers?.length || 0} TOTAL):`);
  offers?.forEach((o, i) => {
    console.log(`  [${i + 1}] offer_id=${o.id} | tech_id=${o.technician_id} | email=${o.technician?.profile?.email} | is_test=${o.technician?.profile?.is_test_account} | status=${o.status}`);
  });
}

main().catch(console.error);
