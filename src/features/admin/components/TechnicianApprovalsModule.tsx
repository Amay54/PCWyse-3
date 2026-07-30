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

interface TechnicianApprovalsModuleProps {
  technicians: any[];
  adminUserId: string;
  onRefresh: () => void;
}

export const TechnicianApprovalsModule: React.FC<TechnicianApprovalsModuleProps> = ({
  technicians,
  adminUserId,
  onRefresh,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Selected Application for Document Inspection Modal
  const [selectedTech, setSelectedTech] = useState<any | null>(null);
  const [showDocModal, setShowDocModal] = useState(false);

  // Action Decision Modal State
  const [actionType, setActionType] = useState<
    'Verify' | 'Reject' | 'Suspend' | 'Reactivate' | 'Archive' | 'Request Re-upload' | null
  >(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filter List
  const filteredTechs = technicians.filter((t) => {
    const isVer = t.profile?.is_verified || t.verification_status === 'Approved' || t.verification_status === 'Verified';
    const accStatus = t.profile?.account_status || 'Pending';
    const verStatus = t.verification_status || (isVer ? 'Verified' : 'Pending');

    const name = t.profile?.full_name || t.shop_name || '';
    const email = t.profile?.email || '';

    const matchesSearch =
      name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.shop_name && t.shop_name.toLowerCase().includes(searchTerm.toLowerCase()));
    if (!matchesSearch) return false;

    if (statusFilter === 'pending') return !isVer && verStatus !== 'Rejected' && verStatus !== 'Suspended';
    if (statusFilter === 'verified') return isVer || verStatus === 'Verified' || verStatus === 'Approved';
    if (statusFilter === 'suspended') return verStatus === 'Suspended' || accStatus === 'Suspended';
    if (statusFilter === 'rejected') return verStatus === 'Rejected' || accStatus === 'Rejected';
    return true;
  });

  const handleOpenActionModal = (
    tech: any,
    action: 'Verify' | 'Reject' | 'Suspend' | 'Reactivate' | 'Archive' | 'Request Re-upload'
  ) => {
    setSelectedTech(tech);
    setActionType(action);
    setDecisionReason('');
  };

  const handleExecuteDecision = async () => {
    if (!selectedTech || !actionType) return;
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

      // 1. Update technician profile verification status, availability & archive state
      const { error: techErr } = await (supabase.from('technician_profiles') as any)
        .update({
          verification_status: newVerStatus,
          availability_status: isApproved ? 'Available' : 'Offline',
          is_archived: isArchived,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedTech.id);

      if (techErr) throw techErr;

      // 2. Update user profile boolean & account status
      const { error: profErr } = await (supabase.from('profiles') as any)
        .update({
          is_verified: isApproved,
          account_status: newAccStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedTech.profile_id);

      if (profErr) throw profErr;

      // 3. Send Notification to Technician
      await (supabase.from('notifications') as any).insert({
        user_id: selectedTech.profile_id,
        title: `Technician Profile Status: ${actionType}`,
        message: `Your technician profile status has been updated to: ${newVerStatus}. Reason: ${decisionReason}`,
        notification_type: 'System',
        is_read: false,
      });

      // 4. Create Immutable Audit Log
      await auditEngine.logAdminAction(`technician_${actionType.toLowerCase().replace(/ /g, '_')}`, selectedTech.profile_id, {
        userId: adminUserId,
        role: 'admin',
        metadata: {
          technician_id: selectedTech.id,
          shop_name: selectedTech.shop_name,
          reason: decisionReason,
          action: actionType,
          new_status: newVerStatus,
        },
      });

      toast.success(`Technician profile ${actionType.toLowerCase()}ed successfully.`);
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
              🛡️ Technician Verification Desk
              <span className="text-xs px-2 py-0.5 bg-primary/10 text-primary font-bold rounded-full">
                {filteredTechs.length} Technicians
              </span>
            </h3>
            <p className="text-xs text-slate-400">Review KYC credential documents, Aadhaar, PAN, Shop Licenses & manage profile verification states</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          <Input
            placeholder="Search by shop name, technician email, name..."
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
                <th className="py-3 px-4">Technician / Shop</th>
                <th className="py-3 px-4">Contact & Location</th>
                <th className="py-3 px-4">Experience & Skills</th>
                <th className="py-3 px-4">Rating</th>
                <th className="py-3 px-4">Verification State</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold text-slate-700 dark:text-slate-200">
              {filteredTechs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400 font-bold">
                    No technician applications found matching criteria.
                  </td>
                </tr>
              ) : (
                filteredTechs.map((t) => {
                  const isVerified = t.profile?.is_verified || t.verification_status === 'Verified' || t.verification_status === 'Approved';
                  const verStatus = t.verification_status || (isVerified ? 'Verified' : 'Pending Verification');
                  const totalReviews = Number(t.total_reviews || 0);
                  const avgRating = Number(t.average_rating || 0.0);

                  return (
                    <tr key={t.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <p className="font-extrabold text-slate-900 dark:text-white text-xs">{t.shop_name || 'N/A'}</p>
                          {isVerified && (
                            <span className="inline-flex items-center text-[10px] font-black bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded-md">
                              ✓ Verified
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400">Name: {t.profile?.full_name || 'N/A'}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold">{t.profile?.email}</p>
                        <p className="text-[10px] text-slate-400">{t.profile?.phone_number || 'N/A'}</p>
                        <p className="text-[9px] text-slate-400">{t.operating_city || t.shop_address || 'City N/A'}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-bold">{t.experience_years || 0} Years Exp</p>
                        <p className="text-[10px] text-slate-400 truncate max-w-[150px]">
                          {Array.isArray(t.supported_brands) ? t.supported_brands.join(', ') : 'All Brands'}
                        </p>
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
                            setSelectedTech(t);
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
                            onClick={() => handleOpenActionModal(t, 'Verify')}
                            className="text-[10px] px-2 py-1 font-bold"
                          >
                            ✓ Verify
                          </Button>
                        )}

                        {isVerified ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenActionModal(t, 'Suspend')}
                            className="text-[10px] px-2 py-1 text-amber-700 border-amber-300 hover:bg-amber-50"
                          >
                            ⏸ Suspend
                          </Button>
                        ) : (
                          verStatus === 'Suspended' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenActionModal(t, 'Reactivate')}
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
                            onClick={() => handleOpenActionModal(t, 'Reject')}
                            className="text-[10px] px-2 py-1"
                          >
                            ✕ Reject
                          </Button>
                        )}

                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenActionModal(t, 'Archive')}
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
      {showDocModal && selectedTech && (
        <Dialog
          isOpen={showDocModal}
          onClose={() => setShowDocModal(false)}
          title={`KYC Credentials: ${selectedTech.shop_name || 'Technician'} (${selectedTech.profile?.full_name})`}
        >
          <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1 text-xs">
            {/* Profile Overview */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
              <h4 className="font-extrabold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider">
                👤 Full Profile Information
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                <div>
                  <span className="text-slate-400 block">Full Name:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedTech.profile?.full_name || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Email Address:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedTech.profile?.email || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Mobile Number:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedTech.profile?.phone_number || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Shop / Business:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedTech.shop_name || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Experience Years:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedTech.experience_years || 0} Years</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Service Radius:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedTech.service_radius || 10} KM</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                <span className="text-slate-400 block text-[10px]">Technical Skills & Brands:</span>
                <p className="font-semibold text-slate-700 dark:text-slate-300">
                  {Array.isArray(selectedTech.supported_brands) ? selectedTech.supported_brands.join(', ') : 'All Supported Brands'}
                </p>
              </div>
            </div>

            {/* Verification Documents */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                <p className="font-bold text-slate-500 uppercase text-[10px]">🪪 Aadhaar / Government ID</p>
                {selectedTech.aadhaar_url ? (
                  <div className="mt-2 space-y-1">
                    <a
                      href={selectedTech.aadhaar_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-bold hover:underline flex items-center gap-1"
                    >
                      📄 View Aadhaar Card Document 🔗
                    </a>
                  </div>
                ) : (
                  <div className="mt-2 h-24 bg-slate-200 dark:bg-slate-700 rounded-lg flex items-center justify-center font-bold text-slate-400">
                    📄 Aadhaar Card Document Uploaded
                  </div>
                )}
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                <p className="font-bold text-slate-500 uppercase text-[10px]">💳 PAN Card / Address Proof</p>
                {selectedTech.pan_url ? (
                  <div className="mt-2 space-y-1">
                    <a
                      href={selectedTech.pan_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-bold hover:underline flex items-center gap-1"
                    >
                      📄 View PAN Card Document 🔗
                    </a>
                  </div>
                ) : (
                  <div className="mt-2 h-24 bg-slate-200 dark:bg-slate-700 rounded-lg flex items-center justify-center font-bold text-slate-400">
                    📄 PAN / Address Identification Document
                  </div>
                )}
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                <p className="font-bold text-slate-500 uppercase text-[10px]">🏬 Shop License & GST Certificate</p>
                {selectedTech.shop_license_url ? (
                  <div className="mt-2 space-y-1">
                    <a
                      href={selectedTech.shop_license_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-bold hover:underline flex items-center gap-1"
                    >
                      📄 View Shop License File 🔗
                    </a>
                  </div>
                ) : (
                  <div className="mt-2 h-24 bg-slate-200 dark:bg-slate-700 rounded-lg flex items-center justify-center font-bold text-slate-400">
                    📄 Shop License & Registration Certificate
                  </div>
                )}
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                <p className="font-bold text-slate-500 uppercase text-[10px]">🎓 Uploaded Experience Certificates</p>
                {selectedTech.certificates && Array.isArray(selectedTech.certificates) && selectedTech.certificates.length > 0 ? (
                  <div className="mt-2 space-y-1">
                    {selectedTech.certificates.map((cert: string, idx: number) => (
                      <a
                        key={idx}
                        href={cert}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary font-bold hover:underline block truncate"
                      >
                        📜 Certificate #{idx + 1} 🔗
                      </a>
                    ))}
                  </div>
                ) : (
                  <div className="mt-2 h-24 bg-slate-200 dark:bg-slate-700 rounded-lg flex items-center justify-center font-bold text-slate-400">
                    🎓 Verified Technical Certification
                  </div>
                )}
              </div>
            </div>

            {/* Action Bar inside Inspection Modal */}
            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t">
              {!selectedTech.profile?.is_verified && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleOpenActionModal(selectedTech, 'Verify')}
                >
                  ✓ Verify Technician
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleOpenActionModal(selectedTech, 'Suspend')}
                className="text-amber-700 border-amber-300"
              >
                ⏸ Suspend Account
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => handleOpenActionModal(selectedTech, 'Reject')}
              >
                ✕ Reject Profile
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleOpenActionModal(selectedTech, 'Archive')}
              >
                📦 Archive Profile
              </Button>
            </div>
          </div>
        </Dialog>
      )}

      {/* Mandatory Decision Reason Dialog */}
      {actionType && selectedTech && (
        <Dialog
          isOpen={Boolean(actionType)}
          onClose={() => setActionType(null)}
          title={`Confirm Verification Decision: ${actionType} Technician`}
        >
          <div className="space-y-4 text-xs">
            <p className="font-bold text-slate-700 dark:text-slate-300">
              Please enter the mandatory administrative reason for action: <span className="text-indigo-600 uppercase font-black">{actionType}</span>.
            </p>

            <Input
              placeholder="Mandatory administrative verification reason..."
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

export default TechnicianApprovalsModule;
