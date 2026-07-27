delete process.env.HTTP_PROXY;
delete process.env.HTTPS_PROXY;
delete process.env.http_proxy;
delete process.env.https_proxy;

import pg from 'pg';
const { Client } = pg;

const connectionString = 'postgresql://postgres.ctctmmvbvsfwpgblxktk:COSMIC252520202@aws-0-ap-northeast-2.pooler.supabase.com:6543/postgres';

async function main() {
  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
  console.log('Connecting without HTTP_PROXY...');
  await client.connect();
  console.log('✅ DIRECT DATABASE CONNECTION SUCCEEDED!');
  const res = await client.query('SELECT current_user, current_database()');
  console.log('DB Res:', res.rows[0]);
  await client.end();
}

main().catch(console.error);
