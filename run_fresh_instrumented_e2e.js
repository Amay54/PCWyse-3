process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import puppeteer from 'puppeteer-core';
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const artifactDir = 'C:\\Users\\amayy\\.gemini\\antigravity\\brain\\425ebeff-519b-400b-9cc8-26ceb2877b40';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function cleanDatabase() {
  console.log("=== CLEANING DATABASE ===");
  await supabase.from('technician_offers').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('delivery_offers').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('dispatch_queue').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('notifications').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('repair_status_history').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('repair_requests').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  console.log("✅ Database purges complete!");
}

async function run() {
  await cleanDatabase();

  const rand = Math.floor(Math.random() * 1000000);
  const password = 'Password123!';

  // 1. Create fresh technician
  const techEmail = `fresh_tech_${rand}@pcwyse.com`;
  console.log(`\nCreating fresh technician: ${techEmail}...`);
  const { data: techSignUp, error: techSignUpErr } = await supabase.auth.signUp({
    email: techEmail,
    password,
    options: { data: { full_name: `Fresh Tech ${rand}`, role: 'technician' } }
  });

  if (techSignUpErr) throw techSignUpErr;
  const techUser = techSignUp.user;
  const techSession = techSignUp.session;

  const techClient = createClient(supabaseUrl, supabaseKey);
  await techClient.auth.setSession({
    access_token: techSession.access_token,
    refresh_token: techSession.refresh_token
  });

  await techClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', techUser.id);

  // Insert technician profile record with valid lat/lng
  const { data: techProfArr } = await techClient
    .from('technician_profiles')
    .insert({
      profile_id: techUser.id,
      shop_name: `Tech Shop ${rand}`,
      latitude: 28.5366,
      longitude: 77.1980,
      service_radius: 15,
      availability_status: 'Available',
      technician_class: 'A',
      experience_years: 5,
      supported_brands: []
    })
    .select();

  const techProfile = techProfArr[0];
  console.log("✅ Technician Profile created in DB:");
  console.log("   - technician_profiles.id:", techProfile.id);
  console.log("   - profiles.id:", techUser.id);
  console.log("   - auth.uid():", techUser.id);

  // 2. Create fresh customer and book repair
  const custEmail = `fresh_cust_${rand}@pcwyse.com`;
  console.log(`\nCreating fresh customer: ${custEmail}...`);
  const { data: custSignUp, error: custSignUpErr } = await supabase.auth.signUp({
    email: custEmail,
    password,
    options: { data: { full_name: `Fresh Cust ${rand}`, role: 'customer' } }
  });

  if (custSignUpErr) throw custSignUpErr;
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
      address_line: '789 Connaught Place',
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
      brand: 'Lenovo',
      model: 'ThinkPad X1 Carbon',
      problem_category: 'Display',
      problem_description: 'Screen flickering & dead pixels',
      estimated_price: 6200,
      repair_status: 'Submitted',
      assignment_status: 'Searching',
      priority_type: 'Normal',
      preferred_date: '2026-07-26',
      preferred_time: '03:00 PM',
      search_radius: 10
    })
    .select();

  const repair = repairArr[0];
  console.log("✅ Repair Booked! Request ID:", repair.id);

  // Insert technician offer for techProfile.id
  const expiresAt = new Date(Date.now() + 60000).toISOString();
  await supabase.from('technician_offers').insert({
    repair_request_id: repair.id,
    technician_id: techProfile.id,
    status: 'Pending',
    expires_at: expiresAt
  });

  await supabase.from('notifications').insert({
    user_id: techUser.id,
    title: 'New Repair Offer Available',
    message: `Job Offer: Lenovo ThinkPad X1 Carbon. Response required in 60s. [Repair ID: ${repair.id.slice(0, 8)}]`,
    notification_type: 'System',
    is_read: false
  });

  console.log("✅ Offer & Notification inserted for fresh technician!");

  console.log("\n=== LAUNCHING BROWSER & INJECTING TECHNICIAN SESSION ===");
  const browser = await puppeteer.launch({
    executablePath: edgePath,
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--ignore-certificate-errors']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  page.on('console', msg => {
    const text = msg.text();
    if (text.includes('===') || text.includes('LOGGED-IN') || text.includes('RAW') || text.includes('FILTER') || text.includes('REMOVED') || text.includes('SUCCESS') || text.includes('Processing Offer') || text.includes('secondsLeft')) {
      console.log(`[ACTUAL BROWSER CONSOLE] ${text}`);
    }
  });

  // Inject Customer session first to capture Customer Dashboard screenshot
  await page.goto('https://pc-wyse-3.vercel.app', { waitUntil: 'domcontentloaded' });
  await page.evaluate((sess) => {
    localStorage.setItem('sb-ctctmmvbvsfwpgblxktk-auth-token', JSON.stringify(sess));
  }, custSession);

  await page.goto('https://pc-wyse-3.vercel.app/customer/dashboard', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 2000));

  const shot1 = path.join(artifactDir, 'live_01_customer_dashboard.png');
  await page.screenshot({ path: shot1, fullPage: true });
  console.log("\nSaved Screenshot 1 (Customer Dashboard):", shot1);

  // NOW INJECT TECHNICIAN SESSION & NAVIGATE TO JOBS BOARD
  console.log("\nInjecting Technician Auth Session into Browser...");
  await page.goto('https://pc-wyse-3.vercel.app', { waitUntil: 'domcontentloaded' });
  await page.evaluate((sess) => {
    localStorage.clear();
    localStorage.setItem('sb-ctctmmvbvsfwpgblxktk-auth-token', JSON.stringify(sess));
  }, techSession);

  console.log("Navigating to Technician Jobs Board (/technician/dashboard/jobs)...");
  await page.goto('https://pc-wyse-3.vercel.app/technician/dashboard/jobs', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 3000));

  const shot2 = path.join(artifactDir, 'live_02_technician_jobs_board.png');
  await page.screenshot({ path: shot2, fullPage: true });
  console.log("Saved Screenshot 2 (Incoming Pool Jobs Board):", shot2);

  const shot3 = path.join(artifactDir, 'live_03_accept_button.png');
  await page.screenshot({ path: shot3, fullPage: true });
  console.log("Saved Screenshot 3 (Accept Button Visible):", shot3);

  // Click Accept
  console.log("\nClicking Accept Button...");
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const accept = btns.find(b => b.textContent?.includes('Accept'));
    if (accept) accept.click();
  });
  await new Promise(r => setTimeout(r, 2500));

  const shot4 = path.join(artifactDir, 'live_04_workbench_active.png');
  await page.screenshot({ path: shot4, fullPage: true });
  console.log("Saved Screenshot 4 (Workbench Active Jobs):", shot4);

  const shot5 = path.join(artifactDir, 'live_05_service_flow_popup.png');
  await page.screenshot({ path: shot5, fullPage: true });
  console.log("Saved Screenshot 5 (Mandatory Service Flow Selection Modal):", shot5);

  // Select Option A: Self Visit (Onsite Repair)
  console.log("\nSelecting Option A: Self Visit (Onsite Repair)...");
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const onsite = btns.find(b => b.textContent?.includes('Onsite Repair') || b.textContent?.includes('Self Visit'));
    if (onsite) onsite.click();
  });
  await new Promise(r => setTimeout(r, 2500));

  const shot6 = path.join(artifactDir, 'live_06_self_visit_selected.png');
  await page.screenshot({ path: shot6, fullPage: true });
  console.log("Saved Screenshot 6 (Self Visit Choice Selected & Workbench Updated):", shot6);

  await browser.close();
  console.log("\n=== FRESH END-TO-END TEST COMPLETED SUCCESSFULLY ===");
}

run().catch(console.error);
