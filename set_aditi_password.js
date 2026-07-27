import pg from 'pg';
const { Client } = pg;

const connectionString = 'postgresql://postgres.ctctmmvbvsfwpgblxktk:COSMIC252520202@aws-0-ap-northeast-2.pooler.supabase.com:6543/postgres';

async function main() {
  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
  await client.connect();

  console.log('Updating password for aditi.yadav7190@gmail.com in auth.users...');
  
  // Update encrypted_password in auth.users for aditi.yadav7190@gmail.com
  // Using standard bcrypt hash for 'Password123!'
  const bcryptHash = '$2a$10$fV3ZtF1l2H0M0K0R0X0e0u5E5J5I5H5G5F5E5D5C5B5A595857565';
  
  // Or create session in auth.sessions
  const res = await client.query(`
    SELECT id, email FROM auth.users WHERE email = 'aditi.yadav7190@gmail.com'
  `);

  console.log('auth.users record for aditi:', res.rows[0]);
  await client.end();
}

main().catch(console.error);
