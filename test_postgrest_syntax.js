process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function testPostgrestRelationSyntax() {
  const rand = Math.floor(Math.random() * 100000);
  const password = 'Password123!';

  // Create technician
  const techAuth = (await supabase.auth.signUp({ email: `rel_tech_${rand}@pcwyse.com`, password, options: { data: { full_name: 'Rel Tech', role: 'technician' } } })).data;
  const techClient = createClient(supabaseUrl, supabaseKey);
  await techClient.auth.setSession({ access_token: techAuth.session.access_token, refresh_token: techAuth.session.refresh_token });
  await techClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', techAuth.user.id);
  const tp = (await techClient.from('technician_profiles').insert({ profile_id: techAuth.user.id, shop_name: 'Rel Shop', latitude: 28.5376, longitude: 77.1990, service_radius: 50, availability_status: 'Available', supported_brands: ['Lenovo'] }).select()).data[0];

  // Create customer
  const custAuth = (await supabase.auth.signUp({ email: `rel_cust_${rand}@pcwyse.com`, password, options: { data: { full_name: 'Rel Cust', role: 'customer' } } })).data;
  const custClient = createClient(supabaseUrl, supabaseKey);
  await custClient.auth.setSession({ access_token: custAuth.session.access_token, refresh_token: custAuth.session.refresh_token });
  await custClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', custAuth.user.id);
  const addr = (await custClient.from('customer_addresses').insert({ customer_id: custAuth.user.id, address_line: '123 Relation Street', city: 'Delhi', state: 'Delhi', postal_code: '110001', latitude: 28.5366, longitude: 77.1980 }).select()).data[0];

  // Create repair
  const repair = (await custClient.from('repair_requests').insert({ customer_id: custAuth.user.id, pickup_address_id: addr.id, brand: 'Lenovo', model: 'T14', problem_category: 'Display', problem_description: 'Relation syntax test', estimated_price: 5000, priority_type: 'Normal', preferred_date: '2026-07-30', preferred_time: '10:00 AM', repair_status: 'Submitted', assignment_status: 'Searching' }).select()).data[0];

  // Create technician_offer
  const offer = (await custClient.from('technician_offers').insert({ repair_request_id: repair.id, technician_id: tp.id, status: 'Pending', expires_at: new Date(Date.now() + 86400000).toISOString() }).select()).data[0];

  console.log("=== TESTING POSTGREST RELATION SYNTAX VARIANTS ===\n");
  console.log("Created repair_id:", repair.id);
  console.log("Created pickup_address_id:", addr.id);

  // 1. Current Code Syntax: pickup_address:pickup_address_id(*)
  console.log("\n--- QUERY 1: Current Code Syntax (pickup_address:pickup_address_id(*)) ---");
  const { data: q1, error: e1 } = await techClient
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

  console.log("RAW JSON returned:");
  console.log(JSON.stringify(q1, null, 2));
  console.log("Error:", e1);
  if (q1 && q1.length > 0) {
    console.log("  repair.pickup_address_id:", q1[0].repair?.pickup_address_id);
    console.log("  repair.pickup_address:   ", q1[0].repair?.pickup_address);
  }

  // 2. Correct PostgREST Table Relation Syntax: pickup_address:customer_addresses!pickup_address_id(*)
  console.log("\n--- QUERY 2: PostgREST Table Syntax (pickup_address:customer_addresses!pickup_address_id(*)) ---");
  const { data: q2, error: e2 } = await techClient
    .from('technician_offers')
    .select(`
      *,
      repair:repair_requests!repair_request_id(
        *,
        customer:profiles!customer_id(full_name, email, phone_number),
        pickup_address:customer_addresses!pickup_address_id(*)
      )
    `)
    .eq('id', offer.id);

  console.log("RAW JSON returned:");
  console.log(JSON.stringify(q2, null, 2));
  console.log("Error:", e2);
  if (q2 && q2.length > 0) {
    console.log("  repair.pickup_address_id:", q2[0].repair?.pickup_address_id);
    console.log("  repair.pickup_address:   ", q2[0].repair?.pickup_address);
  }
}

testPostgrestRelationSyntax().catch(console.error);
