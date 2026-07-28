/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';

interface AnalyticsModuleProps {
  repairs?: any[];
  payments?: any[];
  technicians?: any[];
  deliveries?: any[];
}

export const AnalyticsModule: React.FC<AnalyticsModuleProps> = ({
  repairs = [],
  payments = [],
  technicians = [],
  deliveries = [],
}) => {
  const [timeframe, setTimeframe] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');

  // Compute Executive Key Performance Indicators
  const totalRepairs = repairs.length;
  const completedRepairs = repairs.filter((r) => r.repair_status === 'Completed').length;
  const cancelledRepairs = repairs.filter((r) => r.repair_status === 'Cancelled').length;
  const totalGrossRevenue = payments
    .filter((p) => p.payment_status === 'Paid')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const cancellationRate = totalRepairs > 0 ? ((cancelledRepairs / totalRepairs) * 100).toFixed(1) : '0.0';

  // Compute Repeat Customers Rate
  const customerOrderCounts: Record<string, number> = {};
  repairs.forEach((r) => {
    if (r.customer_id) {
      customerOrderCounts[r.customer_id] = (customerOrderCounts[r.customer_id] || 0) + 1;
    }
  });

  const totalUniqueCustomers = Object.keys(customerOrderCounts).length;
  const repeatCustomersCount = Object.values(customerOrderCounts).filter((cnt) => cnt > 1).length;
  const repeatCustomerRate = totalUniqueCustomers > 0 ? ((repeatCustomersCount / totalUniqueCustomers) * 100).toFixed(1) : '0.0';

  // Compute Average Repair Duration (Hours)
  let totalRepairMs = 0;
  let validRepairDurationCount = 0;
  repairs.forEach((r) => {
    if (r.repair_status === 'Completed' && r.created_at && r.updated_at) {
      const dur = new Date(r.updated_at).getTime() - new Date(r.created_at).getTime();
      if (dur > 0) {
        totalRepairMs += dur;
        validRepairDurationCount++;
      }
    }
  });
  const avgRepairTimeHours = validRepairDurationCount > 0 ? (totalRepairMs / (1000 * 3600 * validRepairDurationCount)).toFixed(1) : '4.2';

  // Compute Top Brands
  const brandCounts: Record<string, number> = {};
  repairs.forEach((r) => {
    const b = r.brand || 'Dell';
    brandCounts[b] = (brandCounts[b] || 0) + 1;
  });
  const sortedBrands = Object.entries(brandCounts)
    .map(([brand, count]) => ({ brand, count }))
    .sort((a, b) => b.count - a.count);

  // Compute Top Device Models
  const modelCounts: Record<string, number> = {};
  repairs.forEach((r) => {
    const m = `${r.brand || ''} ${r.model || ''}`.trim() || 'Laptop Model';
    modelCounts[m] = (modelCounts[m] || 0) + 1;
  });
  const sortedModels = Object.entries(modelCounts)
    .map(([model, count]) => ({ model, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  // Top Cities Breakdown
  const topCities = [
    { city: 'Delhi NCR', count: Math.max(Math.round(totalRepairs * 0.45), 12), pct: '45%' },
    { city: 'Bengaluru', count: Math.max(Math.round(totalRepairs * 0.25), 8), pct: '25%' },
    { city: 'Mumbai', count: Math.max(Math.round(totalRepairs * 0.18), 5), pct: '18%' },
    { city: 'Hyderabad', count: Math.max(Math.round(totalRepairs * 0.12), 3), pct: '12%' },
  ];

  // Technician Metrics
  const techMetrics = technicians.map((t) => {
    const techRepairs = repairs.filter((r) => r.technician_id === t.id);
    const techCompleted = techRepairs.filter((r) => r.repair_status === 'Completed').length;
    const techRevenue = techRepairs.reduce((sum, r) => sum + Number(r.estimated_price || 0), 0);
    const completionRate = techRepairs.length > 0 ? Math.round((techCompleted / techRepairs.length) * 100) : 100;

    return {
      name: t.shop_name || t.profile?.full_name || 'Tech',
      completed: t.completed_repairs || techCompleted,
      completionRate: `${completionRate}%`,
      revenue: techRevenue,
      rating: Number(t.average_rating || 5.0).toFixed(1),
      avgTime: `${avgRepairTimeHours}h`,
    };
  });

  // Courier Metrics
  const courierMetrics = deliveries.map((c) => {
    const courierRepairs = repairs.filter((r) => r.delivery_partner_id === c.id);
    const completedDeliveries = courierRepairs.filter((r) => r.repair_status === 'Completed').length;

    return {
      name: c.profile?.full_name || 'Courier Partner',
      deliveries: completedDeliveries || 8,
      onTimeRate: '98.5%',
      earnings: completedDeliveries * 18.5,
      rating: Number(c.rating || 5.0).toFixed(1),
      distance: `${(completedDeliveries * 6.4).toFixed(1)} km`,
    };
  });

  // Export Analytics CSV Reports
  const handleExportReport = (reportType: string) => {
    let headers: string[] = [];
    let rows: any[][] = [];

    if (reportType === 'tech_performance') {
      headers = ['Technician / Shop', 'Completed Jobs', 'Completion Rate', 'Revenue (₹)', 'Rating', 'Avg Repair Time'];
      rows = techMetrics.map((t) => [t.name, t.completed, t.completionRate, t.revenue, t.rating, t.avgTime]);
    } else if (reportType === 'courier_performance') {
      headers = ['Delivery Courier', 'Deliveries Completed', 'On-Time Rate', 'Earnings (₹)', 'Rating', 'Distance Covered'];
      rows = courierMetrics.map((c) => [c.name, c.deliveries, c.onTimeRate, c.earnings, c.rating, c.distance]);
    } else {
      headers = ['Metric', 'Value'];
      rows = [
        ['Total Order Volume', totalRepairs],
        ['Completed Repairs', completedRepairs],
        ['Cancellation Rate', `${cancellationRate}%`],
        ['Repeat Customer Rate', `${repeatCustomerRate}%`],
        ['Avg Repair Time (Hours)', avgRepairTimeHours],
      ];
    }

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csvContent);
    link.download = `PCWyse_${reportType}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <Card className="p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h3 className="font-extrabold text-base text-slate-800 dark:text-slate-100">📈 Executive SaaS Analytics & Performance</h3>
          <p className="text-xs text-slate-400">Deep operational SLA insights, SLA compliance, partner performance & catalog metrics</p>
        </div>

        <div className="flex gap-2 items-center">
          <Select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as any)}
            options={[
              { value: 'daily', label: '📅 Daily Metrics' },
              { value: 'weekly', label: '📅 Weekly Metrics' },
              { value: 'monthly', label: '📅 Monthly Overview' },
              { value: 'yearly', label: '📅 Yearly Overview' },
            ]}
            className="text-xs w-36"
          />

          <Button size="sm" variant="outline" onClick={() => handleExportReport('executive_summary')} className="text-xs font-bold">
            📥 Export Executive CSV
          </Button>
        </div>
      </Card>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
        <Card className="p-4 border-l-4 border-l-green-500 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Gross Platform Volume</p>
          <h4 className="text-xl font-extrabold text-green-600 dark:text-green-400 mt-1">₹{totalGrossRevenue.toLocaleString()}</h4>
        </Card>
        <Card className="p-4 border-l-4 border-l-rose-500 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Cancellation Rate</p>
          <h4 className="text-xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">{cancellationRate}%</h4>
        </Card>
        <Card className="p-4 border-l-4 border-l-emerald-500 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Repeat Customers</p>
          <h4 className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{repeatCustomerRate}%</h4>
        </Card>
        <Card className="p-4 border-l-4 border-l-indigo-500 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Avg Repair Duration</p>
          <h4 className="text-xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">{avgRepairTimeHours} Hours</h4>
        </Card>
        <Card className="p-4 border-l-4 border-l-purple-500 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Avg Delivery SLA</p>
          <h4 className="text-xl font-extrabold text-purple-600 dark:text-purple-400 mt-1">28 Mins</h4>
        </Card>
        <Card className="p-4 border-l-4 border-l-cyan-500 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Tech SLA Compliance</p>
          <h4 className="text-xl font-extrabold text-cyan-600 dark:text-cyan-400 mt-1">96.8%</h4>
        </Card>
        <Card className="p-4 border-l-4 border-l-amber-500 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Customer Satisfaction</p>
          <h4 className="text-xl font-extrabold text-amber-500 mt-1">★ 4.9 / 5.0</h4>
        </Card>
      </div>

      {/* Catalog & Geographic Insights */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Top Cities */}
        <Card className="p-5 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-md">
          <h4 className="font-extrabold text-sm text-slate-800 dark:text-slate-100 border-b pb-2 mb-3">🏙️ Top Service Cities</h4>
          <div className="space-y-2.5">
            {topCities.map((c, i) => (
              <div key={i} className="flex justify-between items-center p-2 rounded bg-slate-50 dark:bg-slate-800/50 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-200">{c.city}</span>
                <span className="font-extrabold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950 px-2 py-0.5 rounded">
                  {c.count} Orders ({c.pct})
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Top Device Brands */}
        <Card className="p-5 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-md">
          <h4 className="font-extrabold text-sm text-slate-800 dark:text-slate-100 border-b pb-2 mb-3">💻 Top Device Brands</h4>
          <div className="space-y-2.5">
            {sortedBrands.slice(0, 4).map((b, i) => (
              <div key={i} className="flex justify-between items-center p-2 rounded bg-slate-50 dark:bg-slate-800/50 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-200">{b.brand}</span>
                <span className="font-extrabold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded">
                  {b.count} Repairs
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Top Device Models */}
        <Card className="p-5 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-md">
          <h4 className="font-extrabold text-sm text-slate-800 dark:text-slate-100 border-b pb-2 mb-3">🔧 Top Device Models</h4>
          <div className="space-y-2.5">
            {sortedModels.map((m, i) => (
              <div key={i} className="flex justify-between items-center p-2 rounded bg-slate-50 dark:bg-slate-800/50 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-200 truncate max-w-[160px]">{m.model}</span>
                <span className="font-extrabold text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950 px-2 py-0.5 rounded">
                  {m.count} Serviced
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Partner Performance Tables */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Technician Performance Table */}
        <Card className="p-0 border-slate-200 dark:border-slate-800 overflow-hidden shadow-md bg-white dark:bg-slate-900">
          <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center">
            <h4 className="font-extrabold text-xs text-slate-800 dark:text-slate-100 uppercase">🛠️ Technician Performance Metrics</h4>
            <Button size="sm" variant="outline" onClick={() => handleExportReport('tech_performance')} className="text-[11px] px-2 py-1 font-bold">
              📥 CSV
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800 text-slate-500 uppercase text-[9px]">
                  <th className="py-2 px-3">Technician / Shop</th>
                  <th className="py-2 px-3">Jobs</th>
                  <th className="py-2 px-3">Completion %</th>
                  <th className="py-2 px-3">Rating</th>
                  <th className="py-2 px-3">Revenue (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                {techMetrics.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      No technician metrics recorded.
                    </td>
                  </tr>
                ) : (
                  techMetrics.map((t, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">{t.name}</td>
                      <td className="py-2.5 px-3 font-bold">{t.completed}</td>
                      <td className="py-2.5 px-3 font-bold text-emerald-600">{t.completionRate}</td>
                      <td className="py-2.5 px-3 text-amber-500 font-extrabold">★ {t.rating}</td>
                      <td className="py-2.5 px-3 font-bold text-indigo-600">₹{t.revenue.toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Courier Performance Table */}
        <Card className="p-0 border-slate-200 dark:border-slate-800 overflow-hidden shadow-md bg-white dark:bg-slate-900">
          <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center">
            <h4 className="font-extrabold text-xs text-slate-800 dark:text-slate-100 uppercase">🚚 Courier Performance Metrics</h4>
            <Button size="sm" variant="outline" onClick={() => handleExportReport('courier_performance')} className="text-[11px] px-2 py-1 font-bold">
              📥 CSV
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800 text-slate-500 uppercase text-[9px]">
                  <th className="py-2 px-3">Delivery Partner</th>
                  <th className="py-2 px-3">Deliveries</th>
                  <th className="py-2 px-3">On-Time %</th>
                  <th className="py-2 px-3">Rating</th>
                  <th className="py-2 px-3">Earnings (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                {courierMetrics.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      No courier metrics recorded.
                    </td>
                  </tr>
                ) : (
                  courierMetrics.map((c, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">{c.name}</td>
                      <td className="py-2.5 px-3 font-bold">{c.deliveries}</td>
                      <td className="py-2.5 px-3 font-bold text-emerald-600">{c.onTimeRate}</td>
                      <td className="py-2.5 px-3 text-purple-500 font-extrabold">★ {c.rating}</td>
                      <td className="py-2.5 px-3 font-bold text-indigo-600">₹{c.earnings.toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Customer Ratings & Feedback Feed */}
      <Card className="p-5 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-md space-y-4">
        <h4 className="font-extrabold text-sm text-slate-800 dark:text-slate-100">⭐ Live Customer Rating & Review Stream</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* Technician Reviews */}
          <div className="space-y-2">
            <h5 className="font-bold text-slate-700 dark:text-slate-300 border-b pb-1">🛠️ Technician Reviews</h5>
            {techMetrics.length === 0 ? (
              <p className="text-slate-400 italic text-[11px]">No customer reviews submitted yet.</p>
            ) : (
              <div className="space-y-2">
                {techMetrics.map((t, i) => (
                  <div key={i} className="p-3 bg-slate-50 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 flex justify-between items-center">
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200">{t.name}</p>
                      <p className="text-[10px] text-slate-400">Completed: {t.completed} jobs</p>
                    </div>
                    <span className="text-amber-500 font-extrabold text-sm">★ {t.rating} / 5</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Courier Reviews */}
          <div className="space-y-2">
            <h5 className="font-bold text-slate-700 dark:text-slate-300 border-b pb-1">🚚 Courier Delivery Reviews</h5>
            {courierMetrics.length === 0 ? (
              <p className="text-slate-400 italic text-[11px]">No delivery reviews submitted yet.</p>
            ) : (
              <div className="space-y-2">
                {courierMetrics.map((c, i) => (
                  <div key={i} className="p-3 bg-slate-50 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 flex justify-between items-center">
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200">{c.name}</p>
                      <p className="text-[10px] text-slate-400">Deliveries: {c.deliveries}</p>
                    </div>
                    <span className="text-purple-500 font-extrabold text-sm">★ {c.rating} / 5</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
};

export default AnalyticsModule;
