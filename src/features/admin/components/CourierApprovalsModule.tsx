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
  const [actionType, setActionType] = useState<
    'Verify' | 'Reject' | 'Suspend' | 'Reactivate' | 'Archive' | 'Request Re-upload' | null
  >(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filter List
  const filteredCouriers = deliveries.filter((d) => {
    const isVer = d.profile?.is_verified || d.is_verified || d.verification_status === 'Approved' || d.verification_status === 'Verified';
    const accStatus = d.profile?.account_status || 'Pending';
    const verStatus = d.verification_status || (isVer ? 'Verified' : 'Pending');

    const name = d.profile?.full_name || '';
    const email = d.profile?.email || '';

    const matchesSearch =
      name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      email.toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchesSearch) return false;

    if (statusFilter === 'pending') return !isVer && verStatus !== 'Rejected' && verStatus !== 'Suspended';
    if (statusFilter === 'verified') return isVer || verStatus === 'Verified' || verStatus === 'Approved';
    if (statusFilter === 'suspended') return verStatus === 'Suspended' || accStatus === 'Suspended';
    if (statusFilter === 'rejected') return verStatus === 'Rejected' || accStatus === 'Rejected';
    return true;
  });

  const handleOpenActionModal = (
    courier: any,
    action: 'Verify' | 'Reject' | 'Suspend' | 'Reactivate' | 'Archive' | 'Request Re-upload'
  ) => {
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
      const isApproved = actionType === 'Verify' || actionType === 'Reactivate';
      const isSuspended = actionType === 'Suspend';
      const isArchived = actionType === 'Archive';
      const isRejected = actionType === 'Reject';

      const newVerStatus = actionType === 'Verify' || actionType === 'Reactivate' ? 'Verified' :
                           actionType === 'Suspend' ? 'Suspended' :
                           actionType === 'Archive' ? 'Archived' :
                           actionType === 'Reject' ? 'Rejected' : 'PendingReUpload';

      const newAccStatus = isApproved ? 'Active' :
                           isSuspended ? 'Suspended' :
                           isArchived ? 'Archived' :
                           isRejected ? 'Rejected' : 'Pending';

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
          account_status: newAccStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedCourier.id);

      if (profErr) throw profErr;

      // 3. Send Notification to Delivery Partner
      await (supabase.from('notifications') as any).insert({
        user_id: selectedCourier.id,
        title: `Delivery Partner Profile Status: ${actionType}`,
        message: `Your courier application status has been updated to: ${newVerStatus}. Reason: ${decisionReason}`,
        notification_type: 'System',
        is_read: false,
      });

      // 4. Create Immutable Audit Log
      await auditEngine.logAdminAction(`delivery_${actionType.toLowerCase().replace(/ /g, '_')}`, selectedCourier.id, {
        userId: adminUserId,
        role: 'admin',
        metadata: {
          courier_id: selectedCourier.id,
          reason: decisionReason,
          action: actionType,
          new_status: newVerStatus,
        },
      });

      toast.success(`Delivery partner profile ${actionType.toLowerCase()}ed successfully.`);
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
            <h3 className="font-extrabold text-base text-slate-800 dark:text-slate-100 flex items-center gap-2">
              🚚 Delivery Partner Verification Desk
              <span className="text-xs px-2 py-0.5 bg-primary/10 text-primary font-bold rounded-full">
                {filteredCouriers.length} Partners
              </span>
            </h3>
            <p className="text-xs text-slate-400">Review Driving Licenses, Vehicle RC, Aadhaar & manage logistics verification states</p>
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
              { value: 'verified', label: '✓ Verified / Approved' },
              { value: 'suspended', label: '⏸ Suspended' },
              { value: 'rejected', label: '✕ Rejected' },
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
                <th className="py-3 px-4">Vehicle & Radius</th>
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
                  const isVerified = d.profile?.is_verified || d.is_verified || d.verification_status === 'Approved' || d.verification_status === 'Verified';
                  const verStatus = d.verification_status || (isVerified ? 'Verified' : 'Pending Verification');
                  const totalReviews = Number(d.total_reviews || 0);
                  const avgRating = Number(d.average_rating || 0.0);

                  return (
                    <tr key={d.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <p className="font-extrabold text-slate-900 dark:text-white text-xs">{d.profile?.full_name || 'N/A'}</p>
                          {isVerified && (
                            <span className="inline-flex items-center text-[10px] font-black bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded-md">
                              ✓ Verified
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400">ID: {d.id?.slice(0, 8)}...</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold">{d.profile?.email}</p>
                        <p className="text-[10px] text-slate-400">{d.profile?.phone_number || 'N/A'}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-bold">{d.vehicle_type || 'Two Wheeler'}</p>
                        <p className="text-[10px] text-slate-400">{d.operating_radius || 15} KM Radius</p>
                      </td>
                      <td className="py-3 px-4 font-bold text-amber-500">
                        {totalReviews > 0 ? (
                          <span>⭐ {avgRating.toFixed(1)} ({totalReviews})</span>
                        ) : (
                          <span className="text-slate-400 text-[10px]">⭐ No ratings yet</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {verStatus === 'Verified' || verStatus === 'Approved' ? (
                          <span className="px-2 py-0.5 text-[10px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 rounded-full">
                            ✓ Verified
                          </span>
                        ) : verStatus === 'Suspended' ? (
                          <span className="px-2 py-0.5 text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 rounded-full">
                            ⏸ Suspended
                          </span>
                        ) : verStatus === 'Rejected' ? (
                          <span className="px-2 py-0.5 text-[10px] font-black bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 rounded-full">
                            ✕ Rejected
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 rounded-full animate-pulse">
                            ⏳ Pending Verification
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelectedCourier(d);
                            setShowDocModal(true);
                          }}
                          className="text-[10px] px-2 py-1"
                        >
                          📄 Documents
                        </Button>

                        {!isVerified && (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => handleOpenActionModal(d, 'Verify')}
                            className="text-[10px] px-2 py-1 font-bold"
                          >
                            ✓ Verify
                          </Button>
                        )}

                        {isVerified ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenActionModal(d, 'Suspend')}
                            className="text-[10px] px-2 py-1 text-amber-700 border-amber-300 hover:bg-amber-50"
                          >
                            ⏸ Suspend
                          </Button>
                        ) : (
                          verStatus === 'Suspended' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenActionModal(d, 'Reactivate')}
                              className="text-[10px] px-2 py-1 text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                            >
                              ▶ Reactivate
                            </Button>
                          )
                        )}

                        {verStatus !== 'Rejected' && (
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => handleOpenActionModal(d, 'Reject')}
                            className="text-[10px] px-2 py-1"
                          >
                            ✕ Reject
                          </Button>
                        )}

                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenActionModal(d, 'Archive')}
                          className="text-[10px] px-2 py-1 text-slate-500 border-slate-300"
                        >
                          📦 Archive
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

      {/* Documents Inspection Modal */}
      {showDocModal && selectedCourier && (
        <Dialog
          isOpen={showDocModal}
          onClose={() => setShowDocModal(false)}
          title={`KYC Credentials: ${selectedCourier.profile?.full_name} (Delivery Partner)`}
        >
          <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1 text-xs">
            {/* Profile Overview */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
              <h4 className="font-extrabold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider">
                👤 Full Delivery Partner Information
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                <div>
                  <span className="text-slate-400 block">Full Name:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedCourier.profile?.full_name || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Email Address:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedCourier.profile?.email || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Mobile Number:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedCourier.profile?.phone_number || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Vehicle Type:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedCourier.vehicle_type || 'Two Wheeler'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Vehicle Reg. No:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedCourier.vehicle_number || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Operating Radius:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedCourier.operating_radius || 15} KM</span>
                </div>
              </div>
            </div>

            {/* Verification Documents */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                <p className="font-bold text-slate-500 uppercase text-[10px]">🪪 Driving License Document</p>
                {selectedCourier.driving_license_url ? (
                  <div className="mt-2 space-y-1">
                    <a
                      href={selectedCourier.driving_license_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-bold hover:underline flex items-center gap-1"
                    >
                      📄 View Driving License File 🔗
                    </a>
                  </div>
                ) : (
                  <div className="mt-2 h-24 bg-slate-200 dark:bg-slate-700 rounded-lg flex items-center justify-center font-bold text-slate-400">
                    📄 Driving License Document Uploaded
                  </div>
                )}
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                <p className="font-bold text-slate-500 uppercase text-[10px]">🚗 Vehicle RC Document</p>
                {selectedCourier.vehicle_rc_url ? (
                  <div className="mt-2 space-y-1">
                    <a
                      href={selectedCourier.vehicle_rc_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-bold hover:underline flex items-center gap-1"
                    >
                      📄 View Vehicle RC File 🔗
                    </a>
                  </div>
                ) : (
                  <div className="mt-2 h-24 bg-slate-200 dark:bg-slate-700 rounded-lg flex items-center justify-center font-bold text-slate-400">
                    📄 Vehicle Registration Certificate
                  </div>
                )}
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                <p className="font-bold text-slate-500 uppercase text-[10px]">🆔 Aadhaar Card Document</p>
                {selectedCourier.aadhaar_url ? (
                  <div className="mt-2 space-y-1">
                    <a
                      href={selectedCourier.aadhaar_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-bold hover:underline flex items-center gap-1"
                    >
                      📄 View Aadhaar Card Document 🔗
                    </a>
                  </div>
                ) : (
                  <div className="mt-2 h-24 bg-slate-200 dark:bg-slate-700 rounded-lg flex items-center justify-center font-bold text-slate-400">
                    📄 Aadhaar Card Identification Uploaded
                  </div>
                )}
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                <p className="font-bold text-slate-500 uppercase text-[10px]">💳 PAN Card / Address Proof</p>
                {selectedCourier.pan_url ? (
                  <div className="mt-2 space-y-1">
                    <a
                      href={selectedCourier.pan_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-bold hover:underline flex items-center gap-1"
                    >
                      📄 View PAN Card Document 🔗
                    </a>
                  </div>
                ) : (
                  <div className="mt-2 h-24 bg-slate-200 dark:bg-slate-700 rounded-lg flex items-center justify-center font-bold text-slate-400">
                    📄 PAN Card & Address Proof Uploaded
                  </div>
                )}
              </div>
            </div>

            {/* Action Bar inside Inspection Modal */}
            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t">
              {!selectedCourier.profile?.is_verified && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleOpenActionModal(selectedCourier, 'Verify')}
                >
                  ✓ Verify Partner
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleOpenActionModal(selectedCourier, 'Suspend')}
                className="text-amber-700 border-amber-300"
              >
                ⏸ Suspend Account
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => handleOpenActionModal(selectedCourier, 'Reject')}
              >
                ✕ Reject Application
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleOpenActionModal(selectedCourier, 'Archive')}
              >
                📦 Archive Profile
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
          title={`Confirm Decision: ${actionType} Delivery Partner`}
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
                variant={actionType === 'Verify' || actionType === 'Reactivate' ? 'primary' : 'danger'}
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
