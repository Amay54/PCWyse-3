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
  const [actionType, setActionType] = useState<'Approve' | 'Reject' | 'Request Re-upload' | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filter List
  const filteredTechs = technicians.filter((t) => {
    const isVer = t.profile?.is_verified;
    const name = t.profile?.full_name || t.shop_name || '';
    const email = t.profile?.email || '';

    const matchesSearch = name.toLowerCase().includes(searchTerm.toLowerCase()) || email.toLowerCase().includes(searchTerm.toLowerCase());
    if (!matchesSearch) return false;

    if (statusFilter === 'pending') return !isVer;
    if (statusFilter === 'approved') return isVer === true;
    return true;
  });

  const handleOpenActionModal = (tech: any, action: 'Approve' | 'Reject' | 'Request Re-upload') => {
    // Security Guards: Prevent duplicate approvals/rejections
    if (action === 'Approve' && tech.profile?.is_verified) {
      toast.warning('This technician profile is already approved.');
      return;
    }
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
      const isApproved = actionType === 'Approve';
      const newVerStatus = isApproved ? 'Approved' : actionType === 'Reject' ? 'Rejected' : 'PendingReUpload';

      // 1. Update technician profile verification status & availability
      const { error: techErr } = await (supabase.from('technician_profiles') as any)
        .update({
          verification_status: newVerStatus,
          availability_status: isApproved ? 'Available' : 'Offline',
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedTech.id);

      if (techErr) throw techErr;

      // 2. Update user profile boolean & account status
      const { error: profErr } = await (supabase.from('profiles') as any)
        .update({
          is_verified: isApproved,
          account_status: isApproved ? 'Active' : 'Pending',
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedTech.profile_id);

      if (profErr) throw profErr;

      // 3. Send Notification to Technician
      await (supabase.from('notifications') as any).insert({
        user_id: selectedTech.profile_id,
        title: `Technician Application ${actionType}d`,
        message: `Your technician application status is now: ${actionType}d. Reason: ${decisionReason}`,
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
        },
      });

      toast.success(`Technician application ${actionType.toLowerCase()}d successfully.`);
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
            <h3 className="font-extrabold text-base text-slate-800 dark:text-slate-100">🛡️ Technician Approvals Desk</h3>
            <p className="text-xs text-slate-400">Review KYC credential documents, Aadhaar, PAN & shop licenses</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          <Input
            placeholder="Search by shop name, technician email..."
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
                <th className="py-3 px-4">Technician / Shop</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Experience</th>
                <th className="py-3 px-4">Rating</th>
                <th className="py-3 px-4">Verification State</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold text-slate-700 dark:text-slate-200">
              {filteredTechs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400 font-bold">
                    No technician applications found.
                  </td>
                </tr>
              ) : (
                filteredTechs.map((t) => {
                  const isVerified = t.profile?.is_verified;
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900 dark:text-white">{t.shop_name || 'N/A'}</p>
                        <p className="text-[10px] text-slate-400">Name: {t.profile?.full_name || 'N/A'}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold">{t.profile?.email}</p>
                        <p className="text-[10px] text-slate-400">{t.profile?.phone_number || 'N/A'}</p>
                      </td>
                      <td className="py-3 px-4 font-bold">{t.experience_years || 0} Years</td>
                      <td className="py-3 px-4 font-bold text-amber-500">★ {t.average_rating || 5.0}</td>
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
                            setSelectedTech(t);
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
                          onClick={() => handleOpenActionModal(t, 'Approve')}
                          className="text-[11px] px-2 py-1 font-bold"
                        >
                          ✓ Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => handleOpenActionModal(t, 'Reject')}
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

      {/* Documents Inspection Modal */}
      {showDocModal && selectedTech && (
        <Dialog
          isOpen={showDocModal}
          onClose={() => setShowDocModal(false)}
          title={`KYC Credentials: ${selectedTech.shop_name} (${selectedTech.profile?.full_name})`}
        >
          <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Aadhaar Card Document</p>
                <div className="mt-2 h-32 bg-slate-200 dark:bg-slate-700 rounded flex items-center justify-center font-bold text-slate-500">
                  📄 Aadhaar Front/Back Preview
                </div>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                <p className="font-bold text-slate-400 uppercase text-[10px]">PAN Card Document</p>
                <div className="mt-2 h-32 bg-slate-200 dark:bg-slate-700 rounded flex items-center justify-center font-bold text-slate-500">
                  📄 PAN Identification Preview
                </div>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                <p className="font-bold text-slate-400 uppercase text-[10px]">GST Registration License</p>
                <div className="mt-2 h-32 bg-slate-200 dark:bg-slate-700 rounded flex items-center justify-center font-bold text-slate-500">
                  📄 GST Certificate Preview
                </div>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                <p className="font-bold text-slate-400 uppercase text-[10px]">Shop License & Photos</p>
                <div className="mt-2 h-32 bg-slate-200 dark:bg-slate-700 rounded flex items-center justify-center font-bold text-slate-500">
                  📷 Shop Front License
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleOpenActionModal(selectedTech, 'Request Re-upload')}
              >
                🔄 Request Re-upload
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => handleOpenActionModal(selectedTech, 'Reject')}
              >
                ✕ Reject
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={selectedTech.profile?.is_verified}
                onClick={() => handleOpenActionModal(selectedTech, 'Approve')}
              >
                ✓ Approve Technician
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
          title={`Confirm Decision: ${actionType} Technician`}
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

export default TechnicianApprovalsModule;
