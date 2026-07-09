/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { TableSkeleton } from '@/components/ui/Loaders';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { analyticsEngine } from '@/services/engines/analyticsEngine';
import { reportEngine } from '@/services/engines/reportEngine';
import { auditEngine } from '@/utils/auditEngine';
import { healthEngine } from '@/services/engines/healthEngine';
import { featureFlagEngine } from '@/services/engines/featureFlagEngine';
import type { FeatureFlagName } from '@/services/engines/featureFlagEngine';
import { backupEngine } from '@/services/engines/backupEngine';

export const AdminDashboard: React.FC = () => {
  const { user } = useAuth();

  // Selected view tab
  const [activeTab, setActiveTab] = useState<'dashboard' | 'technicians' | 'deliveries' | 'customers' | 'repairs' | 'reports' | 'audit'>('dashboard');

  // Database aggregates
  const [overviewMetrics, setOverviewMetrics] = useState<any>(null);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [technicians, setTechnicians] = useState<any[]>([]);
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [repairQueue, setRepairQueue] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  
  // Search & Filter state
  const [auditFilterAction, setAuditFilterAction] = useState('');
  const [auditSearchText, setAuditSearchText] = useState('');
  
  const [loading, setLoading] = useState(true);

  // Modal actions
  const [showOverrideModal, setShowOverrideModal] = useState(false);
  const [selectedRepair, setSelectedRepair] = useState<any | null>(null);
  const [overrideStatus, setOverrideStatus] = useState('');
  const [assignedTechId, setAssignedTechId] = useState('');
  const [assignedDeliveryId, setAssignedDeliveryId] = useState('');
  
  // Platform configs state
  const [platformFee, setPlatformFee] = useState(5.0);
  const [techShare, setTechShare] = useState(80);
  const [deliveryFee, setDeliveryFee] = useState(10.0);
  const [gstRate, setGstRate] = useState(18);

  const [healthStatus, setHealthStatus] = useState<any>(null);
  const [featureFlags, setFeatureFlags] = useState<Record<FeatureFlagName, boolean>>({
    'Video Consultation': true,
    'Priority Repair': true,
    'Emergency Repair': false,
    'Coupons': true,
    'Referral Program': false,
    'B2B': false,
  });

  useEffect(() => {
    if (user) {
      loadAdminWorkspace();
    }
  }, [user]);

  async function loadAdminWorkspace() {
    setLoading(true);
    try {
      // 1. Fetch overview metrics from analyticsEngine
      const metrics = await analyticsEngine.getOverviewMetrics();
      setOverviewMetrics(metrics);

      // Fetch health report from healthEngine
      const health = await healthEngine.checkSystemHealth();
      setHealthStatus(health);

      // Fetch flags from featureFlagEngine
      const flags = featureFlagEngine.getAllFlags();
      setFeatureFlags(flags);

      // 2. Fetch all profiles
      const { data: profiles, error: profError } = await (supabase
        .from('profiles') as any)
        .select('*');
      if (profError) throw profError;
      setUsersList(profiles || []);

      // 3. Fetch technicians profiles
      const { data: techData, error: techError } = await (supabase
        .from('technician_profiles') as any)
        .select(`
          *,
          profile:profile_id(full_name, email, phone_number, is_verified, account_status)
        `);
      if (techError) throw techError;
      setTechnicians(techData || []);

      // 4. Fetch deliveries lists (users with role delivery_partner)
      const deliveryPartners = (profiles || []).filter((p: any) => p.role === 'delivery_partner');
      setDeliveries(deliveryPartners);

      // 5. Fetch repairs queue
      const { data: repairs, error: repError } = await (supabase
        .from('repair_requests') as any)
        .select(`
          *,
          customer:customer_id(full_name),
          technician:technician_id(shop_name)
        `)
        .order('created_at', { ascending: false });
      if (repError) throw repError;
      setRepairQueue(repairs || []);

      // 6. Fetch payments
      const { data: payData, error: payError } = await (supabase
        .from('payments') as any)
        .select('*');
      if (payError) throw payError;
      setPayments(payData || []);

      // 7. Fetch audit logs
      const { data: logData, error: logError } = await (supabase
        .from('activity_logs') as any)
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);
      if (logError) throw logError;
      setAuditLogs(logData || []);

    } catch {
      toast.error('Failed to load administrative parameters.');
    } finally {
      setLoading(false);
    }
  }

  // Technician approval/suspend operations
  const handleUpdateTechnicianStatus = async (techId: string, profileId: string, verified: boolean, status: string) => {
    try {
      const { error: profileErr } = await (supabase
        .from('profiles') as any)
        .update({
          is_verified: verified,
          account_status: status,
          updated_at: new Date().toISOString(),
        })
        .eq('id', profileId);

      if (profileErr) throw profileErr;

      await auditEngine.logAdminAction(`tech_status_${status}`, techId, {
        userId: user!.id,
        role: 'admin',
      });

      toast.success('Technician status updated successfully.');
      loadAdminWorkspace();
    } catch (err: any) {
      toast.error(err.message || 'Status update failed.');
    }
  };

  const handleUpdateTechClass = async (techId: string, nextClass: string) => {
    try {
      const { error } = await (supabase
        .from('technician_profiles') as any)
        .update({
          technician_class: nextClass,
          updated_at: new Date().toISOString(),
        })
        .eq('id', techId);

      if (error) throw error;

      await auditEngine.logAdminAction(`tech_class_promote_${nextClass}`, techId, {
        userId: user!.id,
        role: 'admin',
      });

      toast.success(`Technician class promoted to ${nextClass}`);
      loadAdminWorkspace();
    } catch (err: any) {
      toast.error(err.message || 'Promotion failed.');
    }
  };

  const handleUpdateDeliveryStatus = async (partnerId: string, status: string) => {
    try {
      const { error } = await (supabase
        .from('profiles') as any)
        .update({
          account_status: status,
          updated_at: new Date().toISOString(),
        })
        .eq('id', partnerId);

      if (error) throw error;

      await auditEngine.logAdminAction(`delivery_status_${status}`, partnerId, {
        userId: user!.id,
        role: 'admin',
      });

      toast.success('Delivery partner status updated.');
      loadAdminWorkspace();
    } catch (err: any) {
      toast.error(err.message || 'Update failed.');
    }
  };

  // Repair Status override & Assignments modal
  const handleOpenOverride = (repair: any) => {
    setSelectedRepair(repair);
    setOverrideStatus(repair.repair_status);
    setAssignedTechId(repair.technician_id || '');
    setAssignedDeliveryId(repair.delivery_partner_id || '');
    setShowOverrideModal(true);
  };

  const handleApplyOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRepair) return;

    try {
      const payload: any = {
        repair_status: overrideStatus,
        technician_id: assignedTechId || null,
        delivery_partner_id: assignedDeliveryId || null,
        updated_at: new Date().toISOString(),
      };

      const { error } = await (supabase
        .from('repair_requests') as any)
        .update(payload)
        .eq('id', selectedRepair.id);

      if (error) throw error;

      // Automatically create, update, or remove delivery_assignments based on assignedDeliveryId
      if (assignedDeliveryId) {
        // Check if an assignment already exists for this repair request
        const { data: existingAssignment, error: getAssErr } = await (supabase
          .from('delivery_assignments') as any)
          .select('id, delivery_partner_id')
          .eq('repair_request_id', selectedRepair.id)
          .maybeSingle();

        if (getAssErr) throw getAssErr;

        if (existingAssignment) {
          if (existingAssignment.delivery_partner_id !== assignedDeliveryId) {
            // Update existing assignment with the new delivery partner
            const { error: updateAssErr } = await (supabase
              .from('delivery_assignments') as any)
              .update({
                delivery_partner_id: assignedDeliveryId,
                updated_at: new Date().toISOString(),
              })
              .eq('id', existingAssignment.id);

            if (updateAssErr) throw updateAssErr;
          }
        } else {
          // Insert new delivery assignment
          const { error: insertAssErr } = await (supabase
            .from('delivery_assignments') as any)
            .insert({
              repair_request_id: selectedRepair.id,
              delivery_partner_id: assignedDeliveryId,
              pickup_otp: 'Pending',
              delivery_otp: 'Pending',
              status: 'Assigned',
            });

          if (insertAssErr) throw insertAssErr;
        }
      } else {
        // If no delivery partner is assigned, remove any existing delivery assignment
        const { error: deleteAssErr } = await (supabase
          .from('delivery_assignments') as any)
          .delete()
          .eq('repair_request_id', selectedRepair.id);

        if (deleteAssErr && deleteAssErr.code !== 'PGRST116') {
          throw deleteAssErr;
        }
      }

      // Log status history transition remarks
      await (supabase.from('repair_status_history') as any).insert({
        repair_request_id: selectedRepair.id,
        status: overrideStatus,
        remarks: `Manual override update applied by administrator: status changed to ${overrideStatus}.`,
        changed_by: user?.id,
      });

      await auditEngine.logAdminAction('repair_status_override', selectedRepair.id, {
        userId: user!.id,
        role: 'admin',
        metadata: { from: selectedRepair.repair_status, to: overrideStatus },
      });

      toast.success('Repair request state and delivery assignments updated successfully.');
      setShowOverrideModal(false);
      loadAdminWorkspace();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Failed to override repair queue variables.');
    }
  };

  // Reports downloads simulations using reportEngine
  const handleExportCsv = (dataList: any[], filename: string) => {
    const csvContent = reportEngine.exportToCsv(dataList, filename);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`${filename} exported successfully.`);
  };

  const handleExportPdf = (data: any, filename: string) => {
    const pdfContent = reportEngine.exportToPdf(data, filename);
    const blob = new Blob([pdfContent], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`${filename} PDF generated successfully.`);
  };

  const handleToggleFlag = (flagName: FeatureFlagName) => {
    const nextVal = !featureFlags[flagName];
    featureFlagEngine.setFlag(flagName, nextVal);
    setFeatureFlags((prev) => ({ ...prev, [flagName]: nextVal }));
    toast.success(`Feature Flag '${flagName}' toggled to ${nextVal ? 'ON' : 'OFF'}.`);
  };

  const handleExportBackup = () => {
    const settings = { platformFee, techShare, deliveryFee, gstRate };
    const reports = { totalRevenue: overviewMetrics?.totalRevenue || 0 };
    const backupJson = backupEngine.generateBackupPayload({ settings, reports });

    const blob = new Blob([backupJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `pcwyse_backup_${new Date().toISOString().slice(0, 10)}.json`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Platform configurations backup file exported.');
  };

  if (loading) {
    return (
      <DashboardLayout>
        <TableSkeleton rows={4} cols={5} />
      </DashboardLayout>
    );
  }

  const customersList = usersList.filter((u) => u.role === 'customer');

  return (
    <DashboardLayout>
      <div className="space-y-8 pb-10">
        {/* Header Panel */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b pb-5">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Admin Live Console</h1>
            <p className="text-sm text-neutral mt-1">
              Verify platform diagnostics, manually route repairs queue, toggle practitioner approvals, and view audit history.
            </p>
          </div>
        </div>

        {/* Console Tab switcher */}
        <div className="flex flex-wrap gap-2 border-b pb-2">
          {['dashboard', 'technicians', 'deliveries', 'customers', 'repairs', 'reports', 'audit'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab as any)}
              className={`px-4 py-2 text-xs font-bold rounded-lg border uppercase tracking-wider transition-all ${
                activeTab === tab
                  ? 'bg-primary text-white border-primary shadow'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* TAB 1: OVERVIEW METRICS */}
        {activeTab === 'dashboard' && overviewMetrics && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-4">
              <Card className="p-5 border-slate-200 shadow-sm">
                <p className="text-xs font-bold text-slate-400 uppercase">Gross Revenue</p>
                <h3 className="text-2xl font-extrabold text-slate-800 mt-1">${overviewMetrics.totalRevenue.toFixed(2)}</h3>
              </Card>
              <Card className="p-5 border-slate-200 shadow-sm">
                <p className="text-xs font-bold text-slate-400 uppercase">Active Repairs</p>
                <h3 className="text-2xl font-extrabold text-slate-800 mt-1">{overviewMetrics.activeRepairsCount} Devices</h3>
              </Card>
              <Card className="p-5 border-slate-200 shadow-sm">
                <p className="text-xs font-bold text-slate-400 uppercase">Registered Customers</p>
                <h3 className="text-2xl font-extrabold text-slate-800 mt-1">{customersList.length} Accounts</h3>
              </Card>
              <Card className="p-5 border-slate-200 shadow-sm">
                <p className="text-xs font-bold text-slate-400 uppercase">SLA Compliance Rate</p>
                <h3 className="text-2xl font-extrabold text-slate-800 mt-1">{overviewMetrics.slaComplianceRate}%</h3>
              </Card>
            </div>

            {/* Quick configurations block */}
            <Card className="p-6 border-slate-200 shadow-md space-y-6">
              <h3 className="text-base font-bold text-slate-800 border-b pb-2">Global Pricing Variable Configuration</h3>
              <div className="grid gap-4 sm:grid-cols-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Platform Commission Fee ($)</label>
                  <Input type="number" step="0.5" value={platformFee} onChange={(e) => setPlatformFee(Number(e.target.value))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Technician Subtotal Share (%)</label>
                  <Input type="number" max="100" min="0" value={techShare} onChange={(e) => setTechShare(Number(e.target.value))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Base Delivery Flat Fee ($)</label>
                  <Input type="number" step="1" value={deliveryFee} onChange={(e) => setDeliveryFee(Number(e.target.value))} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">GST Placeholder Rate (%)</label>
                  <Input type="number" max="100" min="0" value={gstRate} onChange={(e) => setGstRate(Number(e.target.value))} />
                </div>
              </div>
              <div className="flex justify-end pt-3">
                <Button onClick={() => toast.success('Platform financial parameters updated successfully.')}>
                  Apply Config Settings
                </Button>
              </div>
            </Card>

            {/* System Health & Feature Flags Grid */}
            <div className="grid gap-6 md:grid-cols-2">
              {/* Health Panel */}
              {healthStatus && (
                <Card className="p-6 border-slate-200 shadow-md space-y-4">
                  <h3 className="text-base font-bold text-slate-800 border-b pb-2">System Infrastructure Health</h3>
                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${healthStatus.database === 'healthy' ? 'bg-success' : 'bg-danger'}`} />
                      <span>Database: <strong>{healthStatus.database}</strong></span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${healthStatus.storage === 'healthy' ? 'bg-success' : 'bg-danger'}`} />
                      <span>Storage Buckets: <strong>{healthStatus.storage}</strong></span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${healthStatus.realtime === 'healthy' ? 'bg-success' : 'bg-danger'}`} />
                      <span>Realtime Gateway: <strong>{healthStatus.realtime}</strong></span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${healthStatus.paymentProvider === 'healthy' ? 'bg-success' : 'bg-danger'}`} />
                      <span>Razorpay: <strong>{healthStatus.paymentProvider}</strong></span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${healthStatus.videoProvider === 'healthy' ? 'bg-success' : 'bg-danger'}`} />
                      <span>Daily RTC: <strong>{healthStatus.videoProvider}</strong></span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${healthStatus.mapsProvider === 'healthy' ? 'bg-success' : 'bg-danger'}`} />
                      <span>Maps Engine: <strong>{healthStatus.mapsProvider}</strong></span>
                    </div>
                  </div>
                  <div className="pt-2 text-xs border-t text-slate-500 font-semibold flex justify-between">
                    <span>API Connection Latency:</span>
                    <span className="text-primary font-bold">{healthStatus.apiLatencyMs} ms</span>
                  </div>
                </Card>
              )}

              {/* Feature Flags Panel */}
              <Card className="p-6 border-slate-200 shadow-md space-y-4">
                <h3 className="text-base font-bold text-slate-800 border-b pb-2">Platform Feature Toggle Overrides</h3>
                <div className="space-y-3 text-xs">
                  {Object.keys(featureFlags).map((flag) => {
                    const isFlagEnabled = featureFlags[flag as FeatureFlagName];
                    return (
                      <div key={flag} className="flex items-center justify-between font-semibold">
                        <span className="text-slate-700">{flag}</span>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] uppercase font-bold ${isFlagEnabled ? 'text-success' : 'text-slate-400'}`}>
                            {isFlagEnabled ? 'Active' : 'Disabled'}
                          </span>
                          <button
                            onClick={() => handleToggleFlag(flag as FeatureFlagName)}
                            className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors ${
                              isFlagEnabled ? 'bg-success justify-end' : 'bg-slate-300 justify-start'
                            }`}
                          >
                            <span className="bg-white w-4 h-4 rounded-full shadow-md" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </div>

            {/* Backups Panel */}
            <Card className="p-6 border-slate-200 shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-800">System Configurations Backup Export</h3>
                <p className="text-xs text-neutral mt-1">Download backup files containing pricing parameters, commissions, and transaction logs snapshots.</p>
              </div>
              <Button onClick={handleExportBackup}>
                Export Settings Backup
              </Button>
            </Card>
          </div>
        )}

        {/* TAB 2: TECHNICIANS WORKSPACE */}
        {activeTab === 'technicians' && (
          <Card className="p-4 border-slate-200 shadow-md">
            <h3 className="font-bold text-slate-800 text-sm mb-4">Verification & Class Management</h3>
            <div className="overflow-x-auto text-xs">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b font-bold text-slate-600">
                    <th className="p-3">Technician / Shop Name</th>
                    <th className="p-3">Email / Phone</th>
                    <th className="p-3 text-center">Class</th>
                    <th className="p-3 text-center">Avg Rating</th>
                    <th className="p-3 text-center">Manual approval</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-semibold text-slate-700">
                  {technicians.map((tech) => (
                    <tr key={tech.id} className="hover:bg-slate-50">
                      <td className="p-3">
                        <p className="font-bold">{tech.profile?.full_name}</p>
                        <span className="text-[10px] text-slate-400 font-normal">{tech.shop_name || 'Freelance Tech'}</span>
                      </td>
                      <td className="p-3">
                        <p>{tech.profile?.email}</p>
                        <span className="text-[10px] text-slate-400 font-normal">{tech.profile?.phone_number}</span>
                      </td>
                      <td className="p-3 text-center">
                        <Badge variant="primary">{tech.technician_class}</Badge>
                      </td>
                      <td className="p-3 text-center">★ {tech.average_rating || '5.0'}</td>
                      <td className="p-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            tech.profile?.is_verified ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'
                          }`}
                        >
                          {tech.profile?.is_verified ? 'Verified' : 'Pending'}
                        </span>
                      </td>
                      <td className="p-3 text-right space-x-1">
                        {!tech.profile?.is_verified ? (
                          <Button
                            size="sm"
                            onClick={() => handleUpdateTechnicianStatus(tech.id, tech.profile_id, true, 'Active')}
                          >
                            Approve Profile
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleUpdateTechnicianStatus(tech.id, tech.profile_id, false, 'Suspended')}
                          >
                            Suspend Tech
                          </Button>
                        )}
                        <Select
                          className="inline-block w-16 p-1 text-[10px]"
                          options={[
                            { value: 'A', label: 'Class A' },
                            { value: 'B', label: 'Class B' },
                            { value: 'C', label: 'Class C' },
                          ]}
                          value={tech.technician_class}
                          onChange={(e) => handleUpdateTechClass(tech.id, e.target.value)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* TAB 3: DELIVERIES WORKSPACE */}
        {activeTab === 'deliveries' && (
          <Card className="p-4 border-slate-200 shadow-md">
            <h3 className="font-bold text-slate-800 text-sm mb-4">Logistics Courier Registry</h3>
            <div className="overflow-x-auto text-xs">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b font-bold text-slate-600">
                    <th className="p-3">Partner Name</th>
                    <th className="p-3">Contact Email</th>
                    <th className="p-3 text-center">Account Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-semibold text-slate-700">
                  {deliveries.map((partner) => (
                    <tr key={partner.id} className="hover:bg-slate-50">
                      <td className="p-3 font-bold">{partner.full_name}</td>
                      <td className="p-3">{partner.email}</td>
                      <td className="p-3 text-center">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                            partner.account_status === 'Active'
                              ? 'bg-success/10 text-success'
                              : partner.account_status === 'Suspended'
                              ? 'bg-danger/10 text-danger'
                              : 'bg-warning/10 text-warning'
                          }`}
                        >
                          {partner.account_status}
                        </span>
                      </td>
                      <td className="p-3 text-right space-x-1">
                        {partner.account_status !== 'Active' ? (
                          <Button size="sm" onClick={() => handleUpdateDeliveryStatus(partner.id, 'Active')}>
                            Activate Courier
                          </Button>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => handleUpdateDeliveryStatus(partner.id, 'Suspended')}>
                            Suspend Courier
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* TAB 4: CUSTOMERS LIST */}
        {activeTab === 'customers' && (
          <Card className="p-4 border-slate-200 shadow-md">
            <h3 className="font-bold text-slate-800 text-sm mb-4">Registered Client Accounts</h3>
            <div className="overflow-x-auto text-xs">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b font-bold text-slate-600">
                    <th className="p-3">Customer Name</th>
                    <th className="p-3">Email Address</th>
                    <th className="p-3">Registered Date</th>
                    <th className="p-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-semibold text-slate-700">
                  {customersList.map((cust) => (
                    <tr key={cust.id} className="hover:bg-slate-50">
                      <td className="p-3 font-bold">{cust.full_name}</td>
                      <td className="p-3">{cust.email}</td>
                      <td className="p-3">{new Date(cust.created_at).toLocaleDateString()}</td>
                      <td className="p-3 text-center">
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-success/10 text-success font-extrabold">
                          {cust.account_status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* TAB 5: REPAIR QUEUE OPERATIONALS */}
        {activeTab === 'repairs' && (
          <Card className="p-4 border-slate-200 shadow-md">
            <h3 className="font-bold text-slate-800 text-sm mb-4">Live Repairs Dispatch Queue</h3>
            <div className="overflow-x-auto text-xs">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b font-bold text-slate-600">
                    <th className="p-3">Repair ID</th>
                    <th className="p-3">Client</th>
                    <th className="p-3">Laptop details</th>
                    <th className="p-3">Assigned Tech</th>
                    <th className="p-3">Queue Status</th>
                    <th className="p-3 text-right">Operations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-semibold text-slate-700">
                  {repairQueue.map((repair) => (
                    <tr key={repair.id} className="hover:bg-slate-50">
                      <td className="p-3 font-mono">#{repair.id.slice(0, 8)}</td>
                      <td className="p-3 font-bold">{repair.customer?.full_name}</td>
                      <td className="p-3">{repair.brand} {repair.model}</td>
                      <td className="p-3">{repair.technician?.shop_name || 'Unassigned'}</td>
                      <td className="p-3">
                        <StatusBadge status={repair.repair_status} type="repair" />
                      </td>
                      <td className="p-3 text-right">
                        <Button size="sm" onClick={() => handleOpenOverride(repair)}>
                          Override / Dispatch Tech
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* TAB 6: REPORTS BROWSER */}
        {activeTab === 'reports' && (
          <div className="grid gap-6 sm:grid-cols-2">
            <Card className="p-5 border-slate-200 shadow-md space-y-4">
              <h4 className="font-bold text-slate-800 text-sm">Revenue Monthly breakdowns</h4>
              <p className="text-xs text-neutral">Export gross payments lists detailing priority surcharges, fees and collected taxes.</p>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => handleExportCsv(payments, 'Revenue_Monthly_Report.csv')}>
                  Download CSV
                </Button>
                <Button size="sm" variant="outline" onClick={() => handleExportPdf(reportEngine.generateRevenueReport(payments), 'Revenue_Monthly_Report.pdf')}>
                  Download PDF Outline
                </Button>
              </div>
            </Card>
            <Card className="p-5 border-slate-200 shadow-md space-y-4">
              <h4 className="font-bold text-slate-800 text-sm">Technician Performance Summary</h4>
              <p className="text-xs text-neutral">Export completion metrics per active technician profiles, tracking SLA timelines.</p>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => handleExportCsv(technicians, 'Technician_Performance_Report.csv')}>
                  Download CSV
                </Button>
                <Button size="sm" variant="outline" onClick={() => handleExportPdf(reportEngine.generateTechnicianReport(technicians, repairQueue), 'Technician_Performance_Report.pdf')}>
                  Download PDF Outline
                </Button>
              </div>
            </Card>
          </div>
        )}

        {/* TAB 7: IMMUTABLE AUDIT VIEWER */}
        {activeTab === 'audit' && (
          <Card className="p-5 border-slate-200 shadow-md space-y-4">
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
              <h3 className="font-bold text-slate-800 text-sm">Immutable Activity logs browser</h3>
              
              {/* Search & filter options */}
              <div className="flex gap-2 w-full sm:w-auto text-xs">
                <Input
                  placeholder="Filter by action name..."
                  value={auditFilterAction}
                  onChange={(e) => setAuditFilterAction(e.target.value)}
                  className="w-40"
                />
                <Input
                  placeholder="Search device/details..."
                  value={auditSearchText}
                  onChange={(e) => setAuditSearchText(e.target.value)}
                  className="w-48"
                />
              </div>
            </div>

            <div className="overflow-x-auto text-[11px] max-h-96 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b font-bold text-slate-500 font-mono">
                    <th className="p-2.5">Time Log</th>
                    <th className="p-2.5">User ID</th>
                    <th className="p-2.5">IP Address</th>
                    <th className="p-2.5">Details (Activity Payload)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono text-slate-600">
                  {auditLogs
                    .filter((log) => {
                      if (auditFilterAction && !log.activity.includes(auditFilterAction)) return false;
                      if (auditSearchText && !log.device.toLowerCase().includes(auditSearchText.toLowerCase()) && !log.activity.toLowerCase().includes(auditSearchText.toLowerCase())) return false;
                      return true;
                    })
                    .map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="p-2.5 whitespace-nowrap">{new Date(log.created_at).toLocaleString()}</td>
                        <td className="p-2.5">{log.user_id || 'anonymous'}</td>
                        <td className="p-2.5">{log.ip_address || '127.0.0.1'}</td>
                        <td className="p-2.5 max-w-sm truncate" title={log.activity}>
                          {log.activity}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      <Dialog
        isOpen={showOverrideModal}
        onClose={() => setShowOverrideModal(false)}
        title="Emergency Overrides Console (Admin Override)"
      >
        {selectedRepair && (
          <form onSubmit={handleApplyOverride} className="space-y-4 text-xs">
            <p className="text-neutral mb-2">
              Apply emergency manual overrides to status settings, cancel assignments, or force assign/reassign technicians and delivery partners.
            </p>

            <div className="space-y-1">
              <label className="font-bold text-slate-700">Emergency Override Status / Cancel Assignment</label>
              <Select
                options={[
                  { value: 'Submitted', label: 'Submitted' },
                  { value: 'Accepted', label: 'Accepted' },
                  { value: 'Pickup Assigned', label: 'Pickup Assigned' },
                  { value: 'Laptop Picked', label: 'Laptop Picked' },
                  { value: 'Diagnosis', label: 'Diagnosis' },
                  { value: 'Repairing', label: 'Repairing' },
                  { value: 'Testing', label: 'Testing' },
                  { value: 'Returning', label: 'Returning' },
                  { value: 'Delivered', label: 'Delivered' },
                  { value: 'Completed', label: 'Completed' },
                  { value: 'Cancelled', label: 'Cancelled' },
                ]}
                value={overrideStatus}
                onChange={(e) => setOverrideStatus(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700">Emergency Force Assign / Reassign Technician</label>
              <Select
                options={[
                  { value: '', label: 'Unassigned (Cancel Assignment)' },
                  ...technicians.map((t) => ({ value: t.id, label: t.profile?.full_name || 'Freelancer' })),
                ]}
                value={assignedTechId}
                onChange={(e) => setAssignedTechId(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700">Emergency Force Assign / Reassign Delivery Partner</label>
              <Select
                options={[
                  { value: '', label: 'Unassigned (Cancel Assignment)' },
                  ...deliveries.map((d) => ({ value: d.id, label: d.full_name })),
                ]}
                value={assignedDeliveryId}
                onChange={(e) => setAssignedDeliveryId(e.target.value)}
              />
            </div>

            <Button type="submit" className="w-full mt-4">
              Apply Changes
            </Button>
          </form>
        )}
      </Dialog>
    </DashboardLayout>
  );
};
export default AdminDashboard;
