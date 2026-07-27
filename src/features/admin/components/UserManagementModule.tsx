/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Dialog } from '@/components/ui/Dialog';
import { auditEngine } from '@/utils/auditEngine';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/Toast';

const cn = (...classes: (string | boolean | undefined | null)[]) => classes.filter(Boolean).join(' ');

interface UserManagementModuleProps {
  users: any[];
  technicianProfiles: any[];
  deliveryProfiles: any[];
  repairs: any[];
  adminUserId: string;
  onRefresh: () => void;
}

export const UserManagementModule: React.FC<UserManagementModuleProps> = ({
  users,
  technicianProfiles,
  deliveryProfiles,
  repairs,
  adminUserId,
  onRefresh,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'customer' | 'technician' | 'delivery_partner' | 'admin'>('customer');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [verificationFilter, setVerificationFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'created_at' | 'full_name'>('created_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Selected Profile for Drawer/Modal
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);

  // Filtered list by role (exclude soft-deleted users)
  const roleUsers = users.filter((u) => u.role === activeSubTab && (u.account_status || '').toLowerCase() !== 'deleted');

  const filteredUsers = roleUsers.filter((u) => {
    const searchMatch =
      (u.full_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.phone_number || '').includes(searchTerm);

    const statusMatch =
      statusFilter === 'all'
        ? true
        : statusFilter === 'active'
        ? u.account_status !== 'suspended'
        : u.account_status === 'suspended';

    const verificationMatch =
      verificationFilter === 'all'
        ? true
        : verificationFilter === 'verified'
        ? u.is_verified === true
        : u.is_verified === false;

    return searchMatch && statusMatch && verificationMatch;
  });

  // Sorting
  const sortedUsers = [...filteredUsers].sort((a, b) => {
    if (sortBy === 'full_name') {
      const valA = (a.full_name || '').toLowerCase();
      const valB = (b.full_name || '').toLowerCase();
      return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
    }
    const dateA = new Date(a.created_at || 0).getTime();
    const dateB = new Date(b.created_at || 0).getTime();
    return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
  });

  // Pagination
  const totalPages = Math.ceil(sortedUsers.length / itemsPerPage) || 1;
  const paginatedUsers = sortedUsers.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // Suspension Modal State
  const [targetSuspendUser, setTargetSuspendUser] = useState<any | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [isSubmittingSuspend, setIsSubmittingSuspend] = useState(false);

  const handleOpenSuspendModal = (user: any) => {
    const isCurrentlySuspended = (user.account_status || '').toLowerCase() === 'suspended';
    if (isCurrentlySuspended) {
      handleExecuteUnsuspend(user);
    } else {
      setTargetSuspendUser(user);
      setSuspendReason('');
    }
  };

  const handleExecuteUnsuspend = async (user: any) => {
    try {
      const { data: updatedProfiles, error: profileErr } = await (supabase.from('profiles') as any)
        .update({ account_status: 'Active', updated_at: new Date().toISOString() })
        .eq('id', user.id)
        .select();

      if (profileErr) throw profileErr;
      if (!updatedProfiles || updatedProfiles.length === 0) {
        throw new Error('Update blocked by RLS or no rows matched.');
      }

      if (user.role === 'technician') {
        const { error: techErr } = await (supabase.from('technician_profiles') as any)
          .update({ availability_status: 'Available', updated_at: new Date().toISOString() })
          .eq('profile_id', user.id)
          .select();
        if (techErr) console.error('Failed to update technician_profiles availability:', techErr);
      } else if (user.role === 'delivery_partner') {
        const { error: dpErr } = await (supabase.from('delivery_partner_profiles') as any)
          .update({ availability: 'Available', updated_at: new Date().toISOString() })
          .eq('id', user.id)
          .select();
        if (dpErr) console.error('Failed to update delivery_partner_profiles availability:', dpErr);
      }

      await auditEngine.logAdminAction('User Activated', user.id, {
        userId: adminUserId,
        role: 'admin',
        metadata: { target_email: user.email, target_role: user.role }
      });

      await (supabase.from('notifications') as any).insert({
        user_id: user.id,
        title: 'Account Unsuspended',
        message: 'Your PCWyse account has been reactivated by administrator. Privileges restored.',
        notification_type: 'System',
        is_read: false
      });

      toast.success(`${user.full_name || user.email} has been activated.`);
      onRefresh();
    } catch (err: any) {
      toast.error(err.message || 'Failed to activate user.');
    }
  };

  const handleExecuteSuspend = async () => {
    if (!targetSuspendUser) return;
    if (!suspendReason.trim()) {
      toast.error('A mandatory suspension reason is required.');
      return;
    }

    setIsSubmittingSuspend(true);
    try {
      // 1. Update profiles table with .select() and strict row validation
      const { data: updatedProfiles, error: profileErr } = await (supabase.from('profiles') as any)
        .update({
          account_status: 'Suspended',
          updated_at: new Date().toISOString()
        })
        .eq('id', targetSuspendUser.id)
        .select();

      if (profileErr) throw profileErr;
      if (!updatedProfiles || updatedProfiles.length === 0) {
        throw new Error('Update blocked by RLS or no rows matched.');
      }

      // 2. Update role-specific profile status with .select()
      if (targetSuspendUser.role === 'technician') {
        const { error: techErr } = await (supabase.from('technician_profiles') as any)
          .update({
            availability_status: 'Offline',
            updated_at: new Date().toISOString()
          })
          .eq('profile_id', targetSuspendUser.id)
          .select();
        if (techErr) console.error('Failed to update technician_profiles availability:', techErr);
      } else if (targetSuspendUser.role === 'delivery_partner') {
        const { error: dpErr } = await (supabase.from('delivery_partner_profiles') as any)
          .update({
            availability: 'Offline',
            updated_at: new Date().toISOString()
          })
          .eq('id', targetSuspendUser.id)
          .select();
        if (dpErr) console.error('Failed to update delivery_partner_profiles availability:', dpErr);
      }

      // 3. Log Audit Action
      await auditEngine.logAdminAction('User Suspended', targetSuspendUser.id, {
        userId: adminUserId,
        role: 'admin',
        metadata: {
          target_email: targetSuspendUser.email,
          target_role: targetSuspendUser.role,
          reason: suspendReason.trim()
        }
      });

      // 4. Send Notification to User
      await (supabase.from('notifications') as any).insert({
        user_id: targetSuspendUser.id,
        title: 'Account Suspended',
        message: `Your PCWyse account has been suspended by an administrator. Reason: ${suspendReason.trim()}`,
        notification_type: 'Emergency',
        is_read: false
      });

      toast.success(`${targetSuspendUser.full_name || targetSuspendUser.email} is now Suspended.`);
      setTargetSuspendUser(null);
      setSuspendReason('');
      onRefresh();
    } catch (err: any) {
      toast.error(err.message || 'Failed to suspend user.');
    } finally {
      setIsSubmittingSuspend(false);
    }
  };

  const handleResetPassword = async (user: any) => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;

      await auditEngine.logAdminAction('reset_password_request', user.id, {
        userId: adminUserId,
        role: 'admin',
        metadata: { target_email: user.email }
      });

      toast.success(`Password reset link dispatched to ${user.email}.`);
    } catch (err: any) {
      toast.error(err.message || 'Password reset request failed.');
    }
  };

  const handleDeleteUser = async (user: any) => {
    if (!window.confirm(`Are you sure you want to delete ${user.full_name || user.email}? This action will remove the user from active management.`)) {
      return;
    }
    try {
      // 1. Check if historical records exist in repairs or payments
      const { count: repairCount } = await (supabase.from('repair_requests') as any)
        .select('id', { count: 'exact', head: true })
        .or(`customer_id.eq.${user.id},technician_id.eq.${user.id}`);

      const { count: paymentCount } = await (supabase.from('payments') as any)
        .select('id', { count: 'exact', head: true })
        .eq('customer_id', user.id);

      const hasHistory = (repairCount && repairCount > 0) || (paymentCount && paymentCount > 0);

      if (hasHistory) {
        // Soft delete user to preserve historical data integrity
        const { data: updatedProfiles, error: softErr } = await (supabase.from('profiles') as any)
          .update({
            account_status: 'Deleted',
            deleted_at: new Date().toISOString(),
            deleted_by: adminUserId,
            updated_at: new Date().toISOString()
          })
          .eq('id', user.id)
          .select();

        if (softErr) throw softErr;
        if (!updatedProfiles || updatedProfiles.length === 0) {
          throw new Error('Update blocked by RLS or no rows matched.');
        }

        // Set role-specific status to Offline
        if (user.role === 'technician') {
          await (supabase.from('technician_profiles') as any)
            .update({ availability_status: 'Offline', updated_at: new Date().toISOString() })
            .eq('profile_id', user.id)
            .select();
        } else if (user.role === 'delivery_partner') {
          await (supabase.from('delivery_partner_profiles') as any)
            .update({ availability: 'Offline', updated_at: new Date().toISOString() })
            .eq('id', user.id)
            .select();
        }

        await auditEngine.logAdminAction('User Soft Deleted', user.id, {
          userId: adminUserId,
          role: 'admin',
          metadata: { target_email: user.email, target_role: user.role }
        });

        toast.success(`User ${user.full_name || user.email} soft deleted. Historical records preserved.`);
      } else {
        // Fresh user: Remove sub-profile records first, then hard delete profile
        if (user.role === 'technician') {
          await (supabase.from('technician_profiles') as any).delete().eq('profile_id', user.id);
        } else if (user.role === 'delivery_partner') {
          await (supabase.from('delivery_partner_profiles') as any).delete().eq('id', user.id);
        }

        const { data: deletedRows, error: hardErr } = await (supabase.from('profiles') as any)
          .delete()
          .eq('id', user.id)
          .select();

        if (hardErr || !deletedRows || deletedRows.length === 0) {
          // Hard delete failed (e.g. FK constraint or RLS) -> Fallback to soft delete
          const { data: softFallback, error: fallbackErr } = await (supabase.from('profiles') as any)
            .update({
              account_status: 'Deleted',
              deleted_at: new Date().toISOString(),
              deleted_by: adminUserId,
              updated_at: new Date().toISOString()
            })
            .eq('id', user.id)
            .select();

          if (fallbackErr) throw fallbackErr;
          if (!softFallback || softFallback.length === 0) {
            throw new Error('User deletion blocked by RLS or foreign key constraints.');
          }

          toast.success(`User ${user.full_name || user.email} soft deleted.`);
        } else {
          toast.success(`User ${user.full_name || user.email} permanently deleted.`);
        }

        await auditEngine.logAdminAction('User Deleted', user.id, {
          userId: adminUserId,
          role: 'admin',
          metadata: { target_email: user.email, target_role: user.role }
        });
      }

      onRefresh();
    } catch (err: any) {
      toast.error(err.message || 'User deletion failed.');
    }
  };

  const handleExportCSV = () => {
    const headers = ['ID', 'Full Name', 'Email', 'Phone', 'Role', 'Status', 'Verified', 'Created At'];
    const rows = sortedUsers.map(u => [
      u.id,
      `"${u.full_name || ''}"`,
      u.email,
      u.phone_number || '',
      u.role,
      u.account_status || 'active',
      u.is_verified ? 'Yes' : 'No',
      new Date(u.created_at).toLocaleString()
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `PCWyse_Users_${activeSubTab}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    auditEngine.logAdminAction('export_users_csv', activeSubTab, {
      userId: adminUserId,
      role: 'admin',
      metadata: { count: sortedUsers.length }
    });
  };

  // Profile Drawer Data Resolver
  const getUserProfileDetails = (user: any) => {
    if (!user) return null;
    let extraProfile: any = null;
    let userRepairs: any[] = [];
    let totalRevenueGenerated = 0;

    if (user.role === 'technician') {
      extraProfile = technicianProfiles.find(t => t.profile_id === user.id);
      userRepairs = repairs.filter(r => r.technician_id === extraProfile?.id);
    } else if (user.role === 'delivery_partner') {
      extraProfile = deliveryProfiles.find(d => d.id === user.id);
      userRepairs = repairs.filter(r => r.delivery_partner_id === user.id);
    } else if (user.role === 'customer') {
      userRepairs = repairs.filter(r => r.customer_id === user.id);
    }

    userRepairs.forEach(r => {
      if (r.repair_status === 'Completed') {
        totalRevenueGenerated += Number(r.estimated_price || 0);
      }
    });

    return {
      extraProfile,
      userRepairs,
      totalRevenueGenerated
    };
  };

  return (
    <div className="space-y-6">
      {/* Sub-Tab Navigation Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex gap-2 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {[
            { id: 'customer', label: '👥 Customers', count: users.filter(u => u.role === 'customer').length },
            { id: 'technician', label: '🛠️ Technicians', count: users.filter(u => u.role === 'technician').length },
            { id: 'delivery_partner', label: '🚚 Delivery Partners', count: users.filter(u => u.role === 'delivery_partner').length },
            { id: 'admin', label: '👑 Admins', count: users.filter(u => u.role === 'admin').length },
          ].map((tab) => (
            <Button
              key={tab.id}
              variant={activeSubTab === tab.id ? 'primary' : 'outline'}
              size="sm"
              onClick={() => {
                setActiveSubTab(tab.id as any);
                setCurrentPage(1);
              }}
              className="text-xs font-bold whitespace-nowrap"
            >
              {tab.label} ({tab.count})
            </Button>
          ))}
        </div>

        <Button size="sm" variant="outline" onClick={handleExportCSV} className="text-xs font-bold">
          📥 Export CSV ({sortedUsers.length})
        </Button>
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          <Input
            placeholder="Search by name, email, phone..."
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
              { value: 'all', label: 'All Statuses' },
              { value: 'active', label: 'Active Only' },
              { value: 'suspended', label: 'Suspended Only' },
            ]}
            className="text-xs"
          />

          <Select
            value={verificationFilter}
            onChange={(e) => {
              setVerificationFilter(e.target.value);
              setCurrentPage(1);
            }}
            options={[
              { value: 'all', label: 'All Verification States' },
              { value: 'verified', label: 'Verified Only' },
              { value: 'unverified', label: 'Unverified / Pending' },
            ]}
            className="text-xs"
          />

          <div className="flex gap-2">
            <Select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              options={[
                { value: 'created_at', label: 'Sort by Date' },
                { value: 'full_name', label: 'Sort by Name' },
              ]}
              className="text-xs flex-1"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
              className="text-xs px-3 font-bold"
            >
              {sortOrder === 'asc' ? '↑' : '↓'}
            </Button>
          </div>
        </div>
      </Card>

      {/* User Records Table */}
      <Card className="p-0 border-slate-200 dark:border-slate-800 overflow-hidden shadow-md bg-white dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Verification</th>
                <th className="py-3 px-4">Account Status</th>
                <th className="py-3 px-4">Joined Date</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold text-slate-700 dark:text-slate-200">
              {paginatedUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 font-bold">
                    No matching users found.
                  </td>
                </tr>
              ) : (
                paginatedUsers.map((u) => {
                  const isSuspended = (u.account_status || '').toLowerCase() === 'suspended';
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900 dark:text-white">{u.full_name || 'N/A'}</p>
                        <p className="text-[10px] font-mono text-slate-400">ID: {u.id.slice(0, 8)}...</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-800 dark:text-slate-300">{u.email}</p>
                        <p className="text-[10px] text-slate-400">{u.phone_number || 'No phone'}</p>
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="secondary" className="capitalize text-[10px] font-bold">
                          {u.role}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        {u.is_verified ? (
                          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">✓ Verified</span>
                        ) : (
                          <span className="text-xs font-bold text-amber-600 dark:text-amber-400">⏳ Pending</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {isSuspended ? (
                          <span className="text-xs font-bold text-rose-600 dark:text-rose-400">🔴 Suspended</span>
                        ) : (
                          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">🟢 Active</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-500 dark:text-slate-400">
                        {new Date(u.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelectedUser(u);
                            setShowProfileModal(true);
                          }}
                          className="text-[11px] px-2 py-1"
                        >
                          👁️ Profile
                        </Button>
                        <Button
                          size="sm"
                          variant={isSuspended ? 'primary' : 'danger'}
                          onClick={() => handleOpenSuspendModal(u)}
                          className="text-[11px] px-2 py-1 font-bold"
                        >
                          {isSuspended ? 'Activate' : 'Suspend'}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleResetPassword(u)}
                          className="text-[11px] px-2 py-1"
                        >
                          🔑 Reset
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => handleDeleteUser(u)}
                          className="text-[11px] px-2 py-1 opacity-80 hover:opacity-100"
                        >
                          🗑️
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 text-xs">
          <span className="text-slate-500 font-semibold">
            Showing {paginatedUsers.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to{' '}
            {Math.min(currentPage * itemsPerPage, sortedUsers.length)} of {sortedUsers.length} entries
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              className="text-xs"
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              className="text-xs"
            >
              Next
            </Button>
          </div>
        </div>
      </Card>

      {/* User Profile Detail Modal */}
      {showProfileModal && selectedUser && (() => {
        const details = getUserProfileDetails(selectedUser);
        const isSuspended = (selectedUser.account_status || '').toLowerCase() === 'suspended';
        return (
          <Dialog
            isOpen={showProfileModal}
            onClose={() => setShowProfileModal(false)}
            title={`User Profile: ${selectedUser.full_name || selectedUser.email}`}
          >
            <div className="space-y-5 max-h-[75vh] overflow-y-auto pr-1 text-xs">
              {/* Personal Information Card */}
              <div className="bg-slate-50 dark:bg-slate-900/90 p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-3 shadow-sm">
                <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2">
                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <span>👤</span> Personal Information
                  </h4>
                  <div className="flex gap-2">
                    <span className={cn(
                      "px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border",
                      selectedUser.is_verified 
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" 
                        : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                    )}>
                      {selectedUser.is_verified ? "✓ Verified" : "⏳ Pending"}
                    </span>
                    <span className={cn(
                      "px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border",
                      isSuspended
                        ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                        : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                    )}>
                      {isSuspended ? "🔴 Suspended" : "🟢 Active"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-white dark:bg-slate-800/80 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700/50">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-300 block mb-0.5">Full Name</span>
                    <p className="font-extrabold text-slate-900 dark:text-white text-sm">{selectedUser.full_name || 'N/A'}</p>
                  </div>

                  <div className="bg-white dark:bg-slate-800/80 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700/50">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-300 block mb-0.5">Email Address</span>
                    <p className="font-bold text-slate-900 dark:text-white text-xs font-mono select-all truncate">{selectedUser.email}</p>
                  </div>

                  <div className="bg-white dark:bg-slate-800/80 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700/50">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-300 block mb-0.5">Phone Number</span>
                    <p className="font-bold text-slate-900 dark:text-white text-xs">{selectedUser.phone_number || 'N/A'}</p>
                  </div>

                  <div className="bg-white dark:bg-slate-800/80 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700/50">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-300 block mb-0.5">User Role</span>
                    <p className="font-black text-indigo-600 dark:text-indigo-300 uppercase text-xs tracking-wider">{selectedUser.role}</p>
                  </div>
                </div>
              </div>

              {/* Specific Profile Credentials */}
              {details?.extraProfile && (
                <div className="bg-slate-50 dark:bg-slate-900/90 p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-3 shadow-sm">
                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2 flex items-center gap-2">
                    <span>🛠️</span> Professional Credentials
                  </h4>
                  {selectedUser.role === 'technician' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="bg-white dark:bg-slate-800/80 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700/50">
                        <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-300 block mb-0.5">Shop Name</span>
                        <p className="font-bold text-slate-900 dark:text-white text-xs">{details.extraProfile.shop_name || 'N/A'}</p>
                      </div>
                      <div className="bg-white dark:bg-slate-800/80 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700/50">
                        <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-300 block mb-0.5">Shop Address</span>
                        <p className="font-bold text-slate-900 dark:text-white text-xs truncate">{details.extraProfile.shop_address || 'N/A'}</p>
                      </div>
                      <div className="bg-white dark:bg-slate-800/80 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700/50">
                        <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-300 block mb-0.5">Experience & Rating</span>
                        <p className="font-bold text-slate-900 dark:text-white text-xs">{details.extraProfile.experience_years} Years | ★ {details.extraProfile.average_rating || 0}</p>
                      </div>
                      <div className="bg-white dark:bg-slate-800/80 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700/50">
                        <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-300 block mb-0.5">Availability Status</span>
                        <p className="font-extrabold text-emerald-600 dark:text-emerald-400 text-xs">{details.extraProfile.availability_status || 'Offline'}</p>
                      </div>
                    </div>
                  )}
                  {selectedUser.role === 'delivery_partner' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="bg-white dark:bg-slate-800/80 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700/50">
                        <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-300 block mb-0.5">Vehicle Details</span>
                        <p className="font-bold text-slate-900 dark:text-white text-xs">{details.extraProfile.vehicle_type || 'Bike'} ({details.extraProfile.vehicle_number || 'N/A'})</p>
                      </div>
                      <div className="bg-white dark:bg-slate-800/80 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700/50">
                        <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-300 block mb-0.5">Driving License #</span>
                        <p className="font-bold text-slate-900 dark:text-white text-xs font-mono">{details.extraProfile.driving_license_number || 'N/A'}</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Order & Revenue Stats */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-indigo-50/80 dark:bg-indigo-950/70 p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800/80 shadow-sm">
                  <p className="text-[11px] font-bold text-indigo-900 dark:text-indigo-200 uppercase tracking-wider">Total Associated Orders</p>
                  <h4 className="text-xl font-black text-indigo-700 dark:text-indigo-300 mt-1">{details?.userRepairs.length || 0}</h4>
                </div>
                <div className="bg-emerald-50/80 dark:bg-emerald-950/70 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800/80 shadow-sm">
                  <p className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200 uppercase tracking-wider">Total Revenue Generated</p>
                  <h4 className="text-xl font-black text-emerald-700 dark:text-emerald-300 mt-1">₹{(details?.totalRevenueGenerated || 0).toLocaleString()}</h4>
                </div>
              </div>
            </div>
          </Dialog>
        );
      })()}

      {/* MANDATORY SUSPENSION REASON DIALOG */}
      {targetSuspendUser && (
        <Dialog
          isOpen={!!targetSuspendUser}
          onClose={() => setTargetSuspendUser(null)}
          title={`Suspend User Account: ${targetSuspendUser.full_name || targetSuspendUser.email}`}
        >
          <div className="space-y-4 text-xs">
            <p className="font-bold text-slate-700 dark:text-slate-300">
              Please enter the mandatory administrative reason for suspending this {targetSuspendUser.role} account:
            </p>

            <Input
              placeholder="Specify suspension reason (e.g. Policy violation, Unresolved dispute)..."
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              className="text-xs"
            />

            <div className="flex justify-end gap-2 border-t pt-3">
              <Button variant="outline" size="sm" onClick={() => setTargetSuspendUser(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={handleExecuteSuspend}
                disabled={isSubmittingSuspend || !suspendReason.trim()}
              >
                {isSubmittingSuspend ? 'Suspending...' : 'Confirm Suspension'}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
};

export default UserManagementModule;
