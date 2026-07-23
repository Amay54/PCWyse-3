process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
  const candidateRpcs = [
    'exec_sql', 'execute_sql', 'sql', 'query', 'run_sql', 'admin_sql',
    'handle_new_repair_dispatch', 'process_dispatch_queue', 'claim_technician_offer'
  ];

  for (const name of candidateRpcs) {
    const { data, error } = await supabase.rpc(name, { query: 'SELECT 1;' });
    console.log(`RPC [${name}]:`, { data, message: error?.message, code: error?.code });
  }
}

run();
