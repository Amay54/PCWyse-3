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
import { downloadInvoicePDF } from '@/utils/invoiceGenerator';

interface PaymentsModuleProps {
  payments: any[];
  adminUserId?: string;
  onRefresh?: () => void;
}

export const PaymentsModule: React.FC<PaymentsModuleProps> = ({
  payments = [],
  adminUserId = '',
  onRefresh,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<
    'customer_payments' | 'tech_payouts' | 'courier_payouts' | 'commission' | 'refunds' | 'wallets' | 'settlements'
  >('customer_payments');

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [dateRangeFilter, setDateRangeFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;

  // Selected Transaction for Details Drawer
  const [selectedPayment, setSelectedPayment] = useState<any | null>(null);
  const [showDrawer, setShowDrawer] = useState(false);

  // Refund / Settlement Modal State
  const [actionType, setActionType] = useState<'refund' | 'settle' | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [refundAmount, setRefundAmount] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);

  // Compute breakdown metrics
  let totalGrossVolume = 0;
  let totalCommissionEarned = 0;
  let totalRefundsIssued = 0;
  let totalSettledPayouts = 0;

  payments.forEach((p) => {
    const amt = Number(p.amount || 0);
    if (p.payment_status === 'Paid') {
      totalGrossVolume += amt;
      totalCommissionEarned += amt * 0.05; // 5% platform commission
      totalSettledPayouts += amt * 0.80; // 80% technician / courier payout
    } else if (p.payment_status === 'Refunded') {
      totalRefundsIssued += Number(p.refund_amount || amt);
    }
  });

  // Filtered Payments
  const filteredPayments = payments.filter((p) => {
    const searchStr = searchTerm.toLowerCase();
    const matchesSearch =
      (p.id || '').toLowerCase().includes(searchStr) ||
      (p.repair_request_id || '').toLowerCase().includes(searchStr) ||
      (p.payment_method || '').toLowerCase().includes(searchStr) ||
      (p.razorpay_payment_id || '').toLowerCase().includes(searchStr);

    if (!matchesSearch) return false;

    // Sub-tab specific filtering
    if (activeSubTab === 'refunds') {
      if (p.payment_status !== 'Refunded' && !p.refund_amount) return false;
    } else if (activeSubTab === 'settlements') {
      if (p.settlement_status !== 'Settled') return false;
    }

    // Status Filter
    if (statusFilter !== 'all' && p.payment_status !== statusFilter) return false;

    // Method Filter
    if (methodFilter !== 'all' && (p.payment_method || '').toLowerCase() !== methodFilter.toLowerCase()) return false;

    // Date Filter
    if (dateRangeFilter !== 'all' && p.created_at) {
      const pDate = new Date(p.created_at).getTime();
      const now = Date.now();
      if (dateRangeFilter === 'today' && pDate < now - 86400000) return false;
      if (dateRangeFilter === 'week' && pDate < now - 7 * 86400000) return false;
      if (dateRangeFilter === 'month' && pDate < now - 30 * 86400000) return false;
    }

    return true;
  });

  const totalPages = Math.ceil(filteredPayments.length / itemsPerPage) || 1;
  const paginatedPayments = filteredPayments.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // Handle Refund Execution
  const handleExecuteRefund = async () => {
    if (!selectedPayment) return;
    if (selectedPayment.payment_status === 'Refunded') {
      toast.warning('This payment has already been refunded. Duplicate refund prevented.');
      return;
    }
    if (!refundReason.trim()) {
      toast.error('Mandatory refund reason is required.');
      return;
    }

    setIsProcessing(true);
    try {
      const refundVal = refundAmount || Number(selectedPayment.amount);

      const { error } = await (supabase.from('payments') as any)
        .update({
          payment_status: 'Refunded',
          refund_amount: refundVal,
          refund_reason: refundReason.trim(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedPayment.id);

      if (error) throw error;

      await auditEngine.logAdminAction('process_refund', selectedPayment.id, {
        userId: adminUserId,
        role: 'admin',
        metadata: {
          repair_id: selectedPayment.repair_request_id,
          original_amount: selectedPayment.amount,
          refund_amount: refundVal,
          reason: refundReason,
        },
      });

      toast.success(`Refund of ₹${refundVal} processed successfully.`);
      setActionType(null);
      setShowDrawer(false);
      if (onRefresh) onRefresh();
    } catch (err: any) {
      toast.error(err.message || 'Refund processing failed.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle Settlement Execution
  const handleExecuteSettlement = async () => {
    if (!selectedPayment) return;
    if (selectedPayment.settlement_status === 'Settled') {
      toast.warning('This transaction payout is already settled. Duplicate settlement prevented.');
      return;
    }

    setIsProcessing(true);
    try {
      const { error } = await (supabase.from('payments') as any)
        .update({
          settlement_status: 'Settled',
          settled_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedPayment.id);

      if (error) throw error;

      await auditEngine.logAdminAction('settle_payout', selectedPayment.id, {
        userId: adminUserId,
        role: 'admin',
        metadata: {
          repair_id: selectedPayment.repair_request_id,
          amount: selectedPayment.amount,
        },
      });

      toast.success('Payout settled successfully.');
      setActionType(null);
      setShowDrawer(false);
      if (onRefresh) onRefresh();
    } catch (err: any) {
      toast.error(err.message || 'Settlement execution failed.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Export Financial CSV Report
  const handleExportFinancialCSV = () => {
    const headers = [
      'Transaction ID',
      'Repair ID',
      'Amount (₹)',
      'GST (18%)',
      'Platform Comm (5%)',
      'Payout Share (80%)',
      'Payment Method',
      'Payment Status',
      'Settlement Status',
      'Created Date',
    ];

    const rows = filteredPayments.map((p) => {
      const amt = Number(p.amount || 0);
      return [
        p.id,
        p.repair_request_id || '',
        amt,
        (amt * 0.18).toFixed(2),
        (amt * 0.05).toFixed(2),
        (amt * 0.80).toFixed(2),
        p.payment_method || 'Online',
        p.payment_status || 'Paid',
        p.settlement_status || 'Pending',
        new Date(p.created_at || Date.now()).toLocaleString(),
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csvContent);
    link.download = `PCWyse_Financial_Report_${activeSubTab}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  return (
    <div className="space-y-6">
      {/* Financial Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="p-4 border-l-4 border-l-emerald-500 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Gross Payment Volume</p>
          <h4 className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">₹{totalGrossVolume.toLocaleString()}</h4>
        </Card>
        <Card className="p-4 border-l-4 border-l-indigo-500 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Platform Commission (5%)</p>
          <h4 className="text-xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">₹{totalCommissionEarned.toLocaleString()}</h4>
        </Card>
        <Card className="p-4 border-l-4 border-l-purple-500 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Settled Partner Payouts</p>
          <h4 className="text-xl font-extrabold text-purple-600 dark:text-purple-400 mt-1">₹{totalSettledPayouts.toLocaleString()}</h4>
        </Card>
        <Card className="p-4 border-l-4 border-l-rose-500 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Total Refunds Issued</p>
          <h4 className="text-xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">₹{totalRefundsIssued.toLocaleString()}</h4>
        </Card>
      </div>

      {/* Sub-Tab Navigation Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex gap-2 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {[
            { id: 'customer_payments', label: '💳 Customer Payments' },
            { id: 'tech_payouts', label: '🛠️ Technician Payouts' },
            { id: 'courier_payouts', label: '🚚 Courier Payouts' },
            { id: 'commission', label: '📈 Commission' },
            { id: 'refunds', label: '🔄 Refunds' },
            { id: 'wallets', label: '👛 Wallet Balances' },
            { id: 'settlements', label: '🏛️ Settlement History' },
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
              {tab.label}
            </Button>
          ))}
        </div>

        <Button size="sm" variant="outline" onClick={handleExportFinancialCSV} className="text-xs font-bold">
          📥 Export CSV ({filteredPayments.length})
        </Button>
      </div>

      {/* Filter Bar */}
      <Card className="p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          <Input
            placeholder="Search TxID, Repair ID, Razorpay ID..."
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
              { value: 'all', label: 'All Payment Statuses' },
              { value: 'Paid', label: 'Paid Only' },
              { value: 'Pending', label: 'Pending Payment' },
              { value: 'Refunded', label: 'Refunded' },
              { value: 'Failed', label: 'Failed' },
            ]}
            className="text-xs"
          />

          <Select
            value={methodFilter}
            onChange={(e) => {
              setMethodFilter(e.target.value);
              setCurrentPage(1);
            }}
            options={[
              { value: 'all', label: 'All Payment Methods' },
              { value: 'upi', label: 'UPI / Razorpay' },
              { value: 'card', label: 'Credit/Debit Card' },
              { value: 'netbanking', label: 'Net Banking' },
              { value: 'cash', label: 'Cash on Delivery' },
            ]}
            className="text-xs"
          />

          <Select
            value={dateRangeFilter}
            onChange={(e) => {
              setDateRangeFilter(e.target.value);
              setCurrentPage(1);
            }}
            options={[
              { value: 'all', label: 'All Time' },
              { value: 'today', label: 'Today' },
              { value: 'week', label: 'This Week' },
              { value: 'month', label: 'This Month' },
            ]}
            className="text-xs"
          />
        </div>
      </Card>

      {/* Payments Table */}
      <Card className="p-0 border-slate-200 dark:border-slate-800 overflow-hidden shadow-md bg-white dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">TxID / Order ID</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">GST (18%)</th>
                <th className="py-3 px-4">Commission (5%)</th>
                <th className="py-3 px-4">Payout Share (80%)</th>
                <th className="py-3 px-4">Payment Status</th>
                <th className="py-3 px-4">Settlement</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold text-slate-700 dark:text-slate-200">
              {paginatedPayments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 font-bold">
                    No payment records match your filters.
                  </td>
                </tr>
              ) : (
                paginatedPayments.map((p) => {
                  const amt = Number(p.amount || 0);
                  const gst = amt * 0.18;
                  const comm = amt * 0.05;
                  const share = amt * 0.80;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <p className="font-mono font-bold text-slate-900 dark:text-white">#{p.id.slice(0, 8)}</p>
                        <p className="text-[10px] text-slate-400">Repair: #{p.repair_request_id?.slice(0, 8)}</p>
                      </td>
                      <td className="py-3 px-4 font-extrabold text-emerald-600 dark:text-emerald-400">
                        ₹{amt.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-slate-500">₹{gst.toFixed(2)}</td>
                      <td className="py-3 px-4 text-indigo-600 font-bold">₹{comm.toFixed(2)}</td>
                      <td className="py-3 px-4 text-purple-600 font-bold">₹{share.toFixed(2)}</td>
                      <td className="py-3 px-4">
                        {p.payment_status === 'Paid' ? (
                          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">✓ Paid</span>
                        ) : p.payment_status === 'Refunded' ? (
                          <span className="text-xs font-bold text-rose-600 dark:text-rose-400">↩ Refunded</span>
                        ) : (
                          <span className="text-xs font-bold text-amber-600 dark:text-amber-400">⏳ Pending</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {p.settlement_status === 'Settled' ? (
                          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">✓ Settled</span>
                        ) : (
                          <span className="text-xs font-bold text-slate-400">Unsettled</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelectedPayment(p);
                            setRefundAmount(Number(p.amount || 0));
                            setShowDrawer(true);
                          }}
                          className="text-[11px] px-2 py-1"
                        >
                          👁️ Inspect
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => downloadInvoicePDF({ id: p.repair_request_id, updated_at: p.updated_at }, p)}
                          className="text-[11px] px-2 py-1 font-bold"
                        >
                          📄 Invoice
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
            Showing {paginatedPayments.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to{' '}
            {Math.min(currentPage * itemsPerPage, filteredPayments.length)} of {filteredPayments.length} transactions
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

      {/* Payment Details Drawer / Modal */}
      {showDrawer && selectedPayment && (
        <Dialog
          isOpen={showDrawer}
          onClose={() => setShowDrawer(false)}
          title={`Financial Transaction: #${selectedPayment.id.slice(0, 8)}`}
        >
          <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1 text-xs">
            <div className="bg-slate-900 text-white p-4 rounded-xl space-y-2">
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="text-lg font-black text-emerald-400">₹{Number(selectedPayment.amount || 0).toLocaleString()}</h4>
                  <p className="text-slate-400">Transaction ID: {selectedPayment.id}</p>
                </div>
                <span className="font-bold px-2.5 py-1 rounded bg-slate-800 border border-slate-700 text-xs">
                  {selectedPayment.payment_status}
                </span>
              </div>
              <p className="text-slate-300"><strong>Repair ID:</strong> {selectedPayment.repair_request_id}</p>
              <p className="text-slate-300"><strong>Razorpay Payment ID:</strong> {selectedPayment.razorpay_payment_id || 'N/A (Simulated / Local)'}</p>
            </div>

            {/* Financial Ledger Breakdown */}
            <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2">
              <h4 className="font-extrabold text-slate-800 dark:text-slate-100 border-b pb-1 text-xs">💰 Financial Audit Breakdown</h4>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <p><strong>Gross Amount:</strong> ₹{selectedPayment.amount}</p>
                <p><strong>GST (18%):</strong> ₹{(Number(selectedPayment.amount) * 0.18).toFixed(2)}</p>
                <p><strong>Platform Commission (5%):</strong> ₹{(Number(selectedPayment.amount) * 0.05).toFixed(2)}</p>
                <p><strong>Technician Payout Share:</strong> ₹{(Number(selectedPayment.amount) * 0.80).toFixed(2)}</p>
                <p><strong>Courier Payout Share:</strong> ₹{(Number(selectedPayment.amount) * 0.10).toFixed(2)}</p>
                <p><strong>Settlement Status:</strong> {selectedPayment.settlement_status || 'Pending'}</p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex justify-end gap-2 border-t pt-3">
              {selectedPayment.settlement_status !== 'Settled' && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setActionType('settle')}
                  className="font-bold text-emerald-600 border-emerald-300 hover:bg-emerald-50"
                >
                  🏛️ Execute Settlement
                </Button>
              )}
              {selectedPayment.payment_status !== 'Refunded' && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setActionType('refund')}
                  className="font-bold"
                >
                  ↩ Issue Refund
                </Button>
              )}
            </div>
          </div>
        </Dialog>
      )}

      {/* Mandatory Refund / Settle Prompt Dialog */}
      {actionType && selectedPayment && (
        <Dialog
          isOpen={Boolean(actionType)}
          onClose={() => setActionType(null)}
          title={actionType === 'refund' ? 'Process Customer Refund' : 'Settle Partner Payout'}
        >
          <div className="space-y-4 text-xs">
            <p className="font-bold text-slate-700 dark:text-slate-300">
              {actionType === 'refund'
                ? `Enter mandatory refund reason and verify refund amount for Tx #${selectedPayment.id.slice(0, 8)}:`
                : `Confirm manual financial settlement for Tx #${selectedPayment.id.slice(0, 8)}:`}
            </p>

            {actionType === 'refund' && (
              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300">Refund Amount (₹)</label>
                <Input
                  type="number"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(Number(e.target.value))}
                  className="text-xs"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Mandatory Decision Reason</label>
              <Input
                placeholder="Reason for financial mutation..."
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 border-t pt-3">
              <Button variant="outline" size="sm" onClick={() => setActionType(null)}>
                Cancel
              </Button>
              <Button
                variant={actionType === 'refund' ? 'danger' : 'primary'}
                size="sm"
                onClick={actionType === 'refund' ? handleExecuteRefund : handleExecuteSettlement}
                disabled={isProcessing || !refundReason.trim()}
              >
                {isProcessing ? 'Processing...' : actionType === 'refund' ? 'Confirm Refund' : 'Confirm Settlement'}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
};

export default PaymentsModule;
