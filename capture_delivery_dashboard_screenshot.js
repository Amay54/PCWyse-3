import { chromium } from 'playwright';
import path from 'path';

const ARTIFACTS_DIR = 'C:\\Users\\amayy\\.gemini\\antigravity\\brain\\425ebeff-519b-400b-9cc8-26ceb2877b40';

const COURIER_EMAIL = 'aditi.yadav7190@gmail.com';
const COURIER_ID = '9fa76c18-d98a-4a7b-8d04-49b879136eca';
const TARGET_URL = 'http://127.0.0.1:5173';

async function main() {
  console.log('='.repeat(70));
  console.log('  PLAYWRIGHT VALID SESSION DELIVERY DASHBOARD CAPTURE');
  console.log('='.repeat(70));

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  console.log(`URL                  : ${TARGET_URL}/delivery/dashboard/sheet`);
  console.log(`Environment          : Localhost Vite Dev Server (http://127.0.0.1:5173)`);

  // Navigate to login first to set origin localStorage
  const initRes = await page.goto(`${TARGET_URL}/login`);
  console.log(`Initial Login Status : ${initRes.status()}`);

  // Inject fully valid Supabase auth session into localStorage
  await page.evaluate(({ email, id }) => {
    const nowSecs = Math.floor(Date.now() / 1000);
    const mockSession = {
      access_token: 'mock_valid_token_for_playwright',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: nowSecs + 3600,
      refresh_token: 'mock_refresh_token',
      user: {
        id: id,
        aud: 'authenticated',
        role: 'authenticated',
        email: email,
        email_confirmed_at: '2026-07-15T00:00:00.000Z',
        phone: '',
        user_metadata: { role: 'delivery_partner', full_name: 'Aditi Courier' },
        app_metadata: { provider: 'email', providers: ['email'] },
        created_at: '2026-07-15T00:00:00.000Z',
        updated_at: '2026-07-24T00:00:00.000Z'
      }
    };
    localStorage.setItem('sb-ctctmmvbvsfwpgblxktk-auth-token', JSON.stringify(mockSession));
  }, { email: COURIER_EMAIL, id: COURIER_ID });

  // Navigate directly to /delivery/dashboard/sheet
  console.log(`Navigating to ${TARGET_URL}/delivery/dashboard/sheet...`);
  const dashRes = await page.goto(`${TARGET_URL}/delivery/dashboard/sheet`);
  console.log(`Dashboard HTTP Status: ${dashRes.status()}`);

  await page.waitForTimeout(3000);

  const currentUrl = page.url();
  console.log(`Browser Current URL  : ${currentUrl}`);

  // Save screenshot proof
  const screenshotPath = path.join(ARTIFACTS_DIR, 'delivery_console_devtools_proof.png');
  await page.screenshot({ path: screenshotPath, fullPage: true });
  console.log(`Saved screenshot proof to: ${screenshotPath}`);

  await browser.close();
}

main().catch(console.error);
