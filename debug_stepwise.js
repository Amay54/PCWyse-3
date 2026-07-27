process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

// The exact partner ID from the verified live Pending row
const TARGET_PARTNER_ID = 'f6068966-97d9-4472-85b2-1cc55d21a2c2';
const TARGET_EMAIL = 'e2e_del_827725@pcwyse.com';
const PASSWORD = 'Password123!';

async function main() {
  console.log('='.repeat(70));
  console.log('  STEP-BY-STEP FILTER ISOLATION');
  console.log('  Partner: ' + TARGET_PARTNER_ID);
  console.log('='.repeat(70));

  const client = createClient(SUPABASE_URL, ANON_KEY);

  // ── Sign in ───────────────────────────────────────────────────────
  const { data: loginData, error: loginErr } = await client.auth.signInWithPassword({
    email: TARGET_EMAIL,
    password: PASSWORD,
  });

  if (loginErr || !loginData.session) {
    console.error('LOGIN FAILED:', JSON.stringify(loginErr));
    process.exit(1);
  }

  console.log('\n── AUTH ──');
  console.log('user.id              :', loginData.user.id);
  console.log('session.access_token :', loginData.session.access_token.slice(0, 40) + '...');
  console.log('user_metadata.role   :', loginData.user.user_metadata?.role);
  const userId = loginData.user.id;

  if (userId !== TARGET_PARTNER_ID) {
    console.log('⚠ WARNING: logged-in user.id DOES NOT MATCH expected partner ID!');
    console.log('  Expected :', TARGET_PARTNER_ID);
    console.log('  Got      :', userId);
  } else {
    console.log('user.id match        : YES ✅ (' + userId + ')');
  }

  const now = new Date().toISOString();
  console.log('now (expires filter) :', now);

  // ── STEP A: select('*') — no filters ─────────────────────────────
  console.log('\n── STEP A: .from("delivery_offers").select("*") — no filters ──');
  const stepA = await client.from('delivery_offers').select('*').order('created_at', { ascending: false });
  console.log('error :', JSON.stringify(stepA.error));
  console.log('rows  :', stepA.data?.length ?? 0);
  console.log('data  :', JSON.stringify(stepA.data, null, 2));

  // ── STEP B: + eq(delivery_partner_id, user.id) ────────────────────
  console.log('\n── STEP B: + .eq("delivery_partner_id", "' + userId + '") ──');
  const stepB = await client
    .from('delivery_offers')
    .select('*')
    .eq('delivery_partner_id', userId)
    .order('created_at', { ascending: false });
  console.log('error :', JSON.stringify(stepB.error));
  console.log('rows  :', stepB.data?.length ?? 0);
  console.log('data  :', JSON.stringify(stepB.data, null, 2));

  // ── STEP C: + eq(status, 'Pending') ──────────────────────────────
  console.log('\n── STEP C: + .eq("status", "Pending") ──');
  const stepC = await client
    .from('delivery_offers')
    .select('*')
    .eq('delivery_partner_id', userId)
    .eq('status', 'Pending')
    .order('created_at', { ascending: false });
  console.log('error :', JSON.stringify(stepC.error));
  console.log('rows  :', stepC.data?.length ?? 0);
  console.log('data  :', JSON.stringify(stepC.data, null, 2));
  if (stepC.data) {
    stepC.data.forEach(r => {
      const sLeft = Math.floor((new Date(r.expires_at).getTime() - Date.now()) / 1000);
      console.log('  → id=' + r.id + ' expires_at=' + r.expires_at + ' (' + sLeft + 's remaining)');
    });
  }

  // ── STEP D: + gt(expires_at, now) ────────────────────────────────
  const nowD = new Date().toISOString();
  console.log('\n── STEP D: + .gt("expires_at", "' + nowD + '") ──');
  const stepD = await client
    .from('delivery_offers')
    .select('*')
    .eq('delivery_partner_id', userId)
    .eq('status', 'Pending')
    .gt('expires_at', nowD)
    .order('created_at', { ascending: false });
  console.log('error :', JSON.stringify(stepD.error));
  console.log('rows  :', stepD.data?.length ?? 0);
  console.log('data  :', JSON.stringify(stepD.data, null, 2));

  if ((stepC.data?.length ?? 0) > 0 && (stepD.data?.length ?? 0) === 0) {
    console.log('\n  ❌ EXACT FAILING FILTER: .gt("expires_at", now)');
    console.log('     All Pending rows have expires_at in the PAST.');
    const r = stepC.data[0];
    const sLeft = Math.floor((new Date(r.expires_at).getTime() - Date.now()) / 1000);
    console.log('     expires_at  :', r.expires_at);
    console.log('     now         :', nowD);
    console.log('     seconds diff:', sLeft, '(negative = expired)');
  }

  // ── STEP E: + nested repair join ─────────────────────────────────
  const nowE = new Date().toISOString();
  console.log('\n── STEP E: + repair:repair_request_id(...) join (full dashboard query) ──');
  const stepE = await client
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
    .eq('delivery_partner_id', userId)
    .eq('status', 'Pending')
    .gt('expires_at', nowE)
    .order('created_at', { ascending: false });
  console.log('error :', JSON.stringify(stepE.error));
  console.log('rows  :', stepE.data?.length ?? 0);
  console.log('data  :', JSON.stringify(stepE.data, null, 2));

  // ── STEP E2: join WITHOUT expires_at filter (isolate join vs expiry) ─
  console.log('\n── STEP E2: join WITHOUT expires_at filter (does join work at all?) ──');
  const stepE2 = await client
    .from('delivery_offers')
    .select(`
      id, delivery_partner_id, status, expires_at,
      repair:repair_request_id(id, brand, model, repair_status)
    `)
    .eq('delivery_partner_id', userId)
    .eq('status', 'Pending')
    .order('created_at', { ascending: false });
  console.log('error :', JSON.stringify(stepE2.error));
  console.log('rows  :', stepE2.data?.length ?? 0);
  if (stepE2.data) {
    stepE2.data.forEach(r => {
      const sLeft = Math.floor((new Date(r.expires_at).getTime() - Date.now()) / 1000);
      console.log('  → id=' + r.id);
      console.log('    expires_in  :', sLeft + 's');
      console.log('    repair      :', r.repair ? JSON.stringify(r.repair) : 'NULL ← join broken');
    });
  }

  // ── Summary ──────────────────────────────────────────────────────
  console.log('\n' + '='.repeat(70));
  console.log('FILTER ISOLATION SUMMARY');
  console.log('='.repeat(70));
  const counts = [
    ['A - no filter',           stepA.data?.length ?? 0],
    ['B - +partner_id',         stepB.data?.length ?? 0],
    ['C - +status=Pending',     stepC.data?.length ?? 0],
    ['D - +expires_at>now',     stepD.data?.length ?? 0],
    ['E - +join (full query)',   stepE.data?.length ?? 0],
    ['E2- +join (no expiry)',    stepE2.data?.length ?? 0],
  ];
  counts.forEach(([label, count]) => {
    const flag = count > 0 ? '✅' : '❌';
    console.log('  ' + flag + '  Step ' + label + ': ' + count + ' row(s)');
  });

  // Find exact failing step
  for (let i = 1; i < counts.length; i++) {
    if (counts[i][1] === 0 && counts[i-1][1] > 0) {
      console.log('\n  ❌ EXACT FAILING FILTER: Step ' + counts[i][0]);
    }
  }
  console.log('='.repeat(70));
}

main().catch(console.error);
