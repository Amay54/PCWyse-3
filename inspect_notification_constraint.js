process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function inspectNotificationConstraint() {
  console.log("=== INSPECTING NOTIFICATION TYPE CONSTRAINT ===\n");
  const typesToTest = ['System', 'Offer', 'Job', 'Repair', 'General', 'Info', 'Warning', 'Urgent', 'Consultation', 'video_consultation', 'Video Consultation', 'consultation'];

  for (const t of typesToTest) {
    const res = await supabase.from('notifications').insert({
      user_id: '00000000-0000-0000-0000-000000000001',
      title: 'Test',
      message: 'Test',
      notification_type: t,
      priority: 'Medium',
      is_read: false
    }).select();

    if (res.error?.code === '23514') {
      console.log(`Type '${t}': INVALID ❌ (${res.error.message})`);
    } else {
      console.log(`Type '${t}': VALID ✅`);
      // Clean up if inserted
      if (res.data) {
        await supabase.from('notifications').delete().eq('id', res.data[0].id);
      }
    }
  }
}

inspectNotificationConstraint().catch(console.error);
