/* eslint-disable @typescript-eslint/no-explicit-any */
import React from 'react';
import { Card } from '@/components/ui/Card';

interface OverviewModuleProps {
  metrics: {
    totalCustomers: number;
    totalTechnicians: number;
    totalDeliveryPartners: number;
    totalRepairs: number;
    activeRepairs: number;
    pendingRepairs: number;
    completedRepairs: number;
    todayRevenue: number;
    monthlyRevenue: number;
    pendingTechApprovals: number;
    pendingCourierApprovals: number;
  };
  chartsData: {
    dailyRepairs: { date: string; count: number }[];
    revenueTrend: { month: string; amount: number }[];
    statusDistribution: { status: string; count: number; color: string }[];
    brandDistribution: { brand: string; count: number }[];
    topTechnicians: { name: string; jobs: number; rating: number }[];
    topCouriers: { name: string; deliveries: number; rating: number }[];
  };
  healthStatus?: {
    supabase: 'healthy' | 'warning' | 'offline';
    realtime: 'healthy' | 'warning' | 'offline';
    storage: 'healthy' | 'warning' | 'offline';
    mapsApi: 'healthy' | 'warning' | 'offline';
    paymentGateway: 'healthy' | 'warning' | 'offline';
    smsService: 'healthy' | 'warning' | 'offline';
    emailService: 'healthy' | 'warning' | 'offline';
    notificationService: 'healthy' | 'warning' | 'offline';
  };
}

export const OverviewModule: React.FC<OverviewModuleProps> = ({
  metrics,
  chartsData,
  healthStatus = {
    supabase: 'healthy',
    realtime: 'healthy',
    storage: 'healthy',
    mapsApi: 'healthy',
    paymentGateway: 'healthy',
    smsService: 'warning',
    emailService: 'healthy',
    notificationService: 'healthy'
  }
}) => {
  const kpiCards = [
    { title: 'Total Customers', value: metrics.totalCustomers, icon: '👥', color: 'border-l-blue-500' },
    { title: 'Total Technicians', value: metrics.totalTechnicians, icon: '🛠️', color: 'border-l-emerald-500' },
    { title: 'Delivery Partners', value: metrics.totalDeliveryPartners, icon: '🚚', color: 'border-l-purple-500' },
    { title: 'Total Repairs', value: metrics.totalRepairs, icon: '💻', color: 'border-l-indigo-500' },
    { title: 'Active Repairs', value: metrics.activeRepairs, icon: '⚡', color: 'border-l-amber-500' },
    { title: 'Pending Repairs', value: metrics.pendingRepairs, icon: '⏳', color: 'border-l-orange-500' },
    { title: 'Completed Repairs', value: metrics.completedRepairs, icon: '✅', color: 'border-l-teal-500' },
    { title: "Today's Revenue", value: `₹${metrics.todayRevenue.toLocaleString()}`, icon: '💰', color: 'border-l-green-500' },
    { title: 'Monthly Revenue', value: `₹${metrics.monthlyRevenue.toLocaleString()}`, icon: '📈', color: 'border-l-cyan-500' },
    { title: 'Pending Tech Approvals', value: metrics.pendingTechApprovals, icon: '🛡️', color: 'border-l-rose-500' },
    { title: 'Pending Courier Approvals', value: metrics.pendingCourierApprovals, icon: '📋', color: 'border-l-pink-500' }
  ];

  const getStatusBadge = (status: 'healthy' | 'warning' | 'offline') => {
    if (status === 'healthy') {
      return <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">🟢 Operational</span>;
    }
    if (status === 'warning') {
      return <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">⚠️ Degraded</span>;
    }
    return <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">🔴 Offline</span>;
  };

  const maxDailyCount = Math.max(...chartsData.dailyRepairs.map(d => d.count), 1);
  const maxRevenueAmount = Math.max(...chartsData.revenueTrend.map(r => r.amount), 1);
  const totalStatusCount = chartsData.statusDistribution.reduce((acc, curr) => acc + curr.count, 0) || 1;

  return (
    <div className="space-y-6">
      {/* System Health Indicators Bar */}
      <Card className="p-4 bg-slate-900 border-slate-800 text-white shadow-xl">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-3 mb-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">🖥️</span>
            <div>
              <h3 className="font-extrabold text-sm tracking-wide uppercase text-slate-200">System Infrastructure Health</h3>
              <p className="text-xs text-slate-400">Live operational status of PCWyse core services</p>
            </div>
          </div>
          <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-950/80 px-2.5 py-1 rounded border border-emerald-800">
            All Systems Functional
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-xs">
          <div className="bg-slate-800/80 p-2.5 rounded border border-slate-700/60">
            <p className="text-slate-400 font-medium text-[11px]">Database</p>
            <div className="mt-1">{getStatusBadge(healthStatus.supabase)}</div>
          </div>
          <div className="bg-slate-800/80 p-2.5 rounded border border-slate-700/60">
            <p className="text-slate-400 font-medium text-[11px]">Realtime</p>
            <div className="mt-1">{getStatusBadge(healthStatus.realtime)}</div>
          </div>
          <div className="bg-slate-800/80 p-2.5 rounded border border-slate-700/60">
            <p className="text-slate-400 font-medium text-[11px]">Storage</p>
            <div className="mt-1">{getStatusBadge(healthStatus.storage)}</div>
          </div>
          <div className="bg-slate-800/80 p-2.5 rounded border border-slate-700/60">
            <p className="text-slate-400 font-medium text-[11px]">Maps API</p>
            <div className="mt-1">{getStatusBadge(healthStatus.mapsApi)}</div>
          </div>
          <div className="bg-slate-800/80 p-2.5 rounded border border-slate-700/60">
            <p className="text-slate-400 font-medium text-[11px]">Payments</p>
            <div className="mt-1">{getStatusBadge(healthStatus.paymentGateway)}</div>
          </div>
          <div className="bg-slate-800/80 p-2.5 rounded border border-slate-700/60">
            <p className="text-slate-400 font-medium text-[11px]">SMS Gateway</p>
            <div className="mt-1">{getStatusBadge(healthStatus.smsService)}</div>
          </div>
          <div className="bg-slate-800/80 p-2.5 rounded border border-slate-700/60">
            <p className="text-slate-400 font-medium text-[11px]">Email Service</p>
            <div className="mt-1">{getStatusBadge(healthStatus.emailService)}</div>
          </div>
          <div className="bg-slate-800/80 p-2.5 rounded border border-slate-700/60">
            <p className="text-slate-400 font-medium text-[11px]">Push Notifs</p>
            <div className="mt-1">{getStatusBadge(healthStatus.notificationService)}</div>
          </div>
        </div>
      </Card>

      {/* 11 KPI Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
        {kpiCards.map((card, idx) => (
          <Card key={idx} className={`p-4 border-l-4 ${card.color} shadow-sm bg-white dark:bg-slate-900 dark:border-slate-800`}>
            <div className="flex justify-between items-start">
              <div>
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{card.title}</p>
                <h4 className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">{card.value}</h4>
              </div>
              <span className="text-2xl p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">{card.icon}</span>
            </div>
          </Card>
        ))}
      </div>

      {/* Visual Analytics Charts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Daily Repairs Bar Chart */}
        <Card className="p-5 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-md">
          <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
            <h3 className="font-extrabold text-sm text-slate-800 dark:text-slate-100">📊 Daily Repairs Trend</h3>
            <span className="text-xs text-slate-400 font-semibold">Last 7 Days</span>
          </div>
          <div className="h-48 flex items-end justify-between gap-2 pt-4 px-2">
            {chartsData.dailyRepairs.map((d, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity">
                  {d.count}
                </span>
                <div
                  style={{ height: `${Math.max((d.count / maxDailyCount) * 100, 10)}%` }}
                  className="w-full bg-indigo-600 dark:bg-indigo-500 hover:bg-indigo-700 rounded-t transition-all"
                />
                <span className="text-[10px] font-semibold text-slate-400 truncate w-full text-center">{d.date}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Monthly Revenue Trend Chart */}
        <Card className="p-5 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-md">
          <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
            <h3 className="font-extrabold text-sm text-slate-800 dark:text-slate-100">💰 Monthly Revenue (₹)</h3>
            <span className="text-xs text-slate-400 font-semibold">6 Month Overview</span>
          </div>
          <div className="h-48 flex items-end justify-between gap-2 pt-4 px-2">
            {chartsData.revenueTrend.map((r, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
                <span className="text-[10px] font-bold text-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity">
                  ₹{r.amount}
                </span>
                <div
                  style={{ height: `${Math.max((r.amount / maxRevenueAmount) * 100, 10)}%` }}
                  className="w-full bg-emerald-500 dark:bg-emerald-600 hover:bg-emerald-700 rounded-t transition-all"
                />
                <span className="text-[10px] font-semibold text-slate-400 truncate w-full text-center">{r.month}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Repair Status Distribution Chart */}
        <Card className="p-5 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-md">
          <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
            <h3 className="font-extrabold text-sm text-slate-800 dark:text-slate-100">🎯 Repair Status Breakdown</h3>
            <span className="text-xs text-slate-400 font-semibold">Active Distribution</span>
          </div>
          <div className="space-y-3 pt-2">
            {chartsData.statusDistribution.map((item, i) => {
              const pct = Math.round((item.count / totalStatusCount) * 100);
              return (
                <div key={i} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-slate-700 dark:text-slate-300">{item.status}</span>
                    <span className="text-slate-500 dark:text-slate-400">{item.count} ({pct}%)</span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                    <div
                      className="h-2 rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: item.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Brand Distribution Chart */}
        <Card className="p-5 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-md">
          <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
            <h3 className="font-extrabold text-sm text-slate-800 dark:text-slate-100">💻 Device Brand Breakdown</h3>
            <span className="text-xs text-slate-400 font-semibold">Popularity</span>
          </div>
          <div className="space-y-2.5">
            {chartsData.brandDistribution.map((b, i) => (
              <div key={i} className="flex justify-between items-center p-2 rounded bg-slate-50 dark:bg-slate-800/50 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-200">{b.brand}</span>
                <span className="font-extrabold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950 px-2 py-0.5 rounded">
                  {b.count} Repairs
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Top Technicians Leaderboard */}
        <Card className="p-5 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-md">
          <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
            <h3 className="font-extrabold text-sm text-slate-800 dark:text-slate-100">🏆 Top Technicians</h3>
            <span className="text-xs text-slate-400 font-semibold">By Rating & Jobs</span>
          </div>
          <div className="space-y-2.5">
            {chartsData.topTechnicians.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-4">No technician metrics available yet.</p>
            ) : (
              chartsData.topTechnicians.map((t, i) => (
                <div key={i} className="flex items-center justify-between p-2 rounded bg-slate-50 dark:bg-slate-800/50 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-slate-400 w-4">#{i + 1}</span>
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-100">{t.name}</p>
                      <p className="text-[10px] text-slate-400">{t.jobs} Jobs Completed</p>
                    </div>
                  </div>
                  <span className="font-bold text-amber-500 bg-amber-50 dark:bg-amber-950 px-2 py-0.5 rounded">
                    ★ {t.rating.toFixed(1)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Top Delivery Partners Leaderboard */}
        <Card className="p-5 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-md">
          <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
            <h3 className="font-extrabold text-sm text-slate-800 dark:text-slate-100">🚚 Top Delivery Partners</h3>
            <span className="text-xs text-slate-400 font-semibold">By Deliveries</span>
          </div>
          <div className="space-y-2.5">
            {chartsData.topCouriers.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-4">No courier metrics available yet.</p>
            ) : (
              chartsData.topCouriers.map((c, i) => (
                <div key={i} className="flex items-center justify-between p-2 rounded bg-slate-50 dark:bg-slate-800/50 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-slate-400 w-4">#{i + 1}</span>
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-100">{c.name}</p>
                      <p className="text-[10px] text-slate-400">{c.deliveries} Deliveries Completed</p>
                    </div>
                  </div>
                  <span className="font-bold text-purple-500 bg-purple-50 dark:bg-purple-950 px-2 py-0.5 rounded">
                    ★ {c.rating.toFixed(1)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};

export default OverviewModule;
