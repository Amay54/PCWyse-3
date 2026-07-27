import pg from 'pg';
const { Client } = pg;

const password = 'COSMIC252520202';
const projectRef = 'ctctmmvbvsfwpgblxktk';
const poolerHost = 'aws-0-ap-northeast-2.pooler.supabase.com';

async function main() {
  const client = new Client({
    host: poolerHost,
    port: 6543,
    user: `postgres.${projectRef}`,
    password: password,
    database: 'postgres',
    ssl: { rejectUnauthorized: false }
  });

  console.log(`Connecting to ${poolerHost}:6543 as postgres.${projectRef}...`);
  await client.connect();
  console.log("✅ CONNECTED SUCCESSFULLY!");
  
  const res = await client.query('SELECT current_database(), current_user');
  console.log('Query result:', res.rows[0]);
  await client.end();
}

main().catch(console.error);
