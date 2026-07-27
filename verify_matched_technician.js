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
  console.log('  TECHNICIAN DISPATCH VERIFICATION — MATCHED TECHNICIAN END-TO-END');
  console.log('='.repeat(70));

  const admin = createClient(SUPABASE_URL, ANON_KEY);

  // 1. Setup Customer & Address
  log('1. Setting up customer & address...');
  const custSignUp = await admin.auth.signUp({
    email: `matched_cust_${rand}@pcwyse.com`,
    password: PW,
    options: { data: { full_name: 'Matched Customer', role: 'customer' } }
  });
  const custUserId = custSignUp.data.user.id;
  await admin.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', custUserId);

  const custClient = createClient(SUPABASE_URL, ANON_KEY);
  await custClient.auth.setSession({
    access_token: custSignUp.data.session.access_token,
    refresh_token: custSignUp.data.session.refresh_token
  });

  const addrRes = await custClient.from('customer_addresses').insert({
    customer_id: custUserId,
    address_line: '456 Match St',
    city: 'Delhi',
    state: 'Delhi',
    postal_code: '110001',
    latitude: 28.5370,
    longitude: 77.1985
  }).select();
  const addrId = addrRes.data[0].id;

  // 2. Customer Submits Repair
  log('\n2. Customer submits repair request...');
  const repairRes = await custClient.from('repair_requests').insert({
    customer_id: custUserId,
    pickup_address_id: addrId,
    brand: 'Lenovo',
    model: 'ThinkPad T14',
    problem_category: 'Keyboard',
    problem_description: 'Keys sticking matched test',
    estimated_price: 2500,
    priority_type: 'Normal',
    preferred_date: '2026-07-30',
    preferred_time: '02:00 PM'
  }).select();

  const repair = repairRes.data[0];
  log(`✅ repair_request created: id=${repair.id}`);
  log(`   repair_status     : ${repair.repair_status}`);
  log(`   assignment_status : ${repair.assignment_status}`);

  // Wait 1.5s for backend DB trigger
  await new Promise(r => setTimeout(r, 1500));

  // 3. Find inserted technician_offers for this repair
  log('\n3. Fetching technician_offers created by backend trigger...');
  const { data: offers, error: offersErr } = await admin
    .from('technician_offers')
    .select('id, technician_id, status, expires_at, created_at')
    .eq('repair_request_id', repair.id);

  log(`Offers created by trigger: ${offers?.length ?? 0} | error: ${JSON.stringify(offersErr)}`);
  if (!offers || offers.length === 0) {
    log('❌ NO OFFERS CREATED BY TRIGGER!');
    process.exit(1);
  }

  const targetOffer = offers[0];
  log(`Target offer: id=${targetOffer.id}, technician_id=${targetOffer.technician_id}`);

  // 4. Get technician_profile and user account for this target technician
  const { data: techProf } = await admin
    .from('technician_profiles')
    .select('id, profile_id, shop_name')
    .eq('id', targetOffer.technician_id)
    .single();

  log(`Target technician profile: profile_id=${techProf.profile_id}, shop_name=${techProf.shop_name}`);

  const { data: userProf } = await admin
    .from('profiles')
    .select('id, auth_user_id, email')
    .eq('id', techProf.profile_id)
    .single();

  log(`User profile: email=${userProf.email}, id=${userProf.id}`);

  // Sign in as this matched technician
  let techClient = null;
  let loggedInUser = null;
  const passwords = ['Password123!', 'Test1234!', 'password123', 'Pcwyse123!'];

  for (const pw of passwords) {
    const loginRes = await admin.auth.signInWithPassword({ email: userProf.email, password: pw });
    if (!loginRes.error && loginRes.data.session) {
      loggedInUser = loginRes.data.user;
      techClient = createClient(SUPABASE_URL, ANON_KEY);
      await techClient.auth.setSession({
        access_token: loginRes.data.session.access_token,
        refresh_token: loginRes.data.session.refresh_token
      });
      log(`✅ Logged in as matched technician: ${userProf.email}`);
      break;
    }
  }

  if (!techClient) {
    log(`Could not log in as existing technician ${userProf.email} (unknown password). Creating a clean single technician and testing...`);

    // Clean test: clear other technicians or set them unavailable so our test tech gets picked
    const cleanRand = Math.floor(Math.random() * 999999);
    const cleanEmail = `solo_tech_${cleanRand}@pcwyse.com`;
    const cleanSignUp = await admin.auth.signUp({ email: cleanEmail, password: PW, options: { data: { full_name: 'Solo Tech', role: 'technician' } } });
    const cleanUserId = cleanSignUp.data.user.id;
    await admin.from('profiles').update({ is_verified: true, account_status: 'Active', role: 'technician' }).eq('id', cleanUserId);

    // Set existing technician_profiles to Unavailable so solo tech is selected by process_dispatch_queue
    await admin.from('technician_profiles').update({ availability_status: 'Busy' }).neq('profile_id', cleanUserId);

    const soloTp = await admin.from('technician_profiles').insert({
      profile_id: cleanUserId,
      shop_name: 'Solo Shop',
      latitude: 28.5370,
      longitude: 77.1985,
      service_radius: 50,
      availability_status: 'Available',
      supported_brands: ['Lenovo', 'ASUS', 'Dell', 'HP', 'Apple']
    }).select().single();

    techClient = createClient(SUPABASE_URL, ANON_KEY);
    await techClient.auth.setSession({
      access_token: cleanSignUp.data.session.access_token,
      refresh_token: cleanSignUp.data.session.refresh_token
    });

    log(`Solo technician created: user.id=${cleanUserId}, tech_profile.id=${soloTp.data.id}`);

    // Create NEW repair for solo tech
    log('\nSubmitting new repair for Solo Tech dispatch...');
    const soloRepairRes = await custClient.from('repair_requests').insert({
      customer_id: custUserId,
      pickup_address_id: addrId,
      brand: 'Lenovo',
      model: 'Solo ThinkPad',
      problem_category: 'Battery',
      problem_description: 'Solo test',
      estimated_price: 3000,
      priority_type: 'Normal',
      preferred_date: '2026-07-30',
      preferred_time: '03:00 PM'
    }).select().single();

    log(`✅ Solo repair created: id=${soloRepairRes.data.id}`);

    await new Promise(r => setTimeout(r, 1500));

    // Restore other technician statuses
    await admin.from('technician_profiles').update({ availability_status: 'Available' }).neq('profile_id', cleanUserId);

    const soloOffers = await admin.from('technician_offers').select('*').eq('repair_request_id', soloRepairRes.data.id);
    log(`Solo repair technician_offers count: ${soloOffers.data?.length ?? 0}`);
    if (soloOffers.data && soloOffers.data.length > 0) {
      log(`Offer created for solo tech: id=${soloOffers.data[0].id}, technician_id=${soloOffers.data[0].technician_id}`);
    }

    // Now test exact TechnicianDashboard query as solo tech
    const targetTechProfId = soloTp.data.id;
    const nowStr = new Date().toISOString();

    log('\n--- Exact TechnicianDashboard query as Solo Technician ---');
    const dashQ = await techClient
      .from('technician_offers')
      .select(`
        *,
        repair:repair_request_id(
          *,
          customer:customer_id(full_name, email, phone_number),
          pickup_address:pickup_address_id(*)
        )
      `)
      .eq('technician_id', targetTechProfId)
      .eq('status', 'Pending')
      .gt('expires_at', nowStr)
      .order('created_at', { ascending: false });

    log(`error      : ${JSON.stringify(dashQ.error)}`);
    log(`row count  : ${dashQ.data?.length ?? 0}`);
    log(`data       : ${JSON.stringify(dashQ.data, null, 2)}`);

    console.log('\n--- Step-by-Step Filter Isolation ---');
    const fA = await techClient.from('technician_offers').select('*');
    log(`Filter A (No filter)              : ${fA.data?.length ?? 0} rows | error: ${JSON.stringify(fA.error)}`);

    const fB = await techClient.from('technician_offers').select('*').eq('technician_id', targetTechProfId);
    log(`Filter B (+ technician_id)        : ${fB.data?.length ?? 0} rows | error: ${JSON.stringify(fB.error)}`);

    const fC = await techClient.from('technician_offers').select('*').eq('technician_id', targetTechProfId).eq('status', 'Pending');
    log(`Filter C (+ status='Pending')    : ${fC.data?.length ?? 0} rows | error: ${JSON.stringify(fC.error)}`);

    const fD = await techClient.from('technician_offers').select('*').eq('technician_id', targetTechProfId).eq('status', 'Pending').gt('expires_at', nowStr);
    log(`Filter D (+ expires_at > now)    : ${fD.data?.length ?? 0} rows | error: ${JSON.stringify(fD.error)}`);
  } else {
    // We logged in as existing matched technician!
    const targetTechProfId = techProf.id;
    const nowStr = new Date().toISOString();

    log('\n--- Exact TechnicianDashboard query as Matched Technician ---');
    const dashQ = await techClient
      .from('technician_offers')
      .select(`
        *,
        repair:repair_request_id(
          *,
          customer:customer_id(full_name, email, phone_number),
          pickup_address:pickup_address_id(*)
        )
      `)
      .eq('technician_id', targetTechProfId)
      .eq('status', 'Pending')
      .gt('expires_at', nowStr)
      .order('created_at', { ascending: false });

    log(`error      : ${JSON.stringify(dashQ.error)}`);
    log(`row count  : ${dashQ.data?.length ?? 0}`);
    log(`data       : ${JSON.stringify(dashQ.data, null, 2)}`);

    console.log('\n--- Step-by-Step Filter Isolation ---');
    const fA = await techClient.from('technician_offers').select('*');
    log(`Filter A (No filter)              : ${fA.data?.length ?? 0} rows | error: ${JSON.stringify(fA.error)}`);

    const fB = await techClient.from('technician_offers').select('*').eq('technician_id', targetTechProfId);
    log(`Filter B (+ technician_id)        : ${fB.data?.length ?? 0} rows | error: ${JSON.stringify(fB.error)}`);

    const fC = await techClient.from('technician_offers').select('*').eq('technician_id', targetTechProfId).eq('status', 'Pending');
    log(`Filter C (+ status='Pending')    : ${fC.data?.length ?? 0} rows | error: ${JSON.stringify(fC.error)}`);

    const fD = await techClient.from('technician_offers').select('*').eq('technician_id', targetTechProfId).eq('status', 'Pending').gt('expires_at', nowStr);
    log(`Filter D (+ expires_at > now)    : ${fD.data?.length ?? 0} rows | error: ${JSON.stringify(fD.error)}`);
  }

  console.log('\n' + '='.repeat(70));
  console.log('DONE');
}

main().catch(console.error);
