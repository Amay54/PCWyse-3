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
  console.log('  TECHNICIAN DISPATCH PIPELINE — STEP-BY-STEP RUNTIME INVESTIGATION');
  console.log('='.repeat(70));

  const admin = createClient(SUPABASE_URL, ANON_KEY);

  // Setup Technician Profile & Account
  log('Setting up test technician and customer...');
  const techSignUp = await admin.auth.signUp({
    email: `tech_test_${rand}@pcwyse.com`,
    password: PW,
    options: { data: { full_name: 'Tech Tester', role: 'technician' } }
  });
  if (techSignUp.error) {
    console.error('Technician signup error:', techSignUp.error);
    process.exit(1);
  }
  const techUserId = techSignUp.data.user.id;
  await admin.from('profiles').update({ is_verified: true, account_status: 'Active', role: 'technician' }).eq('id', techUserId);

  const techClient = createClient(SUPABASE_URL, ANON_KEY);
  await techClient.auth.setSession({
    access_token: techSignUp.data.session.access_token,
    refresh_token: techSignUp.data.session.refresh_token
  });

  const tpRes = await admin.from('technician_profiles').insert({
    profile_id: techUserId,
    shop_name: 'Tech Shop E2E',
    latitude: 28.5376,
    longitude: 77.1990,
    service_radius: 50,
    availability_status: 'Available',
    supported_brands: ['Dell', 'HP', 'Lenovo', 'ASUS', 'Apple']
  }).select();

  if (tpRes.error || !tpRes.data || tpRes.data.length === 0) {
    console.error('Technician profile insert error:', tpRes.error);
    process.exit(1);
  }
  const techProfileId = tpRes.data[0].id;
  log(`Technician user.id       : ${techUserId}`);
  log(`Technician profile.id    : ${techProfileId}`);

  // Setup Customer Account & Address
  const custSignUp = await admin.auth.signUp({
    email: `cust_test_${rand}@pcwyse.com`,
    password: PW,
    options: { data: { full_name: 'Cust Tester', role: 'customer' } }
  });
  if (custSignUp.error) {
    console.error('Customer signup error:', custSignUp.error);
    process.exit(1);
  }
  const custUserId = custSignUp.data.user.id;
  await admin.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', custUserId);

  const custClient = createClient(SUPABASE_URL, ANON_KEY);
  await custClient.auth.setSession({
    access_token: custSignUp.data.session.access_token,
    refresh_token: custSignUp.data.session.refresh_token
  });

  const addrRes = await custClient.from('customer_addresses').insert({
    customer_id: custUserId,
    address_line: '123 Test St',
    city: 'Delhi',
    state: 'Delhi',
    postal_code: '110001',
    latitude: 28.5370,
    longitude: 77.1985
  }).select();

  if (addrRes.error || !addrRes.data || addrRes.data.length === 0) {
    console.error('Customer address insert error:', addrRes.error);
    process.exit(1);
  }
  const addrId = addrRes.data[0].id;

  // ----------------------------------------------------------------------
  // STEP 1: Customer Submits Repair
  // ----------------------------------------------------------------------
  console.log('\n' + '─'.repeat(60));
  log('STAGE 1: Customer submits repair request');
  console.log('─'.repeat(60));

  const repairRes = await custClient.from('repair_requests').insert({
    customer_id: custUserId,
    pickup_address_id: addrId,
    brand: 'ASUS',
    model: 'ZenBook 14',
    problem_category: 'Display',
    problem_description: 'Screen flickering test',
    estimated_price: 4500,
    priority_type: 'Normal',
    preferred_date: '2026-07-30',
    preferred_time: '10:00 AM'
  }).select();

  if (repairRes.error || !repairRes.data || repairRes.data.length === 0) {
    console.error('❌ STAGE 1 FAILED — Repair insert error:', repairRes.error);
    process.exit(1);
  }

  const repair = repairRes.data[0];
  log('STAGE 1 EVIDENCE:');
  log(`  repair_request.id   : ${repair.id}`);
  log(`  created_at          : ${repair.created_at}`);
  log(`  repair_status       : ${repair.repair_status}`);
  log(`  assignment_status   : ${repair.assignment_status}`);
  log(`  search_radius       : ${repair.search_radius}`);

  // ----------------------------------------------------------------------
  // STEP 2 & 3 & 4: Dispatch Engine execution, technician_offers, notifications
  // ----------------------------------------------------------------------
  console.log('\n' + '─'.repeat(60));
  log('STAGE 2, 3, 4: Checking Dispatch Engine output (technician_offers & notifications)');
  console.log('─'.repeat(60));

  // Small delay for trigger execution
  await new Promise(r => setTimeout(r, 1000));

  // Check dispatch_queue
  const dqRes = await admin.from('dispatch_queue').select('*').eq('repair_request_id', repair.id);
  log('dispatch_queue row:');
  console.log(JSON.stringify(dqRes.data, null, 2));

  // Check technician_offers (using admin client to see if DB inserted it)
  const offersAdmin = await admin.from('technician_offers').select('*').eq('repair_request_id', repair.id);
  log(`technician_offers count (admin query): ${offersAdmin.data?.length ?? 0}`);
  if (offersAdmin.error) {
    log(`❌ technician_offers query error: ${JSON.stringify(offersAdmin.error)}`);
  } else {
    console.log('technician_offers rows:');
    console.log(JSON.stringify(offersAdmin.data, null, 2));
  }

  // Check notifications for techUserId
  const notifAdmin = await admin.from('notifications').select('*').eq('user_id', techUserId);
  log(`notifications count for technician profile_id (${techUserId}): ${notifAdmin.data?.length ?? 0}`);
  if (notifAdmin.data && notifAdmin.data.length > 0) {
    console.log('Notification row:');
    console.log(JSON.stringify(notifAdmin.data[0], null, 2));
  }

  if (!offersAdmin.data || offersAdmin.data.length === 0) {
    console.log('\n❌ STAGE 3 FAILED — No technician_offers created by backend trigger!');
    process.exit(1);
  }

  // ----------------------------------------------------------------------
  // STEP 5 & 6: Technician Dashboard Query & Step-by-Step Filter Isolation
  // ----------------------------------------------------------------------
  console.log('\n' + '─'.repeat(60));
  log('STAGE 5 & 6: Technician Dashboard query & Step-by-step filter isolation');
  console.log('─'.repeat(60));

  log(`Target technician_id (technician_profiles.id): ${techProfileId}`);
  log(`Logged in technician user auth.uid(): ${techUserId}`);

  // Query as authenticated technician client
  const nowStr = new Date().toISOString();

  // Exact query used by TechnicianDashboard.tsx
  log('\n--- Exact TechnicianDashboard query ---');
  const dashQuery = await techClient
    .from('technician_offers')
    .select(`
      *,
      repair:repair_request_id(
        *,
        customer:customer_id(full_name, email, phone_number),
        pickup_address:pickup_address_id(*)
      )
    `)
    .eq('technician_id', techProfileId)
    .eq('status', 'Pending')
    .gt('expires_at', nowStr)
    .order('created_at', { ascending: false });

  log(`error      : ${JSON.stringify(dashQuery.error)}`);
  log(`row count  : ${dashQuery.data?.length ?? 0}`);
  log(`data       : ${JSON.stringify(dashQuery.data, null, 2)}`);

  console.log('\n--- Step-by-Step Filter Isolation ---');

  // Filter A: No filters (as techClient)
  const filterA = await techClient.from('technician_offers').select('*').order('created_at', { ascending: false });
  log(`Filter A (No filters)                            : ${filterA.data?.length ?? 0} rows | error: ${JSON.stringify(filterA.error)}`);
  if (filterA.data && filterA.data.length > 0) {
    console.log('Filter A data:', JSON.stringify(filterA.data, null, 2));
  }

  // Filter B: + eq(technician_id, techProfileId)
  const filterB = await techClient.from('technician_offers').select('*').eq('technician_id', techProfileId);
  log(`Filter B (+ technician_id = ${techProfileId}) : ${filterB.data?.length ?? 0} rows | error: ${JSON.stringify(filterB.error)}`);

  // Filter C: + eq(status, 'Pending')
  const filterC = await techClient.from('technician_offers').select('*').eq('technician_id', techProfileId).eq('status', 'Pending');
  log(`Filter C (+ status = 'Pending')                 : ${filterC.data?.length ?? 0} rows | error: ${JSON.stringify(filterC.error)}`);

  // Filter D: + gt(expires_at, now)
  const filterD = await techClient.from('technician_offers').select('*').eq('technician_id', techProfileId).eq('status', 'Pending').gt('expires_at', nowStr);
  log(`Filter D (+ expires_at > now)                   : ${filterD.data?.length ?? 0} rows | error: ${JSON.stringify(filterD.error)}`);

  // ----------------------------------------------------------------------
  // STEP 7: Realtime Subscription Test
  // ----------------------------------------------------------------------
  console.log('\n' + '─'.repeat(60));
  log('STAGE 7: Technician Realtime Subscription Test');
  console.log('─'.repeat(60));

  let realtimeFired = false;
  let realtimePayload = null;

  const techChannel = techClient
    .channel(`technician-offers-${techProfileId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'technician_offers',
        filter: `technician_id=eq.${techProfileId}`
      },
      (payload) => {
        realtimeFired = true;
        realtimePayload = payload;
        log(`✅ Realtime event received: ${JSON.stringify(payload.new)}`);
      }
    )
    .subscribe((status) => {
      log(`Realtime channel status: ${status}`);
    });

  // Trigger a new offer insertion to test realtime
  log('Inserting second offer to test realtime subscription...');
  const offer2 = await admin.from('technician_offers').insert({
    repair_request_id: repair.id,
    technician_id: techProfileId,
    status: 'Pending',
    expires_at: new Date(Date.now() + 86400000).toISOString()
  }).select();

  log(`Second offer inserted (admin): ${JSON.stringify(offer2.data)} | error: ${JSON.stringify(offer2.error)}`);

  await new Promise(r => setTimeout(r, 5000));
  await techClient.removeChannel(techChannel);

  log(`Realtime event received: ${realtimeFired ? 'YES ✅' : 'NO ❌'}`);

  console.log('\n' + '='.repeat(70));
  console.log('SUMMARY OF STAGE VERIFICATION');
  console.log('=' .repeat(70));
}

main().catch(console.error);
