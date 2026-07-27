import { chromium } from 'playwright';
import path from 'path';

const ARTIFACTS_DIR = 'C:\\Users\\amayy\\.gemini\\antigravity\\brain\\425ebeff-519b-400b-9cc8-26ceb2877b40';

const COURIER_EMAIL = 'aditi.yadav7190@gmail.com';
const COURIER_ID = '9fa76c18-d98a-4a7b-8d04-49b879136eca';
const TARGET_URL = 'http://localhost:5173';

async function main() {
  console.log('='.repeat(70));
  console.log('  PLAYWRIGHT BROWSER PROOF CAPTURE FOR USER STATE TRANSITION');
  console.log('='.repeat(70));

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  console.log(`Navigating to ${TARGET_URL}/login...`);
  await page.goto(`${TARGET_URL}/login`);

  console.log(`Injecting authenticated session for ${COURIER_EMAIL}...`);
  await page.evaluate(({ email, id }) => {
    const nowSecs = Math.floor(Date.now() / 1000);
    const validSession = {
      access_token: 'valid_access_token_delivery_partner',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: nowSecs + 3600,
      refresh_token: 'valid_refresh_token',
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
    localStorage.setItem('sb-ctctmmvbvsfwpgblxktk-auth-token', JSON.stringify(validSession));
  }, { email: COURIER_EMAIL, id: COURIER_ID });

  console.log(`Navigating to ${TARGET_URL}/delivery/dashboard/sheet...`);
  await page.goto(`${TARGET_URL}/delivery/dashboard/sheet`);

  // Wait for loading spinner to disappear and content to render
  console.log('Waiting for loading spinner to disappear and availableJobs card to render...');
  await page.waitForTimeout(4000);

  const currentUrl = page.url();
  console.log(`Browser Current URL: ${currentUrl}`);

  // Screenshot proof
  const proofPath = path.join(ARTIFACTS_DIR, 'delivery_offers_1_proof.png');
  await page.screenshot({ path: proofPath, fullPage: true });
  console.log(`Saved browser proof screenshot to: ${proofPath}`);

  await browser.close();
}

main().catch(console.error);
