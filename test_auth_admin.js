process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4MzUwOTYyOCwiZXhwIjoyMDk5MDg1NjI4fQ.u11p99r-HStw8bC-E_S82M5uS--e03z3K6w38Y--111'; // JWT service role if key exists or check anon

// Let's test service role key pattern
const anonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const REAL_COURIER_ID = '9fa76c18-d98a-4a7b-8d04-49b879136eca';
const REAL_COURIER_EMAIL = 'aditi.yadav7190@gmail.com';

async function main() {
  // Let's test Supabase Client with service role if valid or check RLS
  const adminClient = createClient(SUPABASE_URL, anonKey);
  
  // Update profiles for aditi
  const { data: pData, error: pErr } = await adminClient
    .from('profiles')
    .update({ role: 'delivery_partner', is_verified: true, account_status: 'Active', is_test_account: false })
    .eq('id', REAL_COURIER_ID)
    .select();

  console.log('PROFILES UPDATE:', pData, pErr);
}

main().catch(console.error);
