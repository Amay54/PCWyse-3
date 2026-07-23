import dns from 'dns';
import pg from 'pg';
import fs from 'fs';

const { Client } = pg;
dns.setServers(['8.8.8.8', '1.1.1.1']);

const password = 'COSMIC252520202';
const projectRef = 'ctctmmvbvsfwpgblxktk';
const host = `db.${projectRef}.supabase.co`;

async function run() {
  console.log(`Resolving direct host ${host}...`);
  try {
    const addresses = await dns.promises.lookup(host);
    console.log(`Direct host resolved to IP:`, addresses.address);

    const client = new Client({
      host: addresses.address,
      port: 5432,
      user: 'postgres',
      password: password,
      database: 'postgres',
      ssl: { rejectUnauthorized: false, servername: host }
    });

    await client.connect();
    console.log("🎉 CONNECTED DIRECTLY TO SUPABASE POSTGRESQL!");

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
    console.error("Failed:", err);
  }
}

run();
