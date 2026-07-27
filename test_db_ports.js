process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import pg from 'pg';
const { Client } = pg;

const password = 'COSMIC252520202';
const projectRef = 'ctctmmvbvsfwpgblxktk';

async function testConn(connStr) {
  console.log(`Connecting to: ${connStr.replace(password, '****')}...`);
  const client = new Client({
    connectionString: connStr,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 5000
  });

  try {
    await client.connect();
    console.log("✅ CONNECTED SUCCESSFULLY!");
    
    // Fetch repair request 67d934bb-3ef7-47b2-bdc4-ffb4c8d50697
    const repId = '67d934bb-3ef7-47b2-bdc4-ffb4c8d50697';
    console.log(`\n======================================================================`);
    console.log(`  TRACING REPAIR REQUEST: ${repId}`);
    console.log(`======================================================================`);

    const repRes = await client.query(`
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
      WHERE r.id = $1;
    `, [repId]);

    if (repRes.rows.length === 0) {
      console.log(`Repair ID ${repId} not found.`);
    } else {
      const r = repRes.rows[0];
      console.log(`\n1. REPAIR_REQUESTS ROW:`);
      console.log(`   ID                : ${r.id}`);
      console.log(`   Created At        : ${r.created_at}`);
      console.log(`   Brand / Model     : ${r.brand} ${r.model}`);
      console.log(`   Repair Status     : ${r.repair_status}`);
      console.log(`   Assignment Status : ${r.assignment_status}`);
      console.log(`   Search Radius     : ${r.search_radius} KM`);
      console.log(`   Customer          : ${r.customer_name} <${r.customer_email}> (${r.customer_id})`);
      console.log(`   Assigned Tech ID  : ${r.technician_id || 'NULL (Unassigned)'}`);
    }

    // 2. Check dispatch_queue
    const dqRes = await client.query(`
      SELECT * FROM public.dispatch_queue WHERE repair_request_id = $1;
    `, [repId]);

    console.log(`\n2. DISPATCH_QUEUE EXECUTION:`);
    console.log(`   Row count : ${dqRes.rows.length}`);
    if (dqRes.rows.length > 0) {
      console.log(`   Processed : ${dqRes.rows[0].processed}`);
      console.log(`   EscalateAt: ${dqRes.rows[0].escalate_at}`);
    }

    // 3. Check technician_offers created for this repair
    const offRes = await client.query(`
      SELECT 
        o.id AS offer_id,
        o.technician_id,
        o.status,
        o.expires_at,
        o.created_at,
        tp.profile_id,
        tp.shop_name,
        tp.availability_status,
        tp.service_radius,
        tp.latitude,
        tp.longitude,
        p.email AS tech_email,
        p.full_name AS tech_name
      FROM public.technician_offers o
      LEFT JOIN public.technician_profiles tp ON o.technician_id = tp.id
      LEFT JOIN public.profiles p ON tp.profile_id = p.id
      WHERE o.repair_request_id = $1
      ORDER BY o.created_at ASC;
    `, [repId]);

    console.log(`\n3 & 4. TECHNICIAN_OFFERS CREATED & CANDIDATE TECHNICIANS (${offRes.rows.length} OFFERS):`);
    offRes.rows.forEach((o, i) => {
      console.log(`   [${i + 1}] Offer ID: ${o.offer_id} | tech_id=${o.technician_id} | name=${o.tech_name} <${o.tech_email}> | status=${o.status} | expires_at=${o.expires_at}`);
    });

    await client.end();
    return true;
  } catch (err) {
    console.error("❌ Connection failed:", err.message);
    return false;
  }
}

async function run() {
  const connectionStrings = [
    `postgresql://postgres.ctctmmvbvsfwpgblxktk:${password}@aws-0-ap-northeast-2.pooler.supabase.com:5432/postgres`,
    `postgresql://postgres.ctctmmvbvsfwpgblxktk:${password}@aws-0-ap-northeast-2.pooler.supabase.com:6543/postgres`,
    `postgresql://postgres.ctctmmvbvsfwpgblxktk:${password}@aws-0-ap-south-1.pooler.supabase.com:5432/postgres`,
    `postgresql://postgres.ctctmmvbvsfwpgblxktk:${password}@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`,
    `postgresql://postgres:${password}@db.ctctmmvbvsfwpgblxktk.supabase.co:5432/postgres`
  ];

  for (const connStr of connectionStrings) {
    const ok = await testConn(connStr);
    if (ok) break;
  }
}

run().catch(console.error);
