process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function testTechUpdateRepairAndDispatch() {
  const rand = Math.floor(Math.random() * 100000);
  const password = 'Password123!';

  // Create tech
  const techAuth = (await supabase.auth.signUp({ email: `u_tech_${rand}@pcwyse.com`, password, options: { data: { full_name: 'U Tech', role: 'technician' } } })).data;
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', techAuth.user.id);
  const tp = (await supabase.from('technician_profiles').insert({ profile_id: techAuth.user.id, shop_name: 'U Shop', latitude: 28.5376, longitude: 77.1990, service_radius: 50, availability_status: 'Available' }).select()).data[0];

  // Create cust & address
  const custAuth = (await supabase.auth.signUp({ email: `u_cust_${rand}@pcwyse.com`, password, options: { data: { full_name: 'U Cust', role: 'customer' } } })).data;
  const custClient = createClient(supabaseUrl, supabaseKey);
  await custClient.auth.setSession({ access_token: custAuth.session.access_token, refresh_token: custAuth.session.refresh_token });
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', custAuth.user.id);
  const addr = (await custClient.from('customer_addresses').insert({ customer_id: custAuth.user.id, address_line: 'U Street', city: 'Delhi', state: 'Delhi', postal_code: '110001', latitude: 28.5366, longitude: 77.1980 }).select()).data[0];

  // Create courier
  const delAuth = (await supabase.auth.signUp({ email: `u_del_${rand}@pcwyse.com`, password, options: { data: { full_name: 'U Courier', role: 'delivery_partner' } } })).data;
  const delClient = createClient(supabaseUrl, supabaseKey);
  await delClient.auth.setSession({ access_token: delAuth.session.access_token, refresh_token: delAuth.session.refresh_token });
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', delAuth.user.id);
  await delClient.from('delivery_partner_profiles').insert({ id: delAuth.user.id, vehicle_type: 'Bike', vehicle_number: 'DL-01-U-1234', driving_license_number: 'DL123456789', operating_radius: 50, availability: 'Online', current_status: 'Available', latitude: 28.5370, longitude: 77.1985 });

  // Create repair
  const repair = (await custClient.from('repair_requests').insert({ customer_id: custAuth.user.id, pickup_address_id: addr.id, brand: 'Lenovo', model: 'T14', problem_category: 'Display', problem_description: 'U trace', estimated_price: 5000, priority_type: 'Normal', preferred_date: '2026-07-30', preferred_time: '10:00 AM', repair_status: 'Accepted', assignment_status: 'Accepted', technician_id: tp.id }).select()).data[0];

  const techClient = createClient(supabaseUrl, supabaseKey);
  await techClient.auth.setSession({ access_token: techAuth.session.access_token, refresh_token: techAuth.session.refresh_token });

  console.log("\n--- Testing techClient UPDATE repair_requests ---");
  await techClient.from('repair_requests').update({
    service_flow: 'PickupRequired',
    delivery_assignment_status: 'Searching',
    delivery_required: true
  }).eq('id', repair.id);

  // Now import assignmentEngine and run query directly using techClient
  console.log("\n--- Querying repair_requests with techClient ---");
  const { data: rCheck, error: rErr } = await techClient.from('repair_requests').select(`*, pickup_address:pickup_address_id(*), technician:technician_id(*)`).eq('id', repair.id).maybeSingle();

  console.log("rCheck data:", JSON.stringify(rCheck, null, 2));
  console.log("rCheck error:", rErr);

  console.log("\n--- Querying repair_requests with default supabase client ---");
  const { data: rCheckDef, error: rErrDef } = await supabase.from('repair_requests').select(`*, pickup_address:pickup_address_id(*), technician:technician_id(*)`).eq('id', repair.id).maybeSingle();

  console.log("rCheckDef data:", JSON.stringify(rCheckDef, null, 2));
  console.log("rCheckDef error:", rErrDef);
}

testTechUpdateRepairAndDispatch().catch(console.error);
