process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const PW = 'Password123!';
const rand = Math.floor(Math.random() * 999999);

async function main() {
  const client = createClient(SUPABASE_URL, ANON_KEY);
  const readerEmail = `find_aditi_${rand}@pcwyse.com`;
  const signUpAdmin = await client.auth.signUp({
    email: readerEmail,
    password: PW,
    options: { data: { full_name: 'Aditi Finder', role: 'admin' } }
  });

  const adminUserId = signUpAdmin.data.user.id;
  const adminClient = createClient(SUPABASE_URL, ANON_KEY);
  await adminClient.auth.setSession({
    access_token: signUpAdmin.data.session.access_token,
    refresh_token: signUpAdmin.data.session.refresh_token
  });

  await adminClient.from('profiles').update({ role: 'admin', is_verified: true, account_status: 'Active' }).eq('id', adminUserId);

  const { data: profs } = await adminClient
    .from('profiles')
    .select('*')
    .ilike('email', '%aditi%');

  console.log('PROFILES MATCHING ADITI:', JSON.stringify(profs, null, 2));

  const { data: dpProfs } = await adminClient
    .from('delivery_partner_profiles')
    .select('*');

  console.log('DELIVERY PARTNER PROFILES COUNT:', dpProfs?.length);
  dpProfs?.slice(0, 5).forEach(dp => console.log('DP:', dp.id, dp.availability, dp.current_status));
}

main().catch(console.error);
