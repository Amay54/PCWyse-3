process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function testRepairQueryVariants() {
  const repairId = '3807eb7f-b368-44d5-ae88-499d0f095377'; // repair ID created in previous step

  console.log("--- 1. Querying repair_requests with embedded technician:technician_id(*) ---");
  const { data: q1, error: e1 } = await supabase
    .from('repair_requests')
    .select(`
      *,
      pickup_address:pickup_address_id(*),
      technician:technician_id(*)
    `)
    .eq('id', repairId)
    .maybeSingle();

  console.log("q1 data:", q1);
  console.log("q1 error:", e1);

  console.log("\n--- 2. Querying repair_requests without embedded technician ---");
  const { data: q2, error: e2 } = await supabase
    .from('repair_requests')
    .select(`
      *,
      pickup_address:pickup_address_id(*)
    `)
    .eq('id', repairId)
    .maybeSingle();

  console.log("q2 data:", q2);
  console.log("q2 error:", e2);
}

testRepairQueryVariants().catch(console.error);
