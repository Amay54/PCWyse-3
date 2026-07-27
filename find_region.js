import pg from 'pg';
const { Client } = pg;

const password = 'COSMIC252520202';
const projectRef = 'ctctmmvbvsfwpgblxktk';
const tenantHost = `db.${projectRef}.supabase.co`;

const regions = [
  'ap-south-1',
  'ap-northeast-1',
  'ap-northeast-2',
  'ap-southeast-1',
  'ap-southeast-2',
  'us-east-1',
  'us-east-2',
  'us-west-1',
  'us-west-2',
  'eu-west-1',
  'eu-west-2',
  'eu-central-1'
];

async function testRegion(region) {
  const host = `aws-0-${region}.pooler.supabase.com`;
  const client = new Client({
    host: host,
    port: 6543,
    user: `postgres.${projectRef}`,
    password: password,
    database: 'postgres',
    ssl: {
      rejectUnauthorized: false,
      servername: tenantHost
    },
    connectionTimeoutMillis: 5000
  });

  try {
    console.log(`Connecting to ${host}:6543...`);
    await client.connect();
    console.log(`✅ CONNECTED SUCCESSFULLY TO ${region}!`);
    await client.end();
    return true;
  } catch (err) {
    console.log(`❌ Region ${region} failed:`, err.message);
    return false;
  }
}

async function run() {
  console.log("Brute forcing all regions...");
  for (const region of regions) {
    const ok = await testRegion(region);
    if (ok) break;
  }
}

run();
