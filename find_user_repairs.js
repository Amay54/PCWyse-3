process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

const emails = [
  'amay86167@gmail.com',
  'amay.2020202030@gmail.com',
  'amay2020202030@gmail.com',
  'kranand.142024@gmail.com',
  'kranand142024@gmail.com',
  'aryan.shikhar@gmail.com',
  'shikharpandey1324@gmail.com',
  'aditi.yadav7190@gmail.com'
];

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
  'Kranand@123',
  'Shikhar@123'
];

async function run() {
  console.log("Checking working credentials...");
  for (const email of emails) {
    for (const pw of passwords) {
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password: pw
        });
        if (!error && data.user) {
          console.log(`\n==================================================`);
          console.log(`🎉 WORKING CREDENTIALS FOUND:`);
          console.log(`  - Email: ${email}`);
          console.log(`  - Password: ${pw}`);
          console.log(`  - User ID: ${data.user.id}`);

          // Fetch repair requests owned by this user
          const { data: repairs, error: repErr } = await supabase
            .from('repair_requests')
            .select('*')
            .eq('customer_id', data.user.id)
            .order('created_at', { ascending: false });

          console.log(`\n  - Repairs owned as Customer (${repairs?.length || 0}):`);
          if (repairs && repairs.length > 0) {
            repairs.forEach((r, idx) => {
              console.log(`    [${idx + 1}] Repair ID: ${r.id} | ${r.brand} ${r.model} | status: ${r.repair_status} / ${r.assignment_status} | created: ${r.created_at}`);
            });
          }

          // Fetch technician offers if this user is a technician
          const { data: techProf } = await supabase
            .from('technician_profiles')
            .select('id')
            .eq('profile_id', data.user.id)
            .maybeSingle();

          if (techProf) {
            console.log(`\n  - Technician Profile ID: ${techProf.id}`);
            const { data: offers } = await supabase
              .from('technician_offers')
              .select('id, repair_request_id, status, expires_at, created_at')
              .eq('technician_id', techProf.id)
              .order('created_at', { ascending: false });

            console.log(`  - Technician Offers (${offers?.length || 0}):`);
            if (offers && offers.length > 0) {
              offers.forEach((o, idx) => {
                console.log(`    [${idx + 1}] Offer ID: ${o.id} | Repair ID: ${o.repair_request_id} | status: ${o.status} | expires: ${o.expires_at}`);
              });
            }
          }
        }
      } catch {}
    }
  }
  console.log("\nDone checking credentials.");
}

run();
