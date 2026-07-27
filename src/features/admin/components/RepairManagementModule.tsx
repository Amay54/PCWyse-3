/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Dialog } from '@/components/ui/Dialog';
import { auditEngine } from '@/utils/auditEngine';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/Toast';

interface RepairManagementModuleProps {
  repairs: any[];
  technicians: any[];
  deliveries: any[];
  adminUserId: string;
  onRefresh: () => void;
}

export const RepairManagementModule: React.FC<RepairManagementModuleProps> = ({
  repairs,
  technicians,
  deliveries,
  adminUserId,
  onRefresh,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Detailed Modal State
  const [selectedRepair, setSelectedRepair] = useState<any | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [adminNoteInput, setAdminNoteInput] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);

  // Status Override Modal State
  const [showOverrideModal, setShowOverrideModal] = useState(false);
  const [overrideStatus, setOverrideStatus] = useState('');
  const [assignedTechId, setAssignedTechId] = useState('');
  const [assignedCourierId, setAssignedCourierId] = useState('');
  const [isSubmittingOverride, setIsSubmittingOverride] = useState(false);

  // Filter Repairs
  const filteredRepairs = repairs.filter((r) => {
    const searchStr = searchTerm.toLowerCase();
    const matchesSearch =
      r.id.toLowerCase().includes(searchStr) ||
      (r.brand || '').toLowerCase().includes(searchStr) ||
      (r.model || '').toLowerCase().includes(searchStr) ||
      (r.customer?.full_name || '').toLowerCase().includes(searchStr) ||
      (r.customer?.phone_number || '').includes(searchStr) ||
      (r.technician?.shop_name || '').toLowerCase().includes(searchStr) ||
      (r.repair_status || '').toLowerCase().includes(searchStr);

    if (!matchesSearch) return false;

    if (statusFilter === 'all') return true;
    if (statusFilter === 'Pending') return ['Requested', 'Pending', 'Submitted'].includes(r.repair_status);
    if (statusFilter === 'Assigned') return ['Assigned', 'Pickup Assigned'].includes(r.repair_status);
    if (statusFilter === 'Accepted') return r.repair_status === 'Accepted';
    if (statusFilter === 'Pickup') return ['Laptop Picked', 'Pickup OTP Verified', 'TravellingToTechnician'].includes(r.repair_status);
    if (statusFilter === 'Repair') return ['Diagnosis', 'Testing', 'Repaired', 'Awaiting Repair'].includes(r.repair_status);
    if (statusFilter === 'Delivery') return ['Ready for Delivery', 'Returning', 'ReachedCustomerForDelivery'].includes(r.repair_status);
    if (statusFilter === 'Completed') return r.repair_status === 'Completed';
    if (statusFilter === 'Cancelled') return r.repair_status === 'Cancelled';

    return true;
  });

  // Sort by newest
  const sortedRepairs = [...filteredRepairs].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  const totalPages = Math.ceil(sortedRepairs.length / itemsPerPage) || 1;
  const paginatedRepairs = sortedRepairs.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // Save Admin Note
  const handleSaveAdminNote = async () => {
    if (!selectedRepair || !adminNoteInput.trim()) return;
    setIsSavingNote(true);
    try {
      const existingNotes = selectedRepair.admin_notes || [];
      const updatedNotes = [
        ...existingNotes,
        {
          note: adminNoteInput.trim(),
          timestamp: new Date().toISOString(),
          admin_id: adminUserId,
        },
      ];

      const { error } = await (supabase.from('repair_requests') as any)
        .update({ admin_notes: updatedNotes, updated_at: new Date().toISOString() })
        .eq('id', selectedRepair.id);

      if (error) throw error;

      await auditEngine.logAdminAction('add_repair_note', selectedRepair.id, {
        userId: adminUserId,
        role: 'admin',
        metadata: { note: adminNoteInput.trim() },
      });

      toast.success('Admin note saved.');
      setAdminNoteInput('');
      setSelectedRepair((prev: any) => ({ ...prev, admin_notes: updatedNotes }));
      onRefresh();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save note.');
    } finally {
      setIsSavingNote(false);
    }
  };

  // Status Override & Manual Assignment
  const handleApplyOverride = async () => {
    if (!selectedRepair) return;
    setIsSubmittingOverride(true);
    try {
      const updatePayload: any = { updated_at: new Date().toISOString() };
      if (overrideStatus) updatePayload.repair_status = overrideStatus;
      if (assignedTechId) updatePayload.technician_id = assignedTechId;
      if (assignedCourierId) {
        updatePayload.delivery_partner_id = assignedCourierId;
        updatePayload.delivery_assignment_status = 'Assigned';

        // 1. Reset courier profile status to Available & Online so courier receives notifications & offers
        await (supabase.from('delivery_partner_profiles') as any)
          .update({
            current_status: 'Available',
            availability: 'Online',
            updated_at: new Date().toISOString()
          })
          .eq('id', assignedCourierId);

        // 2. Create active pending delivery offer for courier
        await (supabase.from('delivery_offers') as any).insert({
          repair_request_id: selectedRepair.id,
          delivery_partner_id: assignedCourierId,
          status: 'Pending',
          expires_at: new Date(Date.now() + 30 * 60000).toISOString()
        });

        // 3. Create or update delivery assignment
        const { data: existingAssignment } = await (supabase.from('delivery_assignments') as any)
          .select('id')
          .eq('repair_request_id', selectedRepair.id)
          .maybeSingle();

        if (existingAssignment) {
          await (supabase.from('delivery_assignments') as any)
            .update({
              delivery_partner_id: assignedCourierId,
              status: 'Assigned',
              updated_at: new Date().toISOString()
            })
            .eq('id', existingAssignment.id);
        } else {
          await (supabase.from('delivery_assignments') as any).insert({
            repair_request_id: selectedRepair.id,
            delivery_partner_id: assignedCourierId,
            status: 'Assigned',
            pickup_otp: '123456',
            delivery_otp: '654321'
          });
        }

        // 4. Insert notification directly for assigned courier user_id
        await (supabase.from('notifications') as any).insert({
          user_id: assignedCourierId,
          repair_id: selectedRepair.id,
          title: 'New Dispatch Assignment',
          message: `Admin assigned you to delivery for ${selectedRepair.brand} ${selectedRepair.model}. Response required. [Repair ID: ${selectedRepair.id.slice(0, 8)}]`,
          notification_type: 'System',
          priority: 'High',
          is_read: false
        });
      }

      const { error } = await (supabase.from('repair_requests') as any)
        .update(updatePayload)
        .eq('id', selectedRepair.id);

      if (error) throw error;

      // Immutable Status History Log
      await (supabase.from('repair_status_history') as any).insert({
        repair_request_id: selectedRepair.id,
        status: overrideStatus || selectedRepair.repair_status,
        remarks: `Manual Administrative Intervention by Admin. Override status: ${overrideStatus || 'Unchanged'}.`,
        changed_by: adminUserId,
      });

      await auditEngine.logAdminAction('override_repair_status', selectedRepair.id, {
        userId: adminUserId,
        role: 'admin',
        metadata: { overrideStatus, assignedTechId, assignedCourierId },
      });

      toast.success(`Repair #${selectedRepair.id.slice(0, 8)} updated successfully.`);
      setShowOverrideModal(false);
      setShowDetailModal(false);
      onRefresh();
    } catch (err: any) {
      toast.error(err.message || 'Failed to override repair.');
    } finally {
      setIsSubmittingOverride(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Filter Card */}
      <Card className="p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h3 className="font-extrabold text-base text-slate-800 dark:text-slate-100">🛠️ Global Repair Management</h3>
            <p className="text-xs text-slate-400">Inspect, filter, and override all system repair orders in real-time</p>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const headers = ['Repair ID', 'Customer', 'Brand', 'Model', 'Problem', 'Status', 'Price', 'Created At'];
                const rows = sortedRepairs.map((r) => [
                  r.id,
                  `"${r.customer?.full_name || ''}"`,
                  r.brand,
                  r.model,
                  `"${r.problem_category || ''}"`,
                  r.repair_status,
                  r.estimated_price,
                  new Date(r.created_at).toLocaleString(),
                ]);
                const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
                const link = document.createElement('a');
                link.href = encodeURI(csvContent);
                link.download = `PCWyse_Repairs_${new Date().toISOString().slice(0, 10)}.csv`;
                link.click();
              }}
              className="text-xs font-bold"
            >
              📥 Export CSV ({sortedRepairs.length})
            </Button>
          </div>
        </div>

        {/* Filters Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          <Input
            placeholder="Search by Repair ID, Customer, Tech, Device..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="text-xs"
          />

          <Select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            options={[
              { value: 'all', label: 'All Lifecycle Stages' },
              { value: 'Pending', label: 'Pending / Requested' },
              { value: 'Assigned', label: 'Assigned' },
              { value: 'Accepted', label: 'Accepted by Tech' },
              { value: 'Pickup', label: 'In Pickup Transit' },
              { value: 'Repair', label: 'Under Diagnosis / Repair' },
              { value: 'Delivery', label: 'In Return Delivery' },
              { value: 'Completed', label: 'Completed' },
              { value: 'Cancelled', label: 'Cancelled' },
            ]}
            className="text-xs"
          />
        </div>
      </Card>

      {/* Repairs Table */}
      <Card className="p-0 border-slate-200 dark:border-slate-800 overflow-hidden shadow-md bg-white dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">Order ID</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Device Info</th>
                <th className="py-3 px-4">Technician</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Price</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold text-slate-700 dark:text-slate-200">
              {paginatedRepairs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 font-bold">
                    No repairs match your filters.
                  </td>
                </tr>
              ) : (
                paginatedRepairs.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                      #{r.id.slice(0, 8)}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-900 dark:text-slate-100">{r.customer?.full_name || 'N/A'}</p>
                      <p className="text-[10px] text-slate-400">{r.customer?.phone_number || ''}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold text-indigo-600 dark:text-indigo-400">{r.brand} {r.model}</p>
                      <p className="text-[10px] text-slate-400">{r.problem_category || r.problem_description}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold">{r.technician?.shop_name || 'Unassigned'}</p>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={r.repair_status} type="repair" />
                    </td>
                    <td className="py-3 px-4 font-extrabold text-emerald-600 dark:text-emerald-400">
                      ₹{r.estimated_price || 0}
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedRepair(r);
                          setShowDetailModal(true);
                        }}
                        className="text-[11px] px-2 py-1"
                      >
                        👁️ Inspect
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          setSelectedRepair(r);
                          setOverrideStatus(r.repair_status);
                          setAssignedTechId(r.technician_id || '');
                          setAssignedCourierId(r.delivery_partner_id || '');
                          setShowOverrideModal(true);
                        }}
                        className="text-[11px] px-2 py-1 font-bold"
                      >
                        ⚡ Override
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 text-xs">
          <span className="text-slate-500 font-semibold">
            Showing {paginatedRepairs.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to{' '}
            {Math.min(currentPage * itemsPerPage, sortedRepairs.length)} of {sortedRepairs.length} repairs
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
              className="text-xs"
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
              className="text-xs"
            >
              Next
            </Button>
          </div>
        </div>
      </Card>

      {/* Deep-Dive Inspection Drawer / Modal */}
      {showDetailModal && selectedRepair && (
        <Dialog
          isOpen={showDetailModal}
          onClose={() => setShowDetailModal(false)}
          title={`Repair Inspection: #${selectedRepair.id.slice(0, 8)}`}
        >
          <div className="space-y-5 max-h-[75vh] overflow-y-auto pr-1 text-xs">
            {/* Overview Banner */}
            <div className="bg-slate-900 text-white p-4 rounded-xl space-y-2">
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="text-base font-black text-indigo-300">
                    {selectedRepair.brand} {selectedRepair.model}
                  </h4>
                  <p className="text-slate-400">Order ID: {selectedRepair.id}</p>
                </div>
                <StatusBadge status={selectedRepair.repair_status} type="repair" />
              </div>
              <p className="text-slate-300"><strong>Problem:</strong> {selectedRepair.problem_description || selectedRepair.problem_category}</p>
            </div>

            {/* Stakeholders Info Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Customer */}
              <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                <p className="font-extrabold text-slate-400 uppercase text-[10px] mb-1">👤 Customer</p>
                <p className="font-bold text-slate-800 dark:text-slate-100">{selectedRepair.customer?.full_name || 'N/A'}</p>
                <p className="text-slate-500">{selectedRepair.customer?.phone_number}</p>
                <p className="text-slate-500">{selectedRepair.pickup_address?.address_line || ''}</p>
              </div>

              {/* Technician */}
              <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                <p className="font-extrabold text-slate-400 uppercase text-[10px] mb-1">🛠️ Technician Lab</p>
                <p className="font-bold text-slate-800 dark:text-slate-100">{selectedRepair.technician?.shop_name || 'Unassigned'}</p>
                <p className="text-slate-500">{selectedRepair.technician?.shop_address}</p>
              </div>

              {/* Courier */}
              <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                <p className="font-extrabold text-slate-400 uppercase text-[10px] mb-1">🚚 Delivery Courier</p>
                <p className="font-bold text-slate-800 dark:text-slate-100">
                  {selectedRepair.delivery_partner_id ? `Partner ID: #${selectedRepair.delivery_partner_id.slice(0, 8)}` : 'Unassigned'}
                </p>
                <p className="text-slate-500">Service Flow: {selectedRepair.service_flow || 'N/A'}</p>
              </div>
            </div>

            {/* OTP Security Logs */}
            <div className="bg-amber-50 dark:bg-amber-950/40 p-3 rounded-lg border border-amber-200 dark:border-amber-800 space-y-1.5">
              <h4 className="font-extrabold text-amber-900 dark:text-amber-300 text-xs">🔒 OTP Verification Logs</h4>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <p><strong>Pickup OTP Hash:</strong> {selectedRepair.pickup_otp ? '✅ Generated (SHA-256 Hashed)' : 'Pending'}</p>
                <p><strong>Delivery OTP Hash:</strong> {selectedRepair.delivery_otp ? '✅ Generated (SHA-256 Hashed)' : 'Pending'}</p>
              </div>
            </div>

            {/* Internal Admin Notes */}
            <div className="space-y-2 border-t pt-3">
              <h4 className="font-extrabold text-slate-800 dark:text-slate-100 text-xs">📝 Internal Admin Notes</h4>
              {selectedRepair.admin_notes && selectedRepair.admin_notes.length > 0 ? (
                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                  {selectedRepair.admin_notes.map((n: any, idx: number) => (
                    <div key={idx} className="p-2 bg-slate-100 dark:bg-slate-800 rounded text-[11px]">
                      <p className="font-semibold text-slate-800 dark:text-slate-200">{n.note}</p>
                      <p className="text-[9px] text-slate-400">{new Date(n.timestamp).toLocaleString()}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-400 italic text-[11px]">No internal admin notes recorded yet.</p>
              )}

              <div className="flex gap-2">
                <Input
                  placeholder="Add administrative internal note..."
                  value={adminNoteInput}
                  onChange={(e) => setAdminNoteInput(e.target.value)}
                  className="text-xs flex-1"
                />
                <Button size="sm" onClick={handleSaveAdminNote} disabled={isSavingNote || !adminNoteInput.trim()}>
                  {isSavingNote ? 'Saving...' : 'Add Note'}
                </Button>
              </div>
            </div>
          </div>
        </Dialog>
      )}

      {/* Status Override Modal */}
      {showOverrideModal && selectedRepair && (
        <Dialog
          isOpen={showOverrideModal}
          onClose={() => setShowOverrideModal(false)}
          title={`Override Repair: #${selectedRepair.id.slice(0, 8)}`}
        >
          <div className="space-y-4 text-xs">
            <div className="bg-rose-50 dark:bg-rose-950/40 p-3 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-300">
              ⚠️ <strong>Warning:</strong> Manual intervention bypasses normal state transitions. All changes are logged into the immutable audit trail.
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Target Repair Status</label>
              <Select
                value={overrideStatus}
                onChange={(e) => setOverrideStatus(e.target.value)}
                options={[
                  { value: 'Requested', label: 'Requested' },
                  { value: 'Pickup Assigned', label: 'Pickup Assigned' },
                  { value: 'Laptop Picked', label: 'Laptop Picked' },
                  { value: 'Diagnosis', label: 'Diagnosis' },
                  { value: 'Testing', label: 'Testing' },
                  { value: 'Ready for Delivery', label: 'Ready for Delivery' },
                  { value: 'Returning', label: 'Returning' },
                  { value: 'Completed', label: 'Completed' },
                  { value: 'Cancelled', label: 'Cancelled' },
                ]}
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Assign Technician</label>
              <Select
                value={assignedTechId}
                onChange={(e) => setAssignedTechId(e.target.value)}
                options={[
                  { value: '', label: '-- Unassigned --' },
                  ...technicians.map((t) => ({
                    value: t.id,
                    label: `${t.shop_name} (${t.profile?.full_name || 'Tech'})`,
                  })),
                ]}
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Assign Delivery Courier</label>
              <Select
                value={assignedCourierId}
                onChange={(e) => setAssignedCourierId(e.target.value)}
                options={[
                  { value: '', label: '-- Unassigned --' },
                  ...deliveries.map((d) => ({
                    value: d.id,
                    label: `${d.profile?.full_name || 'Courier'} (${d.vehicle_type || 'Vehicle'})`,
                  })),
                ]}
              />
            </div>

            <div className="flex justify-end gap-2 border-t pt-3">
              <Button variant="outline" size="sm" onClick={() => setShowOverrideModal(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleApplyOverride} disabled={isSubmittingOverride}>
                {isSubmittingOverride ? 'Updating...' : 'Confirm Override'}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
};

export default RepairManagementModule;
