process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const PW = 'Password123!';
const rand = Math.floor(Math.random() * 999999);

async function main() {
  const client = createClient(SUPABASE_URL, ANON_KEY);
  const signUpAdmin = await client.auth.signUp({
    email: `chk_dp_${rand}@pcwyse.com`,
    password: PW,
    options: { data: { full_name: 'DP Checker', role: 'admin' } }
  });

  const adminUserId = signUpAdmin.data.user.id;
  const adminClient = createClient(SUPABASE_URL, ANON_KEY);
  await adminClient.auth.setSession({
    access_token: signUpAdmin.data.session.access_token,
    refresh_token: signUpAdmin.data.session.refresh_token
  });

  await adminClient.from('profiles').update({ role: 'admin', auth_user_id: adminUserId, is_verified: true, account_status: 'Active' }).eq('id', adminUserId);

  // Get all delivery_partner_profiles rows
  const { data: dpRows, error: dpErr } = await adminClient
    .from('delivery_partner_profiles')
    .select('id, availability, current_status');

  console.log('ALL EXISTING delivery_partner_profiles IDs:', dpRows?.map(r => r.id));

  // Get all profiles with role = delivery_partner
  const { data: dpProfiles, error: profErr } = await adminClient
    .from('profiles')
    .select('id, email, auth_user_id')
    .eq('role', 'delivery_partner');

  console.log('ALL PROFILES WITH role=delivery_partner:', JSON.stringify(dpProfiles, null, 2));
}

main().catch(console.error);
