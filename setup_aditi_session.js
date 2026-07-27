process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const REAL_COURIER_EMAIL = 'aditi.yadav7190@gmail.com';
const REAL_COURIER_ID = '9fa76c18-d98a-4a7b-8d04-49b879136eca';
const PW = 'Password123!';

async function main() {
  const client = createClient(SUPABASE_URL, ANON_KEY);

  // Attempt login
  const signInRes = await client.auth.signInWithPassword({
    email: REAL_COURIER_EMAIL,
    password: PW
  });

  console.log('SIGN IN RESULT:', signInRes.data.session ? 'SUCCESS' : 'FAILED', JSON.stringify(signInRes.error));

  if (signInRes.data.session) {
    const courierClient = createClient(SUPABASE_URL, ANON_KEY);
    await courierClient.auth.setSession({
      access_token: signInRes.data.session.access_token,
      refresh_token: signInRes.data.session.refresh_token
    });

    const { data: dpIns, error: insErr } = await courierClient
      .from('delivery_partner_profiles')
      .upsert({
        id: REAL_COURIER_ID,
        vehicle_type: 'Bike',
        vehicle_number: 'DL-01-AB-1234',
        availability: 'Online',
        current_status: 'Available',
        latitude: 28.536702,
        longitude: 77.198031,
        operating_radius: 20
      })
      .select()
      .single();

    console.log('COURIER PROFILE UPSERT AS ADITI:', JSON.stringify(dpIns), 'ERROR:', JSON.stringify(insErr));
  }
}

main().catch(console.error);
