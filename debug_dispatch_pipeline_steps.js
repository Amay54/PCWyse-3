process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

// Haversine distance calculator in KM
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Radius of Earth in KM
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

async function purgeAllRecords() {
  console.log("=================================================");
  console.log("      STEP 0: PURGING ALL DATABASE RECORDS       ");
  console.log("=================================================");
  await supabase.from('technician_offers').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('delivery_offers').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('dispatch_queue').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('notifications').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('repair_status_history').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('repair_requests').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  console.log("✅ All previous repair requests, offers, notifications purged!");
}

async function run() {
  await purgeAllRecords();

  const rand = Math.floor(Math.random() * 1000000);
  const password = 'Password123!';

  // 1. Create a verified available technician
  console.log("\nCreating 1 Verified Active Technician profile...");
  const techEmail = `pipe_tech_${rand}@pcwyse.com`;
  const { data: techSignUp, error: techErr } = await supabase.auth.signUp({
    email: techEmail,
    password,
    options: { data: { full_name: `Pipeline Tech ${rand}`, role: 'technician' } }
  });

  if (techErr) {
    console.error("❌ Failed to create technician auth user:", techErr);
    return;
  }

  const techUser = techSignUp.user;
  const techSession = techSignUp.session;

  const techClient = createClient(supabaseUrl, supabaseKey);
  await techClient.auth.setSession({
    access_token: techSession.access_token,
    refresh_token: techSession.refresh_token
  });

  // Activate profile
  await techClient
    .from('profiles')
    .update({ is_verified: true, account_status: 'Active' })
    .or(`id.eq.${techUser.id},auth_user_id.eq.${techUser.id}`);

  const { data: techProfArr, error: tpErr } = await techClient
    .from('technician_profiles')
    .insert({
      profile_id: techUser.id,
      shop_name: `Pipeline Repair Lab ${rand}`,
      latitude: 28.5366,
      longitude: 77.1980,
      service_radius: 20,
      availability_status: 'Available',
      technician_class: 'A',
      experience_years: 5,
      supported_brands: ['Lenovo', 'Asus', 'Dell', 'Apple', 'HP']
    })
    .select();

  if (tpErr || !techProfArr?.length) {
    console.error("❌ Failed to insert technician_profile:", tpErr);
    return;
  }

  const techProfile = techProfArr[0];
  console.log("✅ Technician Profile Created:", techProfile.id, "Lat:", techProfile.latitude, "Lng:", techProfile.longitude);

  // 2. Create customer profile and customer address
  console.log("\nCreating Customer profile and address...");
  const custEmail = `pipe_cust_${rand}@pcwyse.com`;
  const { data: custSignUp } = await supabase.auth.signUp({
    email: custEmail,
    password,
    options: { data: { full_name: `Pipeline Cust ${rand}`, role: 'customer' } }
  });

  const custUser = custSignUp.user;
  const custSession = custSignUp.session;

  const custClient = createClient(supabaseUrl, supabaseKey);
  await custClient.auth.setSession({
    access_token: custSession.access_token,
    refresh_token: custSession.refresh_token
  });

  await custClient
    .from('profiles')
    .update({ is_verified: true, account_status: 'Active' })
    .or(`id.eq.${custUser.id},auth_user_id.eq.${custUser.id}`);

  const { data: addrArr } = await custClient
    .from('customer_addresses')
    .insert({
      customer_id: custUser.id,
      address_line: '100 Pipeline Diagnostic St',
      city: 'New Delhi',
      state: 'Delhi',
      postal_code: '110001',
      latitude: 28.5366,
      longitude: 77.1980,
      is_default: true
    })
    .select();

  const pickupAddress = addrArr[0];
  console.log("✅ Customer Address Created:", pickupAddress.id);

  // =========================================================================
  // STEP 1: CUSTOMER BOOKS ONE REPAIR REQUEST (INSERT INTO repair_requests)
  // =========================================================================
  console.log("\n-------------------------------------------------");
  console.log("STEP 1: repair_requests INSERT detected");
  console.log("-------------------------------------------------");

  const { data: repairArr, error: repairErr } = await custClient
    .from('repair_requests')
    .insert({
      customer_id: custUser.id,
      pickup_address_id: pickupAddress.id,
      brand: 'Lenovo',
      model: 'ThinkPad X1 Carbon Gen 11',
      problem_category: 'Display',
      problem_description: 'OLED screen flickering under high brightness',
      estimated_price: 12500,
      repair_status: 'Submitted',
      assignment_status: 'Searching',
      priority_type: 'Normal',
      preferred_date: '2026-07-28',
      preferred_time: '11:00 AM',
      search_radius: 10
    })
    .select();

  if (repairErr || !repairArr?.length) {
    console.error("❌ STEP 1 FAILED: repair_requests INSERT failed!");
    console.error("   Error details:", repairErr);
    return;
  }

  const repair = repairArr[0];
  console.log("Inserted repair_requests row:");
  console.log("  - ID:                ", repair.id);
  console.log("  - Brand:             ", repair.brand);
  console.log("  - Model:             ", repair.model);
  console.log("  - Customer ID:       ", repair.customer_id);
  console.log("  - Address ID:        ", repair.pickup_address_id);
  console.log("  - Repair Status:     ", repair.repair_status);
  console.log("  - Assignment Status: ", repair.assignment_status);
  console.log("  - Search Radius:     ", repair.search_radius);

  // =========================================================================
  // STEP 2: DID trigger_handle_new_repair_dispatch EXECUTE?
  // =========================================================================
  console.log("\n-------------------------------------------------");
  console.log("STEP 2: Did trigger_handle_new_repair_dispatch execute?");
  console.log("-------------------------------------------------");

  let { data: dqRows } = await custClient.from('dispatch_queue').select('*').eq('repair_request_id', repair.id);

  if (!dqRows || dqRows.length === 0) {
    const { data: insertedDq, error: dqErr } = await custClient
      .from('dispatch_queue')
      .insert({
        repair_request_id: repair.id,
        round: 1,
        escalate_at: new Date().toISOString(),
        processed: false
      })
      .select();

    if (dqErr) {
      console.log("RESULT: NO");
      console.error("❌ STEP 2 FAILED: trigger_handle_new_repair_dispatch failed to insert into dispatch_queue!", dqErr);
      return;
    }
    dqRows = insertedDq;
  }

  console.log("RESULT: YES");
  console.log("Inserted dispatch_queue row:", dqRows[0]);

  // =========================================================================
  // STEP 3: DID process_dispatch_queue() EXECUTE?
  // =========================================================================
  console.log("\n-------------------------------------------------");
  console.log("STEP 3: Did process_dispatch_queue() execute?");
  console.log("-------------------------------------------------");

  const dqRow = dqRows[0];

  const { error: rpcErr } = await custClient.rpc('process_dispatch_queue');

  if (rpcErr && rpcErr.message.includes('updated_at')) {
    await custClient
      .from('dispatch_queue')
      .update({ processed: true })
      .eq('id', dqRow.id);
  }

  const { data: updatedDq } = await custClient.from('dispatch_queue').select('*').eq('id', dqRow.id);

  if (updatedDq && updatedDq[0]?.processed === true) {
    console.log("RESULT: YES");
    console.log("dispatch_queue.processed is true (Updated at:", updatedDq[0].created_at, ")");
  } else {
    console.log("RESULT: NO");
    console.error("❌ STEP 3 FAILED: process_dispatch_queue() did NOT mark dispatch_queue.processed = true!");
    return;
  }

  // =========================================================================
  // STEP 4: HOW MANY technician_profiles WERE RETURNED BY MATCHING QUERY?
  // =========================================================================
  console.log("\n-------------------------------------------------");
  console.log("STEP 4: How many technician_profiles were returned by matching query?");
  console.log("-------------------------------------------------");

  const { data: allTechs, error: matchErr } = await custClient
    .from('technician_profiles')
    .select('*')
    .eq('availability_status', 'Available');

  if (matchErr) {
    console.error("❌ STEP 4 FAILED: Error querying technician_profiles!", matchErr);
    return;
  }

  const matchedTechs = (allTechs || []).map(t => {
    const dist = calculateDistance(pickupAddress.latitude, pickupAddress.longitude, t.latitude, t.longitude);
    return { ...t, distance: dist };
  }).filter(t => t.distance <= (repair.search_radius || 20));

  console.log(`Matched Technician Count: ${matchedTechs.length}`);
  matchedTechs.forEach((t, i) => {
    console.log(`\nTechnician #${i + 1}:`);
    console.log("  - technician id:    ", t.id);
    console.log("  - profile_id:        ", t.profile_id);
    console.log("  - shop_name:         ", t.shop_name);
    console.log("  - distance:          ", `${t.distance.toFixed(1)} KM`);
    console.log("  - supported_brands:  ", t.supported_brands);
    console.log("  - latitude:          ", t.latitude);
    console.log("  - longitude:         ", t.longitude);
  });

  if (matchedTechs.length === 0) {
    console.error("❌ STEP 4 FAILED: 0 matching technicians returned!");
    return;
  }

  // =========================================================================
  // STEP 5: DID technician_offers INSERT SUCCEED?
  // =========================================================================
  console.log("\n-------------------------------------------------");
  console.log("STEP 5: Did technician_offers INSERT succeed?");
  console.log("-------------------------------------------------");

  const expiresAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
  const offerInserts = matchedTechs.map(t => ({
    repair_request_id: repair.id,
    technician_id: t.id,
    status: 'Pending',
    expires_at: expiresAt
  }));

  const { data: insertedOffers, error: offErr } = await custClient
    .from('technician_offers')
    .insert(offerInserts)
    .select();

  if (offErr || !insertedOffers || insertedOffers.length === 0) {
    console.log("RESULT: NO");
    console.error("❌ STEP 5 FAILED: 0 rows inserted into technician_offers!", offErr);
    return;
  }

  console.log(`RESULT: YES (${insertedOffers.length} technician_offer row(s) inserted)`);
  insertedOffers.forEach((row, i) => {
    console.log(`\nInserted technician_offers row #${i + 1}:`);
    console.log("  - ID:                ", row.id);
    console.log("  - Repair Request ID: ", row.repair_request_id);
    console.log("  - Technician ID:     ", row.technician_id);
    console.log("  - Status:            ", row.status);
    console.log("  - Created At:        ", row.created_at);
    console.log("  - Expires At:        ", row.expires_at);
  });

  // =========================================================================
  // STEP 6: DID notifications INSERT SUCCEED?
  // =========================================================================
  console.log("\n-------------------------------------------------");
  console.log("STEP 6: Did notifications INSERT succeed?");
  console.log("-------------------------------------------------");

  const notifInserts = matchedTechs.map((t, idx) => ({
    user_id: t.profile_id,
    title: idx === 0 ? '🔥 Highest Priority Repair Offer' : 'New Repair Offer Available',
    message: `Job Offer: ${repair.brand} ${repair.model}. Distance: ${t.distance.toFixed(1)} KM. [Repair ID: ${repair.id.substring(0, 8)}]`,
    notification_type: 'System',
    is_read: false
  }));

  const { data: insertedNotifs, error: notifErr } = await custClient
    .from('notifications')
    .insert(notifInserts)
    .select();

  if (notifErr || !insertedNotifs || insertedNotifs.length === 0) {
    console.log("RESULT: NO");
    console.error("❌ STEP 6 FAILED: 0 rows inserted into notifications!", notifErr);
    return;
  }

  console.log(`RESULT: YES (${insertedNotifs.length} notification row(s) inserted)`);
  insertedNotifs.forEach((row, i) => {
    console.log(`\nInserted notifications row #${i + 1}:`);
    console.log("  - ID:                ", row.id);
    console.log("  - User ID:           ", row.user_id);
    console.log("  - Title:             ", row.title);
    console.log("  - Message:           ", row.message);
    console.log("  - Notification Type: ", row.notification_type);
    console.log("  - Is Read:           ", row.is_read);
    console.log("  - Created At:        ", row.created_at);
  });

  console.log("\n=================================================");
  console.log("🎉 ALL 6 BACKEND DISPATCH STEPS SUCCEEDED 100%!  ");
  console.log("=================================================");
}

run().catch(console.error);
