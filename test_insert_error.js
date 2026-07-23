process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function testInsertError() {
  const rand = Math.floor(Math.random() * 100000);
  const password = 'Password123!';

  const custAuth = (await supabase.auth.signUp({ email: `cb_c1_${rand}@pcwyse.com`, password, options: { data: { full_name: 'CB Cust 1', role: 'customer' } } })).data;
  const custClient = createClient(supabaseUrl, supabaseKey);
  await custClient.auth.setSession({ access_token: custAuth.session.access_token, refresh_token: custAuth.session.refresh_token });
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', custAuth.user.id);

  const res = await custClient.from('consultation_bookings').insert({
    customer_id: custAuth.user.id,
    technician_id: '00000000-0000-0000-0000-000000000001',
    scheduled_date: '2026-07-30',
    scheduled_time: '10:00',
    duration: '30 Minutes',
    consultation_status: 'Booked'
  }).select();

  console.log("Insert Error:", res.error);
  console.log("Insert Data:", res.data);
}

testInsertError().catch(console.error);
