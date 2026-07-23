import dns from 'dns';
import pg from 'pg';
import fs from 'fs';
const { Client } = pg;

dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);

const password = 'COSMIC252520202';
const projectRef = 'ctctmmvbvsfwpgblxktk';

const regions = [
  'ap-northeast-2', 'ap-south-1', 'ap-southeast-1', 'ap-northeast-1',
  'us-east-1', 'us-east-2', 'us-west-1', 'us-west-2',
  'eu-central-1', 'eu-west-1', 'eu-west-2', 'sa-east-1'
];

async function run() {
  console.log("Resolving pooler regions via native Google DNS...");
  for (const region of regions) {
    const host = `aws-0-${region}.pooler.supabase.com`;
    try {
      const addresses = await dns.promises.resolve4(host);
      console.log(`Region [${region}] resolved to IPs:`, addresses);

      for (const ip of addresses) {
        for (const port of [6543, 5432]) {
          const client = new Client({
            host: ip,
            port: port,
            user: `postgres.${projectRef}`,
            password: password,
            database: 'postgres',
            ssl: { rejectUnauthorized: false, servername: host },
            connectionTimeoutMillis: 3000
          });

          try {
            console.log(`Connecting to ${ip}:${port} as postgres.${projectRef}...`);
            await client.connect();
            console.log(`\n🎉 SUCCESS! Connected to region [${region}] on port [${port}]!`);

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
            console.log(`❌ Failed ${ip}:${port}: ${err.message.split('\n')[0]}`);
          }
        }
      }
    } catch (err) {
      console.log(`DNS resolve failed for ${host}:`, err.message);
    }
  }
}

run();
