import pg from 'pg';
import fs from 'fs';
const { Client } = pg;

const password = 'COSMIC252520202';
const projectRef = 'ctctmmvbvsfwpgblxktk';

async function test(connStr) {
  console.log("Testing connectionString:", connStr.replace(password, '******'));
  const client = new Client({
    connectionString: connStr,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log("🎉 SUCCESS! CONNECTED TO SUPABASE POSTGRESQL!");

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
    console.error("❌ Failed:", err.message);
    await client.end().catch(() => {});
  }
}

async function run() {
  await test(`postgresql://postgres:${password}@aws-0-ap-northeast-2.pooler.supabase.com:5432/postgres?options=project%3D${projectRef}`);
  await test(`postgresql://postgres.${projectRef}:${password}@aws-0-ap-northeast-2.pooler.supabase.com:5432/postgres?options=project%3D${projectRef}`);
  await test(`postgresql://postgres:${password}@aws-0-ap-northeast-2.pooler.supabase.com:6543/postgres?options=project%3D${projectRef}`);
  await test(`postgresql://postgres.${projectRef}:${password}@aws-0-ap-northeast-2.pooler.supabase.com:6543/postgres?options=project%3D${projectRef}`);
}

run();
