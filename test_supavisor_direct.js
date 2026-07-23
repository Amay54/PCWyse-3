import pg from 'pg';
import fs from 'fs';
const { Client } = pg;

const password = 'COSMIC252520202';
const projectRef = 'ctctmmvbvsfwpgblxktk';
const poolerHost = 'aws-0-ap-northeast-2.pooler.supabase.com';

async function test(port, user, db) {
  const client = new Client({
    host: '15.165.245.138',
    port: port,
    user: user,
    password: password,
    database: db,
    ssl: {
      rejectUnauthorized: false,
      servername: poolerHost
    }
  });

  try {
    console.log(`Connecting to ${poolerHost} (${port}) as ${user} db=${db}...`);
    await client.connect();
    console.log(`\n🎉 SUCCESS! CONNECTED TO SUPABASE POSTGRESQL!`);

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
    console.error(`❌ Failed:`, err.message);
    await client.end().catch(() => {});
  }
}

async function run() {
  await test(5432, `postgres.${projectRef}`, 'postgres');
  await test(6543, `postgres.${projectRef}`, 'postgres');
  await test(5432, `postgres`, 'postgres');
  await test(6543, `postgres`, 'postgres');
}

run();
