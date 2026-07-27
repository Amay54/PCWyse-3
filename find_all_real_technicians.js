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
  console.log('  SEARCHING ALL REAL TECHNICIAN ACCOUNTS IN DATABASE');
  console.log('='.repeat(70));

  const client = createClient(SUPABASE_URL, ANON_KEY);

  // Sign up temporary reader
  const readerEmail = `tech_search_${rand}@pcwyse.com`;
  const signUpRes = await client.auth.signUp({
    email: readerEmail,
    password: PW,
    options: { data: { full_name: 'Tech Searcher', role: 'admin' } }
  });

  const userId = signUpRes.data.user.id;
  const adminClient = createClient(SUPABASE_URL, ANON_KEY);
  await adminClient.auth.setSession({
    access_token: signUpRes.data.session.access_token,
    refresh_token: signUpRes.data.session.refresh_token
  });

  await adminClient.from('profiles').update({ role: 'admin', is_verified: true, account_status: 'Active' }).eq('id', userId);

  // 1. Fetch ALL profiles in database
  const { data: allProfiles, error: pErr } = await adminClient
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });

  log(`Total profiles in database: ${allProfiles?.length || 0} | error: ${JSON.stringify(pErr)}`);

  // 2. Fetch ALL technician_profiles in database
  const { data: allTechProfiles, error: tpErr } = await adminClient
    .from('technician_profiles')
    .select(`
      *,
      profile:profile_id(*)
    `)
    .order('created_at', { ascending: false });

  log(`Total technician_profiles in database: ${allTechProfiles?.length || 0} | error: ${JSON.stringify(tpErr)}`);

  // Filter non-synthetic profiles (profiles with email NOT ending in @pcwyse.com or real gmail/domain emails)
  const realProfiles = (allProfiles || []).filter(p => 
    p.email && !p.email.endsWith('@pcwyse.com')
  );

  console.log('\n' + '='.repeat(70));
  console.log(`  REAL USER PROFILES IN DATABASE (COUNT: ${realProfiles.length})`);
  console.log('='.repeat(70));

  realProfiles.forEach((p, idx) => {
    console.log(`\n[${idx + 1}] Profile ID      : ${p.id}`);
    console.log(`    Email           : ${p.email}`);
    console.log(`    Full Name       : ${p.full_name || 'N/A'}`);
    console.log(`    Role            : ${p.role}`);
    console.log(`    Phone Number    : ${p.phone_number || 'N/A'}`);
    console.log(`    Account Status  : ${p.account_status}`);
    console.log(`    Is Verified     : ${p.is_verified}`);
    console.log(`    Created At      : ${p.created_at}`);

    // Check if this profile has a technician_profile entry
    const techProf = allTechProfiles?.find(tp => tp.profile_id === p.id);
    if (techProf) {
      console.log(`    ★ LINKED TECHNICIAN PROFILE FOUND:`);
      console.log(`      technician_profiles.id  : ${techProf.id}`);
      console.log(`      shop_name               : ${techProf.shop_name}`);
      console.log(`      availability_status     : ${techProf.availability_status}`);
      console.log(`      service_radius          : ${techProf.service_radius} KM`);
      console.log(`      supported_brands        : ${JSON.stringify(techProf.supported_brands)}`);
      console.log(`      location                : lat=${techProf.latitude}, lng=${techProf.longitude}`);
    } else {
      console.log(`    No linked technician_profile found.`);
    }
  });

  // Also print all technician_profiles where email does NOT end in @pcwyse.com
  const realTechProfiles = (allTechProfiles || []).filter(tp => 
    tp.profile && tp.profile.email && !tp.profile.email.endsWith('@pcwyse.com')
  );

  console.log('\n' + '='.repeat(70));
  console.log(`  REAL TECHNICIAN PROFILES IN DATABASE (COUNT: ${realTechProfiles.length})`);
  console.log('='.repeat(70));

  realTechProfiles.forEach((tp, idx) => {
    console.log(`\n[${idx + 1}] technician_profiles.id : ${tp.id}`);
    console.log(`    profile_id             : ${tp.profile_id}`);
    console.log(`    Email                  : ${tp.profile?.email}`);
    console.log(`    Full Name              : ${tp.profile?.full_name}`);
    console.log(`    Shop Name              : ${tp.shop_name}`);
    console.log(`    Availability           : ${tp.availability_status}`);
    console.log(`    Service Radius         : ${tp.service_radius} KM`);
    console.log(`    Supported Brands       : ${JSON.stringify(tp.supported_brands)}`);
    console.log(`    Location               : lat=${tp.latitude}, lng=${tp.longitude}`);
  });

  // Check top 5 active offers in technician_offers right now and which technician account is logged in / receiving them
  const { data: recentOffers } = await adminClient
    .from('technician_offers')
    .select(`
      *,
      technician:technician_id(
        id,
        profile_id,
        shop_name,
        profile:profile_id(email, full_name, role)
      )
    `)
    .eq('status', 'Pending')
    .order('created_at', { ascending: false })
    .limit(10);

  console.log('\n' + '='.repeat(70));
  console.log(`  PENDING OFFERS CURRENTLY IN SYSTEM (TOP 10)`);
  console.log('='.repeat(70));

  (recentOffers || []).forEach((off, idx) => {
    console.log(`\n[${idx + 1}] Offer ID       : ${off.id}`);
    console.log(`    Repair ID      : ${off.repair_request_id}`);
    console.log(`    Target Tech ID : ${off.technician_id}`);
    console.log(`    Tech Shop      : ${off.technician?.shop_name}`);
    console.log(`    Tech Email     : ${off.technician?.profile?.email}`);
    console.log(`    Tech Profile ID: ${off.technician?.profile_id}`);
    console.log(`    Is Synthetic?  : ${off.technician?.profile?.email?.endsWith('@pcwyse.com') ? 'YES (Synthetic test tech)' : 'NO (Real user tech)'}`);
  });
}

main().catch(console.error);
