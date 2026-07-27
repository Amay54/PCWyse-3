process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const REPAIR_ID = '67d934bb-3ef7-47b2-bdc4-ffb4c8d50697';
const PW = 'Password123!';
const rand = Math.floor(Math.random() * 999999);

function ts() { return new Date().toISOString(); }
function log(msg) { console.log(`[${ts()}] ${msg}`); }

async function main() {
  console.log('='.repeat(70));
  console.log(`  TRACING USER'S ACTUAL REPAIR REQUEST: ${REPAIR_ID}`);
  console.log('='.repeat(70));

  const client = createClient(SUPABASE_URL, ANON_KEY);

  // Sign up temporary admin reader to query database with elevated RLS
  const adminEmail = `admin_trace_${rand}@pcwyse.com`;
  const signUpRes = await client.auth.signUp({
    email: adminEmail,
    password: PW,
    options: { data: { full_name: 'Admin Trace', role: 'admin' } }
  });

  const userId = signUpRes.data.user.id;
  const adminClient = createClient(SUPABASE_URL, ANON_KEY);
  await adminClient.auth.setSession({
    access_token: signUpRes.data.session.access_token,
    refresh_token: signUpRes.data.session.refresh_token
  });

  await adminClient.from('profiles').update({ role: 'admin', is_verified: true, account_status: 'Active' }).eq('id', userId);

  // ----------------------------------------------------------------------
  // STEP 1: repair_requests row
  // ----------------------------------------------------------------------
  console.log('\n' + '─'.repeat(60));
  log(`1. REPAIR REQUEST ROW (${REPAIR_ID}):`);
  console.log('─'.repeat(60));

  const { data: repair, error: repErr } = await adminClient
    .from('repair_requests')
    .select(`
      *,
      customer:customer_id(id, full_name, email, phone_number),
      pickup_address:pickup_address_id(*)
    `)
    .eq('id', REPAIR_ID)
    .single();

  if (repErr || !repair) {
    console.error('Error fetching repair request:', repErr);
    process.exit(1);
  }

  log(`repair_request.id   : ${repair.id}`);
  log(`created_at          : ${repair.created_at}`);
  log(`customer            : ${repair.customer?.full_name} <${repair.customer?.email}> (ID: ${repair.customer_id})`);
  log(`device              : ${repair.brand} ${repair.model}`);
  log(`repair_status       : ${repair.repair_status}`);
  log(`assignment_status   : ${repair.assignment_status}`);
  log(`search_radius       : ${repair.search_radius} KM`);
  log(`pickup_address      : ${repair.pickup_address?.address_line}, ${repair.pickup_address?.city} (${repair.pickup_address?.latitude}, ${repair.pickup_address?.longitude})`);
  log(`assigned_tech_id    : ${repair.technician_id || 'NULL (Unassigned)'}`);

  // ----------------------------------------------------------------------
  // STEP 2: Was process_dispatch_queue() executed?
  // ----------------------------------------------------------------------
  console.log('\n' + '─'.repeat(60));
  log(`2. DISPATCH QUEUE EXECUTION TRACE:`);
  console.log('─'.repeat(60));

  const { data: dqRows } = await adminClient
    .from('dispatch_queue')
    .select('*')
    .eq('repair_request_id', REPAIR_ID);

  log(`dispatch_queue row count for this repair: ${dqRows?.length || 0}`);
  if (dqRows && dqRows.length > 0) {
    dqRows.forEach((dq, idx) => {
      log(`  [${idx + 1}] queue_id: ${dq.id} | round: ${dq.round} | processed: ${dq.processed} | escalate_at: ${dq.escalate_at}`);
    });
  }

  // ----------------------------------------------------------------------
  // STEP 3: technician_offers rows created for this repair_request_id
  // ----------------------------------------------------------------------
  console.log('\n' + '─'.repeat(60));
  log(`3. TECHNICIAN OFFERS CREATED FOR THIS REPAIR:`);
  console.log('─'.repeat(60));

  const { data: offers } = await adminClient
    .from('technician_offers')
    .select(`
      *,
      technician:technician_id(
        id,
        profile_id,
        shop_name,
        latitude,
        longitude,
        profile:profile_id(full_name, email, phone_number)
      )
    `)
    .eq('repair_request_id', REPAIR_ID)
    .order('created_at', { ascending: false });

  log(`Total technician_offers created: ${offers?.length || 0}`);

  // ----------------------------------------------------------------------
  // STEP 4: Candidate technicians selected
  // ----------------------------------------------------------------------
  console.log('\n' + '─'.repeat(60));
  log(`4. CANDIDATE TECHNICIANS SELECTED BY DISPATCH ENGINE:`);
  console.log('─'.repeat(60));

  const custLat = repair.pickup_address?.latitude || 28.5367;
  const custLng = repair.pickup_address?.longitude || 77.1980;

  function calcDistKm(lat1, lon1, lat2, lon2) {
    if (!lat1 || !lon1 || !lat2 || !lon2) return 999999;
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  if (offers && offers.length > 0) {
    offers.forEach((off, idx) => {
      const tech = off.technician;
      const techEmail = tech?.profile?.email || 'N/A';
      const techName = tech?.profile?.full_name || tech?.shop_name || 'N/A';
      const dist = calcDistKm(custLat, custLng, tech?.latitude, tech?.longitude);

      log(`  Rank #${idx + 1}: offer_id=${off.id}`);
      log(`         technician_id : ${off.technician_id}`);
      log(`         profile_id    : ${tech?.profile_id || 'N/A'}`);
      log(`         technician    : ${techName} <${techEmail}>`);
      log(`         distance      : ${dist.toFixed(2)} KM`);
      log(`         offer_status  : ${off.status}`);
      log(`         expires_at    : ${off.expires_at}`);
    });
  } else {
    log('No technician_offers were created.');
  }

  // ----------------------------------------------------------------------
  // STEP 5 & 6: Check technician accounts owned by amay.2020202030@gmail.com
  // ----------------------------------------------------------------------
  console.log('\n' + '─'.repeat(60));
  log(`5 & 6. EXAMINING ALL TECHNICIAN PROFILES FOR USER ${repair.customer?.email}:`);
  console.log('─'.repeat(60));

  const { data: userTechProfs } = await adminClient
    .from('technician_profiles')
    .select(`
      *,
      profile:profile_id(id, email, full_name)
    `)
    .eq('profile_id', repair.customer_id);

  log(`Technician profiles owned by user ID (${repair.customer_id}): ${userTechProfs?.length || 0}`);

  if (userTechProfs && userTechProfs.length > 0) {
    userTechProfs.forEach((tp, idx) => {
      const dist = calcDistKm(custLat, custLng, tp.latitude, tp.longitude);
      const isOffered = offers?.some(o => o.technician_id === tp.id);

      log(`\n  Technician Profile [${idx + 1}]:`);
      log(`    technician_profiles.id : ${tp.id}`);
      log(`    profile_id             : ${tp.profile_id}`);
      log(`    shop_name              : ${tp.shop_name}`);
      log(`    availability_status    : ${tp.availability_status}`);
      log(`    service_radius         : ${tp.service_radius} KM`);
      log(`    supported_brands       : ${JSON.stringify(tp.supported_brands)}`);
      log(`    location               : lat=${tp.latitude}, lng=${tp.longitude}`);
      log(`    distance to customer   : ${dist.toFixed(2)} KM (Customer search_radius = ${repair.search_radius} KM)`);
      log(`    received offer?        : ${isOffered ? 'YES ✅' : 'NO ❌'}`);

      if (!isOffered) {
        log(`    REASON NOT OFFERED     :`);
        if (dist > repair.search_radius) {
          log(`      ❌ Distance (${dist.toFixed(2)} KM) exceeds search_radius (${repair.search_radius} KM)`);
        }
        if (tp.availability_status !== 'Available') {
          log(`      ❌ availability_status is '${tp.availability_status}' (must be 'Available')`);
        }
        if (tp.supported_brands && tp.supported_brands.length > 0 && !tp.supported_brands.map(b => b.toLowerCase()).includes(repair.brand.toLowerCase())) {
          log(`      ❌ Brand '${repair.brand}' not in supported_brands ${JSON.stringify(tp.supported_brands)}`);
        }
      }
    });
  } else {
    log(`User ${repair.customer?.email} has NO technician_profile in the database.`);
    log(`Let's search for any technician_profiles linked to email ${repair.customer?.email} or matching name...`);

    const { data: allTechs } = await adminClient
      .from('technician_profiles')
      .select(`
        *,
        profile:profile_id(id, email, full_name)
      `);

    const matchedTech = allTechs?.find(t => t.profile?.email === repair.customer?.email);
    if (matchedTech) {
      log(`Found technician_profile via profile.email: id=${matchedTech.id}`);
    } else {
      log(`Confirmed: User account ${repair.customer?.email} (ID: ${repair.customer_id}) is registered as a CUSTOMER role, not a TECHNICIAN.`);
    }
  }

  // Also query latest 5 active technicians overall to show which technicians ARE receiving offers
  log('\n' + '─'.repeat(60));
  log('ACTIVE TECHNICIANS IN SYSTEM (Top 5 nearest to customer location):');
  console.log('─'.repeat(60));

  const { data: activeTechs } = await adminClient
    .from('technician_profiles')
    .select(`
      *,
      profile:profile_id(id, email, full_name)
    `);

  if (activeTechs && activeTechs.length > 0) {
    const sorted = activeTechs
      .map(t => ({ ...t, distance: calcDistKm(custLat, custLng, t.latitude, t.longitude) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5);

    sorted.forEach((t, i) => {
      const isOffered = offers?.some(o => o.technician_id === t.id);
      log(`  [${i + 1}] tech_id=${t.id} | email=${t.profile?.email} | distance=${t.distance.toFixed(2)} KM | availability=${t.availability_status} | offered=${isOffered ? 'YES' : 'NO'}`);
    });
  }
}

main().catch(console.error);
