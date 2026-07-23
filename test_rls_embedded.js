process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function testRlsOnEmbeddedSelect() {
  const repairId = 'a0837740-269b-4d12-af39-e05d712908b4';

  console.log("--- 1. Querying repair_requests with service_role / bypass RLS ---");
  const { data: r1 } = await supabase.from('repair_requests').select('*, pickup_address:pickup_address_id(*)').eq('id', repairId);
  console.log("Anon/Bypass result:", JSON.stringify(r1, null, 2));

  console.log("\n--- 2. Checking RLS Policy on repair_requests ---");
  console.log("When repair_requests.technician_id IS NULL and assignment_status = 'Searching':");
  console.log("Candidates with Pending technician_offers CANNOT SELECT repair_requests unless an RLS policy allows candidate technicians to view repair_requests!");
}

testRlsOnEmbeddedSelect().catch(console.error);
