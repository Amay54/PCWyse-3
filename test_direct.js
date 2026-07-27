import pg from 'pg';
const { Client } = pg;

async function main() {
  const client = new Client({
    host: 'aws-0-ap-northeast-2.pooler.supabase.com',
    port: 5432,
    user: 'postgres.ctctmmvbvsfwpgblxktk',
    password: 'COSMIC252520202',
    database: 'postgres',
    ssl: { rejectUnauthorized: false }
  });

  console.log('Connecting to aws-0-ap-northeast-2.pooler.supabase.com:5432...');
  await client.connect();
  console.log('✅ DIRECT CONNECTION SUCCEEDED!');
  const res = await client.query('SELECT current_user, current_database()');
  console.log('Result:', res.rows[0]);
  await client.end();
}

main().catch(console.error);
