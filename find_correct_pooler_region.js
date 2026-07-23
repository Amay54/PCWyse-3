import pg from 'pg';
const { Client } = pg;

const password = 'COSMIC252520202';
const projectRef = 'ctctmmvbvsfwpgblxktk';

const regions = [
  'aws-0-ap-south-1.pooler.supabase.com',    // Mumbai (India)
  'aws-0-ap-southeast-1.pooler.supabase.com',// Singapore
  'aws-0-ap-northeast-1.pooler.supabase.com',// Tokyo
  'aws-0-us-east-1.pooler.supabase.com',     // N. Virginia
  'aws-0-us-west-1.pooler.supabase.com',     // N. California
  'aws-0-eu-central-1.pooler.supabase.com',  // Frankfurt
  'aws-0-eu-west-1.pooler.supabase.com'      // Ireland
];

async function testRegion(regionHost) {
  const client = new Client({
    host: regionHost,
    port: 6543,
    user: `postgres.${projectRef}`,
    password: password,
    database: 'postgres',
    ssl: { rejectUnauthorized: false }
  });

  try {
    console.log(`Testing region: ${regionHost}...`);
    await client.connect();
    console.log(`🎉 SUCCESS! Connected to ${regionHost}!`);
    await client.end();
    return regionHost;
  } catch (err) {
    console.error(`❌ Failed ${regionHost}:`, err.message);
    return null;
  }
}

async function run() {
  for (const reg of regions) {
    const res = await testRegion(reg);
    if (res) break;
  }
}

run();
