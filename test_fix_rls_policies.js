process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function testFixRlsPolicies() {
  const rand = Math.floor(Math.random() * 100000);
  const password = 'Password123!';

  // Create technician
  const techAuth = (await supabase.auth.signUp({ email: `rls_sel_tech_${rand}@pcwyse.com`, password, options: { data: { full_name: 'RLS Sel Tech', role: 'technician' } } })).data;
  const techClient = createClient(supabaseUrl, supabaseKey);
  await techClient.auth.setSession({ access_token: techAuth.session.access_token, refresh_token: techAuth.session.refresh_token });
  await techClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', techAuth.user.id);
  const tp = (await techClient.from('technician_profiles').insert({ profile_id: techAuth.user.id, shop_name: 'RLS Sel Shop', latitude: 28.5376, longitude: 77.1990, service_radius: 50, availability_status: 'Available', supported_brands: ['Lenovo'] }).select()).data[0];

  // Create customer
  const custAuth = (await supabase.auth.signUp({ email: `rls_sel_cust_${rand}@pcwyse.com`, password, options: { data: { full_name: 'RLS Sel Cust', role: 'customer' } } })).data;
  const custClient = createClient(supabaseUrl, supabaseKey);
  await custClient.auth.setSession({ access_token: custAuth.session.access_token, refresh_token: custAuth.session.refresh_token });
  await custClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', custAuth.user.id);
  const addr = (await custClient.from('customer_addresses').insert({ customer_id: custAuth.user.id, address_line: '999 Fixed Relation St', city: 'Delhi', state: 'Delhi', postal_code: '110001', latitude: 28.5366, longitude: 77.1980 }).select()).data[0];

  // Create repair
  const repair = (await custClient.from('repair_requests').insert({ customer_id: custAuth.user.id, pickup_address_id: addr.id, brand: 'Lenovo', model: 'T14', problem_category: 'Display', problem_description: 'Fixed relation test', estimated_price: 5000, priority_type: 'Normal', preferred_date: '2026-07-30', preferred_time: '10:00 AM', repair_status: 'Submitted', assignment_status: 'Searching' }).select()).data[0];

  // Create technician_offer
  const offer = (await custClient.from('technician_offers').insert({ repair_request_id: repair.id, technician_id: tp.id, status: 'Pending', expires_at: new Date(Date.now() + 86400000).toISOString() }).select()).data[0];

  console.log("=== VERIFYING SUPABASE QUERY SYNTAX AND RLS FOR PICKUP_ADDRESS ===\n");
  console.log("Offer ID:", offer.id);
  console.log("Repair ID:", repair.id);
  console.log("Address ID:", addr.id);

  // Exact Supabase query used in TechnicianDashboard.tsx (with correct PostgREST target table relation name):
  const { data: result, error: queryErr } = await techClient
    .from('technician_offers')
    .select(`
      *,
      repair:repair_request_id(
        *,
        customer:customer_id(full_name, email, phone_number),
        pickup_address:pickup_address_id(*)
      )
    `)
    .eq('id', offer.id);

  console.log("\nExact Query Result:");
  console.log(JSON.stringify(result, null, 2));
  console.log("Query Error:", queryErr);

  if (result && result.length > 0) {
    const job = result[0].repair;
    console.log("\nSpecifically:");
    console.log("  repair.pickup_address_id:", job?.pickup_address_id);
    console.log("  repair.pickup_address:   ", JSON.stringify(job?.pickup_address));
  }
}

testFixRlsPolicies().catch(console.error);
