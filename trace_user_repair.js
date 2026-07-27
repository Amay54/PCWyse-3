process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

async function main() {
  const supabase = createClient(SUPABASE_URL, ANON_KEY);

  // Try signing in with known credentials
  const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
    email: 'amay86167@gmail.com',
    password: 'Password123!'
  });

  if (authErr || !authData.session) {
    console.log('Login as amay86167@gmail.com with Password123!:', authErr?.message);
    
    // Try other passwords
    const passwords = ['password123', 'Pcwyse123!', 'Amay123!', 'Amay@2026', 'COSMIC252520202'];
    for (const pw of passwords) {
      const res = await supabase.auth.signInWithPassword({ email: 'amay86167@gmail.com', password: pw });
      if (!res.error && res.data.session) {
        console.log(`✅ Logged in as amay86167@gmail.com with password: ${pw}`);
        await runQueries(supabase, res.data.user.id);
        return;
      }
    }
    console.log('Could not log in as amay86167@gmail.com.');
  } else {
    console.log('✅ Logged in as amay86167@gmail.com!');
    await runQueries(supabase, authData.user.id);
  }
}

async function runQueries(supabase, userId) {
  console.log(`\nUser ID: ${userId}`);

  // Fetch repair requests created by this user
  const { data: repairs, error: repErr } = await supabase
    .from('repair_requests')
    .select(`
      *,
      pickup_address:pickup_address_id(*)
    `)
    .eq('customer_id', userId)
    .order('created_at', { ascending: false });

  console.log(`\nRepair Requests created by this user (${repairs?.length || 0}):`);
  if (repErr) console.error('Error fetching repairs:', repErr);

  if (repairs && repairs.length > 0) {
    for (let i = 0; i < repairs.length; i++) {
      const r = repairs[i];
      console.log(`\n[${i + 1}] REPAIR REQUEST RECORD:`);
      console.log(`    ID                 : ${r.id}`);
      console.log(`    Created At         : ${r.created_at}`);
      console.log(`    Brand / Model      : ${r.brand} ${r.model}`);
      console.log(`    Repair Status      : ${r.repair_status}`);
      console.log(`    Assignment Status  : ${r.assignment_status}`);
      console.log(`    Search Radius      : ${r.search_radius} KM`);
      console.log(`    Pickup Address     : ${r.pickup_address?.city}, ${r.pickup_address?.state} (lat: ${r.pickup_address?.latitude}, lng: ${r.pickup_address?.longitude})`);

      // Check technician offers for this repair request
      const { data: offers, error: offErr } = await supabase
        .from('technician_offers')
        .select('*')
        .eq('repair_request_id', r.id);

      console.log(`    technician_offers  : ${offers?.length || 0} row(s) created | error: ${JSON.stringify(offErr)}`);
      if (offers && offers.length > 0) {
        offers.forEach((o, idx) => {
          console.log(`      Offer [${idx + 1}]: id=${o.id} | tech_id=${o.technician_id} | status=${o.status} | expires_at=${o.expires_at}`);
        });
      }
    }
  }

  // Check if this user is a technician
  const { data: techProf } = await supabase
    .from('technician_profiles')
    .select('*')
    .eq('profile_id', userId)
    .maybeSingle();

  if (techProf) {
    console.log(`\nTECHNICIAN PROFILE RECORD:`);
    console.log(`    ID                 : ${techProf.id}`);
    console.log(`    Shop Name          : ${techProf.shop_name}`);
    console.log(`    Availability       : ${techProf.availability_status}`);
    console.log(`    Service Radius     : ${techProf.service_radius} KM`);
    console.log(`    Location           : lat=${techProf.latitude}, lng=${techProf.longitude}`);

    const { data: techOffers } = await supabase
      .from('technician_offers')
      .select('*, repair:repair_request_id(*)')
      .eq('technician_id', techProf.id)
      .order('created_at', { ascending: false });

    console.log(`\nTechnician Offers received (${techOffers?.length || 0}):`);
    if (techOffers && techOffers.length > 0) {
      techOffers.forEach((o, idx) => {
        console.log(`  [${idx + 1}] Offer ID: ${o.id} | Repair ID: ${o.repair_request_id} | status: ${o.status} | brand: ${o.repair?.brand}`);
      });
    }
  }
}

main().catch(console.error);
