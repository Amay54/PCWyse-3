import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function inspectAndClean() {
  console.log("=== SUPABASE DATABASE CLEANUP INSPECTION ===");

  const transactionalTables = [
    'repair_status_history',
    'delivery_tracking',
    'delivery_offers',
    'technician_offers',
    'dispatch_queue',
    'delivery_assignments',
    'payment_transactions',
    'payments',
    'video_consultations',
    'consultation_bookings',
    'customer_complaints',
    'support_tickets',
    'invoices',
    'ratings',
    'technician_reviews',
    'delivery_partner_reviews',
    'repair_requests'
  ];

  const masterTables = [
    'profiles',
    'customer_addresses',
    'technician_profiles',
    'technician_documents',
    'delivery_partner_profiles',
    'delivery_documents',
    'logistics_providers',
    'system_settings',
    'priority_services',
    'device_types',
    'device_brands',
    'device_models',
    'service_categories',
    'repair_issue_types',
    'vehicle_types',
    'technician_skills',
    'feature_flags'
  ];

  console.log("\n--- Transactional Tables Record Counts (Before Cleanup) ---");
  const beforeCounts = {};
  for (const table of transactionalTables) {
    const { count, error } = await supabase.from(table).select('*', { count: 'exact', head: true });
    if (error) {
      console.log(`${table}: Table query info (${error.message})`);
      beforeCounts[table] = 0;
    } else {
      console.log(`${table}: ${count} records`);
      beforeCounts[table] = count;
    }
  }

  console.log("\n--- Master Data Tables Record Counts (Preserved) ---");
  const masterCounts = {};
  for (const table of masterTables) {
    const { count, error } = await supabase.from(table).select('*', { count: 'exact', head: true });
    if (error) {
      console.log(`${table}: Table query info (${error.message})`);
      masterCounts[table] = 0;
    } else {
      console.log(`${table}: ${count} records`);
      masterCounts[table] = count;
    }
  }

  console.log("\n--- Storage Bucket File Cleanup ---");
  const buckets = ['repair-images', 'repair-videos'];
  let filesRemovedTotal = 0;
  for (const bucket of buckets) {
    try {
      const { data: files, error } = await supabase.storage.from(bucket).list();
      if (error) {
        console.log(`Bucket '${bucket}': ${error.message}`);
      } else if (files && files.length > 0) {
        console.log(`Bucket '${bucket}': Found ${files.length} test files. Deleting...`);
        const fileNames = files.map(f => f.name);
        const { data: removed, error: removeErr } = await supabase.storage.from(bucket).remove(fileNames);
        if (removeErr) {
          console.error(`Error deleting files in '${bucket}':`, removeErr.message);
        } else {
          const removedCount = removed?.length || files.length;
          filesRemovedTotal += removedCount;
          console.log(`Successfully removed ${removedCount} files from '${bucket}'.`);
        }
      } else {
        console.log(`Bucket '${bucket}': 0 files.`);
      }
    } catch (e) {
      console.log(`Bucket '${bucket}': ${e.message}`);
    }
  }

  console.log("\n--- Performing Data Deletion on Transactional Tables ---");
  for (const table of transactionalTables) {
    const { error } = await supabase.from(table).delete().neq('id', '00000000-0000-0000-0000-000000000000');
    if (error) {
      console.log(`Delete from ${table}: ${error.message}`);
    } else {
      console.log(`Cleared table ${table}.`);
    }
  }

  console.log("\n--- Post-Cleanup Verification ---");
  let totalRemaining = 0;
  for (const table of transactionalTables) {
    const { count, error } = await supabase.from(table).select('*', { count: 'exact', head: true });
    const rem = count ?? 0;
    totalRemaining += rem;
    console.log(`${table}: ${rem} records remaining`);
  }

  console.log("\n=== SUMMARY REPORT DATA ===");
  console.log("Before Counts:", JSON.stringify(beforeCounts));
  console.log("Master Counts:", JSON.stringify(masterCounts));
  console.log("Files Removed Total:", filesRemovedTotal);
  console.log("Transactional Status:", totalRemaining === 0 ? "WIPED (0 records)" : `WARNING: ${totalRemaining} records remain`);
}

inspectAndClean().catch(console.error);
