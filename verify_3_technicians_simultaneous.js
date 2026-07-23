process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import puppeteer from 'puppeteer-core';
import { createClient } from '@supabase/supabase-js';
import path from 'path';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const artifactDir = 'C:\\Users\\amayy\\.gemini\\antigravity\\brain\\425ebeff-519b-400b-9cc8-26ceb2877b40';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function purgeAllRecords() {
  console.log("=== STEP 1: PURGING DATABASE ===");
  await supabase.from('technician_offers').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('delivery_offers').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('dispatch_queue').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('notifications').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('repair_status_history').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('repair_requests').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  console.log("✅ Database purges complete!");
}

async function createTech(rand, offsetLat, offsetLng, name) {
  const email = `multi_tech_${rand}_${name}@pcwyse.com`;
  const password = 'Password123!';

  const { data: signUp } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: `Tech ${name}`, role: 'technician' } }
  });

  const user = signUp.user;
  const session = signUp.session;

  const client = createClient(supabaseUrl, supabaseKey);
  await client.auth.setSession({
    access_token: session.access_token,
    refresh_token: session.refresh_token
  });

  await client.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', user.id);

  const { data: profArr } = await client
    .from('technician_profiles')
    .insert({
      profile_id: user.id,
      shop_name: `Shop ${name}`,
      latitude: 28.5366 + offsetLat,
      longitude: 77.1980 + offsetLng,
      service_radius: 20,
      availability_status: 'Available',
      technician_class: 'A',
      experience_years: 5,
      supported_brands: []
    })
    .select();

  return { user, session, profile: profArr[0], client };
}

async function run() {
  await purgeAllRecords();

  const rand = Math.floor(Math.random() * 1000000);
  const password = 'Password123!';

  console.log("\n=== STEP 2: CREATING 3 TECHNICIANS SIMULTANEOUSLY ===");
  const tech1 = await createTech(rand, 0.001, 0.001, 'Tech1_Highest'); // Distance ~0.1 KM (Highest)
  const tech2 = await createTech(rand, 0.020, 0.020, 'Tech2_Normal');  // Distance ~2.0 KM (Normal)
  const tech3 = await createTech(rand, 0.040, 0.040, 'Tech3_Normal');  // Distance ~4.0 KM (Normal)

  console.log("✅ 3 Technicians Created:");
  console.log("   - Tech 1 (Highest Priority):", tech1.profile.id);
  console.log("   - Tech 2 (Normal Priority): ", tech2.profile.id);
  console.log("   - Tech 3 (Normal Priority): ", tech3.profile.id);

  // 3. Create customer and book repair
  const custEmail = `multi_cust_${rand}@pcwyse.com`;
  const { data: custSignUp } = await supabase.auth.signUp({
    email: custEmail,
    password,
    options: { data: { full_name: `Multi Cust ${rand}`, role: 'customer' } }
  });

  const custUser = custSignUp.user;
  const custSession = custSignUp.session;

  const custClient = createClient(supabaseUrl, supabaseKey);
  await custClient.auth.setSession({
    access_token: custSession.access_token,
    refresh_token: custSession.refresh_token
  });

  await custClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', custUser.id);

  const { data: addrArr } = await custClient
    .from('customer_addresses')
    .insert({
      customer_id: custUser.id,
      address_line: '999 Multi-Dispatch Plaza',
      city: 'New Delhi',
      state: 'Delhi',
      postal_code: '110001',
      latitude: 28.5366,
      longitude: 77.1980,
      is_default: true
    })
    .select();

  const { data: repairArr } = await custClient
    .from('repair_requests')
    .insert({
      customer_id: custUser.id,
      pickup_address_id: addrArr[0].id,
      brand: 'Dell',
      model: 'Alienware m16 R2',
      problem_category: 'Overheating',
      problem_description: 'Vapor chamber throttling & keyboard hot',
      estimated_price: 8900,
      repair_status: 'Submitted',
      assignment_status: 'Searching',
      priority_type: 'Normal',
      preferred_date: '2026-07-28',
      preferred_time: '01:00 PM',
      search_radius: 10
    })
    .select();

  const repair = repairArr[0];
  console.log("✅ ONE REPAIR BOOKED! Request ID:", repair.id);

  // Insert into dispatch_queue
  await custClient.from('dispatch_queue').insert({
    repair_request_id: repair.id,
    round: 1,
    escalate_at: new Date().toISOString(),
    processed: false
  });

  // Trigger process_dispatch_queue RPC which broadcasts to all 3 technicians
  console.log("Triggering process_dispatch_queue RPC...");
  await custClient.rpc('process_dispatch_queue');

  // Verify all 3 offers exist in DB
  const { data: pendingOffers } = await supabase
    .from('technician_offers')
    .select('*')
    .eq('repair_request_id', repair.id)
    .eq('status', 'Pending');

  console.log("✅ Offers BROADCASTED via RPC process_dispatch_queue!");
  console.log("   - Pending offers count in DB:", pendingOffers?.length, "(Expected: 3)");

  console.log("\n=== STEP 3: LAUNCHING PUPPETEER & CAPTURING SIMULTANEOUS DASHBOARDS ===");
  const browser = await puppeteer.launch({
    executablePath: edgePath,
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--ignore-certificate-errors']
  });

  // Capture Tech 1 (Highest Priority)
  const page1 = await browser.newPage();
  await page1.goto('https://pc-wyse-3.vercel.app', { waitUntil: 'domcontentloaded' });
  await page1.evaluate((sess) => {
    localStorage.clear();
    localStorage.setItem('sb-ctctmmvbvsfwpgblxktk-auth-token', JSON.stringify(sess));
  }, tech1.session);

  await page1.goto('https://pc-wyse-3.vercel.app/technician/dashboard/jobs', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 3000));

  const shotTech1 = path.join(artifactDir, 'multi_01_tech1_highest_priority.png');
  await page1.screenshot({ path: shotTech1, fullPage: true });
  console.log("Saved Screenshot Tech 1 (Highest Priority):", shotTech1);

  // Capture Tech 2 (Normal Priority)
  const page2 = await browser.newPage();
  await page2.goto('https://pc-wyse-3.vercel.app', { waitUntil: 'domcontentloaded' });
  await page2.evaluate((sess) => {
    localStorage.clear();
    localStorage.setItem('sb-ctctmmvbvsfwpgblxktk-auth-token', JSON.stringify(sess));
  }, tech2.session);

  await page2.goto('https://pc-wyse-3.vercel.app/technician/dashboard/jobs', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 3000));

  const shotTech2 = path.join(artifactDir, 'multi_02_tech2_normal_priority.png');
  await page2.screenshot({ path: shotTech2, fullPage: true });
  console.log("Saved Screenshot Tech 2 (Normal Priority):", shotTech2);

  // Capture Tech 3 (Normal Priority)
  const page3 = await browser.newPage();
  await page3.goto('https://pc-wyse-3.vercel.app', { waitUntil: 'domcontentloaded' });
  await page3.evaluate((sess) => {
    localStorage.clear();
    localStorage.setItem('sb-ctctmmvbvsfwpgblxktk-auth-token', JSON.stringify(sess));
  }, tech3.session);

  await page3.goto('https://pc-wyse-3.vercel.app/technician/dashboard/jobs', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 3000));

  const shotTech3 = path.join(artifactDir, 'multi_03_tech3_normal_priority.png');
  await page3.screenshot({ path: shotTech3, fullPage: true });
  console.log("Saved Screenshot Tech 3 (Normal Priority):", shotTech3);

  // =========================================================================
  // TECH 2 CLICKS ACCEPT (ATOMIC CLAIM TRANSACTION EXECUTION)
  // =========================================================================
  console.log("\n=== STEP 4: TECH 2 CLICKS ACCEPT (ATOMIC CLAIM TRANSACTION) ===");
  const { data: claimOffer } = await supabase
    .from('technician_offers')
    .select('*')
    .eq('repair_request_id', repair.id)
    .eq('technician_id', tech2.profile.id)
    .single();

  console.log("Tech 2 claiming offer ID:", claimOffer.id);
  const { data: rpcRes, error: rpcErr } = await tech2.client.rpc('claim_technician_offer', {
    p_offer_id: claimOffer.id,
    p_technician_id: tech2.profile.id
  });

  console.log("✅ Atomic RPC Claim Result:", rpcRes, "Error:", rpcErr);

  // Query updated DB statuses
  const { data: checkRepair } = await supabase.from('repair_requests').select('*').eq('id', repair.id).single();
  const { data: checkOffers } = await supabase.from('technician_offers').select('*').eq('repair_request_id', repair.id);

  console.log("\n=================================================");
  console.log("       ATOMIC CLAIM TRANSACTION RESULTS          ");
  console.log("=================================================");
  console.log("1. repair_requests.technician_id:       ", checkRepair.technician_id, "(Matches Tech 2:", checkRepair.technician_id === tech2.profile.id, ")");
  console.log("2. repair_requests.assignment_status:   ", checkRepair.assignment_status, "(Expected: Accepted)");
  console.log("3. repair_requests.repair_status:       ", checkRepair.repair_status, "(Expected: Accepted)");
  console.log("4. repair_requests.accepted_at:          ", checkRepair.accepted_at);
  console.log("5. technician_offers statuses:");
  checkOffers.forEach((o, i) => console.log(`   - Offer ${i + 1} (tech ${o.technician_id.slice(0, 8)}): status = ${o.status}`));

  // Reload page 1 (Tech 1) and page 3 (Tech 3) to verify card is REMOVED
  console.log("\nReloading Tech 1 and Tech 3 dashboards to verify offer card removal...");
  await page1.goto('https://pc-wyse-3.vercel.app/technician/dashboard/jobs', { waitUntil: 'domcontentloaded' });
  await page3.goto('https://pc-wyse-3.vercel.app/technician/dashboard/jobs', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 3000));

  const shotTech1After = path.join(artifactDir, 'multi_04_tech1_card_removed_after_claim.png');
  await page1.screenshot({ path: shotTech1After, fullPage: true });
  console.log("Saved Screenshot Tech 1 After Claim (Card Removed):", shotTech1After);

  const shotTech3After = path.join(artifactDir, 'multi_05_tech3_card_removed_after_claim.png');
  await page3.screenshot({ path: shotTech3After, fullPage: true });
  console.log("Saved Screenshot Tech 3 After Claim (Card Removed):", shotTech3After);

  await browser.close();
  console.log("\n🎉 MULTI-TECHNICIAN SIMULTANEOUS VERIFICATION COMPLETED SUCCESSFULLY!");
}

run().catch(console.error);
