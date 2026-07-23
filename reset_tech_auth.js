process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
  // Sign up or sign in technician amay86167@gmail.com
  const email = 'amay86167@gmail.com';
  const password = 'Password123!';

  console.log(`Attempting sign in for ${email}...`);
  const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({ email, password });

  if (signInErr) {
    console.log("Sign in failed:", signInErr.message, "Attempting signUp...");
    const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: 'PCWyse User', role: 'technician' } }
    });
    console.log("Sign up result:", signUpData, "Error:", signUpErr);
  } else {
    console.log("✅ Sign in successful for tech amay86167@gmail.com! Session user ID:", signInData.user.id);
  }
}

run();
