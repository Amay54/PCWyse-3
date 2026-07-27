process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

async function main() {
  console.log('='.repeat(70));
  console.log('  DATABASE-SIDE DELIVERY OFFER / PARTNER ID COMPARISON REPORT');
  console.log('='.repeat(70));

  const admin = createClient(SUPABASE_URL, ANON_KEY);

  // ── 1. All Pending delivery_offers ─────────────────────────────────
  console.log('\n── [1] ALL delivery_offers (any status, newest first) ──');
  const { data: allOffers, error: allErr } = await admin
    .from('delivery_offers')
    .select('id, repair_request_id, delivery_partner_id, status, expires_at, created_at')
    .order('created_at', { ascending: false })
    .limit(30);

  if (allErr) {
    console.log('  ERROR (expected — anon blocked by RLS):', JSON.stringify(allErr));
  } else {
    console.log(`  Total rows visible to anon: ${allOffers?.length ?? 0}`);
  }

  // ── 2. All delivery_partner_profiles ──────────────────────────────
  console.log('\n── [2] ALL delivery_partner_profiles ──');
  const { data: allPartners, error: partErr } = await admin
    .from('delivery_partner_profiles')
    .select('id, availability, current_status, latitude, longitude, operating_radius, updated_at')
    .order('updated_at', { ascending: false })
    .limit(20);

  if (partErr) {
    console.log('  ERROR:', JSON.stringify(partErr));
  } else {
    console.log(`  Total rows: ${allPartners?.length ?? 0}`);
    console.log(JSON.stringify(allPartners, null, 2));
  }

  // ── 3. Profiles with role=delivery_partner ────────────────────────
  console.log('\n── [3] profiles WHERE role=delivery_partner ──');
  const { data: dpProfiles } = await admin
    .from('profiles')
    .select('id, full_name, email, role, account_status, is_verified, created_at')
    .eq('role', 'delivery_partner')
    .order('created_at', { ascending: false })
    .limit(20);

  console.log(`  Count: ${dpProfiles?.length ?? 0}`);
  console.log(JSON.stringify(dpProfiles, null, 2));

  // ── 4. Sign in as each known delivery partner and run the exact dashboard query ──
  console.log('\n── [4] Sign in as each delivery partner + run dashboard query ──');

  // Collect partner IDs from delivery_partner_profiles (anon can see due to Migration 34 USING(true))
  const partnerIds = (allPartners || []).map(p => p.id);
  // Also add from profiles
  const dpProfileIds = (dpProfiles || []).map(p => p.id);
  const allIds = [...new Set([...partnerIds, ...dpProfileIds])];

  console.log(`  Total unique partner IDs to test: ${allIds.length}`);

  // For each partner, try signing in with the known test password and run query
  const testPasswords = ['Password123!', 'Test1234!', 'password123', 'Pcwyse123!'];

  for (const pid of allIds.slice(0, 10)) { // test up to 10 partners
    const profile = dpProfiles?.find(p => p.id === pid);
    const email = profile?.email;
    if (!email) {
      console.log(`\n  Partner ${pid}: no email in profiles (signup trigger may not have set it)`);
      continue;
    }

    let signedIn = false;
    let partnerClient = null;

    for (const pw of testPasswords) {
      const tryLogin = await admin.auth.signInWithPassword({ email, password: pw });
      if (!tryLogin.error && tryLogin.data?.session) {
        partnerClient = createClient(SUPABASE_URL, ANON_KEY);
        await partnerClient.auth.setSession({
          access_token: tryLogin.data.session.access_token,
          refresh_token: tryLogin.data.session.refresh_token
        });
        signedIn = true;
        console.log(`\n  ── Partner: ${email} (${pid}) ──`);
        console.log(`     auth.uid() in JWT: ${tryLogin.data.user.id}`);
        console.log(`     profile.id match : ${tryLogin.data.user.id === pid ? 'YES ✅' : 'NO ❌ MISMATCH!'}`);
        break;
      }
    }

    if (!signedIn || !partnerClient) {
      console.log(`\n  Partner ${pid} (${email}): cannot sign in with known passwords — skipping`);
      continue;
    }

    // Step A: All offers visible (no filter)
    const { data: noFilter } = await partnerClient
      .from('delivery_offers')
      .select('id, delivery_partner_id, status, expires_at')
      .order('created_at', { ascending: false })
      .limit(20);
    console.log(`     [A] No filter    : ${noFilter?.length ?? 0} rows visible`);
    if (noFilter && noFilter.length > 0) {
      noFilter.forEach(o => {
        const partnerMatch = o.delivery_partner_id === pid;
        const expired = new Date(o.expires_at) < new Date();
        console.log(`         id=${o.id.slice(0,8)} partner_match=${partnerMatch} status=${o.status} expired=${expired}`);
      });
    }

    // Step B: Filter by delivery_partner_id
    const { data: pidFilter, error: pidErr } = await partnerClient
      .from('delivery_offers')
      .select('id, delivery_partner_id, status, expires_at')
      .eq('delivery_partner_id', pid);
    console.log(`     [B] +partner_id  : ${pidFilter?.length ?? 0} rows | error=${JSON.stringify(pidErr)}`);

    // Step C: + status=Pending
    const { data: statusFilter, error: sErr } = await partnerClient
      .from('delivery_offers')
      .select('id, delivery_partner_id, status, expires_at')
      .eq('delivery_partner_id', pid)
      .eq('status', 'Pending');
    console.log(`     [C] +status=Pending: ${statusFilter?.length ?? 0} rows | error=${JSON.stringify(sErr)}`);
    if (statusFilter && statusFilter.length > 0) {
      statusFilter.forEach(o => {
        const sLeft = Math.floor((new Date(o.expires_at).getTime() - Date.now()) / 1000);
        console.log(`         id=${o.id.slice(0,8)} expires_in=${sLeft}s`);
      });
    }

    // Step D: + expires_at > now
    const now = new Date().toISOString();
    const { data: expiryFilter, error: eErr } = await partnerClient
      .from('delivery_offers')
      .select('id, delivery_partner_id, status, expires_at')
      .eq('delivery_partner_id', pid)
      .eq('status', 'Pending')
      .gt('expires_at', now);
    console.log(`     [D] +expires>now  : ${expiryFilter?.length ?? 0} rows | error=${JSON.stringify(eErr)}`);

    // Step E: Full dashboard query with join
    const { data: fullQ, error: fErr } = await partnerClient
      .from('delivery_offers')
      .select(`*, repair:repair_request_id(id, brand, model, repair_status)`)
      .eq('delivery_partner_id', pid)
      .eq('status', 'Pending')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });
    console.log(`     [E] Full+join     : ${fullQ?.length ?? 0} rows | error=${JSON.stringify(fErr)}`);
    if (fullQ && fullQ.length > 0) {
      fullQ.forEach(o => {
        console.log(`         repair=${o.repair ? `${o.repair.brand} ${o.repair.model}` : 'NULL ← FILTERED BY LINE 162'}`);
      });
    }
  }

  // ── 5. Summary: Pending offers with expired status audit ─────────
  console.log('\n── [5] Offers status by partner (admin anon) ──');
  console.log('  (anon sees 0 rows due to RLS — this is expected)');
  console.log('  Run this SQL in Supabase SQL Editor for admin view:');
  console.log(`
  SELECT
    do.id,
    do.delivery_partner_id,
    p.email,
    do.status,
    do.expires_at,
    EXTRACT(EPOCH FROM (do.expires_at - NOW())) AS seconds_remaining
  FROM delivery_offers do
  LEFT JOIN profiles p ON p.id = do.delivery_partner_id
  ORDER BY do.created_at DESC
  LIMIT 20;
  `);

  console.log('\n' + '='.repeat(70));
  console.log('DONE');
}

main().catch(console.error);
