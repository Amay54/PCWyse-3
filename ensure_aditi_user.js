process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const client = createClient(SUPABASE_URL, ANON_KEY);

async function main() {
  const { data, error } = await client.auth.signUp({
    email: 'aditi.yadav7190@gmail.com',
    password: 'Password123!',
    options: {
      data: {
        full_name: 'Aditi Yadav',
        role: 'delivery_partner'
      }
    }
  });

  console.log('SignUp Data:', JSON.stringify(data, null, 2));
  console.log('SignUp Error:', error);

  if (data?.session) {
    fs.writeFileSync('aditi_session.json', JSON.stringify(data.session, null, 2));
  }
}

main();
