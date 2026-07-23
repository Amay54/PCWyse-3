process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function listRpcs() {
  console.log("=== LISTING SUPABASE RPC FUNCTIONS ===");
  // Test RPCs
  const rpcList = ['process_dispatch_queue', 'handle_new_repair_dispatch', 'claim_technician_offer', 'calculate_distance'];
  for (const name of rpcList) {
    const { data, error } = await supabase.rpc(name);
    console.log(`RPC [${name}]:`, { data, error });
  }
}

listRpcs();
