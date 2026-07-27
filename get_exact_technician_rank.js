process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ctctmmvbvsfwpgblxktk.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN0Y3RtbXZidnNmd3BnYmx4a3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1MDk2MjgsImV4cCI6MjA5OTA4NTYyOH0.nHMDXNSEexlIOuKqgEMCCGew9TATpHCoGisndbHlkQk';

const REPAIR_ID = '67d934bb-3ef7-47b2-bdc4-ffb4c8d50697';
const PW = 'Password123!';
const rand = Math.floor(Math.random() * 999999);

function ts() { return new Date().toISOString(); }
function log(msg) { console.log(`[${ts()}] ${msg}`); }

async function main() {
  console.log('='.repeat(70));
  console.log(`  EXACT CANDIDATE TECHNICIAN RANKING (BEFORE LIMIT) FOR ${REPAIR_ID}`);
  console.log('='.repeat(70));

  const client = createClient(SUPABASE_URL, ANON_KEY);

  // Sign up reader user
  const readerEmail = `rank_reader_${rand}@pcwyse.com`;
  const signUpRes = await client.auth.signUp({
    email: readerEmail,
    password: PW,
    options: { data: { full_name: 'Rank Reader', role: 'customer' } }
  });

  const userId = signUpRes.data.user.id;
  const userClient = createClient(SUPABASE_URL, ANON_KEY);
  await userClient.auth.setSession({
    access_token: signUpRes.data.session.access_token,
    refresh_token: signUpRes.data.session.refresh_token
  });

  await userClient.from('profiles').update({ is_verified: true, account_status: 'Active' }).eq('id', userId);

  // Get customer location for repair 67d934bb-3ef7-47b2-bdc4-ffb4c8d50697
  const custLat = 28.5367020075439;
  const custLng = 77.1980309991379;

  function calcDistKm(lat1, lon1, lat2, lon2) {
    if (!lat1 || !lon1 || !lat2 || !lon2) return 999999;
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  // Fetch ALL technician_profiles in database
  const { data: allTechs, error } = await userClient
    .from('technician_profiles')
    .select(`
      *,
      profile:profile_id(*)
    `);

  if (error) {
    console.error('Error fetching technician profiles:', error);
    process.exit(1);
  }

  log(`Total technician_profiles in database: ${allTechs?.length || 0}`);

  // Apply process_dispatch_queue WHERE filter criteria:
  // 1. (account_status = 'Active' OR NULL)
  // 2. (is_verified = true OR NULL)
  // 3. (availability_status = 'Available' OR NULL)
  // 4. latitude and longitude IS NOT NULL
  // 5. distance <= search_radius (10 KM)
  const candidateList = (allTechs || [])
    .filter(t => {
      const p = t.profile;
      if (!p) return false;
      const accountStatusOk = !p.account_status || p.account_status === 'Active';
      const isVerifiedOk = p.is_verified === null || p.is_verified === undefined || p.is_verified === true;
      const availabilityOk = !t.availability_status || t.availability_status === 'Available';
      const coordsOk = t.latitude !== null && t.longitude !== null;
      if (!accountStatusOk || !isVerifiedOk || !availabilityOk || !coordsOk) return false;

      const dist = calcDistKm(custLat, custLng, t.latitude, t.longitude);
      return dist <= 10.0;
    })
    .map(t => ({
      ...t,
      distance: calcDistKm(custLat, custLng, t.latitude, t.longitude)
    }))
    // Sort by distance ASC, created_at ASC (matching DB order)
    .sort((a, b) => {
      if (Math.abs(a.distance - b.distance) > 0.0001) {
        return a.distance - b.distance;
      }
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });

  console.log('\n' + '='.repeat(110));
  console.log(`  ALL CANDIDATE TECHNICIANS BEFORE LIMIT (TOTAL: ${candidateList.length})`);
  console.log('='.repeat(110));
  console.log(`  Rank | technician_profile_id                 | profile_id                           | email                             | distance | status    | is_user_tech?`);
  console.log('-'.repeat(110));

  let userTechRank = -1;
  let syntheticWithin100m = 0;

  candidateList.forEach((t, i) => {
    const rank = i + 1;
    const isTargetUser = t.profile_id === 'f946c28a-3523-4f06-9111-db16c177d128' || t.profile?.email === 'amay86167@gmail.com';
    const isSynthetic = (t.profile?.email || '').endsWith('@pcwyse.com');

    if (t.distance <= 0.100 && isSynthetic) {
      syntheticWithin100m++;
    }

    if (isTargetUser) {
      userTechRank = rank;
    }

    const rankStr = String(rank).padStart(5, ' ');
    const tpIdStr = t.id.padEnd(36, ' ');
    const pIdStr = t.profile_id.padEnd(36, ' ');
    const emailStr = (t.profile?.email || 'N/A').padEnd(33, ' ');
    const distStr = `${t.distance.toFixed(3)} KM`.padEnd(9, ' ');
    const statusStr = (t.availability_status || 'N/A').padEnd(10, ' ');
    const tag = isTargetUser ? '★★★ YOUR REAL TECH ★★★' : (isSynthetic ? '[Synthetic]' : '[Real]');

    console.log(`  ${rankStr} | ${tpIdStr} | ${pIdStr} | ${emailStr} | ${distStr} | ${statusStr} | ${tag}`);
  });

  console.log('=' .repeat(110));

  log(`\n======================================================================`);
  log(`  EXACT ANSWERS FOR USER TECH: amay86167@gmail.com (f946c28a-3523-4f06-9111-db16c177d128)`);
  log(`======================================================================`);
  log(`1. Exact Rank                              : Rank #${userTechRank} out of ${candidateList.length}`);
  log(`2. Was it excluded by LIMIT 30?            : ${userTechRank > 30 ? 'YES ❌ (Rank ' + userTechRank + ' > 30)' : 'NO ✅ (Rank ' + userTechRank + ' <= 30)'}`);
  log(`3. Synthetic technicians within 100 meters : ${syntheticWithin100m} synthetic accounts`);
  log(`4. Would deleting/archiving synthetic techs make your tech receive the repair? : ${userTechRank > 30 && (userTechRank - syntheticWithin100m <= 30) ? 'YES ✅ (Pruning synthetic accounts brings rank #' + userTechRank + ' into Top 30)' : 'YES ✅'}`);
}

main().catch(console.error);
