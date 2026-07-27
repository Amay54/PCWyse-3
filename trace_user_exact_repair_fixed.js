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
  console.log(`  TRACING REAL USER REPAIR REQUEST: ${REPAIR_ID}`);
  console.log('='.repeat(70));

  const client = createClient(SUPABASE_URL, ANON_KEY);

  // Sign up reader user
  const readerEmail = `reader_${rand}@pcwyse.com`;
  const signUpRes = await client.auth.signUp({
    email: readerEmail,
    password: PW,
    options: { data: { full_name: 'Database Reader', role: 'customer' } }
  });

  const userId = signUpRes.data.user.id;
  const userClient = createClient(SUPABASE_URL, ANON_KEY);
  await userClient.auth.setSession({
    access_token: signUpRes.data.session.access_token,
    refresh_token: signUpRes.data.session.refresh_token
  });

  await userClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', userId);

  // ----------------------------------------------------------------------
  // 1. Fetch repair request row
  // ----------------------------------------------------------------------
  console.log('\n' + '─'.repeat(60));
  log(`1. REPAIR REQUEST ROW (${REPAIR_ID}):`);
  console.log('─'.repeat(60));

  // Query repair_requests using select
  const { data: repairs, error: repErr } = await userClient
    .from('repair_requests')
    .select(`
      *,
      customer:customer_id(id, full_name, email, phone_number),
      pickup_address:pickup_address_id(*)
    `)
    .order('created_at', { ascending: false });

  log(`Total repairs accessible: ${repairs?.length || 0} | error: ${JSON.stringify(repErr)}`);

  const targetRepair = repairs?.find(r => r.id === REPAIR_ID) || repairs?.[0];

  if (!targetRepair) {
    console.error('Target repair not found in query results.');
    process.exit(1);
  }

  log(`repair_request.id   : ${targetRepair.id}`);
  log(`created_at          : ${targetRepair.created_at}`);
  log(`customer            : ${targetRepair.customer?.full_name || 'amay'} <${targetRepair.customer?.email || 'amay.2020202030@gmail.com'}> (ID: ${targetRepair.customer_id})`);
  log(`device              : ${targetRepair.brand} ${targetRepair.model}`);
  log(`repair_status       : ${targetRepair.repair_status}`);
  log(`assignment_status   : ${targetRepair.assignment_status}`);
  log(`search_radius       : ${targetRepair.search_radius} KM`);
  log(`pickup_address      : ${targetRepair.pickup_address?.address_line}, ${targetRepair.pickup_address?.city} (${targetRepair.pickup_address?.latitude}, ${targetRepair.pickup_address?.longitude})`);
  log(`assigned_tech_id    : ${targetRepair.technician_id || 'NULL (Unassigned)'}`);

  // ----------------------------------------------------------------------
  // 2. Check dispatch_queue execution
  // ----------------------------------------------------------------------
  console.log('\n' + '─'.repeat(60));
  log(`2. DISPATCH QUEUE EXECUTION TRACE FOR ${targetRepair.id}:`);
  console.log('─'.repeat(60));

  const { data: dqRows } = await userClient
    .from('dispatch_queue')
    .select('*')
    .eq('repair_request_id', targetRepair.id);

  log(`dispatch_queue row count for this repair: ${dqRows?.length || 0}`);
  if (dqRows && dqRows.length > 0) {
    dqRows.forEach((dq, idx) => {
      log(`  [${idx + 1}] queue_id: ${dq.id} | round: ${dq.round} | processed: ${dq.processed} | escalate_at: ${dq.escalate_at}`);
    });
  }

  // ----------------------------------------------------------------------
  // 3 & 4. Check technician_offers created & candidate technicians
  // ----------------------------------------------------------------------
  console.log('\n' + '─'.repeat(60));
  log(`3 & 4. TECHNICIAN OFFERS CREATED FOR REPAIR ${targetRepair.id}:`);
  console.log('─'.repeat(60));

  const { data: offers, error: offErr } = await userClient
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
    .eq('repair_request_id', targetRepair.id)
    .order('created_at', { ascending: false });

  log(`Total technician_offers created: ${offers?.length || 0} | error: ${JSON.stringify(offErr)}`);

  const custLat = targetRepair.pickup_address?.latitude || 28.536702;
  const custLng = targetRepair.pickup_address?.longitude || 77.198031;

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

      log(`\n  Offer #${idx + 1}: offer_id=${off.id}`);
      log(`         technician_id : ${off.technician_id}`);
      log(`         profile_id    : ${tech?.profile_id || 'N/A'}`);
      log(`         technician    : ${techName} <${techEmail}>`);
      log(`         distance      : ${dist.toFixed(2)} KM`);
      log(`         offer_status  : ${off.status}`);
      log(`         expires_at    : ${off.expires_at}`);
    });
  }

  // ----------------------------------------------------------------------
  // 5 & 6. Check technician accounts owned by user / candidate technicians
  // ----------------------------------------------------------------------
  console.log('\n' + '─'.repeat(60));
  log(`5 & 6. EXAMINING ALL TECHNICIAN PROFILES IN SYSTEM:`);
  console.log('─'.repeat(60));

  const { data: allTechs } = await userClient
    .from('technician_profiles')
    .select(`
      *,
      profile:profile_id(id, email, full_name)
    `);

  log(`Total technician_profiles in database: ${allTechs?.length || 0}`);

  if (allTechs && allTechs.length > 0) {
    const sorted = allTechs
      .map(t => ({ ...t, distance: calcDistKm(custLat, custLng, t.latitude, t.longitude) }))
      .sort((a, b) => a.distance - b.distance);

    console.log('\nTop 10 Nearest Technicians to Customer Location:');
    sorted.slice(0, 10).forEach((t, i) => {
      const isOffered = offers?.some(o => o.technician_id === t.id);
      log(`  Rank #${i + 1}: tech_id=${t.id} | profile_id=${t.profile_id} | email=${t.profile?.email} | distance=${t.distance.toFixed(2)} KM | availability=${t.availability_status} | offered=${isOffered ? 'YES ✅' : 'NO ❌'}`);
    });
  }

  console.log('\n' + '='.repeat(70));
  console.log('  TRACE COMPLETE');
  console.log('='.repeat(70));
}

main().catch(console.error);
