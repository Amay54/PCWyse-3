process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function debugDispatchQuery() {
  const rand = Math.floor(Math.random() * 100000);
  const password = 'Password123!';

  // Create tech
  const techAuth = (await supabase.auth.signUp({ email: `dbg_tech_${rand}@pcwyse.com`, password, options: { data: { full_name: 'DBG Tech', role: 'technician' } } })).data;
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', techAuth.user.id);
  const tp = (await supabase.from('technician_profiles').insert({ profile_id: techAuth.user.id, shop_name: 'DBG Shop', latitude: 28.5376, longitude: 77.1990, service_radius: 50, availability_status: 'Available' }).select()).data[0];

  // Create cust & address
  const custAuth = (await supabase.auth.signUp({ email: `dbg_cust_${rand}@pcwyse.com`, password, options: { data: { full_name: 'DBG Cust', role: 'customer' } } })).data;
  const custClient = createClient(supabaseUrl, supabaseKey);
  await custClient.auth.setSession({ access_token: custAuth.session.access_token, refresh_token: custAuth.session.refresh_token });
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', custAuth.user.id);
  const addr = (await custClient.from('customer_addresses').insert({ customer_id: custAuth.user.id, address_line: 'DBG Street', city: 'Delhi', state: 'Delhi', postal_code: '110001', latitude: 28.5366, longitude: 77.1980 }).select()).data[0];

  // Create repair
  const repair = (await custClient.from('repair_requests').insert({ customer_id: custAuth.user.id, pickup_address_id: addr.id, brand: 'Lenovo', model: 'T14', problem_category: 'Display', problem_description: 'DBG trace', estimated_price: 5000, priority_type: 'Normal', preferred_date: '2026-07-30', preferred_time: '10:00 AM', repair_status: 'Accepted', assignment_status: 'Accepted', technician_id: tp.id }).select()).data[0];

  console.log("Repair ID:", repair.id);
  console.log("Tech Profile ID:", tp.id);
  console.log("Tech User ID:", techAuth.user.id);

  // Authenticate as tech
  const techClient = createClient(supabaseUrl, supabaseKey);
  await techClient.auth.setSession({ access_token: techAuth.session.access_token, refresh_token: techAuth.session.refresh_token });

  console.log("\n--- Querying with techClient ---");
  const { data, error } = await techClient
    .from('repair_requests')
    .select(`
      *,
      pickup_address:pickup_address_id(*),
      technician:technician_id(*)
    `)
    .eq('id', repair.id)
    .maybeSingle();

  console.log("data:", JSON.stringify(data, null, 2));
  console.log("error:", error);
}

debugDispatchQuery().catch(console.error);
