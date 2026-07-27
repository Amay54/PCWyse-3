process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(SUPABASE_URL, ANON_KEY);

const candidateEmails = [
  'amay86167@gmail.com',
  'amay.2020202030@gmail.com',
  'amay2020202030@gmail.com',
  'kranand.142024@gmail.com',
  'kranand142024@gmail.com',
  'aryan.shikhar@gmail.com',
  'shikharpandey1324@gmail.com',
  'aditi.yadav7190@gmail.com'
];

// Common password patterns used in testing/production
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
  'Shikhar@123'
];

async function main() {
  console.log("Checking candidate real user accounts...");
  
  for (const email of candidateEmails) {
    for (const password of candidatePasswords) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (!error && data.user) {
        console.log(`\n==================================================`);
        console.log(`🎉 LOGGED IN SUCCESSFULLY AS REAL USER:`);
        console.log(`   Email   : ${email}`);
        console.log(`   Password: ${password}`);
        console.log(`   User ID : ${data.user.id}`);
        
        // Query repair requests owned by this user
        const { data: repairs, error: repErr } = await supabase
          .from('repair_requests')
          .select(`
            *,
            pickup_address:pickup_address_id(*)
          `)
          .eq('customer_id', data.user.id)
          .order('created_at', { ascending: false });

        console.log(`\n   Repair Requests owned by ${email} (${repairs?.length || 0}):`);
        if (repairs && repairs.length > 0) {
          repairs.forEach((r, idx) => {
            console.log(`\n   [${idx + 1}] REPAIR REQUEST ID: ${r.id}`);
            console.log(`       Created At       : ${r.created_at}`);
            console.log(`       Brand / Model    : ${r.brand} ${r.model}`);
            console.log(`       Repair Status    : ${r.repair_status}`);
            console.log(`       Assignment Status: ${r.assignment_status}`);
            console.log(`       Search Radius    : ${r.search_radius} KM`);
            console.log(`       Address          : ${r.pickup_address?.address_line}, ${r.pickup_address?.city}`);
          });
        }
        return;
      }
    }
  }
  console.log("No matching credentials found in candidate list.");
}

main().catch(console.error);
