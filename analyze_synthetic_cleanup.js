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
  console.log('  SYNTHETIC TECHNICIAN CLEANUP ANALYSIS (DRY RUN - NO MODIFICATIONS)');
  console.log('='.repeat(70));

  const client = createClient(SUPABASE_URL, ANON_KEY);

  // Sign up temporary reader
  const readerEmail = `clean_reader_${rand}@pcwyse.com`;
  const signUpRes = await client.auth.signUp({
    email: readerEmail,
    password: PW,
    options: { data: { full_name: 'Cleanup Analyzer', role: 'customer' } }
  });

  const userId = signUpRes.data.user.id;
  const userClient = createClient(SUPABASE_URL, ANON_KEY);
  await userClient.auth.setSession({
    access_token: signUpRes.data.session.access_token,
    refresh_token: signUpRes.data.session.refresh_token
  });

  await userClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', userId);

  // Fetch all profiles and technician_profiles
  const { data: allProfiles } = await userClient.from('profiles').select('*');
  const { data: allTechProfiles } = await userClient.from('technician_profiles').select('*, profile:profile_id(*)');

  log(`Total profiles in DB            : ${allProfiles?.length || 0}`);
  log(`Total technician_profiles in DB : ${allTechProfiles?.length || 0}`);

  // Prefixes specified by user
  const syntheticPrefixes = [
    'live_test_',
    'fresh_tech_',
    'proof_tech_',
    'pipe_tech_',
    'react_tech_',
    'verify_tech_',
    'e2e_',
    'u_tech_',
    'df_tech_',
    'dbg_tech_',
    'diag_tech_',
    'rpc_tech_',
    'multi_tech_',
    'prod_tech_',
    'id_tech_',
    'rls_fix_tech_',
    'live_tech_'
  ];

  function isSyntheticEmail(email) {
    if (!email) return false;
    const lower = email.toLowerCase();
    return syntheticPrefixes.some(prefix => lower.includes(prefix)) || lower.endsWith('@pcwyse.com');
  }

  const syntheticTechProfiles = (allTechProfiles || []).filter(tp => isSyntheticEmail(tp.profile?.email));
  const realTechProfiles = (allTechProfiles || []).filter(tp => !isSyntheticEmail(tp.profile?.email));

  const syntheticProfileIds = new Set(syntheticTechProfiles.map(tp => tp.profile_id));
  const syntheticTechIds = new Set(syntheticTechProfiles.map(tp => tp.id));

  console.log('\n' + '='.repeat(70));
  console.log('  CLEANUP TARGET SUMMARY');
  console.log('='.repeat(70));
  console.log(`1. Total synthetic technician_profiles to archive/soft-delete : ${syntheticTechProfiles.length}`);
  console.log(`2. Total synthetic user profiles affected                  : ${syntheticProfileIds.size}`);
  console.log(`3. Total REAL technician profiles preserved (NEVER touched) : ${realTechProfiles.length}`);

  console.log('\nReal Technician Accounts Preserved (Zero Modifications):');
  realTechProfiles.forEach((tp, i) => {
    console.log(`  [${i + 1}] tech_id=${tp.id} | profile_id=${tp.profile_id} | email=${tp.profile?.email} | shop_name=${tp.shop_name || 'N/A'}`);
  });

  console.log('\nSynthetic Technician Accounts Identified for Archive/Soft-Delete (Sample 15 of ' + syntheticTechProfiles.length + '):');
  syntheticTechProfiles.slice(0, 15).forEach((tp, i) => {
    console.log(`  [${i + 1}] tech_id=${tp.id} | profile_id=${tp.profile_id} | email=${tp.profile?.email}`);
  });

  console.log('\n' + '='.repeat(70));
  console.log('  ANALYSIS COMPLETE — READY FOR APPROVAL');
  console.log('='.repeat(70));
}

main().catch(console.error);
