import pg from 'pg';
const { Client } = pg;

const password = 'COSMIC252520202';
const projectRef = 'ctctmmvbvsfwpgblxktk';

async function main() {
  const client = new Client({
    host: 'aws-0-ap-northeast-2.pooler.supabase.com',
    port: 6543,
    user: 'postgres',
    password: password,
    database: 'postgres',
    ssl: {
      rejectUnauthorized: false,
      servername: `db.${projectRef}.supabase.co`
    }
  });

  try {
    await client.connect();
    console.log("Connected successfully to PostgreSQL pooler!");

    const res = await client.query(`
      SELECT
        r.id,
        r.created_at,
        r.brand,
        r.model,
        r.repair_status,
        r.assignment_status,
        r.customer_id,
        r.technician_id,
        p.email AS customer_email,
        p.full_name AS customer_name
      FROM public.repair_requests r
      LEFT JOIN public.profiles p ON r.customer_id = p.id
      ORDER BY r.created_at DESC
      LIMIT 25;
    `);

    console.log(`\n======================================================================`);
    console.log(`  RECENT REPAIR REQUESTS IN PRODUCTION DB (COUNT: ${res.rows.length})`);
    console.log(`======================================================================`);

    res.rows.forEach((r, i) => {
      console.log(`\n[${i + 1}] Repair Request ID : ${r.id}`);
      console.log(`    Created At        : ${r.created_at}`);
      console.log(`    Brand / Model     : ${r.brand} ${r.model}`);
      console.log(`    Repair Status     : ${r.repair_status}`);
      console.log(`    Assignment Status : ${r.assignment_status}`);
      console.log(`    Customer          : ${r.customer_name} <${r.customer_email}> (${r.customer_id})`);
      console.log(`    Technician ID     : ${r.technician_id || 'NULL (Unassigned)'}`);
    });

  } catch (err) {
    console.error("Database query failed:", err);
  } finally {
    await client.end();
  }
}

main().catch(console.error);
