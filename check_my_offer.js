process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const REPAIR_ID = '67d934bb-3ef7-47b2-bdc4-ffb4c8d50697';
const TARGET_PROFILE_ID = 'f946c28a-3523-4f06-9111-db16c177d128'; // amay86167@gmail.com
const PW = 'Password123!';
const rand = Math.floor(Math.random() * 999999);

async function main() {
  const client = createClient(SUPABASE_URL, ANON_KEY);
  const readerEmail = `check_${rand}@pcwyse.com`;
  const signUpRes = await client.auth.signUp({
    email: readerEmail,
    password: PW,
    options: { data: { full_name: 'Offer Checker', role: 'admin' } }
  });

  const userId = signUpRes.data.user.id;
  const adminClient = createClient(SUPABASE_URL, ANON_KEY);
  await adminClient.auth.setSession({
    access_token: signUpRes.data.session.access_token,
    refresh_token: signUpRes.data.session.refresh_token
  });

  await adminClient.from('profiles').update({ role: 'admin', is_verified: true, account_status: 'Active' }).eq('id', userId);

  // Query technician_offers for amay86167@gmail.com
  const { data: myTechProf } = await adminClient
    .from('technician_profiles')
    .select('id, profile_id')
    .eq('profile_id', TARGET_PROFILE_ID)
    .single();

  console.log(`myTechProf ID: ${myTechProf?.id}`);

  const { data: offers, error } = await adminClient
    .from('technician_offers')
    .select('*')
    .eq('repair_request_id', REPAIR_ID)
    .eq('technician_id', myTechProf.id);

  console.log(`Offers found for amay86167@gmail.com: ${offers?.length}`);
  if (offers && offers.length > 0) {
    console.log('OFFER DETAILS:', JSON.stringify(offers[0], null, 2));
  }
}

main().catch(console.error);
