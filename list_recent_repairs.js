process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const PW = 'Password123!';
const rand = Math.floor(Math.random() * 999999);

async function main() {
  const client = createClient(SUPABASE_URL, ANON_KEY);
  const readerEmail = `disp_test2_${rand}@pcwyse.com`;
  const signUpRes = await client.auth.signUp({
    email: readerEmail,
    password: PW,
    options: { data: { full_name: 'Dispatch Tester 2', role: 'customer' } }
  });

  const userId = signUpRes.data.user.id;
  const userClient = createClient(SUPABASE_URL, ANON_KEY);
  await userClient.auth.setSession({
    access_token: signUpRes.data.session.access_token,
    refresh_token: signUpRes.data.session.refresh_token
  });

  await userClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', userId);

  // Fetch recent repair_requests
  const { data: repairs, error: repErr } = await userClient
    .from('repair_requests')
    .select(`
      id,
      created_at,
      brand,
      model,
      repair_status,
      assignment_status,
      customer_id,
      customer:customer_id(email, full_name)
    `)
    .order('created_at', { ascending: false })
    .limit(10);

  console.log(`Total repairs fetched: ${repairs?.length || 0} | error: ${JSON.stringify(repErr)}`);
  repairs?.forEach((r, i) => {
    console.log(`[${i + 1}] ID=${r.id} | created=${r.created_at} | cust=${r.customer?.email} | brand=${r.brand} | status=${r.repair_status}/${r.assignment_status}`);
  });
}

main().catch(console.error);
