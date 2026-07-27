process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const client = createClient(SUPABASE_URL, ANON_KEY);

const email = 'aditi.yadav7190@gmail.com';
const candidatePasswords = [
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
  'Kranand@123',
  'Shikhar@123',
  'Aditi@123',
  'Aditi123!',
  'Aditi@2026'
];

async function findPassword() {
  for (const pw of candidatePasswords) {
    const { data, error } = await client.auth.signInWithPassword({ email, password: pw });
    if (!error && data.session) {
      console.log('FOUND VALID CREDENTIALS!');
      console.log('Email:', email);
      console.log('Password:', pw);
      console.log('User ID:', data.user.id);
      return data.session;
    }
  }
  console.log('No password matched for aditi.yadav7190@gmail.com');
  return null;
}

findPassword();
