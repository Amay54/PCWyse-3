import pg from 'pg';
const { Client } = pg;

const connectionString = 'postgresql://postgres.ctctmmvbvsfwpgblxktk:COSMIC252520202@aws-0-ap-northeast-2.pooler.supabase.com:6543/postgres';

async function main() {
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log("Connected to PostgreSQL database...");

    // Query recent repair requests with customer profile information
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
        p.email AS customer_email,
        p.full_name AS customer_name
      FROM public.repair_requests r
      LEFT JOIN public.profiles p ON r.customer_id = p.id
      WHERE p.email NOT LIKE '%test%'
        AND p.email NOT LIKE '%live%'
        AND p.email NOT LIKE '%matched%'
        AND p.email NOT LIKE '%solo%'
        AND p.email NOT LIKE '%diag%'
        AND p.email NOT LIKE '%e2e%'
        AND p.email NOT LIKE '%verify%'
      ORDER BY r.created_at DESC
      LIMIT 10;
    `);

    console.log(`\n======================================================================`);
    console.log(`  REAL CUSTOMER REPAIR REQUESTS IN DATABASE (COUNT: ${res.rows.length})`);
    console.log(`======================================================================`);

    if (res.rows.length === 0) {
      console.log("No non-synthetic customer repair requests found in WHERE filter. Fetching all recent repair requests...");
      const allRes = await client.query(`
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
          p.email AS customer_email,
          p.full_name AS customer_name
        FROM public.repair_requests r
        LEFT JOIN public.profiles p ON r.customer_id = p.id
        ORDER BY r.created_at DESC
        LIMIT 10;
      `);
      allRes.rows.forEach((r, i) => {
        console.log(`\n[${i + 1}] Repair ID        : ${r.id}`);
        console.log(`    Created At       : ${r.created_at}`);
        console.log(`    Brand / Model    : ${r.brand} ${r.model}`);
        console.log(`    Repair Status    : ${r.repair_status}`);
        console.log(`    Assignment Status: ${r.assignment_status}`);
        console.log(`    Customer         : ${r.customer_name} <${r.customer_email}> (${r.customer_id})`);
        console.log(`    Technician ID    : ${r.technician_id || 'NULL (Unassigned)'}`);
      });
      return;
    }

    for (let i = 0; i < res.rows.length; i++) {
      const r = res.rows[i];
      console.log(`\n[${i + 1}] Repair ID        : ${r.id}`);
      console.log(`    Created At       : ${r.created_at}`);
      console.log(`    Brand / Model    : ${r.brand} ${r.model}`);
      console.log(`    Repair Status    : ${r.repair_status}`);
      console.log(`    Assignment Status: ${r.assignment_status}`);
      console.log(`    Customer         : ${r.customer_name} <${r.customer_email}> (${r.customer_id})`);

      // Check dispatch_queue
      const dq = await client.query(`SELECT * FROM public.dispatch_queue WHERE repair_request_id = $1`, [r.id]);
      console.log(`    dispatch_queue   : ${dq.rows.length} row(s) | processed=${dq.rows[0]?.processed ?? 'N/A'}`);

      // Check technician_offers
      const offers = await client.query(`
        SELECT o.id, o.technician_id, o.status, o.expires_at, tp.shop_name, p.email AS tech_email
        FROM public.technician_offers o
        LEFT JOIN public.technician_profiles tp ON o.technician_id = tp.id
        LEFT JOIN public.profiles p ON tp.profile_id = p.id
        WHERE o.repair_request_id = $1
        ORDER BY o.created_at DESC;
      `, [r.id]);

      console.log(`    technician_offers: ${offers.rows.length} offer(s) created`);
      if (offers.rows.length > 0) {
        console.log(`    Sample Offers (top 3):`);
        offers.rows.slice(0, 3).forEach(off => {
          console.log(`      - offer_id=${off.id} | tech_id=${off.technician_id} | tech_email=${off.tech_email} | status=${off.status}`);
        });
      }
    }

  } catch (err) {
    console.error("DB query error:", err);
  } finally {
    await client.end();
  }
}

main().catch(console.error);
