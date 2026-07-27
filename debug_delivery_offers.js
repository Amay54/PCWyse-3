process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY; // set this env var if you have it

const adminClient = SERVICE_KEY
  ? createClient(SUPABASE_URL, SERVICE_KEY)
  : null;

const anonClient = createClient(SUPABASE_URL, ANON_KEY);

async function runDiagnostic() {
  console.log('='.repeat(70));
  console.log('   DELIVERY DASHBOARD OFFER VISIBILITY DIAGNOSTIC');
  console.log('='.repeat(70));

  // ─────────────────────────────────────────────────────────────────────
  // STEP 1: Show ALL delivery_offers in the database (admin/anon view)
  // ─────────────────────────────────────────────────────────────────────
  console.log('\n── STEP 1: ALL delivery_offers rows (admin anon select) ──');

  const { data: allOffers, error: allOffersErr } = await anonClient
    .from('delivery_offers')
    .select('id, repair_request_id, delivery_partner_id, status, expires_at, created_at')
    .order('created_at', { ascending: false })
    .limit(20);

  if (allOffersErr) {
    console.error('  ERROR fetching all offers (anon):', JSON.stringify(allOffersErr, null, 2));
  } else {
    console.log(`  Total rows visible to anon: ${allOffers?.length ?? 0}`);
    console.log(JSON.stringify(allOffers, null, 2));
  }

  // ─────────────────────────────────────────────────────────────────────
  // STEP 2: Show every delivery partner in delivery_partner_profiles
  // ─────────────────────────────────────────────────────────────────────
  console.log('\n── STEP 2: ALL delivery_partner_profiles rows ──');

  const { data: allPartners, error: partnerErr } = await anonClient
    .from('delivery_partner_profiles')
    .select('id, availability, current_status, latitude, longitude, operating_radius, updated_at')
    .order('updated_at', { ascending: false })
    .limit(20);

  if (partnerErr) {
    console.error('  ERROR:', JSON.stringify(partnerErr, null, 2));
  } else {
    console.log(`  Total partners: ${allPartners?.length ?? 0}`);
    console.log(JSON.stringify(allPartners, null, 2));
  }

  // ─────────────────────────────────────────────────────────────────────
  // STEP 3: For each Pending offer, check if the delivery_partner_id matches
  //         any courier who might be logged in
  // ─────────────────────────────────────────────────────────────────────
  const pendingOffers = (allOffers || []).filter(o => o.status === 'Pending');
  console.log(`\n── STEP 3: Pending offers count: ${pendingOffers.length} ──`);
  if (pendingOffers.length === 0) {
    console.log('  No Pending offers in table. Dispatch may have failed silently.');
  } else {
    for (const offer of pendingOffers) {
      const expiresAt = new Date(offer.expires_at);
      const now = new Date();
      const secondsLeft = Math.floor((expiresAt.getTime() - now.getTime()) / 1000);
      console.log(`\n  Offer ID       : ${offer.id}`);
      console.log(`  repair_id      : ${offer.repair_request_id}`);
      console.log(`  partner_id     : ${offer.delivery_partner_id}`);
      console.log(`  status         : ${offer.status}`);
      console.log(`  expires_at     : ${offer.expires_at}  (${secondsLeft}s remaining)`);
      console.log(`  EXPIRED?       : ${secondsLeft <= 0 ? 'YES ← DASHBOARD FILTERS THIS OUT' : 'No'}`);
    }
  }

  // ─────────────────────────────────────────────────────────────────────
  // STEP 4: Simulate the EXACT DeliveryDashboard.tsx query
  //         for each partner that has a pending offer
  // ─────────────────────────────────────────────────────────────────────
  console.log('\n── STEP 4: Simulate exact DeliveryDashboard query per partner ──');
  console.log('  Source (line 142-156 of DeliveryDashboard.tsx):');
  console.log(`
    supabase
      .from('delivery_offers')
      .select('*, repair:repair_request_id(*)')
      .eq('delivery_partner_id', user.id)   ← FILTER 1: logged-in partner ID
      .eq('status', 'Pending')              ← FILTER 2: status must be 'Pending'
      .gt('expires_at', new Date().toISOString())  ← FILTER 3: not yet expired
  `);

  const uniquePartnerIds = [...new Set(pendingOffers.map(o => o.delivery_partner_id))];
  console.log(`  Unique partner IDs in Pending offers: ${JSON.stringify(uniquePartnerIds)}`);

  for (const partnerId of uniquePartnerIds) {
    console.log(`\n  ── Simulating as partner: ${partnerId} ──`);

    // Sign in as this partner using a known test credential or use service role
    // We'll simulate the RLS by using anon client and checking what returns
    const now = new Date().toISOString();

    // First: check what anon sees for this partner (no auth = no RLS pass)
    const { data: anonView, error: anonViewErr } = await anonClient
      .from('delivery_offers')
      .select('id, delivery_partner_id, status, expires_at')
      .eq('delivery_partner_id', partnerId)
      .eq('status', 'Pending')
      .gt('expires_at', now);

    console.log(`    Anon client query result for partner ${partnerId}:`);
    console.log(`    Error: ${JSON.stringify(anonViewErr)}`);
    console.log(`    Rows returned: ${anonView?.length ?? 0}`);
    console.log(`    Data: ${JSON.stringify(anonView)}`);

    if (!anonView || anonView.length === 0) {
      console.log(`    ⚠ DIAGNOSIS: Either RLS blocks anon from seeing this partner's offers,`);
      console.log(`      OR the offers are expired (expires_at < now).`);
    }
  }

  // ─────────────────────────────────────────────────────────────────────
  // STEP 5: Check expires_at for ALL pending offers relative to NOW
  // ─────────────────────────────────────────────────────────────────────
  console.log('\n── STEP 5: expires_at audit (current server time) ──');
  const now = new Date();
  console.log(`  JavaScript Date.now(): ${now.toISOString()}`);

  for (const offer of pendingOffers) {
    const expiresAt = new Date(offer.expires_at);
    const secondsLeft = Math.floor((expiresAt.getTime() - now.getTime()) / 1000);
    if (secondsLeft <= 0) {
      console.log(`  ❌ Offer ${offer.id} EXPIRED ${Math.abs(secondsLeft)}s ago — dashboard filter .gt('expires_at', now) will exclude it.`);
    } else {
      console.log(`  ✅ Offer ${offer.id} still valid for ${secondsLeft}s`);
    }
  }

  // ─────────────────────────────────────────────────────────────────────
  // STEP 6: Check RLS policy text from pg_policies (admin only)
  // ─────────────────────────────────────────────────────────────────────
  if (adminClient) {
    console.log('\n── STEP 6: Active RLS policies on delivery_offers (admin) ──');
    const { data: policies, error: pErr } = await adminClient.rpc('pg_policies_for_table', {
      table_name: 'delivery_offers'
    });
    if (pErr) {
      console.log('  (Cannot query pg_policies via rpc — use SQL editor manually):');
      console.log('  SELECT policyname, cmd, qual, with_check FROM pg_policies WHERE tablename = \'delivery_offers\';');
    } else {
      console.log(JSON.stringify(policies, null, 2));
    }
  } else {
    console.log('\n── STEP 6: RLS policy check (no service key available) ──');
    console.log('  Run this in Supabase SQL Editor to verify active policies:');
    console.log(`
  SELECT policyname, cmd, qual, with_check
  FROM pg_policies
  WHERE tablename = 'delivery_offers'
  ORDER BY cmd;
    `);
  }

  // ─────────────────────────────────────────────────────────────────────
  // STEP 7: Print what the dashboard would display for each offer
  // ─────────────────────────────────────────────────────────────────────
  console.log('\n── STEP 7: Delivery Dashboard rendering analysis ──');
  console.log('  availableJobs state is set to offers where:');
  console.log('    1. delivery_partner_id = user.id   (must match logged-in courier)');
  console.log('    2. status = "Pending"              (not Accepted/Expired/Rejected)');
  console.log('    3. expires_at > now                (.gt filter in Supabase query)');
  console.log('    4. secondsLeft > 0                 (post-fetch JS filter line 170)');
  console.log('    5. repair join != null             (line 162: if (!off.repair) return null)');
  console.log('');
  console.log('  ROOT CAUSE CANDIDATES:');
  console.log('  A. delivery_offers.expires_at is in the past (60s offer already expired)');
  console.log('     → Technician dispatches offer, but courier logs in AFTER 60s window');
  console.log('  B. delivery_offers.delivery_partner_id does NOT match logged-in courier user.id');
  console.log('     → geoService picked a different partner than who is logged in');
  console.log('  C. RLS policy on delivery_offers blocks the SELECT');
  console.log('     → Policy requires delivery_partner_id = auth.uid()');
  console.log('     → If auth session is wrong role or not set, zero rows returned');
  console.log('  D. repair join fails (PostgREST join permission blocked)');
  console.log('     → off.repair == null, filtered out on line 162');

  console.log('\n' + '='.repeat(70));
  console.log('DIAGNOSTIC COMPLETE');
  console.log('='.repeat(70));
}

runDiagnostic().catch(console.error);
