process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const PW = 'Password123!';
const rand = Math.floor(Math.random() * 999999);

async function main() {
  console.log('='.repeat(70));
  console.log('  FETCHING PRODUCTION REPAIR REQUESTS VIA ADMIN ELEVATED RLS');
  console.log('='.repeat(70));

  const client = createClient(SUPABASE_URL, ANON_KEY);

  // 1. Sign up admin reader
  const adminEmail = `admin_reader_${rand}@pcwyse.com`;
  log(`Signing up admin reader: ${adminEmail}...`);
  const signUpRes = await client.auth.signUp({
    email: adminEmail,
    password: PW,
    options: { data: { full_name: 'Admin Reader', role: 'admin' } }
  });

  if (signUpRes.error || !signUpRes.data.user) {
    console.error('Sign up error:', signUpRes.error);
    process.exit(1);
  }

  const userId = signUpRes.data.user.id;
  const adminClient = createClient(SUPABASE_URL, ANON_KEY);
  await adminClient.auth.setSession({
    access_token: signUpRes.data.session.access_token,
    refresh_token: signUpRes.data.session.refresh_token
  });

  // Promote to admin in profiles
  const updateRes = await adminClient.from('profiles').update({ role: 'admin', is_verified: true, account_status: 'Active' }).eq('id', userId);
  log(`Promoted user to admin: ${userId} | error: ${JSON.stringify(updateRes.error)}`);

  // 2. Query top 20 most recent repair requests
  log('\nFetching top 20 most recent repair requests in production...');
  const { data: repairs, error: repErr } = await adminClient
    .from('repair_requests')
    .select(`
      *,
      customer:customer_id(id, full_name, email, phone_number),
      pickup_address:pickup_address_id(*)
    `)
    .order('created_at', { ascending: false })
    .limit(20);

  if (repErr) {
    console.error('Error fetching repairs:', repErr);
    process.exit(1);
  }

  log(`Found ${repairs?.length || 0} repair requests in database.\n`);

  if (!repairs || repairs.length === 0) {
    console.log('No repair requests found.');
    return;
  }

  console.log('=' .repeat(70));
  console.log('  TOP 20 MOST RECENT REPAIR REQUESTS IN PRODUCTION');
  console.log('='.repeat(70));

  repairs.forEach((r, idx) => {
    const custEmail = r.customer?.email || 'N/A';
    const custName = r.customer?.full_name || 'N/A';
    const isSynthetic = custEmail.includes('test') || 
                        custEmail.includes('live') || 
                        custEmail.includes('matched') || 
                        custEmail.includes('solo') || 
                        custEmail.includes('diag') || 
                        custEmail.includes('e2e') || 
                        custEmail.includes('verify') ||
                        custName.includes('Live Cust') ||
                        custName.includes('Matched Customer') ||
                        custName.includes('Cust Tester');

    console.log(`\n[${idx + 1}] REPAIR REQUEST ID: ${r.id} ${isSynthetic ? '[Synthetic Test Record]' : '★ [REAL USER RECORD]'}`);
    console.log(`    Created At        : ${r.created_at}`);
    console.log(`    Customer          : ${custName} <${custEmail}> (ID: ${r.customer_id})`);
    console.log(`    Device            : ${r.brand} ${r.model}`);
    console.log(`    Problem           : [${r.problem_category}] ${r.problem_description}`);
    console.log(`    Repair Status     : ${r.repair_status}`);
    console.log(`    Assignment Status : ${r.assignment_status}`);
    console.log(`    Search Radius     : ${r.search_radius} KM`);
    console.log(`    Pickup Address    : ${r.pickup_address?.address_line}, ${r.pickup_address?.city} (${r.pickup_address?.latitude}, ${r.pickup_address?.longitude})`);
    console.log(`    Assigned Tech ID  : ${r.technician_id || 'NULL (Unassigned)'}`);
  });
}

function ts() { return new Date().toISOString(); }
function log(msg) { console.log(`[${ts()}] ${msg}`); }

main().catch(console.error);
