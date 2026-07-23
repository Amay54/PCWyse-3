process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function verifyDeliveryFlowE2E() {
  console.log("=================================================================");
  console.log("   DELIVERY DISPATCH & LOGISTICS ENGINE E2E RUNTIME TEST         ");
  console.log("=================================================================\n");

  const rand = Math.floor(Math.random() * 100000);
  const password = 'Password123!';

  // 1. Clean DB
  await supabase.from('delivery_offers').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('delivery_assignments').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('notifications').delete().neq('id', '00000000-0000-0000-0000-000000000000');

  // 2. Create technician
  const techAuth = (await supabase.auth.signUp({ email: `df_tech_${rand}@pcwyse.com`, password, options: { data: { full_name: 'DF Tech', role: 'technician' } } })).data;
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', techAuth.user.id);
  
  const { data: tpArr } = await supabase.from('technician_profiles').insert({
    profile_id: techAuth.user.id,
    shop_name: 'DF Shop',
    latitude: 28.5376,
    longitude: 77.1990,
    service_radius: 50,
    availability_status: 'Available'
  }).select();
  const tp = tpArr[0];

  // 3. Create customer & address using custClient
  const custAuth = (await supabase.auth.signUp({ email: `df_cust_${rand}@pcwyse.com`, password, options: { data: { full_name: 'DF Cust', role: 'customer' } } })).data;
  const custClient = createClient(supabaseUrl, supabaseKey);
  await custClient.auth.setSession({ access_token: custAuth.session.access_token, refresh_token: custAuth.session.refresh_token });
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', custAuth.user.id);
  
  const addrRes = await custClient.from('customer_addresses').insert({ customer_id: custAuth.user.id, address_line: 'DF Street', city: 'Delhi', state: 'Delhi', postal_code: '110001', latitude: 28.5366, longitude: 77.1980 }).select();
  const addr = addrRes.data[0];

  // 4. Create online available delivery partner using delClient
  const delAuth = (await supabase.auth.signUp({ email: `df_del_${rand}@pcwyse.com`, password, options: { data: { full_name: 'DF Courier', role: 'delivery_partner' } } })).data;
  const delClient = createClient(supabaseUrl, supabaseKey);
  await delClient.auth.setSession({ access_token: delAuth.session.access_token, refresh_token: delAuth.session.refresh_token });
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', delAuth.user.id);
  
  const dpRes = await delClient.from('delivery_partner_profiles').insert({
    id: delAuth.user.id,
    vehicle_type: 'Bike',
    vehicle_number: 'DL-01-DF-9999',
    driving_license_number: 'DL999999999',
    operating_radius: 50,
    availability: 'Online',
    current_status: 'Available',
    latitude: 28.5370,
    longitude: 77.1985
  }).select();

  const dp = dpRes.data[0];
  console.log("Delivery Partner Created ID:", dp.id);

  // 5. Customer creates repair request assigned to Tech
  const repairRes = await custClient.from('repair_requests').insert({ customer_id: custAuth.user.id, pickup_address_id: addr.id, brand: 'Lenovo', model: 'T14', problem_category: 'Display', problem_description: 'Delivery E2E trace', estimated_price: 5000, priority_type: 'Normal', preferred_date: '2026-07-30', preferred_time: '10:00 AM', repair_status: 'Accepted', assignment_status: 'Accepted', technician_id: tp.id }).select();
  const repair = repairRes.data[0];
  console.log("Repair Request Created ID:", repair.id);

  // Authenticate global supabase client as Technician (matching browser app session!)
  await supabase.auth.setSession({ access_token: techAuth.session.access_token, refresh_token: techAuth.session.refresh_token });

  console.log("\n--- STEP 1: Technician Selects 'Pickup Required' & Dispatches Logistics ---");
  await supabase.from('repair_requests').update({
    service_flow: 'PickupRequired',
    delivery_assignment_status: 'Searching',
    delivery_required: true
  }).eq('id', repair.id);

  const { deliveryService } = await import('./src/services/delivery/deliveryService.ts');
  const dispatchRes = await deliveryService.dispatchDelivery({
    repairId: repair.id,
    sourceLocation: { lat: tp.latitude, lng: tp.longitude },
    targetLocation: { lat: addr.latitude, lng: addr.longitude }
  });

  console.log("Dispatch Service Result:", dispatchRes);

  console.log("\n--- STEP 2: Inspect Generated Delivery Offer & Notification ---");
  const { data: dOffers } = await supabase.from('delivery_offers').select('*').eq('repair_request_id', repair.id);
  console.log("delivery_offers count:", dOffers?.length);
  console.log("delivery_offers row:", JSON.stringify(dOffers, null, 2));

  const { data: dNotifs } = await supabase.from('notifications').select('*').eq('user_id', delAuth.user.id);
  console.log("delivery partner notifications count:", dNotifs?.length);
  console.log("notifications row:", JSON.stringify(dNotifs, null, 2));

  console.log("\n--- STEP 3: Delivery Partner Dashboard Query ---");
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
    .eq('delivery_partner_id', delAuth.user.id)
    .eq('status', 'Pending');

  console.log("Delivery Dashboard offers data count:", dashOffers?.length);
  console.log("Delivery Dashboard offers data:", JSON.stringify(dashOffers, null, 2));
  console.log("Delivery Dashboard error:", dashErr);

  if (dOffers && dOffers.length > 0 && dashOffers && dashOffers.length > 0) {
    console.log("\n--- STEP 4: Delivery Partner Accepts Offer ---");
    // Authenticate global client as Delivery Partner for acceptDeliveryOffer
    await supabase.auth.setSession({ access_token: delAuth.session.access_token, refresh_token: delAuth.session.refresh_token });
    const acceptRes = await deliveryService.acceptDeliveryOffer(dOffers[0].id, delAuth.user.id);
    console.log("Accept Offer Result:", acceptRes);

    const { data: dAssignments } = await supabase.from('delivery_assignments').select('*').eq('repair_request_id', repair.id);
    console.log("\ndelivery_assignments created:", JSON.stringify(dAssignments, null, 2));

    if (acceptRes.success && dAssignments && dAssignments.length > 0) {
      console.log("\n🎉 DELIVERY DISPATCH & LOGISTICS ENGINE E2E VERIFICATION PASSED 100%!");
    }
  }
}

verifyDeliveryFlowE2E().catch(console.error);
