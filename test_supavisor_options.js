import pg from 'pg';
const { Client } = pg;

const password = 'COSMIC252520202';
const projectRef = 'ctctmmvbvsfwpgblxktk';
const poolerHost = 'aws-0-ap-northeast-2.pooler.supabase.com';

async function testOptions(user, options) {
  const client = new Client({
    host: poolerHost,
    port: 6543,
    user: user,
    password: password,
    database: 'postgres',
    options: options,
    ssl: { rejectUnauthorized: false }
  });

  try {
    console.log(`Testing pooler options user=${user}, options=${options}...`);
    await client.connect();
    console.log("✅ CONNECTED SUCCESSFULLY!");
    await client.end();
    return true;
  } catch (err) {
    console.error("❌ Failed:", err.message);
    return false;
  }
}

async function run() {
  await testOptions(`postgres.${projectRef}`, `project=${projectRef}`);
  await testOptions(`postgres`, `project=${projectRef}`);
  await testOptions(`postgres.${projectRef}`, `-c search_path=public`);
  await testOptions(`postgres`, `-c search_path=public`);
}

run();
