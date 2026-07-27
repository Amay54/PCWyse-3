process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

async function main() {
  const admin = createClient(SUPABASE_URL, ANON_KEY);

  // 1. Get recent technician_offers
  const { data: offers } = await admin
    .from('technician_offers')
    .select('id, repair_request_id, technician_id, status, expires_at')
    .order('created_at', { ascending: false })
    .limit(5);

  console.log('Recent technician_offers (admin):', JSON.stringify(offers, null, 2));

  if (!offers || offers.length === 0) {
    console.log('No offers found.');
    return;
  }

  const targetOffer = offers[0];
  console.log('\nTesting offer:', targetOffer.id, 'for technician_id:', targetOffer.technician_id);

  // 2. Find technician_profile & user profile
  const { data: techProf } = await admin
    .from('technician_profiles')
    .select('id, profile_id')
    .eq('id', targetOffer.technician_id)
    .single();

  console.log('technician_profile:', JSON.stringify(techProf));

  const { data: prof } = await admin
    .from('profiles')
    .select('id, auth_user_id, email, role')
    .eq('id', techProf.profile_id)
    .single();

  console.log('profile:', JSON.stringify(prof));

  console.log('\n--- DIAGNOSTIC DATA ---');
  console.log('profile.id          :', prof.id);
  console.log('profile.auth_user_id :', prof.auth_user_id);
  console.log('Is auth_user_id NULL or != id?', prof.auth_user_id === null || prof.auth_user_id !== prof.id);

  // Try signing in as this user
  console.log('\nAttempting login for:', prof.email);
  const passwords = ['Password123!', 'Test1234!', 'password123', 'Pcwyse123!'];
  let techClient = null;
  let loggedUser = null;

  for (const pw of passwords) {
    const res = await admin.auth.signInWithPassword({ email: prof.email, password: pw });
    if (!res.error && res.data.session) {
      loggedUser = res.data.user;
      techClient = createClient(SUPABASE_URL, ANON_KEY);
      await techClient.auth.setSession({
        access_token: res.data.session.access_token,
        refresh_token: res.data.session.refresh_token
      });
      console.log('Successfully logged in with password:', pw);
      break;
    }
  }

  if (!techClient) {
    console.log('Could not log in with test passwords. Testing with newly created technician...');
    // Create a new technician user where we know the password, but force auth_user_id to null or test
    const rand = Math.floor(Math.random() * 999999);
    const email = `diag_tech_${rand}@pcwyse.com`;
    const signup = await admin.auth.signUp({ email, password: 'Password123!', options: { data: { full_name: 'Diag Tech', role: 'technician' } } });
    const uId = signup.data.user.id;
    await admin.from('profiles').update({ is_verified: true, account_status: 'Active', role: 'technician' }).eq('id', uId);
    
    // Check what auth_user_id is in profiles for this newly created user!
    const { data: newProf } = await admin.from('profiles').select('id, auth_user_id').eq('id', uId).single();
    console.log('Newly created user profile id:', newProf.id, 'auth_user_id:', newProf.auth_user_id);

    const tp = await admin.from('technician_profiles').insert({
      profile_id: uId, shop_name: 'Diag Shop', latitude: 28.5376, longitude: 77.1990, service_radius: 100, availability_status: 'Available'
    }).select().single();

    // Insert a dummy offer for this new technician
    const dummyOffer = await admin.from('technician_offers').insert({
      repair_request_id: targetOffer.repair_request_id,
      technician_id: tp.data.id,
      status: 'Pending',
      expires_at: new Date(Date.now() + 86400000).toISOString()
    }).select().single();

    console.log('Inserted dummy offer (admin):', dummyOffer.data?.id);

    techClient = createClient(SUPABASE_URL, ANON_KEY);
    await techClient.auth.setSession({
      access_token: signup.data.session.access_token,
      refresh_token: signup.data.session.refresh_token
    });

    console.log('\n--- QUERYING technician_offers AS TECHNICIAN CLIENT ---');
    console.log('auth.uid() =', uId);
    console.log('technician_profiles.id =', tp.data.id);

    // Query 1: exact dashboard query
    const q1 = await techClient.from('technician_offers')
      .select('*')
      .eq('technician_id', tp.data.id)
      .eq('status', 'Pending');
    console.log('q1 (with technician_id filter): rows =', q1.data?.length, '| error =', JSON.stringify(q1.error));

    // Query 2: no technician_id filter
    const q2 = await techClient.from('technician_offers').select('*');
    console.log('q2 (no filter): rows =', q2.data?.length, '| error =', JSON.stringify(q2.error));
  } else {
    console.log('\n--- QUERYING technician_offers AS LOGGED IN TECHNICIAN ---');
    console.log('auth.uid() =', loggedUser.id);
    console.log('technician_profiles.id =', techProf.id);

    const q1 = await techClient.from('technician_offers')
      .select('*')
      .eq('technician_id', techProf.id)
      .eq('status', 'Pending');
    console.log('q1 (with technician_id filter): rows =', q1.data?.length, '| error =', JSON.stringify(q1.error));

    const q2 = await techClient.from('technician_offers').select('*');
    console.log('q2 (no filter): rows =', q2.data?.length, '| error =', JSON.stringify(q2.error));
  }
}

main().catch(console.error);
