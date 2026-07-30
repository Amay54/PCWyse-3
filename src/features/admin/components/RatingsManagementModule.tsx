/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState, useEffect } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Dialog } from '@/components/ui/Dialog';
import { supabase } from '@/lib/supabase';
import { ratingEngine } from '@/services/engines/ratingEngine';
import { auditEngine } from '@/utils/auditEngine';
import { toast } from '@/components/ui/Toast';

interface RatingsManagementModuleProps {
  adminUserId?: string;
  onRefresh?: () => void;
}

export const RatingsManagementModule: React.FC<RatingsManagementModuleProps> = ({
  adminUserId,
  onRefresh,
}) => {
  const [activeTab, setActiveTab] = useState<'technicians' | 'delivery' | 'reviews'>('technicians');
  const [searchTerm, setSearchTerm] = useState('');
  const [_loading, setLoading] = useState(true);

  // Database Data
  const [technicians, setTechnicians] = useState<any[]>([]);
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [techReviews, setTechReviews] = useState<any[]>([]);
  const [deliveryReviews, setDeliveryReviews] = useState<any[]>([]);

  // Selected Entity for Detail Modal
  const [selectedEntity, setSelectedEntity] = useState<any | null>(null);
  const [entityType, setEntityType] = useState<'technician' | 'delivery'>('technician');
  const [showDetailModal, setShowDetailModal] = useState(false);

  // Mandatory Reason Modal State
  const [showActionModal, setShowActionModal] = useState(false);
  const [actionTarget, setActionTarget] = useState<{
    action: 'hide' | 'delete' | 'reset';
    reviewId?: string;
    entityId?: string;
    entityType?: 'technician' | 'delivery';
  } | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    loadRatingsData();
  }, []);

  const loadRatingsData = async () => {
    setLoading(true);
    try {
      // 1. Fetch Technicians
      const { data: techData } = await (supabase.from('technician_profiles') as any)
        .select('*, profile:profile_id(full_name, email, phone_number)')
        .order('average_rating', { ascending: false });
      setTechnicians(techData || []);

      // 2. Fetch Delivery Partners
      const { data: delData } = await (supabase.from('delivery_partner_profiles') as any)
        .select('*, profile:id(full_name, email, phone_number)')
        .order('average_rating', { ascending: false });
      setDeliveries(delData || []);

      // 3. Fetch Technician Reviews
      const { data: trData } = await (supabase.from('technician_reviews') as any)
        .select('*, customer:customer_id(full_name, email), technician:technician_id(shop_name, profile:profile_id(full_name))')
        .order('created_at', { ascending: false });
      setTechReviews(trData || []);

      // 4. Fetch Delivery Reviews
      const { data: drData } = await (supabase.from('delivery_partner_reviews') as any)
        .select('*, customer:customer_id(full_name, email), delivery_partner:delivery_partner_id(profile:id(full_name))')
        .order('created_at', { ascending: false });
      setDeliveryReviews(drData || []);
    } catch (err) {
      console.error('Failed to load ratings data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleExecuteAction = async () => {
    if (!actionTarget || !actionReason.trim()) {
      toast.error('Mandatory administrative reason is required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const { action, reviewId, entityId, entityType: targetType } = actionTarget;

      if (action === 'hide' && reviewId && targetType) {
        const table = targetType === 'technician' ? 'technician_reviews' : 'delivery_partner_reviews';
        const { error } = await (supabase.from(table) as any)
          .update({ is_hidden: true, updated_at: new Date().toISOString() })
          .eq('id', reviewId);
        if (error) throw error;

        await auditEngine.logAdminAction('hide_abusive_review', reviewId, {
          userId: adminUserId || 'admin',
          role: 'admin',
          metadata: { reviewId, targetType, reason: actionReason },
        });
        toast.success('Abusive review hidden successfully.');
      } else if (action === 'delete' && reviewId && targetType) {
        const table = targetType === 'technician' ? 'technician_reviews' : 'delivery_partner_reviews';
        const { error } = await (supabase.from(table) as any).delete().eq('id', reviewId);
        if (error) throw error;

        await auditEngine.logAdminAction('delete_abusive_review', reviewId, {
          userId: adminUserId || 'admin',
          role: 'admin',
          metadata: { reviewId, targetType, reason: actionReason },
        });
        toast.success('Abusive review deleted permanently.');
      } else if (action === 'reset' && entityId && targetType) {
        const res = await ratingEngine.resetRating(adminUserId || 'admin', targetType, entityId);
        if (!res.success) throw new Error(res.error);

        await auditEngine.logAdminAction('reset_rating', entityId, {
          userId: adminUserId || 'admin',
          role: 'admin',
          metadata: { entityId, targetType, reason: actionReason },
        });
        toast.success(`Rating reset to 0.0 ("No ratings yet").`);
      }

      setShowActionModal(false);
      setActionReason('');
      setActionTarget(null);
      loadRatingsData();
      if (onRefresh) onRefresh();
    } catch (err: any) {
      toast.error(err.message || 'Failed to process rating action.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Module Navigation & Header */}
      <Card className="p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h3 className="font-extrabold text-base text-slate-800 dark:text-slate-100 flex items-center gap-2">
              ⭐ Ratings & Reviews Management Console
            </h3>
            <p className="text-xs text-slate-400">
              Audit customer reviews, hide abusive content, inspect ratings breakdown, and manage zero-state resets.
            </p>
          </div>

          <div className="flex gap-2 w-full sm:w-auto">
            <Button
              variant={activeTab === 'technicians' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setActiveTab('technicians')}
              className="text-xs font-bold"
            >
              👨‍🔧 Technicians ({technicians.length})
            </Button>
            <Button
              variant={activeTab === 'delivery' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setActiveTab('delivery')}
              className="text-xs font-bold"
            >
              🚚 Delivery Partners ({deliveries.length})
            </Button>
            <Button
              variant={activeTab === 'reviews' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setActiveTab('reviews')}
              className="text-xs font-bold"
            >
              💬 Recent Reviews ({techReviews.length + deliveryReviews.length})
            </Button>
          </div>
        </div>

        <Input
          placeholder="Search by name, email, review text..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="text-xs"
        />
      </Card>

      {/* Technicians Ratings Table */}
      {activeTab === 'technicians' && (
        <Card className="p-0 border-slate-200 dark:border-slate-800 overflow-hidden shadow-md bg-white dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">Technician / Shop</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Average Rating</th>
                  <th className="py-3 px-4">Total Reviews</th>
                  <th className="py-3 px-4">Rating Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold text-slate-700 dark:text-slate-200">
                {technicians
                  .filter(
                    (t) =>
                      (t.shop_name && t.shop_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
                      (t.profile?.full_name && t.profile.full_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
                      (t.profile?.email && t.profile.email.toLowerCase().includes(searchTerm.toLowerCase()))
                  )
                  .map((t) => {
                    const totalReviews = Number(t.total_reviews || 0);
                    const avgRating = Number(t.average_rating || 0.0);

                    return (
                      <tr key={t.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                          {t.shop_name || t.profile?.full_name || 'Technician'}
                        </td>
                        <td className="py-3 px-4">
                          <p>{t.profile?.email}</p>
                          <p className="text-[10px] text-slate-400">{t.profile?.phone_number || 'N/A'}</p>
                        </td>
                        <td className="py-3 px-4 font-bold text-amber-500">
                          {totalReviews > 0 ? `⭐ ${avgRating.toFixed(1)} / 5.0` : '⭐ 0.0'}
                        </td>
                        <td className="py-3 px-4 font-mono">{totalReviews} Reviews</td>
                        <td className="py-3 px-4">
                          {totalReviews === 0 || avgRating === 0 ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full">
                              ⭐ No ratings yet
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full">
                              🟢 Active Customer Ratings
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedEntity(t);
                              setEntityType('technician');
                              setShowDetailModal(true);
                            }}
                            className="text-[10px] px-2 py-1"
                          >
                            👁️ View Reviews
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => {
                              setActionTarget({ action: 'reset', entityId: t.id, entityType: 'technician' });
                              setShowActionModal(true);
                            }}
                            className="text-[10px] px-2 py-1"
                          >
                            🔄 Reset Rating
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Delivery Partners Ratings Table */}
      {activeTab === 'delivery' && (
        <Card className="p-0 border-slate-200 dark:border-slate-800 overflow-hidden shadow-md bg-white dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">Delivery Partner</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Average Rating</th>
                  <th className="py-3 px-4">Total Reviews</th>
                  <th className="py-3 px-4">Rating Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold text-slate-700 dark:text-slate-200">
                {deliveries
                  .filter(
                    (d) =>
                      (d.profile?.full_name && d.profile.full_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
                      (d.profile?.email && d.profile.email.toLowerCase().includes(searchTerm.toLowerCase()))
                  )
                  .map((d) => {
                    const totalReviews = Number(d.total_reviews || 0);
                    const avgRating = Number(d.average_rating || 0.0);

                    return (
                      <tr key={d.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                          {d.profile?.full_name || 'Delivery Partner'}
                        </td>
                        <td className="py-3 px-4">
                          <p>{d.profile?.email}</p>
                          <p className="text-[10px] text-slate-400">{d.profile?.phone_number || 'N/A'}</p>
                        </td>
                        <td className="py-3 px-4 font-bold text-amber-500">
                          {totalReviews > 0 ? `⭐ ${avgRating.toFixed(1)} / 5.0` : '⭐ 0.0'}
                        </td>
                        <td className="py-3 px-4 font-mono">{totalReviews} Reviews</td>
                        <td className="py-3 px-4">
                          {totalReviews === 0 || avgRating === 0 ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full">
                              ⭐ No ratings yet
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full">
                              🟢 Active Customer Ratings
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedEntity(d);
                              setEntityType('delivery');
                              setShowDetailModal(true);
                            }}
                            className="text-[10px] px-2 py-1"
                          >
                            👁️ View Reviews
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => {
                              setActionTarget({ action: 'reset', entityId: d.id, entityType: 'delivery' });
                              setShowActionModal(true);
                            }}
                            className="text-[10px] px-2 py-1"
                          >
                            🔄 Reset Rating
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Recent Reviews Stream */}
      {activeTab === 'reviews' && (
        <Card className="p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 space-y-4 shadow-md text-xs">
          <h4 className="font-extrabold text-slate-800 dark:text-slate-100 text-sm">
            💬 Real Customer Review Log ({techReviews.length + deliveryReviews.length})
          </h4>

          <div className="space-y-3">
            {[...techReviews.map((r) => ({ ...r, _type: 'technician' as const })), ...deliveryReviews.map((r) => ({ ...r, _type: 'delivery' as const }))]
              .filter(
                (r) =>
                  (r.review && r.review.toLowerCase().includes(searchTerm.toLowerCase())) ||
                  (r.customer?.full_name && r.customer.full_name.toLowerCase().includes(searchTerm.toLowerCase()))
              )
              .map((rev) => (
                <div
                  key={rev.id}
                  className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${
                    rev.is_hidden
                      ? 'bg-rose-50/50 border-rose-200 dark:bg-rose-950/20 dark:border-rose-900 opacity-60'
                      : 'bg-slate-50 border-slate-200 dark:bg-slate-800/80 dark:border-slate-700'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-amber-500">⭐ {rev.rating} / 5</span>
                      <span className="font-extrabold text-slate-800 dark:text-slate-100">
                        Customer: {rev.customer?.full_name || 'Customer'}
                      </span>
                      <span className="text-[9px] px-1.5 py-0.5 bg-slate-200 dark:bg-slate-700 font-mono rounded">
                        {rev._type === 'technician' ? 'Tech Review' : 'Courier Review'}
                      </span>
                      {rev.is_hidden && (
                        <span className="text-[9px] px-1.5 py-0.5 bg-rose-100 text-rose-800 font-extrabold rounded">
                          🚫 Hidden Abusive Review
                        </span>
                      )}
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 italic text-[11px]">
                      "{rev.review || 'No written comment.'}"
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Date: {new Date(rev.created_at).toLocaleString()} | Repair ID: {rev.repair_id?.slice(0, 8)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    {!rev.is_hidden && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setActionTarget({ action: 'hide', reviewId: rev.id, entityType: rev._type });
                          setShowActionModal(true);
                        }}
                        className="text-[10px] px-2 py-1 text-amber-700 border-amber-300"
                      >
                        🚫 Hide
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        setActionTarget({ action: 'delete', reviewId: rev.id, entityType: rev._type });
                        setShowActionModal(true);
                      }}
                      className="text-[10px] px-2 py-1"
                    >
                      🗑️ Delete
                    </Button>
                  </div>
                </div>
              ))}
          </div>
        </Card>
      )}

      {/* Entity Reviews Detail Modal */}
      {showDetailModal && selectedEntity && (
        <Dialog
          isOpen={showDetailModal}
          onClose={() => setShowDetailModal(false)}
          title={`Reviews & Rating Audit: ${selectedEntity.shop_name || selectedEntity.profile?.full_name}`}
        >
          <div className="space-y-4 max-h-[75vh] overflow-y-auto text-xs">
            <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-800 flex justify-between items-center">
              <div>
                <p className="font-extrabold text-amber-900 dark:text-amber-300 text-sm">
                  ⭐ Current Rating: {Number(selectedEntity.average_rating || 0).toFixed(1)} / 5.0
                </p>
                <p className="text-amber-700 dark:text-amber-400 text-xs">
                  Total Reviews: {selectedEntity.total_reviews || 0}
                </p>
              </div>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  setActionTarget({ action: 'reset', entityId: selectedEntity.id, entityType });
                  setShowActionModal(true);
                }}
              >
                🔄 Reset Rating to 0.0
              </Button>
            </div>

            <div className="space-y-2">
              <h5 className="font-extrabold text-slate-800 dark:text-slate-200 text-xs">Customer Reviews</h5>
              {(entityType === 'technician' ? techReviews : deliveryReviews)
                .filter((r) => (entityType === 'technician' ? r.technician_id === selectedEntity.id : r.delivery_partner_id === selectedEntity.id))
                .map((rev) => (
                  <div key={rev.id} className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg border flex justify-between items-start gap-2">
                    <div>
                      <span className="font-bold text-amber-500">⭐ {rev.rating} / 5</span>
                      <p className="text-slate-700 dark:text-slate-300 mt-1">{rev.review || 'No comment.'}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        setActionTarget({ action: 'delete', reviewId: rev.id, entityType });
                        setShowActionModal(true);
                      }}
                      className="text-[10px]"
                    >
                      Delete
                    </Button>
                  </div>
                ))}
            </div>
          </div>
        </Dialog>
      )}

      {/* Mandatory Administrative Action Reason Dialog */}
      {showActionModal && actionTarget && (
        <Dialog
          isOpen={showActionModal}
          onClose={() => setShowActionModal(false)}
          title={`Confirm Administrative Action: ${actionTarget.action.toUpperCase()}`}
        >
          <div className="space-y-4 text-xs">
            <p className="font-bold text-slate-700 dark:text-slate-300">
              Please enter the mandatory administrative reason to proceed with rating action:{' '}
              <span className="text-indigo-600 font-extrabold uppercase">{actionTarget.action}</span>.
            </p>

            <Input
              placeholder="Mandatory administrative audit reason..."
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              className="text-xs"
            />

            <div className="flex justify-end gap-2 pt-3 border-t">
              <Button variant="outline" size="sm" onClick={() => setShowActionModal(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={handleExecuteAction}
                disabled={isSubmitting || !actionReason.trim()}
              >
                {isSubmitting ? 'Processing...' : 'Confirm & Apply Audit Log'}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
};

export default RatingsManagementModule;
