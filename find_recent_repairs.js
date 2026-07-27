process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

async function main() {
  const admin = createClient(SUPABASE_URL, ANON_KEY);

  console.log('='.repeat(70));
  console.log('  RECENT REPAIR REQUESTS IN PRODUCTION (LAST 15)');
  console.log('='.repeat(70));

  const { data: repairs, error } = await admin
    .from('repair_requests')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(15);

  if (error) {
    console.error('Error fetching repair requests:', JSON.stringify(error));
    return;
  }

  console.log(`Found ${repairs.length} repair requests.`);

  for (let i = 0; i < repairs.length; i++) {
    const r = repairs[i];
    const { data: profile } = await admin.from('profiles').select('full_name, email').eq('id', r.customer_id).maybeSingle();

    console.log(`\n[${i + 1}] ID: ${r.id}`);
    console.log(`    Created At        : ${r.created_at}`);
    console.log(`    Brand/Model       : ${r.brand} ${r.model}`);
    console.log(`    Status            : repair_status=${r.repair_status}, assignment_status=${r.assignment_status}`);
    console.log(`    Customer          : ${profile?.full_name || 'N/A'} (${profile?.email || 'N/A'}) | Customer ID: ${r.customer_id}`);
    console.log(`    Assigned Tech ID  : ${r.technician_id || 'NONE (Unassigned)'}`);
  }
}

main().catch(console.error);
