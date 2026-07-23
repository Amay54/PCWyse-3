process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function inspectDeliveryDispatchFlow() {
  console.log("=================================================================");
  console.log("   DELIVERY DISPATCH & LOGISTICS ENGINE FLOW TRACE               ");
  console.log("=================================================================\n");

  const rand = Math.floor(Math.random() * 100000);
  const password = 'Password123!';

  // 1. Inspect delivery_partner_profiles schema columns
  console.log("--- STEP 1: Inspect delivery_partner_profiles schema ---");
  const { data: dpSample, error: dpErr } = await supabase.from('delivery_partner_profiles').select('*').limit(1);
  console.log("delivery_partner_profiles error:", dpErr);
  if (dpSample) {
    console.log("delivery_partner_profiles sample keys:", Object.keys(dpSample[0] || {}));
  }

  // 2. Create technician & customer
  const techAuth = (await supabase.auth.signUp({ email: `del_tech_${rand}@pcwyse.com`, password, options: { data: { full_name: 'Del Tech', role: 'technician' } } })).data;
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', techAuth.user.id);
  const tp = (await supabase.from('technician_profiles').insert({ profile_id: techAuth.user.id, shop_name: 'Del Shop', latitude: 28.5376, longitude: 77.1990, service_radius: 50, availability_status: 'Available' }).select()).data[0];

  const custAuth = (await supabase.auth.signUp({ email: `del_cust_${rand}@pcwyse.com`, password, options: { data: { full_name: 'Del Cust', role: 'customer' } } })).data;
  const custClient = createClient(supabaseUrl, supabaseKey);
  await custClient.auth.setSession({ access_token: custAuth.session.access_token, refresh_token: custAuth.session.refresh_token });
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', custAuth.user.id);
  const addr = (await custClient.from('customer_addresses').insert({ customer_id: custAuth.user.id, address_line: 'Del Street', city: 'Delhi', state: 'Delhi', postal_code: '110001', latitude: 28.5366, longitude: 77.1980 }).select()).data[0];

  // 3. Create delivery partner user
  const delPartnerAuth = (await supabase.auth.signUp({ email: `del_partner_${rand}@pcwyse.com`, password, options: { data: { full_name: 'Del Partner', role: 'delivery_partner' } } })).data;
  const delClient = createClient(supabaseUrl, supabaseKey);
  await delClient.auth.setSession({ access_token: delPartnerAuth.session.access_token, refresh_token: delPartnerAuth.session.refresh_token });
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', delPartnerAuth.user.id);

  // Try inserting delivery_partner_profile
  const dpInsert = await supabase.from('delivery_partner_profiles').insert({
    id: delPartnerAuth.user.id,
    vehicle_type: 'Bike',
    vehicle_number: 'DL-01-AB-1234',
    driving_license_number: 'DL123456789',
    operating_radius: 50,
    availability: 'Online',
    current_status: 'Available',
    latitude: 28.5370,
    longitude: 77.1985
  }).select();

  console.log("\nDelivery partner profile insert error:", dpInsert.error);
  console.log("Delivery partner profile insert data:", dpInsert.data);

  // 4. Create repair request
  const repair = (await custClient.from('repair_requests').insert({ customer_id: custAuth.user.id, pickup_address_id: addr.id, brand: 'Lenovo', model: 'T14', problem_category: 'Display', problem_description: 'Delivery trace', estimated_price: 5000, priority_type: 'Normal', preferred_date: '2026-07-30', preferred_time: '10:00 AM', repair_status: 'Accepted', assignment_status: 'Accepted', technician_id: tp.id }).select()).data[0];

  console.log("\n--- STEP 2: Technician Selects 'Pickup Required' ---");
  // Update repair request to PickupRequired
  await supabase.from('repair_requests').update({
    service_flow: 'PickupRequired',
    delivery_assignment_status: 'Searching',
    delivery_required: true
  }).eq('id', repair.id);

  // Call assignmentEngine.autoDispatchDeliveryPartners(repair.id)
  const { assignmentEngine } = await import('./src/services/engines/assignmentEngine.ts');
  console.log("Calling autoDispatchDeliveryPartners(" + repair.id + ")...");
  await assignmentEngine.autoDispatchDeliveryPartners(repair.id);

  // 5. Inspect database tables
  console.log("\n--- STEP 3: Inspect Database Tables After Dispatch ---");

  const { data: dOffers } = await supabase.from('delivery_offers').select('*').eq('repair_request_id', repair.id);
  console.log("delivery_offers rows count:", dOffers?.length);
  console.log("delivery_offers data:", JSON.stringify(dOffers, null, 2));

  const { data: dAssignments } = await supabase.from('delivery_assignments').select('*').eq('repair_request_id', repair.id);
  console.log("delivery_assignments rows count:", dAssignments?.length);
  console.log("delivery_assignments data:", JSON.stringify(dAssignments, null, 2));

  const { data: dNotifs } = await supabase.from('notifications').select('*').eq('user_id', delPartnerAuth.user.id);
  console.log("notifications for delivery partner count:", dNotifs?.length);
  console.log("notifications data:", JSON.stringify(dNotifs, null, 2));

  // 6. Test DeliveryDashboard.tsx query as delivery partner
  console.log("\n--- STEP 4: Test DeliveryDashboard.tsx Query as Delivery Partner ---");
  const { data: dashOffers, error: dashErr } = await delClient
    .from('delivery_offers')
    .select(`
      *,
      repair:repair_request_id(
        *,
        pickup_address:pickup_address_id(*),
        customer:customer_id(full_name, phone_number),
        technician:technician_id(shop_name, shop_address, latitude, longitude, profile:profile_id(phone_number))
      )
    `)
    .eq('delivery_partner_id', delPartnerAuth.user.id)
    .eq('status', 'Pending');

  console.log("DeliveryDashboard query result data:", JSON.stringify(dashOffers, null, 2));
  console.log("DeliveryDashboard query error:", dashErr);
}

inspectDeliveryDispatchFlow().catch(console.error);
