process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function inspectConsultationTableColumns() {
  console.log("=== INSPECTING CONSULTATION_BOOKINGS TABLE COLUMNS ===\n");
  const { data: sampleRow, error } = await supabase.from('consultation_bookings').select('*').limit(1);
  console.log("Error:", error);
  console.log("Sample Row:", sampleRow);

  // Attempt insert without repair_request_id
  const testInsert = await supabase.from('consultation_bookings').insert({
    customer_id: '00000000-0000-0000-0000-000000000001',
    technician_id: '00000000-0000-0000-0000-000000000001',
    scheduled_date: '2026-07-30',
    scheduled_time: '10:00',
    duration: '30 Minutes',
    consultation_status: 'Booked'
  }).select();

  console.log("\nTest Insert Error:", testInsert.error);
  console.log("Test Insert Data:", testInsert.data);
}

inspectConsultationTableColumns().catch(console.error);
