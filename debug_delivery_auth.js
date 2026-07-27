process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

async function main() {
  console.log('='.repeat(70));
  console.log('   AUTHENTICATED DELIVERY OFFER VISIBILITY DIAGNOSTIC');
  console.log('='.repeat(70));

  const rand = Math.floor(Math.random() * 999999);
  const password = 'Password123!';
  const adminClient = createClient(SUPABASE_URL, ANON_KEY);

  // ── 1. Create delivery partner ─────────────────────────────────────
  console.log('\n── [1] Creating delivery partner ──');
  const delSignup = await adminClient.auth.signUp({
    email: `diag_del_${rand}@pcwyse.com`,
    password,
    options: { data: { full_name: 'Diag Courier', role: 'delivery_partner' } }
  });
  if (delSignup.error) { console.error('SIGNUP ERR:', delSignup.error); process.exit(1); }
  const partnerId = delSignup.data.user.id;
  const partnerAccessToken = delSignup.data.session.access_token;
  const partnerRefreshToken = delSignup.data.session.refresh_token;
  console.log('  partner user.id :', partnerId);

  await adminClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', partnerId);

  const partnerClient = createClient(SUPABASE_URL, ANON_KEY);
  await partnerClient.auth.setSession({ access_token: partnerAccessToken, refresh_token: partnerRefreshToken });

  await partnerClient.from('delivery_partner_profiles').insert({
    id: partnerId, vehicle_type: 'Bike', vehicle_number: 'DL-DIAG-99',
    driving_license_number: 'DIAG999', operating_radius: 50,
    availability: 'Online', current_status: 'Available',
    latitude: 28.5376, longitude: 77.1990
  });

  // ── 2. Create customer + address ───────────────────────────────────
  console.log('\n── [2] Creating customer ──');
  const custSignup = await adminClient.auth.signUp({
    email: `diag_cust_${rand}@pcwyse.com`,
    password,
    options: { data: { full_name: 'Diag Cust', role: 'customer' } }
  });
  const custId = custSignup.data.user.id;
  const custAccessToken = custSignup.data.session.access_token;
  const custRefreshToken = custSignup.data.session.refresh_token;
  await adminClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', custId);
  const custClient = createClient(SUPABASE_URL, ANON_KEY);
  await custClient.auth.setSession({ access_token: custAccessToken, refresh_token: custRefreshToken });
  const addrRes = await custClient.from('customer_addresses').insert({
    customer_id: custId, address_line: 'Diag St', city: 'Delhi',
    state: 'Delhi', postal_code: '110001', latitude: 28.5370, longitude: 77.1985
  }).select();
  const addrId = addrRes.data[0].id;

  // ── 3. Create technician ───────────────────────────────────────────
  console.log('\n── [3] Creating technician ──');
  const techSignup = await adminClient.auth.signUp({
    email: `diag_tech_${rand}@pcwyse.com`,
    password,
    options: { data: { full_name: 'Diag Tech', role: 'technician' } }
  });
  const techUserId = techSignup.data.user.id;
  await adminClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', techUserId);
  const tpRes = await adminClient.from('technician_profiles').insert({
    profile_id: techUserId, shop_name: 'Diag Shop',
    latitude: 28.5376, longitude: 77.1990,
    service_radius: 50, availability_status: 'Available'
  }).select();
  const techProfileId = tpRes.data[0].id;

  // ── 4. Create repair request ───────────────────────────────────────
  console.log('\n── [4] Creating repair request ──');
  const repairRes = await custClient.from('repair_requests').insert({
    customer_id: custId, pickup_address_id: addrId,
    brand: 'Lenovo', model: 'T14', problem_category: 'Display',
    problem_description: 'Diag test', estimated_price: 5000,
    priority_type: 'Normal', preferred_date: '2026-07-30', preferred_time: '10:00 AM',
    repair_status: 'Accepted', assignment_status: 'Accepted', technician_id: techProfileId
  }).select();
  const repairId = repairRes.data[0].id;
  console.log('  repair.id :', repairId);

  // ── 5. Insert delivery_offer targeting this partner ────────────────
  console.log('\n── [5] Inserting delivery_offer for partner (via adminClient/anon) ──');
  const expiresAt = new Date(Date.now() + 120000).toISOString();
  const offerInsert = await adminClient.from('delivery_offers').insert({
    repair_request_id: repairId,
    delivery_partner_id: partnerId,
    status: 'Pending',
    expires_at: expiresAt
  }).select();
  console.log('  Insert error :', JSON.stringify(offerInsert.error));
  console.log('  Inserted row :', JSON.stringify(offerInsert.data, null, 2));

  if (!offerInsert.data || offerInsert.data.length === 0) {
    console.log('\n  ❌ INSERT FAILED — anon client cannot insert delivery_offers');
    console.log('     This is the root cause of 0 offers appearing.');
    console.log('     The dispatch engine (running with anon key) silently fails.');
    process.exit(0);
  }

  const offerId = offerInsert.data[0].id;
  console.log('  offerId :', offerId);

  // ── 6. Run EXACT DeliveryDashboard query as partner ───────────────
  console.log('\n── [6] Running exact DeliveryDashboard.tsx query as partner ──');
  const nowStr = new Date().toISOString();
  console.log('  Filters:');
  console.log('    .eq("delivery_partner_id", "' + partnerId + '")');
  console.log('    .eq("status", "Pending")');
  console.log('    .gt("expires_at", "' + nowStr + '")');

  const dashQuery = await partnerClient
    .from('delivery_offers')
    .select(`
      *,
      repair:repair_request_id(
        *,
        pickup_address:pickup_address_id(*),
        customer:customer_id(full_name, phone_number),
        technician:technician_id(shop_name, shop_address, latitude, longitude, profile:profile_id(phone_number))
      )
    `)
    .eq('delivery_partner_id', partnerId)
    .eq('status', 'Pending')
    .gt('expires_at', nowStr)
    .order('created_at', { ascending: false });

  console.log('\n  ── RESULT ──');
  console.log('  error :', JSON.stringify(dashQuery.error));
  console.log('  rows  :', dashQuery.data ? dashQuery.data.length : 'null');
  console.log('  data  :', JSON.stringify(dashQuery.data, null, 2));

  // ── 7. Raw select (no join) to isolate cause ───────────────────────
  console.log('\n── [7] Raw select (no join) as partner ──');
  const rawQuery = await partnerClient
    .from('delivery_offers')
    .select('id, delivery_partner_id, status, expires_at')
    .eq('delivery_partner_id', partnerId)
    .eq('status', 'Pending')
    .gt('expires_at', new Date().toISOString());

  console.log('  error :', JSON.stringify(rawQuery.error));
  console.log('  rows  :', rawQuery.data ? rawQuery.data.length : 'null');
  console.log('  data  :', JSON.stringify(rawQuery.data, null, 2));

  // ── 8. Fetch the single offer by id (no filter) ───────────────────
  console.log('\n── [8] Fetch offer by ID (no status/expires filter) as partner ──');
  const byId = await partnerClient
    .from('delivery_offers')
    .select('*')
    .eq('id', offerId)
    .maybeSingle();
  console.log('  error :', JSON.stringify(byId.error));
  console.log('  data  :', JSON.stringify(byId.data, null, 2));

  // ── 9. Diagnosis summary ──────────────────────────────────────────
  console.log('\n── [9] DIAGNOSIS ──');
  const step6rows = dashQuery.data ? dashQuery.data.length : 0;
  const step7rows = rawQuery.data ? rawQuery.data.length : 0;

  if (step6rows > 0) {
    const offer = dashQuery.data[0];
    const repairObj = offer.repair;
    const sLeft = Math.floor((new Date(offer.expires_at).getTime() - Date.now()) / 1000);
    console.log('  ✅ Full query returns rows. Dashboard SHOULD show offers.');
    console.log('  repair join null?', repairObj === null ? 'YES ← LINE 162 FILTERS OUT' : 'No');
    console.log('  secondsLeft:', sLeft, sLeft > 0 ? '✅' : '❌ EXPIRED — line 170 filters out');
  } else if (step7rows > 0 && step6rows === 0) {
    console.log('  ❌ ROOT CAUSE: repair JOIN blocked by RLS on repair_requests');
    console.log('     offer.repair === null → line 162 filters it: if (!off.repair) return null');
    console.log('     FIX: Add "delivery_partner_id = auth.uid()" OR');
    console.log('          "EXISTS (SELECT 1 FROM delivery_offers WHERE delivery_partner_id = auth.uid())"');
    console.log('          to repair_requests SELECT RLS policy.');
  } else if (step7rows === 0 && step6rows === 0) {
    console.log('  ❌ ROOT CAUSE: RLS on delivery_offers blocks SELECT for this partner.');
    console.log('     Check: SELECT policyname, cmd, qual FROM pg_policies WHERE tablename=\'delivery_offers\';');
    console.log('     Policy should include: delivery_partner_id = auth.uid()');
  }

  console.log('\n' + '='.repeat(70));
  console.log('DONE');
}

main().catch(console.error);
