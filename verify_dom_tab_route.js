function checkActiveTab(pathname) {
  const parts = pathname.split('/');
  const lastPart = parts.pop();
  const activeTab = lastPart || 'sheet';
  return {
    pathname,
    lastPart,
    activeTab,
    rendersSheet: activeTab === 'sheet' || activeTab === 'dashboard'
  };
}

console.log('='.repeat(70));
console.log('  DOM ROUTE & TAB RENDERING PIPELINE ANALYSIS');
console.log('='.repeat(70));

const testRoutes = [
  '/delivery/dashboard',
  '/delivery/dashboard/',
  '/delivery/dashboard/sheet',
  '/delivery/dashboard/transit'
];

testRoutes.forEach((route) => {
  const parts = route.split('/').filter(Boolean);
  const lastSegment = parts[parts.length - 1];
  const currentLogic = route.split('/').pop() || 'sheet';
  
  console.log(`Route: ${route}`);
  console.log(`  Current activeTab logic  : "${currentLogic}"`);
  console.log(`  Matches 'sheet'?         : ${currentLogic === 'sheet' ? 'YES ✅' : 'NO ❌ (DOM TAB BLANK)'}`);
});
