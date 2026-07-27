process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(SUPABASE_URL, ANON_KEY);

const email = 'amay.2020202030@gmail.com';
const passwords = [
  'Password123!',
  'password123',
  'COSMIC252520202',
  '12345678',
  'password',
  'Pcwyse@123',
  'Pcwyse@2026',
  'Pcwyse123!',
  'Amay@2026',
  'Amay@123',
  'Amay123!',
  'Amay54!123',
  'amay1234',
  'amay2026',
  'Amay2026!'
];

async function main() {
  console.log(`Testing passwords for ${email}...`);
  for (const pw of passwords) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: pw });
    if (!error && data.user) {
      console.log(`\n🎉 LOGIN SUCCESSFUL!`);
      console.log(`   Email: ${email}`);
      console.log(`   Password: ${pw}`);
      console.log(`   User ID: ${data.user.id}`);
      return;
    }
  }
  console.log('No password matched for amay.2020202030@gmail.com.');
}

main().catch(console.error);
