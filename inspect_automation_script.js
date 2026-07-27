import { chromium } from 'playwright';
import http from 'http';
import path from 'path';

const ARTIFACTS_DIR = 'C:\\Users\\amayy\\.gemini\\antigravity\\brain\\425ebeff-519b-400b-9cc8-26ceb2877b40';
const TARGET_URL = 'http://localhost:5173/delivery/dashboard/sheet';

// Helper to check if Vite dev server is accepting HTTP connections
function checkDevServer(urlStr) {
  return new Promise((resolve) => {
    const req = http.get(urlStr, (res) => {
      resolve({ online: true, statusCode: res.statusCode });
    });
    req.on('error', (err) => {
      resolve({ online: false, error: err.message });
    });
  });
}

async function main() {
  console.log('='.repeat(70));
  console.log('  AUTOMATION SCRIPT & ENVIRONMENT INSPECTION');
  console.log('='.repeat(70));

  // 1. Exact URL
  console.log(`1. Exact Target URL                   : ${TARGET_URL}`);

  // 2. Is hardcoded?
  console.log(`2. Is URL Hardcoded?                  : YES (TARGET_URL = '${TARGET_URL}')`);

  // 3. Health check for Vite dev server before opening browser
  console.log(`3. Waiting for Vite dev server...`);
  let serverCheck = await checkDevServer('http://localhost:5173/');
  let attempts = 0;
  while (!serverCheck.online && attempts < 10) {
    attempts++;
    console.log(`   Attempt ${attempts}: Server not ready yet (${serverCheck.error}). Waiting 1s...`);
    await new Promise((r) => setTimeout(r, 1000));
    serverCheck = await checkDevServer('http://localhost:5173/');
  }
  console.log(`   Vite Dev Server Status             : ${serverCheck.online ? `ONLINE (HTTP ${serverCheck.statusCode})` : 'OFFLINE'}`);

  // Launch Playwright Browser
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // Execute page.goto() immediately to capture response & URL
  console.log(`Executing page.goto('${TARGET_URL}')...`);
  const response = await page.goto(TARGET_URL);

  // 4. Browser current URL after page.goto()
  const currentUrl = page.url();
  console.log(`4. Browser Current URL after goto()   : ${currentUrl}`);

  // 5. page.url()
  console.log(`5. page.url()                         : ${page.url()}`);

  // 6. HTTP response status
  const httpStatus = response ? response.status() : 'NO_RESPONSE';
  console.log(`6. HTTP Response Status               : ${httpStatus}`);

  // 7. Screenshot immediately after page.goto()
  const immediateScreenshotPath = path.join(ARTIFACTS_DIR, 'immediate_goto_screenshot.png');
  await page.screenshot({ path: immediateScreenshotPath, fullPage: true });
  console.log(`7. Immediate Screenshot Saved To     : ${immediateScreenshotPath}`);

  await browser.close();
}

main().catch(console.error);
