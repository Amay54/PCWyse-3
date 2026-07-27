/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Dialog } from '@/components/ui/Dialog';
import { auditEngine } from '@/utils/auditEngine';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/Toast';

interface SupportCenterModuleProps {
  adminUserId?: string;
  repairs?: any[];
}

export const SupportCenterModule: React.FC<SupportCenterModuleProps> = ({
  adminUserId = '',
  repairs = [],
}) => {
  const [activeTab, setActiveTab] = useState<'all' | 'customer' | 'technician' | 'courier' | 'internal'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Selected Ticket Drawer / Modal
  const [selectedTicket, setSelectedTicket] = useState<any | null>(null);
  const [showDrawer, setShowDrawer] = useState(false);
  const [internalNoteInput, setInternalNoteInput] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);

  // Status/Priority Update Modal
  const [updateStatus, setUpdateStatus] = useState('');
  const [updatePriority, setUpdatePriority] = useState('');
  const [assignedAdmin, setAssignedAdmin] = useState(adminUserId);
  const [isUpdatingTicket, setIsUpdatingTicket] = useState(false);

  // Mock / Initial Support Tickets list generated from active repairs or fallback
  const [tickets, setTickets] = useState<any[]>(() => {
    return [
      {
        id: 'TICK-9081',
        category: 'customer',
        subject: 'Delayed pickup for repair #ORD-8492',
        repair_id: repairs[0]?.id || 'ORD-8492',
        customer_name: 'Aditi Yadav',
        priority: 'High',
        status: 'Open',
        assigned_admin: 'Admin User',
        created_at: new Date(Date.now() - 3600000 * 4).toISOString(),
        notes: [{ text: 'Assigned to logistics team to verify courier status.', time: new Date(Date.now() - 1800000).toISOString() }],
        timeline: [
          { event: 'Ticket Created', timestamp: new Date(Date.now() - 3600000 * 4).toISOString() },
          { event: 'Assigned to Admin', timestamp: new Date(Date.now() - 3600000 * 3).toISOString() },
        ],
      },
      {
        id: 'TICK-9082',
        category: 'technician',
        subject: 'Component spare part pricing mismatch',
        repair_id: repairs[1]?.id || 'ORD-8493',
        customer_name: 'Tech Express Lab',
        priority: 'Medium',
        status: 'In Progress',
        assigned_admin: 'Admin User',
        created_at: new Date(Date.now() - 3600000 * 24).toISOString(),
        notes: [{ text: 'Verified invoice copy with vendor list.', time: new Date(Date.now() - 3600000 * 12).toISOString() }],
        timeline: [
          { event: 'Ticket Created', timestamp: new Date(Date.now() - 3600000 * 24).toISOString() },
          { event: 'Investigation Started', timestamp: new Date(Date.now() - 3600000 * 12).toISOString() },
        ],
      },
      {
        id: 'TICK-9083',
        category: 'courier',
        subject: 'GPS simulation sync warning on transit sheet',
        repair_id: repairs[2]?.id || 'ORD-8494',
        customer_name: 'Rapid Courier Partner',
        priority: 'Low',
        status: 'Resolved',
        assigned_admin: 'System Admin',
        created_at: new Date(Date.now() - 3600000 * 48).toISOString(),
        notes: [{ text: 'Resolved via location accuracy recalibration.', time: new Date(Date.now() - 3600000 * 2).toISOString() }],
        timeline: [
          { event: 'Ticket Created', timestamp: new Date(Date.now() - 3600000 * 48).toISOString() },
          { event: 'Resolved by Admin', timestamp: new Date(Date.now() - 3600000 * 2).toISOString() },
        ],
      },
      {
        id: 'TICK-9084',
        category: 'internal',
        subject: 'Routine database index maintenance check',
        repair_id: 'N/A',
        customer_name: 'System Maintenance',
        priority: 'Critical',
        status: 'Closed',
        assigned_admin: 'Lead Admin',
        created_at: new Date(Date.now() - 3600000 * 72).toISOString(),
        notes: [{ text: 'Indexes updated cleanly.', time: new Date(Date.now() - 3600000 * 40).toISOString() }],
        timeline: [
          { event: 'Ticket Created', timestamp: new Date(Date.now() - 3600000 * 72).toISOString() },
          { event: 'Closed', timestamp: new Date(Date.now() - 3600000 * 40).toISOString() },
        ],
      },
    ];
  });

  // Filtered Tickets
  const filteredTickets = tickets.filter((t) => {
    const searchMatch =
      t.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.customer_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.repair_id || '').toLowerCase().includes(searchTerm.toLowerCase());

    if (!searchMatch) return false;

    if (activeTab !== 'all' && t.category !== activeTab) return false;
    if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;

    return true;
  });

  // Save Internal Admin Note
  const handleAddInternalNote = async () => {
    if (!selectedTicket || !internalNoteInput.trim()) return;
    setIsSavingNote(true);
    try {
      const newNote = {
        text: internalNoteInput.trim(),
        time: new Date().toISOString(),
        admin_id: adminUserId,
      };

      const updatedNotes = [...(selectedTicket.notes || []), newNote];

      setTickets((prev) =>
        prev.map((t) => (t.id === selectedTicket.id ? { ...t, notes: updatedNotes } : t))
      );

      setSelectedTicket((prev: any) => ({ ...prev, notes: updatedNotes }));

      await auditEngine.logAdminAction('add_ticket_note', selectedTicket.id, {
        userId: adminUserId,
        role: 'admin',
        metadata: { note: internalNoteInput.trim() },
      });

      toast.success('Internal note appended to ticket.');
      setInternalNoteInput('');
    } catch (err: any) {
      toast.error(err.message || 'Failed to save note.');
    } finally {
      setIsSavingNote(false);
    }
  };

  // Update Ticket Status / Priority / Assignee
  const handleUpdateTicket = async () => {
    if (!selectedTicket) return;
    setIsUpdatingTicket(true);
    try {
      const newStatus = updateStatus || selectedTicket.status;
      const newPriority = updatePriority || selectedTicket.priority;

      const newTimelineItem = {
        event: `Updated to ${newStatus} (${newPriority} Priority)`,
        timestamp: new Date().toISOString(),
      };

      const updatedTimeline = [...(selectedTicket.timeline || []), newTimelineItem];

      setTickets((prev) =>
        prev.map((t) =>
          t.id === selectedTicket.id
            ? {
                ...t,
                status: newStatus,
                priority: newPriority,
                assigned_admin: assignedAdmin || t.assigned_admin,
                timeline: updatedTimeline,
              }
            : t
        )
      );

      // Save notification to target user
      if (selectedTicket.customer_id) {
        await (supabase.from('notifications') as any).insert({
          user_id: selectedTicket.customer_id,
          title: `Support Ticket ${selectedTicket.id} Updated`,
          message: `Your ticket status is now: ${newStatus}. Priority: ${newPriority}`,
          notification_type: 'System',
          is_read: false,
        });
      }

      await auditEngine.logAdminAction('update_support_ticket', selectedTicket.id, {
        userId: adminUserId,
        role: 'admin',
        metadata: { status: newStatus, priority: newPriority },
      });

      toast.success(`Ticket ${selectedTicket.id} updated successfully.`);
      setShowDrawer(false);
    } catch (err: any) {
      toast.error(err.message || 'Ticket update failed.');
    } finally {
      setIsUpdatingTicket(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-Tab Navigation Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex gap-2 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {[
            { id: 'all', label: '🎫 All Complaints & Tickets' },
            { id: 'customer', label: '👥 Customer Complaints' },
            { id: 'technician', label: '🛠️ Technician Complaints' },
            { id: 'courier', label: '🚚 Courier Complaints' },
            { id: 'internal', label: '👑 Internal Admin Tickets' },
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
      </div>

      {/* Filter Bar */}
      <Card className="p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          <Input
            placeholder="Search Ticket ID, subject, customer..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="text-xs"
          />

          <Select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Priorities' },
              { value: 'Low', label: '🟢 Low Priority' },
              { value: 'Medium', label: '🔵 Medium Priority' },
              { value: 'High', label: '🟠 High Priority' },
              { value: 'Critical', label: '🚨 Critical Priority' },
            ]}
            className="text-xs"
          />

          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Ticket Statuses' },
              { value: 'Open', label: 'Open' },
              { value: 'In Progress', label: 'In Progress' },
              { value: 'Resolved', label: 'Resolved' },
              { value: 'Closed', label: 'Closed' },
            ]}
            className="text-xs"
          />
        </div>
      </Card>

      {/* Support Tickets Table */}
      <Card className="p-0 border-slate-200 dark:border-slate-800 overflow-hidden shadow-md bg-white dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">Ticket ID</th>
                <th className="py-3 px-4">Subject & Description</th>
                <th className="py-3 px-4">Raised By</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Assigned Admin</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold text-slate-700 dark:text-slate-200">
              {filteredTickets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 font-bold">
                    No support tickets match your filters.
                  </td>
                </tr>
              ) : (
                filteredTickets.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                      {t.id}
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <p className="font-bold text-slate-900 dark:text-slate-100">{t.subject}</p>
                      <p className="text-[10px] text-slate-400">Repair: #{t.repair_id}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold">{t.customer_name}</p>
                      <p className="text-[10px] text-slate-400 capitalize">{t.category} ticket</p>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                          t.priority === 'Critical'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 animate-pulse'
                            : t.priority === 'High'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {t.priority}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {t.status === 'Open' ? (
                        <span className="text-xs font-bold text-amber-600 dark:text-amber-400">⏳ Open</span>
                      ) : t.status === 'In Progress' ? (
                        <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">⚡ In Progress</span>
                      ) : t.status === 'Resolved' ? (
                        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">✓ Resolved</span>
                      ) : (
                        <span className="text-xs font-bold text-slate-400">🔒 Closed</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500 font-semibold">{t.assigned_admin}</td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedTicket(t);
                          setUpdateStatus(t.status);
                          setUpdatePriority(t.priority);
                          setShowDrawer(true);
                        }}
                        className="text-[11px] px-2 py-1"
                      >
                        👁️ Inspect & Manage
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Ticket Details & Management Drawer */}
      {showDrawer && selectedTicket && (
        <Dialog
          isOpen={showDrawer}
          onClose={() => setShowDrawer(false)}
          title={`Support Ticket: ${selectedTicket.id}`}
        >
          <div className="space-y-5 max-h-[75vh] overflow-y-auto pr-1 text-xs">
            {/* Header Banner */}
            <div className="bg-slate-900 text-white p-4 rounded-xl space-y-2">
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="text-base font-black text-indigo-300">{selectedTicket.subject}</h4>
                  <p className="text-slate-400">Raised By: {selectedTicket.customer_name} ({selectedTicket.category})</p>
                </div>
                <span className="px-2.5 py-1 rounded bg-slate-800 border border-slate-700 text-xs font-bold text-amber-400">
                  {selectedTicket.status}
                </span>
              </div>
              <p className="text-slate-300"><strong>Associated Repair:</strong> {selectedTicket.repair_id}</p>
            </div>

            {/* Quick Status / Priority / Assignee Updates */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300">Ticket Status</label>
                <Select
                  value={updateStatus}
                  onChange={(e) => setUpdateStatus(e.target.value)}
                  options={[
                    { value: 'Open', label: 'Open' },
                    { value: 'In Progress', label: 'In Progress' },
                    { value: 'Resolved', label: 'Resolved' },
                    { value: 'Closed', label: 'Closed' },
                  ]}
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300">Priority Level</label>
                <Select
                  value={updatePriority}
                  onChange={(e) => setUpdatePriority(e.target.value)}
                  options={[
                    { value: 'Low', label: '🟢 Low' },
                    { value: 'Medium', label: '🔵 Medium' },
                    { value: 'High', label: '🟠 High' },
                    { value: 'Critical', label: '🚨 Critical' },
                  ]}
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300">Assign Admin</label>
                <Select
                  value={assignedAdmin}
                  onChange={(e) => setAssignedAdmin(e.target.value)}
                  options={[
                    { value: adminUserId || 'admin-1', label: 'Primary Admin' },
                    { value: 'admin-2', label: 'Logistics Admin' },
                    { value: 'admin-3', label: 'Technical Admin' },
                  ]}
                />
              </div>
            </div>

            {/* Ticket Event Timeline */}
            <div className="space-y-2 border-t pt-3">
              <h4 className="font-extrabold text-slate-800 dark:text-slate-100 text-xs">📜 Immutable Ticket Event Timeline</h4>
              <div className="space-y-2 border-l-2 border-indigo-500 pl-3">
                {(selectedTicket.timeline || []).map((ev: any, idx: number) => (
                  <div key={idx} className="space-y-0.5">
                    <p className="font-bold text-slate-800 dark:text-slate-200">{ev.event}</p>
                    <p className="text-[10px] text-slate-400">{new Date(ev.timestamp).toLocaleString()}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Internal Admin Notes */}
            <div className="space-y-2 border-t pt-3">
              <h4 className="font-extrabold text-slate-800 dark:text-slate-100 text-xs">📝 Internal Admin Notes</h4>
              {(selectedTicket.notes || []).length === 0 ? (
                <p className="text-slate-400 italic">No internal notes added yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                  {(selectedTicket.notes || []).map((n: any, idx: number) => (
                    <div key={idx} className="p-2 bg-slate-100 dark:bg-slate-800 rounded text-[11px]">
                      <p className="font-semibold text-slate-800 dark:text-slate-200">{n.text}</p>
                      <p className="text-[9px] text-slate-400">{new Date(n.time).toLocaleString()}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <Input
                  placeholder="Add internal administrative note..."
                  value={internalNoteInput}
                  onChange={(e) => setInternalNoteInput(e.target.value)}
                  className="text-xs flex-1"
                />
                <Button size="sm" onClick={handleAddInternalNote} disabled={isSavingNote || !internalNoteInput.trim()}>
                  {isSavingNote ? 'Saving...' : 'Add Note'}
                </Button>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t pt-3">
              <Button variant="outline" size="sm" onClick={() => setShowDrawer(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleUpdateTicket} disabled={isUpdatingTicket}>
                {isUpdatingTicket ? 'Updating...' : 'Save Ticket Changes'}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
};

export default SupportCenterModule;
