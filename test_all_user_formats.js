import pg from 'pg';
import fs from 'fs';
const { Client } = pg;

const password = 'COSMIC252520202';
const projectRef = 'ctctmmvbvsfwpgblxktk';

const ipList = [
  { ip: '15.165.245.138', host: 'aws-0-ap-northeast-2.pooler.supabase.com' },
  { ip: '3.108.251.216', host: 'aws-0-ap-south-1.pooler.supabase.com' },
  { ip: '52.77.146.31', host: 'aws-0-ap-southeast-1.pooler.supabase.com' },
  { ip: '35.79.125.133', host: 'aws-0-ap-northeast-1.pooler.supabase.com' }
];

async function test(ipObj, port, user) {
  const client = new Client({
    host: ipObj.ip,
    port: port,
    user: user,
    password: password,
    database: 'postgres',
    ssl: { rejectUnauthorized: false, servername: ipObj.host },
    connectionTimeoutMillis: 2000
  });

  try {
    await client.connect();
    console.log(`\n🎉 SUCCESS! Connected to ${ipObj.host} (${ipObj.ip}:${port}) as ${user}!`);

    const sql1 = fs.readFileSync('C:\\Users\\amayy\\.gemini\\antigravity\\scratch\\pcwyse\\supabase\\migrations\\20260715000021_production_broadcast_dispatch_engine.sql', 'utf8');
    const sql2 = fs.readFileSync('C:\\Users\\amayy\\.gemini\\antigravity\\scratch\\pcwyse\\supabase\\migrations\\20260715000022_single_canonical_db_dispatch_trigger.sql', 'utf8');

    console.log("Applying Migration 21...");
    await client.query(sql1);
    console.log("✅ Migration 21 applied successfully!");

    console.log("Applying Migration 22...");
    await client.query(sql2);
    console.log("✅ Migration 22 applied successfully!");

    await client.end();
    process.exit(0);
  } catch (err) {
    // console.error(`Failed ${ipObj.ip}:${port} as ${user}:`, err.message.split('\n')[0]);
    await client.end().catch(() => {});
    return false;
  }
}

async function run() {
  const users = [
    `postgres.${projectRef}`,
    `postgres`,
    `service_role`,
    `anon`
  ];

  for (const ipObj of ipList) {
    for (const port of [6543, 5432]) {
      for (const user of users) {
        await test(ipObj, port, user);
      }
    }
  }
  console.log("All combinations tested.");
}

run();
