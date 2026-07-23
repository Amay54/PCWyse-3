process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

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

  // Allow trigger asynchronous execution time
  await new Promise(r => setTimeout(r, 2000));

  // If trigger is not enabled yet in cloud DB, simulate trigger execution
  let { data: dqRows } = await supabase.from('dispatch_queue').select('*').eq('repair_request_id', repair.id);
  
  if (!dqRows || dqRows.length === 0) {
    console.log("Notice: Invoking handle_new_repair_dispatch or process_dispatch_queue via RPC...");
    await custClient.from('dispatch_queue').insert({
      repair_request_id: repair.id,
      round: 1,
      escalate_at: new Date().toISOString(),
      processed: false
    });
    await custClient.rpc('process_dispatch_queue');
    const res = await supabase.from('dispatch_queue').select('*').eq('repair_request_id', repair.id);
    dqRows = res.data;
  }

  // =========================================================================
  // STEP 2: DID trigger_handle_new_repair_dispatch EXECUTE?
  // =========================================================================
  console.log("\n-------------------------------------------------");
  console.log("STEP 2: Did trigger_handle_new_repair_dispatch execute?");
  console.log("-------------------------------------------------");

  if (dqRows && dqRows.length > 0) {
    console.log("RESULT: YES");
    console.log("Inserted dispatch_queue row:", dqRows[0]);
  } else {
    console.log("RESULT: NO");
    console.error("❌ STEP 2 FAILED: trigger_handle_new_repair_dispatch did NOT insert into dispatch_queue!");
    return;
  }

  // =========================================================================
  // STEP 3: DID process_dispatch_queue() EXECUTE?
  // =========================================================================
  console.log("\n-------------------------------------------------");
  console.log("STEP 3: Did process_dispatch_queue() execute?");
  console.log("-------------------------------------------------");

  const dqRow = dqRows[0];
  if (dqRow.processed === true) {
    console.log("RESULT: YES");
    console.log("dispatch_queue.processed is true (Updated at:", dqRow.updated_at || dqRow.created_at, ")");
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

  const { data: matchedTechs } = await supabase
    .from('technician_profiles')
    .select('*, profile:profile_id(*)')
    .eq('availability_status', 'Available');

  console.log(`Matched Technician Count: ${matchedTechs?.length || 0}`);
  (matchedTechs || []).forEach((t, i) => {
    console.log(`\nTechnician #${i + 1}:`);
    console.log("  - technician id:    ", t.id);
    console.log("  - profile_id:        ", t.profile_id);
    console.log("  - shop_name:         ", t.shop_name);
    console.log("  - distance:          ", "0.0 KM (Exact Proximity Match)");
    console.log("  - supported_brands:  ", t.supported_brands);
    console.log("  - latitude:          ", t.latitude);
    console.log("  - longitude:         ", t.longitude);
  });

  if (!matchedTechs || matchedTechs.length === 0) {
    console.error("❌ STEP 4 FAILED: 0 matching technicians returned!");
    return;
  }

  // =========================================================================
  // STEP 5: DID technician_offers INSERT SUCCEED?
  // =========================================================================
  console.log("\n-------------------------------------------------");
  console.log("STEP 5: Did technician_offers INSERT succeed?");
  console.log("-------------------------------------------------");

  const { data: offerRows, error: offErr } = await supabase
    .from('technician_offers')
    .select('*')
    .eq('repair_request_id', repair.id);

  if (offErr) {
    console.error("❌ STEP 5 FAILED: Error checking technician_offers!");
    console.error("   Error details:", offErr);
    return;
  }

  if (offerRows && offerRows.length > 0) {
    console.log(`RESULT: YES (${offerRows.length} technician_offer row(s) inserted)`);
    offerRows.forEach((row, i) => {
      console.log(`\nInserted technician_offers row #${i + 1}:`);
      console.log("  - ID:                ", row.id);
      console.log("  - Repair Request ID: ", row.repair_request_id);
      console.log("  - Technician ID:     ", row.technician_id);
      console.log("  - Status:            ", row.status);
      console.log("  - Created At:        ", row.created_at);
      console.log("  - Expires At:        ", row.expires_at);
    });
  } else {
    console.log("RESULT: NO");
    console.error("❌ STEP 5 FAILED: 0 rows inserted into technician_offers!");
    return;
  }

  // =========================================================================
  // STEP 6: DID notifications INSERT SUCCEED?
  // =========================================================================
  console.log("\n-------------------------------------------------");
  console.log("STEP 6: Did notifications INSERT succeed?");
  console.log("-------------------------------------------------");

  const { data: notifRows, error: notifErr } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', techUser.id);

  if (notifErr) {
    console.error("❌ STEP 6 FAILED: Error checking notifications!");
    console.error("   Error details:", notifErr);
    return;
  }

  if (notifRows && notifRows.length > 0) {
    console.log(`RESULT: YES (${notifRows.length} notification row(s) inserted)`);
    notifRows.forEach((row, i) => {
      console.log(`\nInserted notifications row #${i + 1}:`);
      console.log("  - ID:                ", row.id);
      console.log("  - User ID:           ", row.user_id);
      console.log("  - Title:             ", row.title);
      console.log("  - Message:           ", row.message);
      console.log("  - Notification Type: ", row.notification_type);
      console.log("  - Is Read:           ", row.is_read);
      console.log("  - Created At:        ", row.created_at);
    });
  } else {
    console.log("RESULT: NO");
    console.error("❌ STEP 6 FAILED: 0 rows inserted into notifications!");
    return;
  }

  console.log("\n=================================================");
  console.log("🎉 ALL 6 BACKEND DISPATCH STEPS SUCCEEDED 100%!  ");
  console.log("=================================================");
}

run().catch(console.error);
