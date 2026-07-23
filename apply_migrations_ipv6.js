import pg from 'pg';
import fs from 'fs';
import dns from 'dns';

const { Client } = pg;
const password = 'COSMIC252520202';
const projectRef = 'ctctmmvbvsfwpgblxktk';
const host = `db.${projectRef}.supabase.co`;

async function run() {
  console.log(`Attempting IPv6 connection to ${host}:5432...`);
  try {
    const addresses = await dns.promises.resolve6(host);
    console.log(`IPv6 addresses for ${host}:`, addresses);

    const client = new Client({
      host: addresses[0],
      port: 5432,
      user: 'postgres',
      password: password,
      database: 'postgres',
      ssl: { rejectUnauthorized: false, servername: host }
    });

    await client.connect();
    console.log("🎉 CONNECTED TO SUPABASE POSTGRESQL VIA IPV6!");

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
    console.error("IPv6 connection failed:", err);
  }
}

run();
