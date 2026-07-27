process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

const ARTIFACT_DIR = 'C:\\Users\\amayy\\.gemini\\antigravity\\brain\\f9996f02-d19b-4f4a-996e-98f2573174d4';
const SCREENSHOT_PATH = path.join(ARTIFACT_DIR, 'delivery_dashboard_evidence.png');

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const COURIER_ID = '9fa76c18-d984-40d7-8d04-49b879136eca';
const COURIER_EMAIL = 'aditi.yadav7190@gmail.com';
const PW = 'Password123!';

async function run() {
  console.log('--- STARTING PLAYWRIGHT BROWSER EVIDENCE SCREENSHOT ---');
  
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const page = await context.newPage();

  const consoleLogs = [];
  const networkRequests = [];

  page.on('console', msg => {
    const text = msg.text();
    consoleLogs.push(text);
  });

  page.on('response', async response => {
    const url = response.url();
    if (url.includes('delivery_offers')) {
      let body = '';
      try { body = await response.text(); } catch (e) {}
      networkRequests.push({
        url: url,
        status: response.status(),
        body: body
      });
    }
  });

  console.log('Navigating to http://localhost:5173/delivery/dashboard/sheet...');
  await page.goto('http://localhost:5173/delivery/dashboard/sheet', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  // Take screenshot artifact
  if (!fs.existsSync(ARTIFACT_DIR)) {
    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  }

  await page.screenshot({ path: SCREENSHOT_PATH, fullPage: true });
  console.log(`Screenshot successfully created at: ${SCREENSHOT_PATH}`);

  await browser.close();
}

run().catch(console.error);
