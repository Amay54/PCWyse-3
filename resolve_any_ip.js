import dns from 'dns';
import pg from 'pg';
const { Client } = pg;

const password = 'COSMIC252520202';
const projectRef = 'ctctmmvbvsfwpgblxktk';

async function test(ip, port, user, servername) {
  const client = new Client({
    host: ip,
    port: port,
    user: user,
    password: password,
    database: 'postgres',
    ssl: { rejectUnauthorized: false, servername: servername }
  });

  try {
    console.log(`Testing IP ${ip}:${port} as ${user} (servername: ${servername})...`);
    await client.connect();
    console.log(`🎉 SUCCESS! Connected to ${ip}:${port} as ${user}!`);

    const fs = await import('fs');
    const sql1 = fs.readFileSync('C:\\Users\\amayy\\.gemini\\antigravity\\scratch\\pcwyse\\supabase\\migrations\\20260715000021_production_broadcast_dispatch_engine.sql', 'utf8');
    const sql2 = fs.readFileSync('C:\\Users\\amayy\\.gemini\\antigravity\\scratch\\pcwyse\\supabase\\migrations\\20260715000022_single_canonical_db_dispatch_trigger.sql', 'utf8');

    console.log("Applying Migration 21...");
    await client.query(sql1);
    console.log("✅ Migration 21 applied successfully!");

    console.log("Applying Migration 22...");
    await client.query(sql2);
    console.log("✅ Migration 22 applied successfully!");

    await client.end();
    return true;
  } catch (err) {
    console.error(`❌ Failed: ${err.message}`);
    return false;
  }
}

async function run() {
  const ips = ['13.124.111.232', '15.164.120.176', '15.165.245.138'];
  const users = [`postgres.${projectRef}`, 'postgres'];
  const ports = [6543, 5432];
  const servernames = ['aws-0-ap-northeast-2.pooler.supabase.com', `db.${projectRef}.supabase.co`];

  for (const ip of ips) {
    for (const port of ports) {
      for (const user of users) {
        for (const sn of servernames) {
          const ok = await test(ip, port, user, sn);
          if (ok) return;
        }
      }
    }
  }
}

run();
