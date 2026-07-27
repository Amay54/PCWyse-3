process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const COURIER_EMAIL = 'aditi.yadav7190@gmail.com';
const COURIER_ID = '9fa76c18-d98a-4a7b-8d04-49b879136eca';
const NEW_PW = 'Password123!';

async function main() {
  console.log(`Sending password reset for ${COURIER_EMAIL}...`);
  
  // Call resetPasswordForEmail
  const resetRes = await fetch(`${SUPABASE_URL}/auth/v1/recover`, {
    method: 'POST',
    headers: {
      'apikey': ANON_KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ email: COURIER_EMAIL })
  });

  console.log('RECOVER RESPONSE STATUS:', resetRes.status);
  const json = await resetRes.json();
  console.log('RECOVER RESPONSE JSON:', JSON.stringify(json));
}

main().catch(console.error);
