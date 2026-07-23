process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function debugGeoPartners() {
  const { data: rawPartners, error: rawErr } = await supabase
    .from('delivery_partner_profiles')
    .select(`
      *,
      profile:id(full_name, account_status, is_verified)
    `)
    .eq('availability', 'Online')
    .eq('current_status', 'Available');

  console.log("rawPartners data:", JSON.stringify(rawPartners, null, 2));
  console.log("rawPartners error:", rawErr);
}

debugGeoPartners().catch(console.error);
