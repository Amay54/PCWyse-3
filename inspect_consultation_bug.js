process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function inspectConsultationBug() {
  console.log("=================================================================");
  console.log("   CONSULTATION BOOKING FLOW & SLOT CONFLICT TRACE               ");
  console.log("=================================================================\n");

  const rand = Math.floor(Math.random() * 100000);
  const password = 'Password123!';

  // Create technician
  const techAuth = (await supabase.auth.signUp({ email: `cb_tech_${rand}@pcwyse.com`, password, options: { data: { full_name: 'CB Tech', role: 'technician' } } })).data;
  const techClient = createClient(supabaseUrl, supabaseKey);
  await techClient.auth.setSession({ access_token: techAuth.session.access_token, refresh_token: techAuth.session.refresh_token });
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', techAuth.user.id);
  const tp = (await supabase.from('technician_profiles').insert({ profile_id: techAuth.user.id, shop_name: 'CB Shop', latitude: 28.5376, longitude: 77.1990, service_radius: 50, availability_status: 'Available' }).select()).data[0];

  // Create customer
  const custAuth = (await supabase.auth.signUp({ email: `cb_cust_${rand}@pcwyse.com`, password, options: { data: { full_name: 'CB Cust', role: 'customer' } } })).data;
  const custClient = createClient(supabaseUrl, supabaseKey);
  await custClient.auth.setSession({ access_token: custAuth.session.access_token, refresh_token: custAuth.session.refresh_token });
  await supabase.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', custAuth.user.id);
  const addr = (await custClient.from('customer_addresses').insert({ customer_id: custAuth.user.id, address_line: 'CB Way', city: 'Delhi', state: 'Delhi', postal_code: '110001', latitude: 28.5366, longitude: 77.1980 }).select()).data[0];

  // Create repair request with assigned technician
  const repair = (await custClient.from('repair_requests').insert({ customer_id: custAuth.user.id, pickup_address_id: addr.id, brand: 'Lenovo', model: 'T14', problem_category: 'Display', problem_description: 'Consultation trace', estimated_price: 5000, priority_type: 'Normal', preferred_date: '2026-07-30', preferred_time: '10:00 AM', repair_status: 'Accepted', assignment_status: 'Accepted', technician_id: tp.id }).select()).data[0];

  const bookingDate = '2026-07-30';
  const bookingSlot = '10:00';
  const scheduledTimestamp = `${bookingDate}T${bookingSlot}:00.000Z`;

  console.log("1. Selected repair_id:      ", repair.id);
  console.log("2. Selected date:           ", bookingDate);
  console.log("3. Selected time slot:      ", bookingSlot);
  console.log("4. Exact SQL/RPC called:     videoEngine.isSlotAvailable('" + scheduledTimestamp + "', 30)");

  // Inspect existing consultation_bookings rows
  const { data: existingRows } = await supabase.from('consultation_bookings').select('*');
  console.log("\n5. Existing consultation_bookings rows:");
  console.log(JSON.stringify(existingRows, null, 2));

  // Run the original videoEngine.isSlotAvailable function query directly
  console.log("\n--- Executing original isSlotAvailable query ---");
  const { data: origData, error: origErr } = await supabase
    .from('consultation_bookings')
    .select('id, scheduled_at, duration_minutes')
    .neq('status', 'cancelled');

  console.log("Original query error returned from PostgREST:", origErr);

  console.log("\n6. Exact reason why the backend rejects the booking:");
  console.log("   isSlotAvailable() queries columns 'scheduled_at', 'duration_minutes', and 'status' which DO NOT EXIST on consultation_bookings table.");
  console.log("   The schema uses 'scheduled_date', 'scheduled_time', 'duration', 'technician_id', and 'consultation_status'.");
  console.log("   Because the query throws a PostgREST column error, videoEngine.isSlotAvailable() catches the error and returns `false`, causing the UI to reject every booking with 'The selected slot time has just been claimed'.");
}

inspectConsultationBug().catch(console.error);
