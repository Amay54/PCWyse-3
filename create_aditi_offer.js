process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const COURIER_ID = '9fa76c18-d984-40d7-8d04-49b879136eca';
const PW = 'Password123!';
const rand = Math.floor(Math.random() * 999999);

async function main() {
  const client = createClient(SUPABASE_URL, ANON_KEY);

  // Sign up admin
  const adminEmail = `admin_offer_${rand}@pcwyse.com`;
  const signUpRes = await client.auth.signUp({
    email: adminEmail,
    password: PW,
    options: { data: { full_name: 'Admin Offer Creator', role: 'admin' } }
  });

  const userId = signUpRes.data.user.id;
  const adminClient = createClient(SUPABASE_URL, ANON_KEY);
  await adminClient.auth.setSession({
    access_token: signUpRes.data.session.access_token,
    refresh_token: signUpRes.data.session.refresh_token
  });

  await adminClient.from('profiles').update({ role: 'admin', is_verified: true, account_status: 'Active' }).eq('id', userId);

  // 1. Fetch latest repair request
  const { data: repairs, error: repErr } = await adminClient
    .from('repair_requests')
    .select('id, brand, model')
    .order('created_at', { ascending: false })
    .limit(1);

  if (repErr || !repairs || repairs.length === 0) {
    console.error('Failed to fetch repair:', repErr);
    return;
  }

  const repairId = repairs[0].id;
  console.log('Selected Repair ID:', repairId, repairs[0].brand, repairs[0].model);

  // 2. Insert delivery offer for Aditi
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const { data: offer, error: offerErr } = await adminClient
    .from('delivery_offers')
    .insert({
      repair_request_id: repairId,
      delivery_partner_id: COURIER_ID,
      status: 'Pending',
      expires_at: expiresAt
    })
    .select(`
      *,
      repair:repair_request_id(
        *,
        pickup_address:pickup_address_id(*),
        customer:customer_id(full_name, phone_number),
        technician:technician_id(shop_name, shop_address, latitude, longitude, profile:profile_id(phone_number))
      )
    `)
    .single();

  console.log('Inserted Offer Result:', JSON.stringify(offer, null, 2));
  console.log('Inserted Offer Error :', offerErr);
}

main().catch(console.error);
