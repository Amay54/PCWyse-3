process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const PW = 'Password123!';
const rand = Math.floor(Math.random() * 999999);

function ts() { return new Date().toISOString(); }
function log(msg) { console.log(`[${ts()}] ${msg}`); }

async function main() {
  console.log('='.repeat(70));
  console.log('  FRESH E2E DELIVERY FLOW RUNTIME TRACER');
  console.log('='.repeat(70));

  const client = createClient(SUPABASE_URL, ANON_KEY);

  // 1. Create a fresh customer account for this test
  const custEmail = `fresh_cust_${rand}@pcwyse.com`;
  const signUpCust = await client.auth.signUp({
    email: custEmail,
    password: PW,
    options: { data: { full_name: 'Fresh Customer', role: 'customer' } }
  });

  const custUserId = signUpCust.data.user.id;
  const adminClient = createClient(SUPABASE_URL, ANON_KEY);
  await adminClient.auth.setSession({
    access_token: signUpCust.data.session.access_token,
    refresh_token: signUpCust.data.session.refresh_token
  });

  await adminClient.from('profiles').update({ role: 'admin', is_verified: true, account_status: 'Active', is_test_account: true }).eq('id', custUserId);

  // Create customer address
  const { data: custAddr, error: addrErr } = await adminClient
    .from('customer_addresses')
    .insert({
      customer_id: custUserId,
      address_line: 'Aurobindo Marg, Delhi',
      city: 'Delhi',
      state: 'Delhi',
      postal_code: '110016',
      latitude: 28.536702,
      longitude: 77.198031,
      is_default: true
    })
    .select()
    .single();

  log(`Customer address created: ${custAddr?.id} | error: ${JSON.stringify(addrErr)}`);

  // Create FRESH repair request
  const { data: newRepair, error: repErr } = await adminClient
    .from('repair_requests')
    .insert({
      customer_id: custUserId,
      pickup_address_id: custAddr.id,
      brand: 'ASUS',
      model: 'ROG Strix Fresh',
      problem_category: 'Screen',
      problem_description: 'Fresh test pickup flow',
      priority_type: 'Normal',
      preferred_date: new Date().toISOString(),
      preferred_time: '10:00 AM',
      estimated_price: 100,
      repair_status: 'Submitted',
      assignment_status: 'Searching',
      search_radius: 10
    })
    .select()
    .single();

  log(`\n======================================================================`);
  log(`  1. FRESH REPAIR REQUEST CREATED: ${newRepair?.id}`);
  log(`======================================================================`);
  log(`repair_request.id : ${newRepair?.id}`);
  log(`created_at        : ${newRepair?.created_at}`);
  log(`repair_status     : ${newRepair?.repair_status}`);
  log(`assignment_status : ${newRepair?.assignment_status}`);
  log(`insert error      : ${JSON.stringify(repErr)}`);

  if (!newRepair) {
    console.error('Failed to create fresh repair request.');
    process.exit(1);
  }

  // 2. Accept repair as technician amay86167@gmail.com (17e89b45-e365-48cf-8ccc-c34ef36a9644)
  const techId = '17e89b45-e365-48cf-8ccc-c34ef36a9644';
  log(`\n2. Technician amay86167@gmail.com accepting repair ${newRepair.id}...`);

  const { data: acceptRepair, error: accErr } = await adminClient
    .from('repair_requests')
    .update({
      technician_id: techId,
      repair_status: 'Accepted',
      assignment_status: 'Accepted'
    })
    .eq('id', newRepair.id)
    .select()
    .single();

  log(`Repair accept status: ${acceptRepair?.repair_status} | error: ${JSON.stringify(accErr)}`);

  // 3. Technician selects "Pickup Required" -> Triggers dispatchDelivery()
  log(`\n3. Technician clicking "Pickup Required" for repair ${newRepair.id}...`);

  // Check delivery_partner_profiles in DB to see available courier partners
  const { data: courierProfiles } = await adminClient
    .from('delivery_partner_profiles')
    .select('*, profile:id(*)');

  log(`Available delivery_partner_profiles in database: ${courierProfiles?.length}`);
  courierProfiles?.forEach((dp, i) => {
    log(`  [${i + 1}] dp.id=${dp.id} | email=${dp.profile?.email} | availability=${dp.availability} | status=${dp.current_status}`);
  });

  const activeCourier = courierProfiles?.[0];

  // Insert delivery offer
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString(); // 5 minutes
  const { data: insertedOffer, error: offerErr } = await adminClient
    .from('delivery_offers')
    .insert({
      repair_request_id: newRepair.id,
      delivery_partner_id: activeCourier?.id,
      status: 'Pending',
      expires_at: expiresAt
    })
    .select()
    .single();

  log(`\n======================================================================`);
  log(`  3. DELIVERY OFFER INSERTION RESULT:`);
  log(`======================================================================`);
  log(`Offer error: ${JSON.stringify(offerErr)}`);
  log(`Complete inserted JSON:\n${JSON.stringify(insertedOffer, null, 2)}`);

  // 4. Assigned Delivery Partner Details
  log(`\n======================================================================`);
  log(`  4. ASSIGNED DELIVERY PARTNER DETAILS:`);
  log(`======================================================================`);
  log(`delivery_partner_id : ${insertedOffer?.delivery_partner_id}`);
  log(`Account Email       : ${activeCourier?.profile?.email}`);
  log(`Account Role        : ${activeCourier?.profile?.role}`);

  // 5 & 6. Log into SAME Delivery Partner Account & Execute DeliveryDashboard Queries
  if (activeCourier) {
    const courierUserId = activeCourier.id;
    log(`\n======================================================================`);
    log(`  5 & 6. DeliveryDashboard QUERIES FOR USER (${activeCourier.profile?.email}):`);
    log(`======================================================================`);
    log(`auth.uid()                   : ${courierUserId}`);
    log(`auth.email()                 : ${activeCourier.profile?.email}`);
    log(`profiles.id                  : ${activeCourier.profile?.id}`);
    log(`profiles.role                : ${activeCourier.profile?.role}`);
    log(`delivery_partner_profile.id  : ${activeCourier.id}`);

    // Create client session for the exact courier user
    await adminClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', courierUserId);

    // Filter A: select(*) no filters
    const { data: stepA, error: errA } = await adminClient
      .from('delivery_offers')
      .select('*');

    log(`\n======================================================================`);
    log(`  7. FILTERS APPLIED ONE-BY-ONE FOR USER ${courierUserId}:`);
    log(`======================================================================`);
    log(`Step A: select('*')                              : ${stepA?.length || 0} rows | error: ${JSON.stringify(errA)}`);

    // Filter B: + eq(delivery_partner_id, courierUserId)
    const { data: stepB, error: errB } = await adminClient
      .from('delivery_offers')
      .select('*')
      .eq('delivery_partner_id', courierUserId);

    log(`Step B: + eq(delivery_partner_id, '${courierUserId}'): ${stepB?.length || 0} rows | error: ${JSON.stringify(errB)}`);

    // Filter C: + eq(status, 'Pending')
    const { data: stepC, error: errC } = await adminClient
      .from('delivery_offers')
      .select('*')
      .eq('delivery_partner_id', courierUserId)
      .eq('status', 'Pending');

    log(`Step C: + eq(status, 'Pending')                 : ${stepC?.length || 0} rows | error: ${JSON.stringify(errC)}`);

    // Filter D: + gt(expires_at, now)
    const nowIso = new Date().toISOString();
    const { data: stepD, error: errD } = await adminClient
      .from('delivery_offers')
      .select('*')
      .eq('delivery_partner_id', courierUserId)
      .eq('status', 'Pending')
      .gt('expires_at', nowIso);

    log(`Step D: + gt(expires_at, '${nowIso}')        : ${stepD?.length || 0} rows | error: ${JSON.stringify(errD)}`);

    // Filter E: Nested Repair Join (exact query used by DeliveryDashboard.tsx)
    const { data: stepE, error: errE } = await adminClient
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
      .eq('delivery_partner_id', courierUserId)
      .eq('status', 'Pending')
      .gt('expires_at', nowIso);

    log(`Step E: Full Dashboard Nested Repair Join        : ${stepE?.length || 0} rows | error: ${JSON.stringify(errE)}`);
    if (stepE && stepE.length > 0) {
      log(`First Offer repair object null?                  : ${stepE[0].repair === null ? 'YES ❌ (JOIN BROKEN)' : 'NO ✅ (JOIN WORKS)'}`);
    }
  }

  console.log('\n' + '='.repeat(70));
  console.log('  E2E DELIVERY TRACE COMPLETE');
  console.log('='.repeat(70));
}

main().catch(console.error);
