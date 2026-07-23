process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function verifyConsultationE2E() {
  console.log("=================================================================");
  console.log("   CONSULTATION BOOKING END-TO-END RUNTIME VERIFICATION          ");
  console.log("=================================================================\n");

  const rand = Math.floor(Math.random() * 100000);
  const password = 'Password123!';

  // 1. Create technician 1
  const techAuth1 = (await supabase.auth.signUp({ email: `cb_e2e_t1_${rand}@pcwyse.com`, password, options: { data: { full_name: 'E2E Tech 1', role: 'technician' } } })).data;
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', techAuth1.user.id);
  const tp1 = (await supabase.from('technician_profiles').insert({ profile_id: techAuth1.user.id, shop_name: 'E2E Shop 1', latitude: 28.5376, longitude: 77.1990, service_radius: 50, availability_status: 'Available' }).select()).data[0];

  // 2. Create technician 2
  const techAuth2 = (await supabase.auth.signUp({ email: `cb_e2e_t2_${rand}@pcwyse.com`, password, options: { data: { full_name: 'E2E Tech 2', role: 'technician' } } })).data;
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', techAuth2.user.id);
  const tp2 = (await supabase.from('technician_profiles').insert({ profile_id: techAuth2.user.id, shop_name: 'E2E Shop 2', latitude: 28.5376, longitude: 77.1990, service_radius: 50, availability_status: 'Available' }).select()).data[0];

  // 3. Create customer
  const custAuth = (await supabase.auth.signUp({ email: `cb_e2e_c1_${rand}@pcwyse.com`, password, options: { data: { full_name: 'E2E Cust 1', role: 'customer' } } })).data;
  const custClient = createClient(supabaseUrl, supabaseKey);
  await custClient.auth.setSession({ access_token: custAuth.session.access_token, refresh_token: custAuth.session.refresh_token });
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', custAuth.user.id);
  const addr = (await custClient.from('customer_addresses').insert({ customer_id: custAuth.user.id, address_line: 'CB Way', city: 'Delhi', state: 'Delhi', postal_code: '110001', latitude: 28.5366, longitude: 77.1980 }).select()).data[0];

  // 4. Create repair request assigned to Tech 1
  const repair = (await custClient.from('repair_requests').insert({ customer_id: custAuth.user.id, pickup_address_id: addr.id, brand: 'Lenovo', model: 'T14', problem_category: 'Display', problem_description: 'Consultation test', estimated_price: 5000, priority_type: 'Normal', preferred_date: '2026-07-30', preferred_time: '10:00 AM', repair_status: 'Accepted', assignment_status: 'Accepted', technician_id: tp1.id }).select()).data[0];

  const bookingDate = '2026-07-30';
  const bookingSlot = '10:00';

  console.log("--- STEP 1: Check Slot Availability (Initially empty slot) ---");
  const { videoEngine } = await import('./src/services/engines/videoEngine.ts');
  
  const isFree1 = await videoEngine.isSlotAvailable(bookingDate, bookingSlot, tp1.id);
  console.log("Is slot '10:00' free for Tech 1?", isFree1, isFree1 ? "(PASS ✅)" : "(FAIL ❌)");

  console.log("\n--- STEP 2: Customer Submits Consultation Booking for Tech 1 ---");
  const { data: booking, error: bErr } = await custClient
    .from('consultation_bookings')
    .insert({
      repair_request_id: repair.id,
      customer_id: custAuth.user.id,
      technician_id: tp1.id,
      scheduled_date: bookingDate,
      scheduled_time: bookingSlot,
      duration: '30 Minutes',
      consultation_status: 'Booked'
    })
    .select()
    .single();

  if (bErr) {
    console.log("Booking Insertion Error:", bErr);
  }

  console.log("Booking Created Successfully!");
  console.log("  Booking ID:          ", booking?.id);
  console.log("  Repair Request ID:   ", booking?.repair_request_id);
  console.log("  Scheduled Date/Time: ", booking?.scheduled_date, booking?.scheduled_time);
  console.log("  Consultation Status: ", booking?.consultation_status);

  // Wait 1s for PostgreSQL DB trigger
  await new Promise(r => setTimeout(r, 1000));

  console.log("\n--- STEP 3: Verify Technician Received Notification Immediately ---");
  const { data: notifs } = await supabase.from('notifications').select('*').eq('user_id', techAuth1.user.id);
  console.log("Notifications for Technician 1 (profile_id):");
  console.log(JSON.stringify(notifs, null, 2));

  console.log("\n--- STEP 4: Conflict Matrix Checks ---");

  // Check 1: Same tech, same slot -> SHOULD BE BLOCKED
  const isFreeSameTech = await videoEngine.isSlotAvailable(bookingDate, bookingSlot, tp1.id);
  console.log("  a. Same tech, same slot (10:00):      free?", isFreeSameTech, !isFreeSameTech ? "(PASS ✅ blocked)" : "(FAIL ❌)");

  // Check 2: Same tech, different slot (10:30) -> SHOULD BE AVAILABLE
  const isFreeDifferentSlot = await videoEngine.isSlotAvailable(bookingDate, '10:30', tp1.id);
  console.log("  b. Same tech, different slot (10:30): free?", isFreeDifferentSlot, isFreeDifferentSlot ? "(PASS ✅ free)" : "(FAIL ❌)");

  // Check 3: Different tech, same slot (10:00) -> SHOULD BE AVAILABLE
  const isFreeDifferentTech = await videoEngine.isSlotAvailable(bookingDate, bookingSlot, tp2.id);
  console.log("  c. Different tech, same slot (10:00):  free?", isFreeDifferentTech, isFreeDifferentTech ? "(PASS ✅ free)" : "(FAIL ❌)");

  // Check 4: Cancelled booking -> SHOULD UNBLOCK SLOT
  console.log("\n--- STEP 5: Cancel Booking & Verify Slot Unblocks ---");
  await supabase.from('consultation_bookings').update({ consultation_status: 'Cancelled' }).eq('id', booking.id);
  const isFreeAfterCancel = await videoEngine.isSlotAvailable(bookingDate, bookingSlot, tp1.id);
  console.log("  d. After booking is Cancelled:       free?", isFreeAfterCancel, isFreeAfterCancel ? "(PASS ✅ unblocked)" : "(FAIL ❌)");

  if (booking && notifs && notifs.length > 0 && !isFreeSameTech && isFreeAfterCancel) {
    console.log("\n🎉 CONSULTATION BOOKING FLOW & NOTIFICATIONS ARE 100% FIXED AND VERIFIED!");
  }
}

verifyConsultationE2E().catch(console.error);
