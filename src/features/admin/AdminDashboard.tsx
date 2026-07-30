/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState, useEffect, Suspense, lazy } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { TableSkeleton } from '@/components/ui/Loaders';
import { healthEngine } from '@/services/engines/healthEngine';

// Pre-Phase Optimization: React.lazy() code-splitting for all 11 Admin Modules
const OverviewModule = lazy(() => import('./components/OverviewModule'));
const UserManagementModule = lazy(() => import('./components/UserManagementModule'));
const RepairManagementModule = lazy(() => import('./components/RepairManagementModule'));
const TechnicianApprovalsModule = lazy(() => import('./components/TechnicianApprovalsModule'));
const CourierApprovalsModule = lazy(() => import('./components/CourierApprovalsModule'));
const PaymentsModule = lazy(() => import('./components/PaymentsModule'));
const AnalyticsModule = lazy(() => import('./components/AnalyticsModule'));
const NotificationCenterModule = lazy(() => import('./components/NotificationCenterModule'));
const SupportCenterModule = lazy(() => import('./components/SupportCenterModule'));
const AuditLogsModule = lazy(() => import('./components/AuditLogsModule'));
const PlatformSettingsModule = lazy(() => import('./components/PlatformSettingsModule'));
const RatingsManagementModule = lazy(() => import('./components/RatingsManagementModule'));
const ComplaintsManagementModule = lazy(() => import('./components/ComplaintsManagementModule'));

export const AdminDashboard: React.FC = () => {
  const { user } = useAuth();

  // Active Admin Sub-tab
  const [activeTab, setActiveTab] = useState<
    'overview' | 'users' | 'repairs' | 'tech_approvals' | 'courier_approvals' | 'ratings' | 'complaints' | 'payments' | 'analytics' | 'notifications' | 'support' | 'audit' | 'settings'
  >('overview');

  // Loading State
  const [loading, setLoading] = useState(true);

  // Global Search State
  const [globalSearch, setGlobalSearch] = useState('');
  const [globalSearchResults, setGlobalSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Aggregated Supabase Data
  const [usersList, setUsersList] = useState<any[]>([]);
  const [technicians, setTechnicians] = useState<any[]>([]);
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [repairs, setRepairs] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [healthStatus, setHealthStatus] = useState<any>(null);

  // Computed KPI Metrics
  const [metrics, setMetrics] = useState({
    totalCustomers: 0,
    totalTechnicians: 0,
    totalDeliveryPartners: 0,
    totalRepairs: 0,
    activeRepairs: 0,
    pendingRepairs: 0,
    completedRepairs: 0,
    todayRevenue: 0,
    monthlyRevenue: 0,
    pendingTechApprovals: 0,
    pendingCourierApprovals: 0,
  });

  // Charts Aggregate Data
  const [chartsData, setChartsData] = useState<{
    dailyRepairs: { date: string; count: number }[];
    revenueTrend: { month: string; amount: number }[];
    statusDistribution: { status: string; count: number; color: string }[];
    brandDistribution: { brand: string; count: number }[];
    topTechnicians: { name: string; jobs: number; rating: number }[];
    topCouriers: { name: string; deliveries: number; rating: number }[];
  }>({
    dailyRepairs: [],
    revenueTrend: [],
    statusDistribution: [],
    brandDistribution: [],
    topTechnicians: [],
    topCouriers: [],
  });

  useEffect(() => {
    if (user?.id) {
      loadAdminWorkspace();
    }
  }, [user?.id]);

  async function loadAdminWorkspace() {
    setLoading(true);
    try {
      // 1. Fetch Health Status
      const health = await healthEngine.checkSystemHealth();
      setHealthStatus(health);

      // 2. Fetch Profiles
      const { data: profData } = await (supabase.from('profiles') as any).select('*');
      const allProfiles = profData || [];
      setUsersList(allProfiles);

      // 3. Fetch Technician Profiles
      const { data: techData } = await (supabase.from('technician_profiles') as any).select(`
        *,
        profile:profile_id(full_name, email, phone_number, is_verified, account_status)
      `);
      const allTechs = techData || [];
      setTechnicians(allTechs);

      // 4. Fetch Delivery Partner Profiles
      const { data: delData } = await (supabase.from('delivery_partner_profiles') as any).select(`
        *,
        profile:id(full_name, email, phone_number, is_verified, account_status)
      `);
      const allCouriers = delData || [];
      setDeliveries(allCouriers);

      // 5. Fetch Repairs
      const { data: repairData } = await (supabase.from('repair_requests') as any).select(`
        *,
        pickup_address:pickup_address_id(*),
        customer:customer_id(full_name, email, phone_number),
        technician:technician_id(shop_name, shop_address, profile:profile_id(full_name, phone_number))
      `).order('created_at', { ascending: false });
      const allRepairs = repairData || [];
      setRepairs(allRepairs);

      // 6. Fetch Payments
      const { data: payData } = await (supabase.from('payments') as any).select('*');
      const allPayments = payData || [];
      setPayments(allPayments);

      // 7. Fetch Activity Audit Logs
      const { data: logsData } = await (supabase.from('activity_logs') as any)
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      setAuditLogs(logsData || []);

      // Compute KPI Aggregates
      const totalCustomers = allProfiles.filter((p: any) => p.role === 'customer').length;
      const totalTechnicians = allProfiles.filter((p: any) => p.role === 'technician').length;
      const totalDeliveryPartners = allProfiles.filter((p: any) => p.role === 'delivery_partner').length;
      const totalRepairs = allRepairs.length;

      const activeRepairs = allRepairs.filter((r: any) => !['Completed', 'Cancelled'].includes(r.repair_status)).length;
      const pendingRepairs = allRepairs.filter((r: any) => ['Requested', 'Pending', 'Submitted'].includes(r.repair_status)).length;
      const completedRepairs = allRepairs.filter((r: any) => r.repair_status === 'Completed').length;

      // Revenue Calculation
      const todayStr = new Date().toISOString().slice(0, 10);
      const startOfMonthStr = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();

      let todayRevenue = 0;
      let monthlyRevenue = 0;

      allPayments.forEach((p: any) => {
        if (p.payment_status === 'Paid') {
          const pAmount = Number(p.amount || 0);
          if (p.created_at && p.created_at.startsWith(todayStr)) {
            todayRevenue += pAmount;
          }
          if (p.created_at && p.created_at >= startOfMonthStr) {
            monthlyRevenue += pAmount;
          }
        }
      });

      // Pending Approvals
      const pendingTechApprovals = allProfiles.filter((p: any) => p.role === 'technician' && !p.is_verified).length;
      const pendingCourierApprovals = allProfiles.filter((p: any) => p.role === 'delivery_partner' && !p.is_verified).length;

      setMetrics({
        totalCustomers,
        totalTechnicians,
        totalDeliveryPartners,
        totalRepairs,
        activeRepairs,
        pendingRepairs,
        completedRepairs,
        todayRevenue,
        monthlyRevenue,
        pendingTechApprovals,
        pendingCourierApprovals,
      });

      // Compute Visual Charts Data
      // 1. Daily Repairs Trend (Last 7 Days)
      const last7Days: { date: string; count: number }[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dayStr = d.toISOString().slice(0, 10);
        const count = allRepairs.filter((r: any) => r.created_at && r.created_at.startsWith(dayStr)).length;
        const label = d.toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' });
        last7Days.push({ date: label, count });
      }

      // 2. Revenue Trend (Last 6 Months)
      const last6Months: { month: string; amount: number }[] = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date();
        d.setMonth(d.getMonth() - i);
        const monthLabel = d.toLocaleDateString('en-US', { month: 'short' });
        const monthKey = d.toISOString().slice(0, 7);
        const monthAmt = allPayments
          .filter((p: any) => p.payment_status === 'Paid' && p.created_at && p.created_at.startsWith(monthKey))
          .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
        last6Months.push({ month: monthLabel, amount: monthAmt });
      }

      // 3. Status Distribution
      const statusCounts: Record<string, { count: number; color: string }> = {
        'Requested / Pending': { count: 0, color: '#f59e0b' },
        'Assigned / Accepted': { count: 0, color: '#3b82f6' },
        'In Repair / Diagnosis': { count: 0, color: '#8b5cf6' },
        'Returning / Delivery': { count: 0, color: '#06b6d4' },
        'Completed': { count: 0, color: '#10b981' },
        'Cancelled': { count: 0, color: '#ef4444' },
      };

      allRepairs.forEach((r: any) => {
        const st = r.repair_status;
        if (['Requested', 'Pending', 'Submitted'].includes(st)) statusCounts['Requested / Pending'].count++;
        else if (['Assigned', 'Pickup Assigned', 'Accepted'].includes(st)) statusCounts['Assigned / Accepted'].count++;
        else if (['Diagnosis', 'Testing', 'Repaired', 'Laptop Picked'].includes(st)) statusCounts['In Repair / Diagnosis'].count++;
        else if (['Ready for Delivery', 'Returning', 'ReachedCustomerForDelivery'].includes(st)) statusCounts['Returning / Delivery'].count++;
        else if (st === 'Completed') statusCounts['Completed'].count++;
        else if (st === 'Cancelled') statusCounts['Cancelled'].count++;
      });

      const statusDistribution = Object.entries(statusCounts).map(([status, info]) => ({
        status,
        count: info.count,
        color: info.color,
      }));

      // 4. Brand Distribution
      const brandMap: Record<string, number> = {};
      allRepairs.forEach((r: any) => {
        const b = r.brand || 'Other';
        brandMap[b] = (brandMap[b] || 0) + 1;
      });

      const brandDistribution = Object.entries(brandMap)
        .map(([brand, count]) => ({ brand, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      // 5. Top Technicians
      const topTechs = allTechs
        .map((t: any) => ({
          name: t.shop_name || t.profile?.full_name || 'Tech',
          jobs: t.completed_repairs || allRepairs.filter((r: any) => r.technician_id === t.id && r.repair_status === 'Completed').length,
          rating: Number(t.average_rating || 5.0),
        }))
        .sort((a: any, b: any) => b.jobs - a.jobs)
        .slice(0, 5);

      // 6. Top Couriers
      const topCouriers = allCouriers
        .map((c: any) => ({
          name: c.profile?.full_name || 'Courier Partner',
          deliveries: allRepairs.filter((r: any) => r.delivery_partner_id === c.id && r.repair_status === 'Completed').length,
          rating: Number(c.rating || 5.0),
        }))
        .sort((a: any, b: any) => b.deliveries - a.deliveries)
        .slice(0, 5);

      setChartsData({
        dailyRepairs: last7Days,
        revenueTrend: last6Months,
        statusDistribution,
        brandDistribution,
        topTechnicians: topTechs,
        topCouriers: topCouriers,
      });
    } catch (err: any) {
      console.error('Failed to load admin workspace:', err);
    } finally {
      setLoading(false);
    }
  }

  // Global Multi-Entity Search
  const handleGlobalSearch = (query: string) => {
    setGlobalSearch(query);
    if (!query.trim()) {
      setGlobalSearchResults([]);
      setIsSearching(false);
      return;
    }
    setIsSearching(true);
    const q = query.toLowerCase();

    const results: any[] = [];

    // Search Repairs
    repairs.forEach((r) => {
      if (
        r.id.toLowerCase().includes(q) ||
        (r.brand || '').toLowerCase().includes(q) ||
        (r.model || '').toLowerCase().includes(q)
      ) {
        results.push({ type: 'Repair Order', title: `${r.brand} ${r.model}`, subtitle: `ID: #${r.id.slice(0, 8)}`, tab: 'repairs' });
      }
    });

    // Search Users
    usersList.forEach((u) => {
      if (
        (u.full_name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.phone_number || '').includes(q)
      ) {
        results.push({ type: `User (${u.role})`, title: u.full_name || u.email, subtitle: `${u.email} | ${u.phone_number || ''}`, tab: 'users' });
      }
    });

    setGlobalSearchResults(results.slice(0, 8));
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 pb-12">
        {/* Top Header & Global Search Bar */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-900 text-white p-5 rounded-2xl shadow-xl border border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-2xl">👑</span>
              <h1 className="text-xl font-black tracking-tight text-white">PCWyse Enterprise Admin Console</h1>
            </div>
            <p className="text-xs text-slate-400 mt-1">Real-time Operations, User Controls, Financials & Audits</p>
          </div>

          {/* Global Multi-Entity Search Bar */}
          <div className="relative w-full md:w-80">
            <Input
              placeholder="🔍 Global Search (ID, Phone, Email)..."
              value={globalSearch}
              onChange={(e) => handleGlobalSearch(e.target.value)}
              className="text-xs bg-slate-800/90 border-slate-700 text-white placeholder-slate-400 focus:ring-indigo-500"
            />
            {isSearching && globalSearchResults.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl z-50 overflow-hidden text-xs">
                {globalSearchResults.map((res, idx) => (
                  <div
                    key={idx}
                    onClick={() => {
                      setActiveTab(res.tab);
                      setGlobalSearch('');
                      setIsSearching(false);
                    }}
                    className="p-2.5 hover:bg-slate-700/80 cursor-pointer border-b border-slate-700/50 flex justify-between items-center"
                  >
                    <div>
                      <p className="font-bold text-white">{res.title}</p>
                      <p className="text-[10px] text-slate-400">{res.subtitle}</p>
                    </div>
                    <span className="text-[10px] font-bold text-indigo-400 bg-indigo-950 px-2 py-0.5 rounded border border-indigo-800">
                      {res.type}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Primary Sub-Navigation Bar */}
        <div className="flex gap-2 overflow-x-auto pb-2 border-b border-slate-200 dark:border-slate-800">
          {[
            { id: 'overview', label: '📊 Overview' },
            { id: 'users', label: '👥 User Management' },
            { id: 'repairs', label: '🛠️ Repairs' },
            { id: 'tech_approvals', label: '🛡️ Tech Approvals' },
            { id: 'courier_approvals', label: '🚚 Courier Approvals' },
            { id: 'ratings', label: '⭐ Ratings & Reviews' },
            { id: 'complaints', label: '🚨 Complaints Desk' },
            { id: 'payments', label: '💳 Financials' },
            { id: 'analytics', label: '📈 Analytics' },
            { id: 'notifications', label: '📢 Notifications' },
            { id: 'support', label: '🎫 Support Desk' },
            { id: 'audit', label: '📜 Audit Logs' },
            { id: 'settings', label: '⚙️ Settings' },
          ].map((tab) => (
            <Button
              key={tab.id}
              variant={activeTab === tab.id ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setActiveTab(tab.id as any)}
              className="text-xs font-bold whitespace-nowrap"
            >
              {tab.label}
            </Button>
          ))}
        </div>

        {/* Main Content Area with React.Suspense Lazy-loading */}
        {loading ? (
          <Card className="p-8">
            <TableSkeleton rows={5} />
          </Card>
        ) : (
          <Suspense
            fallback={
              <Card className="p-8">
                <TableSkeleton rows={5} />
              </Card>
            }
          >
            {activeTab === 'overview' && (
              <OverviewModule metrics={metrics} chartsData={chartsData} healthStatus={healthStatus} />
            )}

            {activeTab === 'users' && (
              <UserManagementModule
                users={usersList}
                technicianProfiles={technicians}
                deliveryProfiles={deliveries}
                repairs={repairs}
                adminUserId={user?.id || ''}
                onRefresh={loadAdminWorkspace}
              />
            )}

            {activeTab === 'repairs' && (
              <RepairManagementModule
                repairs={repairs}
                technicians={technicians}
                deliveries={deliveries}
                adminUserId={user?.id || ''}
                onRefresh={loadAdminWorkspace}
              />
            )}

            {activeTab === 'tech_approvals' && (
              <TechnicianApprovalsModule
                technicians={technicians}
                adminUserId={user?.id || ''}
                onRefresh={loadAdminWorkspace}
              />
            )}

            {activeTab === 'courier_approvals' && (
              <CourierApprovalsModule
                deliveries={deliveries}
                adminUserId={user?.id || ''}
                onRefresh={loadAdminWorkspace}
              />
            )}

            {activeTab === 'ratings' && (
              <RatingsManagementModule
                adminUserId={user?.id || ''}
                onRefresh={loadAdminWorkspace}
              />
            )}

            {activeTab === 'complaints' && (
              <ComplaintsManagementModule
                adminUserId={user?.id || ''}
                onRefresh={loadAdminWorkspace}
              />
            )}

            {activeTab === 'payments' && (
              <PaymentsModule
                payments={payments}
                adminUserId={user?.id || ''}
                onRefresh={loadAdminWorkspace}
              />
            )}
            {activeTab === 'analytics' && (
              <AnalyticsModule
                repairs={repairs}
                payments={payments}
                technicians={technicians}
                deliveries={deliveries}
              />
            )}
            {activeTab === 'notifications' && (
              <NotificationCenterModule
                adminUserId={user?.id || ''}
                users={usersList}
              />
            )}
            {activeTab === 'support' && (
              <SupportCenterModule
                adminUserId={user?.id || ''}
                repairs={repairs}
              />
            )}
            {activeTab === 'audit' && <AuditLogsModule auditLogs={auditLogs} />}
            {activeTab === 'settings' && (
              <PlatformSettingsModule
                adminUserId={user?.id || ''}
                healthStatus={healthStatus}
              />
            )}
          </Suspense>
        )}
      </div>
    </DashboardLayout>
  );
};

export default AdminDashboard;
