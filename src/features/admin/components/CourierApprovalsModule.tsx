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

interface CourierApprovalsModuleProps {
  deliveries: any[];
  adminUserId: string;
  onRefresh: () => void;
}

export const CourierApprovalsModule: React.FC<CourierApprovalsModuleProps> = ({
  deliveries,
  adminUserId,
  onRefresh,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Document Inspection Modal State
  const [selectedCourier, setSelectedCourier] = useState<any | null>(null);
  const [showDocModal, setShowDocModal] = useState(false);

  // Action Decision Modal State
  const [actionType, setActionType] = useState<'Approve' | 'Reject' | 'Request Re-upload' | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filter List
  const filteredCouriers = deliveries.filter((d) => {
    const isVer = d.profile?.is_verified;
    const name = d.profile?.full_name || '';
    const email = d.profile?.email || '';

    const matchesSearch = name.toLowerCase().includes(searchTerm.toLowerCase()) || email.toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchesSearch) return false;

    if (statusFilter === 'pending') return !isVer;
    if (statusFilter === 'approved') return isVer === true;
    return true;
  });

  const handleOpenActionModal = (courier: any, action: 'Approve' | 'Reject' | 'Request Re-upload') => {
    if (action === 'Approve' && courier.profile?.is_verified) {
      toast.warning('This delivery partner is already approved.');
      return;
    }
    setSelectedCourier(courier);
    setActionType(action);
    setDecisionReason('');
  };

  const handleExecuteDecision = async () => {
    if (!selectedCourier || !actionType) return;
    if (!decisionReason.trim() || decisionReason.trim().length < 3) {
      toast.error('A decision reason is mandatory for all administrative actions.');
      return;
    }

    setIsSubmitting(true);
    try {
      const isApproved = actionType === 'Approve';
      const newVerStatus = isApproved ? 'Approved' : actionType === 'Reject' ? 'Rejected' : 'PendingReUpload';

      // 1. Update delivery partner profile verification status & availability
      const { error: delErr } = await (supabase.from('delivery_partner_profiles') as any)
        .update({
          is_verified: isApproved,
          verification_status: newVerStatus,
          availability: isApproved ? 'Available' : 'Offline',
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedCourier.id);

      if (delErr) throw delErr;

      // 2. Update user profile boolean & account status
      const { error: profErr } = await (supabase.from('profiles') as any)
        .update({
          is_verified: isApproved,
          account_status: isApproved ? 'Active' : 'Pending',
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedCourier.id);

      if (profErr) throw profErr;

      // 3. Send Notification to Delivery Partner
      await (supabase.from('notifications') as any).insert({
        user_id: selectedCourier.id,
        title: `Delivery Partner Application ${actionType}d`,
        message: `Your courier application status is now: ${actionType}d. Reason: ${decisionReason}`,
        notification_type: 'System',
        is_read: false,
      });

      // 4. Create Immutable Audit Log
      await auditEngine.logAdminAction(`courier_${actionType.toLowerCase().replace(/ /g, '_')}`, selectedCourier.id, {
        userId: adminUserId,
        role: 'admin',
        metadata: {
          courier_id: selectedCourier.id,
          courier_name: selectedCourier.profile?.full_name,
          reason: decisionReason,
          action: actionType,
        },
      });

      toast.success(`Delivery partner application ${actionType.toLowerCase()}d successfully.`);
      setActionType(null);
      setShowDocModal(false);
      onRefresh();
    } catch (err: any) {
      toast.error(err.message || `Failed to process decision.`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Filter Card */}
      <Card className="p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h3 className="font-extrabold text-base text-slate-800 dark:text-slate-100">🚚 Delivery Partner Approvals Desk</h3>
            <p className="text-xs text-slate-400">Inspect Driving License, Vehicle RC, Insurance, Aadhaar & PAN verification</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          <Input
            placeholder="Search by courier name, email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="text-xs"
          />

          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Applications' },
              { value: 'pending', label: '⏳ Pending Verification' },
              { value: 'approved', label: '✓ Approved Only' },
            ]}
            className="text-xs"
          />
        </div>
      </Card>

      {/* Applications Table */}
      <Card className="p-0 border-slate-200 dark:border-slate-800 overflow-hidden shadow-md bg-white dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">Delivery Partner</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Vehicle Type</th>
                <th className="py-3 px-4">Rating</th>
                <th className="py-3 px-4">Verification State</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold text-slate-700 dark:text-slate-200">
              {filteredCouriers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400 font-bold">
                    No delivery partner applications found.
                  </td>
                </tr>
              ) : (
                filteredCouriers.map((d) => {
                  const isVerified = d.profile?.is_verified;
                  return (
                    <tr key={d.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900 dark:text-white">{d.profile?.full_name || 'N/A'}</p>
                        <p className="text-[10px] text-slate-400">ID: #{d.id.slice(0, 8)}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold">{d.profile?.email}</p>
                        <p className="text-[10px] text-slate-400">{d.profile?.phone_number || 'N/A'}</p>
                      </td>
                      <td className="py-3 px-4 font-bold capitalize">{d.vehicle_type || 'Two-Wheeler / Bike'}</td>
                      <td className="py-3 px-4 font-bold text-purple-500">★ {d.rating || 5.0}</td>
                      <td className="py-3 px-4">
                        {isVerified ? (
                          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">✓ Approved</span>
                        ) : (
                          <span className="text-xs font-bold text-amber-600 dark:text-amber-400 animate-pulse">⏳ Pending Approval</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelectedCourier(d);
                            setShowDocModal(true);
                          }}
                          className="text-[11px] px-2 py-1"
                        >
                          📄 Documents
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={isVerified}
                          onClick={() => handleOpenActionModal(d, 'Approve')}
                          className="text-[11px] px-2 py-1 font-bold"
                        >
                          ✓ Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => handleOpenActionModal(d, 'Reject')}
                          className="text-[11px] px-2 py-1"
                        >
                          ✕ Reject
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Document Viewer Modal */}
      {showDocModal && selectedCourier && (
        <Dialog
          isOpen={showDocModal}
          onClose={() => setShowDocModal(false)}
          title={`Courier Documents: ${selectedCourier.profile?.full_name}`}
        >
          <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Driving License (DL)</p>
                <div className="mt-2 h-32 bg-slate-200 dark:bg-slate-700 rounded flex items-center justify-center font-bold text-slate-500">
                  📄 DL Front/Back License
                </div>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Vehicle RC Document</p>
                <div className="mt-2 h-32 bg-slate-200 dark:bg-slate-700 rounded flex items-center justify-center font-bold text-slate-500">
                  📄 Vehicle Registration Certificate
                </div>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Vehicle Insurance</p>
                <div className="mt-2 h-32 bg-slate-200 dark:bg-slate-700 rounded flex items-center justify-center font-bold text-slate-500">
                  📄 Insurance Policy Document
                </div>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Aadhaar / PAN Identification</p>
                <div className="mt-2 h-32 bg-slate-200 dark:bg-slate-700 rounded flex items-center justify-center font-bold text-slate-500">
                  📄 Identity Proof
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleOpenActionModal(selectedCourier, 'Request Re-upload')}
              >
                🔄 Request Re-upload
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => handleOpenActionModal(selectedCourier, 'Reject')}
              >
                ✕ Reject
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={selectedCourier.profile?.is_verified}
                onClick={() => handleOpenActionModal(selectedCourier, 'Approve')}
              >
                ✓ Approve Delivery Partner
              </Button>
            </div>
          </div>
        </Dialog>
      )}

      {/* Mandatory Decision Reason Dialog */}
      {actionType && selectedCourier && (
        <Dialog
          isOpen={Boolean(actionType)}
          onClose={() => setActionType(null)}
          title={`Confirm Decision: ${actionType} Courier`}
        >
          <div className="space-y-4 text-xs">
            <p className="font-bold text-slate-700 dark:text-slate-300">
              Please enter the mandatory administrative reason for action: <span className="text-indigo-600 uppercase font-black">{actionType}</span>.
            </p>

            <Input
              placeholder="Mandatory administrative reason..."
              value={decisionReason}
              onChange={(e) => setDecisionReason(e.target.value)}
              className="text-xs"
            />

            <div className="flex justify-end gap-2 pt-3 border-t">
              <Button variant="outline" size="sm" onClick={() => setActionType(null)}>
                Cancel
              </Button>
              <Button
                variant={actionType === 'Approve' ? 'primary' : 'danger'}
                size="sm"
                onClick={handleExecuteDecision}
                disabled={isSubmitting || !decisionReason.trim()}
              >
                {isSubmitting ? 'Processing...' : `Confirm ${actionType}`}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
};

export default CourierApprovalsModule;
