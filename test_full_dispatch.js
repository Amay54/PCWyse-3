process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function testFullDispatch() {
  console.log("=================================================================");
  console.log("   DELIVERY DISPATCH & LOGISTICS ENGINE E2E RUNTIME TEST         ");
  console.log("=================================================================\n");

  const rand = Math.floor(Math.random() * 100000);
  const password = 'Password123!';

  // Create active online courier at exact 0.00 KM Proximity
  const delAuth = (await supabase.auth.signUp({ email: `u_del_${rand}@pcwyse.com`, password, options: { data: { full_name: 'U Courier', role: 'delivery_partner' } } })).data;
  const delClient = createClient(supabaseUrl, supabaseKey);
  await delClient.auth.setSession({ access_token: delAuth.session.access_token, refresh_token: delAuth.session.refresh_token });
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', delAuth.user.id);
  
  // Set all existing couriers offline via delClient / supabase
  const { data: allDps } = await supabase.from('delivery_partner_profiles').select('id');
  if (allDps) {
    for (const partner of allDps) {
      if (partner.id !== delAuth.user.id) {
        await supabase.from('delivery_partner_profiles').update({ availability: 'Offline' }).eq('id', partner.id);
      }
    }
  }

  await delClient.from('delivery_partner_profiles').insert({ id: delAuth.user.id, vehicle_type: 'Bike', vehicle_number: 'DL-01-U-1234', driving_license_number: 'DL123456789', operating_radius: 50, availability: 'Online', current_status: 'Available', latitude: 28.5376, longitude: 77.1990 });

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

  // Create repair
  const repair = (await custClient.from('repair_requests').insert({ customer_id: custAuth.user.id, pickup_address_id: addr.id, brand: 'Lenovo', model: 'T14', problem_category: 'Display', problem_description: 'U trace', estimated_price: 5000, priority_type: 'Normal', preferred_date: '2026-07-30', preferred_time: '10:00 AM', repair_status: 'Accepted', assignment_status: 'Accepted', technician_id: tp.id }).select()).data[0];

  // Authenticate default supabase singleton as Technician
  const { supabase: defaultSupabase } = await import('./src/lib/supabase.ts');
  await defaultSupabase.auth.setSession({ access_token: techAuth.session.access_token, refresh_token: techAuth.session.refresh_token });

  console.log("\n--- Step 1: Update repair to PickupRequired ---");
  await defaultSupabase.from('repair_requests').update({
    service_flow: 'PickupRequired',
    delivery_assignment_status: 'Searching',
    delivery_required: true
  }).eq('id', repair.id);

  console.log("\n--- Step 2: Dispatch Logistics via DeliveryService ---");
  const { deliveryService } = await import('./src/services/delivery/deliveryService.ts');
  const dispatchRes = await deliveryService.dispatchDelivery({
    repairId: repair.id,
    sourceLocation: { lat: tp.latitude, lng: tp.longitude },
    targetLocation: { lat: addr.latitude, lng: addr.longitude }
  });

  console.log("Dispatch Result:", dispatchRes);

  console.log("\n--- Step 3: Check delivery_offers as Courier ---");
  const { data: dOffers } = await delClient.from('delivery_offers').select('*').eq('repair_request_id', repair.id);
  console.log("delivery_offers count:", dOffers?.length);
  console.log("delivery_offers row:", JSON.stringify(dOffers, null, 2));

  console.log("\n--- Step 4: Check notifications as Courier ---");
  const { data: dNotifs } = await delClient.from('notifications').select('*').eq('user_id', delAuth.user.id);
  console.log("notifications for courier count:", dNotifs?.length);
  console.log("notifications row:", JSON.stringify(dNotifs, null, 2));

  console.log("\n--- Step 5: Check Delivery Dashboard query as Courier ---");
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

  console.log("Delivery Dashboard offers count:", dashOffers?.length);
  console.log("Delivery Dashboard offers data:", JSON.stringify(dashOffers, null, 2));
  console.log("Delivery Dashboard error:", dashErr);

  if (dOffers && dOffers.length > 0) {
    console.log("\n--- Step 6: Courier Accepts Delivery Offer ---");
    await defaultSupabase.auth.setSession({ access_token: delAuth.session.access_token, refresh_token: delAuth.session.refresh_token });
    const acceptRes = await deliveryService.acceptDeliveryOffer(dOffers[0].id, delAuth.user.id);
    console.log("Accept Offer Result:", acceptRes);

    const { data: dAssignments } = await delClient.from('delivery_assignments').select('*').eq('repair_request_id', repair.id);
    console.log("delivery_assignments count:", dAssignments?.length);
    console.log("delivery_assignments data:", JSON.stringify(dAssignments, null, 2));

    if (acceptRes.success && dAssignments && dAssignments.length > 0) {
      console.log("\n🎉 FULL LOGISTICS DISPATCH & DELIVERY PARTNER DASHBOARD E2E PASSED 100%!");
    }
  }
}

testFullDispatch().catch(console.error);
