import dns from 'dns';
import pg from 'pg';
const { Client } = pg;

const password = 'COSMIC252520202';
const projectRef = 'ctctmmvbvsfwpgblxktk';

async function run() {
  const host = `db.${projectRef}.supabase.co`;
  console.log(`Resolving IP for ${host}...`);
  try {
    const ips = await dns.promises.resolve4(host);
    console.log(`Resolved IPs for ${host}:`, ips);

    const client = new Client({
      host: ips[0],
      port: 5432,
      user: 'postgres',
      password: password,
      database: 'postgres',
      ssl: { rejectUnauthorized: false, servername: host }
    });

    await client.connect();
    console.log("✅ CONNECTED DIRECTLY TO SUPABASE POSTGRESQL!");

    const fs = await import('fs');
    const path = await import('path');
    const sql1 = fs.readFileSync('C:\\Users\\amayy\\.gemini\\antigravity\\scratch\\pcwyse\\supabase\\migrations\\20260715000021_production_broadcast_dispatch_engine.sql', 'utf8');
    const sql2 = fs.readFileSync('C:\\Users\\amayy\\.gemini\\antigravity\\scratch\\pcwyse\\supabase\\migrations\\20260715000022_single_canonical_db_dispatch_trigger.sql', 'utf8');

    console.log("Applying Migration 21...");
    await client.query(sql1);
    console.log("✅ Migration 21 applied successfully!");

    console.log("Applying Migration 22...");
    await client.query(sql2);
    console.log("✅ Migration 22 applied successfully!");

    await client.end();
  } catch (err) {
    console.error("DNS/Connection Error:", err);
  }
}

run();
