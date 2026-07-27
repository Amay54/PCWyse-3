process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

async function main() {
  console.log('='.repeat(70));
  console.log('   DELIVERY OFFERS RLS INSERT FIX VERIFICATION');
  console.log('='.repeat(70));

  const rand = Math.floor(Math.random() * 999999);
  const password = 'Password123!';
  const adminClient = createClient(SUPABASE_URL, ANON_KEY);

  // Create delivery partner
  const delSignup = await adminClient.auth.signUp({
    email: `verify_del_${rand}@pcwyse.com`, password,
    options: { data: { full_name: 'Verify Courier', role: 'delivery_partner' } }
  });
  if (delSignup.error) { console.error('Signup ERR:', delSignup.error); process.exit(1); }
  const partnerId = delSignup.data.user.id;
  const partnerAccessToken = delSignup.data.session.access_token;
  const partnerRefreshToken = delSignup.data.session.refresh_token;
  await adminClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', partnerId);

  const partnerClient = createClient(SUPABASE_URL, ANON_KEY);
  await partnerClient.auth.setSession({ access_token: partnerAccessToken, refresh_token: partnerRefreshToken });
  await partnerClient.from('delivery_partner_profiles').insert({
    id: partnerId, vehicle_type: 'Bike', vehicle_number: `DL-V-${rand}`,
    driving_license_number: `VD${rand}`, operating_radius: 50,
    availability: 'Online', current_status: 'Available',
    latitude: 28.5376, longitude: 77.1990
  });
  console.log('\n  partner ID :', partnerId);

  // Create customer + repair
  const custSignup = await adminClient.auth.signUp({
    email: `verify_cust_${rand}@pcwyse.com`, password,
    options: { data: { full_name: 'Verify Cust', role: 'customer' } }
  });
  const custId = custSignup.data.user.id;
  await adminClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', custId);
  const custClient = createClient(SUPABASE_URL, ANON_KEY);
  await custClient.auth.setSession({ access_token: custSignup.data.session.access_token, refresh_token: custSignup.data.session.refresh_token });
  const addrRes = await custClient.from('customer_addresses').insert({
    customer_id: custId, address_line: 'Verify St', city: 'Delhi',
    state: 'Delhi', postal_code: '110001', latitude: 28.5370, longitude: 77.1985
  }).select();

  const techSignup = await adminClient.auth.signUp({
    email: `verify_tech_${rand}@pcwyse.com`, password,
    options: { data: { full_name: 'Verify Tech', role: 'technician' } }
  });
  const techUserId = techSignup.data.user.id;
  await adminClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', techUserId);
  const techClient = createClient(SUPABASE_URL, ANON_KEY);
  await techClient.auth.setSession({ access_token: techSignup.data.session.access_token, refresh_token: techSignup.data.session.refresh_token });
  const tpRes = await adminClient.from('technician_profiles').insert({
    profile_id: techUserId, shop_name: 'Verify Shop',
    latitude: 28.5376, longitude: 77.1990, service_radius: 50, availability_status: 'Available'
  }).select();
  const techProfileId = tpRes.data[0].id;

  const repairRes = await custClient.from('repair_requests').insert({
    customer_id: custId, pickup_address_id: addrRes.data[0].id,
    brand: 'Lenovo', model: 'T14', problem_category: 'Display',
    problem_description: 'Verify test', estimated_price: 5000,
    priority_type: 'Normal', preferred_date: '2026-07-30', preferred_time: '10:00 AM',
    repair_status: 'Accepted', assignment_status: 'Accepted', technician_id: techProfileId
  }).select();
  const repairId = repairRes.data[0].id;
  console.log('  repair ID  :', repairId);

  // ── TEST A: INSERT as TECHNICIAN (simulates dispatch engine) ──────────
  console.log('\n── TEST A: INSERT delivery_offer as TECHNICIAN (dispatch engine scenario) ──');
  const expiresAt = new Date(Date.now() + 120000).toISOString();
  const insertAsTech = await techClient.from('delivery_offers').insert({
    repair_request_id: repairId,
    delivery_partner_id: partnerId,  // targeting a DIFFERENT user
    status: 'Pending',
    expires_at: expiresAt
  }).select();

  console.log('  RLS INSERT error:', JSON.stringify(insertAsTech.error));
  console.log('  Inserted row   :', JSON.stringify(insertAsTech.data));

  if (insertAsTech.error && insertAsTech.error.code === '42501') {
    console.log('\n  ❌ STILL BLOCKED — Migration 37 not yet applied in Supabase.');
    console.log('     Apply migration 37 in Supabase SQL Editor, then rerun this script.');
    process.exit(1);
  }

  if (!insertAsTech.data || insertAsTech.data.length === 0) {
    console.log('\n  ❌ INSERT returned no data. Unknown error.');
    process.exit(1);
  }

  const offerId = insertAsTech.data[0].id;
  console.log('  ✅ INSERT SUCCEEDED as technician! offerId:', offerId);

  // ── TEST B: Dashboard query as COURIER ────────────────────────────────
  console.log('\n── TEST B: DeliveryDashboard.tsx query as COURIER ──');
  const nowStr = new Date().toISOString();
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

  console.log('  error :', JSON.stringify(dashQuery.error));
  console.log('  rows  :', dashQuery.data ? dashQuery.data.length : 'null');

  if (dashQuery.data && dashQuery.data.length > 0) {
    const offer = dashQuery.data[0];
    const hasRepair = offer.repair !== null;
    const sLeft = Math.floor((new Date(offer.expires_at).getTime() - Date.now()) / 1000);
    console.log('  offer.id         :', offer.id);
    console.log('  offer.status     :', offer.status);
    console.log('  offer.expires_at :', offer.expires_at, `(${sLeft}s left)`);
    console.log('  offer.repair     :', hasRepair ? 'NOT NULL ✅' : 'NULL ← line 162 would filter this out ❌');
    if (hasRepair) {
      console.log('  repair.brand     :', offer.repair.brand);
      console.log('  repair.model     :', offer.repair.model);
    }
    console.log('\n  ✅ DASHBOARD WILL SHOW', dashQuery.data.length, 'Incoming Dispatch Offer(s)');
  } else {
    console.log('\n  ❌ Dashboard still returns 0 rows.');
    // Try without join
    const rawQ = await partnerClient.from('delivery_offers').select('*').eq('id', offerId).maybeSingle();
    console.log('  Direct by id (no join):', JSON.stringify(rawQ.data));
    if (rawQ.data) {
      console.log('  ⚠ Offer visible without join — repair join is blocked by repair_requests RLS');
    } else {
      console.log('  ❌ Offer not visible at all — delivery_offers SELECT RLS still blocking');
    }
  }

  // ── TEST C: Full dispatch via assignmentEngine (end-to-end) ──────────
  console.log('\n── TEST C: autoDispatchDeliveryPartners (full engine) ──');
  // Set all other partners offline so only our partner gets picked
  const { data: allPartners } = await adminClient.from('delivery_partner_profiles').select('id');
  for (const p of (allPartners || [])) {
    if (p.id !== partnerId) {
      await adminClient.from('delivery_partner_profiles').update({ availability: 'Offline' }).eq('id', p.id);
    }
  }

  // Set technician session on supabase singleton used by the engine
  const { supabase } = await import('./src/lib/supabase.ts');
  await supabase.auth.setSession({ access_token: techSignup.data.session.access_token, refresh_token: techSignup.data.session.refresh_token });

  // Mark repair as PickupRequired
  await techClient.from('repair_requests').update({
    service_flow: 'PickupRequired', delivery_required: true, repair_status: 'Accepted'
  }).eq('id', repairId);

  const { assignmentEngine } = await import('./src/services/engines/assignmentEngine.ts');
  await assignmentEngine.autoDispatchDeliveryPartners(repairId);

  // Check new offers created by the engine
  const { data: engineOffers } = await partnerClient.from('delivery_offers').select('*').eq('repair_request_id', repairId).eq('status', 'Pending');
  console.log('  Offers created by engine:', engineOffers ? engineOffers.length : 0);
  console.log('  Offers data:', JSON.stringify(engineOffers, null, 2));

  if (engineOffers && engineOffers.length > 0) {
    console.log('\n  ✅ ENGINE CREATED OFFER — Dashboard will show it if repair join works');
  } else {
    console.log('\n  ❌ ENGINE STILL FAILING to insert delivery_offers (check engine logs above)');
  }

  console.log('\n' + '='.repeat(70));
  console.log('VERIFICATION COMPLETE');
  console.log('='.repeat(70));
}

main().catch(console.error);
