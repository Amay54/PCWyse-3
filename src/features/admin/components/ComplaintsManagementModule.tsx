/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState, useEffect } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Dialog } from '@/components/ui/Dialog';
import { supabase } from '@/lib/supabase';
import { auditEngine } from '@/utils/auditEngine';
import { toast } from '@/components/ui/Toast';

interface ComplaintsManagementModuleProps {
  adminUserId?: string;
  onRefresh?: () => void;
}

export const ComplaintsManagementModule: React.FC<ComplaintsManagementModuleProps> = ({
  adminUserId,
  onRefresh,
}) => {
  const [complaints, setComplaints] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');

  // Selected Complaint Inspection State
  const [selectedComplaint, setSelectedComplaint] = useState<any | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);

  // Form & Action States inside Inspection Modal
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [newPriority, setNewPriority] = useState('Medium');
  const [adminAction, setAdminAction] = useState<'Warning' | 'Suspend' | 'Revoke Verification' | 'Archive Account' | 'None'>('None');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    loadComplaints();
  }, []);

  const loadComplaints = async () => {
    setLoading(true);
    try {
      const { data, error } = await (supabase.from('customer_complaints') as any)
        .select(`
          *,
          customer:customer_id(full_name, email, phone_number),
          target_user:target_user_id(full_name, email, phone_number, role),
          repair:repair_id(brand, problem_category, repair_status)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setComplaints(data || []);
    } catch (err) {
      console.error('Failed to load customer complaints:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStatus = async (newStatus: 'Under Review' | 'Resolved' | 'Rejected') => {
    if (!selectedComplaint) return;
    if ((newStatus === 'Resolved' || newStatus === 'Rejected') && !resolutionNotes.trim()) {
      toast.error('Resolution notes are mandatory when resolving or rejecting a complaint.');
      return;
    }

    setIsSubmitting(true);
    try {
      const targetUserId = selectedComplaint.target_user_id;

      // 1. Execute Administrative Enforcement Action if selected
      if (adminAction !== 'None' && targetUserId) {
        if (adminAction === 'Warning') {
          await (supabase.from('notifications') as any).insert({
            user_id: targetUserId,
            title: '⚠️ Formal Administrative Warning Issued',
            message: `A formal warning has been issued regarding complaint #${selectedComplaint.id.slice(0, 8)}. Reason: ${resolutionNotes}`,
            notification_type: 'System',
            is_read: false,
          });
          toast.info(`Formal warning dispatched to user.`);
        } else if (adminAction === 'Suspend') {
          await (supabase.from('profiles') as any)
            .update({ account_status: 'Suspended', is_verified: false, updated_at: new Date().toISOString() })
            .eq('id', targetUserId);
          toast.warning(`Target user account suspended.`);
        } else if (adminAction === 'Revoke Verification') {
          await (supabase.from('profiles') as any)
            .update({ is_verified: false, account_status: 'Pending', updated_at: new Date().toISOString() })
            .eq('id', targetUserId);
          toast.warning(`Target user verification revoked.`);
        } else if (adminAction === 'Archive Account') {
          await (supabase.from('profiles') as any)
            .update({ is_archived: true, account_status: 'Archived', is_verified: false, updated_at: new Date().toISOString() })
            .eq('id', targetUserId);
          toast.info(`Target user account archived.`);
        }
      }

      // 2. Update Complaint record
      const updatePayload: any = {
        status: newStatus,
        priority: newPriority,
        resolution_notes: resolutionNotes,
        admin_action_taken: adminAction,
        assigned_admin_id: adminUserId || null,
        updated_at: new Date().toISOString(),
      };

      if (newStatus === 'Resolved') {
        updatePayload.resolved_at = new Date().toISOString();
      }

      const { error: compErr } = await (supabase.from('customer_complaints') as any)
        .update(updatePayload)
        .eq('id', selectedComplaint.id);

      if (compErr) throw compErr;

      // 3. Notify Customer
      await (supabase.from('notifications') as any).insert({
        user_id: selectedComplaint.customer_id,
        title: `Complaint #${selectedComplaint.id.slice(0, 8)} Updated: ${newStatus}`,
        message: `Your complaint "${selectedComplaint.title}" status is now: ${newStatus}. Resolution Notes: ${resolutionNotes || 'Under investigation.'}`,
        notification_type: 'System',
        is_read: false,
      });

      // 4. Audit Log
      await auditEngine.logAdminAction(`complaint_${newStatus.toLowerCase().replace(/ /g, '_')}`, selectedComplaint.id, {
        userId: adminUserId || 'admin',
        role: 'admin',
        metadata: {
          complaint_id: selectedComplaint.id,
          new_status: newStatus,
          admin_action: adminAction,
          notes: resolutionNotes,
        },
      });

      toast.success(`Complaint status updated to ${newStatus}.`);
      setShowDetailModal(false);
      loadComplaints();
      if (onRefresh) onRefresh();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update complaint.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredComplaints = complaints.filter((c) => {
    const searchMatch =
      c.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.description?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.customer?.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.target_type?.toLowerCase().includes(searchTerm.toLowerCase());

    if (!searchMatch) return false;
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    if (priorityFilter !== 'all' && c.priority !== priorityFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header & Filter Card */}
      <Card className="p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h3 className="font-extrabold text-base text-slate-800 dark:text-slate-100 flex items-center gap-2">
              🚨 Complaint Management Desk
              <span className="text-xs px-2 py-0.5 bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 font-bold rounded-full">
                {complaints.length} Total Complaints
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              Investigate customer disputes against Technicians, Delivery Partners, Repair Quality, Delays, or Payments.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            placeholder="Search by title, description, customer name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="text-xs"
          />

          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'Pending', label: '⏳ Pending' },
              { value: 'Under Review', label: '🔍 Under Review' },
              { value: 'Resolved', label: '✓ Resolved' },
              { value: 'Rejected', label: '✕ Rejected' },
            ]}
            className="text-xs"
          />

          <Select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Priorities' },
              { value: 'Low', label: '🟢 Low' },
              { value: 'Medium', label: '🟡 Medium' },
              { value: 'High', label: '🟠 High' },
              { value: 'Critical', label: '🔴 Critical' },
            ]}
            className="text-xs"
          />
        </div>
      </Card>

      {/* Complaints List Table */}
      <Card className="p-0 border-slate-200 dark:border-slate-800 overflow-hidden shadow-md bg-white dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">Complaint / Category</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Target Entity</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold text-slate-700 dark:text-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400 font-bold">
                    Loading complaints data...
                  </td>
                </tr>
              ) : filteredComplaints.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400 font-bold">
                    No complaints found matching criteria.
                  </td>
                </tr>
              ) : (
                filteredComplaints.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-extrabold text-slate-900 dark:text-white">{c.title}</p>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded">
                        Category: {c.target_type}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold">{c.customer?.full_name || 'Customer'}</p>
                      <p className="text-[10px] text-slate-400">{c.customer?.email}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold">{c.target_user?.full_name || 'N/A'}</p>
                      <p className="text-[10px] text-slate-400">{c.target_user?.role || c.target_type}</p>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                          c.priority === 'Critical'
                            ? 'bg-rose-100 text-rose-800'
                            : c.priority === 'High'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {c.priority || 'Medium'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                          c.status === 'Resolved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : c.status === 'Under Review'
                            ? 'bg-indigo-100 text-indigo-800'
                            : c.status === 'Rejected'
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-amber-100 text-amber-800 animate-pulse'
                        }`}
                      >
                        {c.status || 'Pending'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedComplaint(c);
                          setResolutionNotes(c.resolution_notes || '');
                          setNewPriority(c.priority || 'Medium');
                          setAdminAction(c.admin_action_taken || 'None');
                          setShowDetailModal(true);
                        }}
                        className="text-[11px] px-2.5 py-1 font-bold"
                      >
                        🔍 Inspect & Resolve
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Complaint Inspection & Resolution Modal */}
      {showDetailModal && selectedComplaint && (
        <Dialog
          isOpen={showDetailModal}
          onClose={() => setShowDetailModal(false)}
          title={`Complaint Desk: ${selectedComplaint.title} (#${selectedComplaint.id.slice(0, 8)})`}
        >
          <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1 text-xs">
            {/* Overview */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="font-extrabold text-slate-800 dark:text-slate-100 text-sm">
                    {selectedComplaint.title}
                  </h4>
                  <p className="text-slate-500 text-[11px]">
                    Filed by <strong>{selectedComplaint.customer?.full_name}</strong> ({selectedComplaint.customer?.email})
                  </p>
                </div>
                <span className="text-[10px] font-black px-2 py-0.5 bg-rose-100 text-rose-800 rounded">
                  Target: {selectedComplaint.target_type}
                </span>
              </div>

              <div className="p-2.5 bg-white dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-700 font-normal leading-relaxed text-slate-700 dark:text-slate-300">
                <p className="font-bold text-[10px] uppercase text-slate-400 mb-1">Detailed Dispute Description:</p>
                {selectedComplaint.description}
              </div>

              {/* Related Repair & Target Info */}
              <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                <div>
                  <span className="text-slate-400 block">Target User:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {selectedComplaint.target_user?.full_name || 'N/A'} ({selectedComplaint.target_user?.email || 'N/A'})
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Related Repair Request:</span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">
                    {selectedComplaint.repair?.brand ? `${selectedComplaint.repair.brand} (${selectedComplaint.repair.problem_category})` : 'N/A'}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Contact Options */}
            <div className="flex flex-wrap gap-2 p-3 bg-indigo-50/50 dark:bg-indigo-950/20 rounded-xl border border-indigo-200 dark:border-indigo-800">
              <span className="font-bold text-indigo-900 dark:text-indigo-300 text-[11px] w-full block">
                📞 Direct Contact Actions:
              </span>
              {selectedComplaint.customer?.phone_number && (
                <a
                  href={`tel:${selectedComplaint.customer.phone_number}`}
                  className="px-2.5 py-1 bg-white dark:bg-slate-800 border rounded text-[10px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50"
                >
                  📞 Call Customer ({selectedComplaint.customer.phone_number})
                </a>
              )}
              {selectedComplaint.target_user?.phone_number && (
                <a
                  href={`tel:${selectedComplaint.target_user.phone_number}`}
                  className="px-2.5 py-1 bg-white dark:bg-slate-800 border rounded text-[10px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50"
                >
                  📞 Call Target ({selectedComplaint.target_user.phone_number})
                </a>
              )}
            </div>

            {/* Admin Priority & Enforcement Action controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t pt-3">
              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300">Assign Complaint Priority</label>
                <Select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value)}
                  options={[
                    { value: 'Low', label: '🟢 Low Priority' },
                    { value: 'Medium', label: '🟡 Medium Priority' },
                    { value: 'High', label: '🟠 High Priority' },
                    { value: 'Critical', label: '🔴 Critical Priority' },
                  ]}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300">Administrative Enforcement Action</label>
                <Select
                  value={adminAction}
                  onChange={(e) => setAdminAction(e.target.value as any)}
                  options={[
                    { value: 'None', label: 'None (No penalty)' },
                    { value: 'Warning', label: '⚠️ Issue Formal Warning' },
                    { value: 'Suspend', label: '⏸ Suspend Target Account' },
                    { value: 'Revoke Verification', label: '🛡️ Revoke Verification Status' },
                    { value: 'Archive Account', label: '📦 Archive Target Account' },
                  ]}
                  className="text-xs"
                />
              </div>
            </div>

            {/* Resolution Notes */}
            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">
                Resolution / Investigation Notes (Mandatory)
              </label>
              <Textarea
                rows={3}
                placeholder="Describe resolution steps, investigation findings, and actions taken..."
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                className="text-xs"
              />
            </div>

            {/* Decision Status Buttons */}
            <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleUpdateStatus('Under Review')}
                disabled={isSubmitting}
              >
                🔍 Set Under Review
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => handleUpdateStatus('Rejected')}
                disabled={isSubmitting || !resolutionNotes.trim()}
              >
                ✕ Reject Complaint
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleUpdateStatus('Resolved')}
                disabled={isSubmitting || !resolutionNotes.trim()}
              >
                ✓ Resolve & Apply Action
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
};

export default ComplaintsManagementModule;
