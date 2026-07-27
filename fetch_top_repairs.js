process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import pg from 'pg';
const { Client } = pg;

const connectionString = 'postgresql://postgres.ctctmmvbvsfwpgblxktk:COSMIC252520202@aws-0-ap-northeast-2.pooler.supabase.com:6543/postgres';

async function main() {
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000
  });

  try {
    console.log("Connecting to Supabase PostgreSQL pooler...");
    await client.connect();
    console.log("✅ Connected successfully to PostgreSQL database!\n");

    // Fetch top 30 most recent repair requests
    const res = await client.query(`
      SELECT 
        r.id,
        r.created_at,
        r.brand,
        r.model,
        r.repair_status,
        r.assignment_status,
        r.search_radius,
        r.customer_id,
        r.technician_id,
        r.pickup_address_id,
        p.email AS customer_email,
        p.full_name AS customer_name
      FROM public.repair_requests r
      LEFT JOIN public.profiles p ON r.customer_id = p.id
      ORDER BY r.created_at DESC
      LIMIT 30;
    `);

    console.log("======================================================================");
    console.log(`  TOP RECENT REPAIR REQUESTS IN PRODUCTION DB (TOTAL: ${res.rows.length})`);
    console.log("======================================================================");

    res.rows.forEach((r, i) => {
      const isSynthetic = (r.customer_email || '').includes('test') || 
                          (r.customer_email || '').includes('live') || 
                          (r.customer_email || '').includes('matched') || 
                          (r.customer_email || '').includes('solo') || 
                          (r.customer_email || '').includes('diag') || 
                          (r.customer_email || '').includes('e2e') || 
                          (r.customer_email || '').includes('verify') ||
                          (r.customer_name || '').includes('Live Cust') ||
                          (r.customer_name || '').includes('Matched Customer') ||
                          (r.customer_name || '').includes('Cust Tester');

      console.log(`\n[${i + 1}] Repair ID        : ${r.id} ${isSynthetic ? '[SYNTHETIC TEST RECORD]' : '★ [REAL USER RECORD]'}`);
      console.log(`    Created At       : ${r.created_at}`);
      console.log(`    Customer         : ${r.customer_name || 'N/A'} <${r.customer_email || 'N/A'}> (ID: ${r.customer_id})`);
      console.log(`    Device           : ${r.brand} ${r.model}`);
      console.log(`    Repair Status    : ${r.repair_status}`);
      console.log(`    Assignment Status: ${r.assignment_status}`);
      console.log(`    Search Radius    : ${r.search_radius} KM`);
      console.log(`    Assigned Tech ID : ${r.technician_id || 'NULL (Unassigned)'}`);
    });

  } catch (err) {
    console.error("❌ Database query error:", err);
  } finally {
    await client.end();
  }
}

main().catch(console.error);
