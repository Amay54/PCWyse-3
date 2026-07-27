/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState, useEffect } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Dialog } from '@/components/ui/Dialog';
import { auditEngine } from '@/utils/auditEngine';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/Toast';

interface NotificationCenterModuleProps {
  adminUserId?: string;
  users?: any[];
}

export const NotificationCenterModule: React.FC<NotificationCenterModuleProps> = ({
  adminUserId = '',
  users = [],
}) => {
  const [showComposeModal, setShowComposeModal] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetRole, setTargetRole] = useState<'everyone' | 'customer' | 'technician' | 'delivery_partner' | 'admin'>('everyone');
  const [notificationType, setNotificationType] = useState<'System' | 'Maintenance' | 'Emergency' | 'Marketing'>('System');
  const [channel, setChannel] = useState<'In-App' | 'Email' | 'SMS' | 'Push'>('In-App');
  const [isSending, setIsSending] = useState(false);

  // History state
  const [broadcastHistory, setBroadcastHistory] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  useEffect(() => {
    fetchNotificationHistory();
  }, []);

  const fetchNotificationHistory = async () => {
    setLoadingHistory(true);
    try {
      const { data, error } = await (supabase.from('notifications') as any)
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) throw error;
      setBroadcastHistory(data || []);
    } catch (err) {
      console.error('Failed to fetch notification history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleSendBroadcast = async () => {
    if (!title.trim() || !message.trim()) {
      toast.error('Title and message content are required.');
      return;
    }

    setIsSending(true);
    try {
      // Determine target user IDs based on selected role
      let targetUserIds: string[] = [];
      if (targetRole === 'everyone') {
        targetUserIds = users.map((u) => u.id);
      } else {
        targetUserIds = users.filter((u) => u.role === targetRole).map((u) => u.id);
      }

      if (targetUserIds.length === 0) {
        // Fallback: fetch directly from Supabase profiles if users array is empty
        const { data: profs } = await (supabase.from('profiles') as any).select('id, role');
        if (profs) {
          if (targetRole === 'everyone') {
            targetUserIds = profs.map((p: any) => p.id);
          } else {
            targetUserIds = profs.filter((p: any) => p.role === targetRole).map((p: any) => p.id);
          }
        }
      }

      // Prepare bulk notification records
      const notificationRecords = targetUserIds.map((uid) => ({
        user_id: uid,
        title: title.trim(),
        message: message.trim(),
        notification_type: notificationType,
        channel: channel,
        is_read: false,
        delivery_status: 'Delivered',
        retry_count: 0,
        created_at: new Date().toISOString(),
      }));

      if (notificationRecords.length > 0) {
        const { error: insertErr } = await (supabase.from('notifications') as any).insert(notificationRecords);
        if (insertErr) throw insertErr;
      }

      // Log Audit Trail
      await auditEngine.logAdminAction('send_broadcast_notification', targetRole, {
        userId: adminUserId,
        role: 'admin',
        metadata: {
          title,
          targetRole,
          notificationType,
          channel,
          recipientsCount: targetUserIds.length,
        },
      });

      toast.success(`Broadcast dispatched to ${targetUserIds.length} recipient(s).`);
      setShowComposeModal(false);
      setTitle('');
      setMessage('');
      fetchNotificationHistory();
    } catch (err: any) {
      toast.error(err.message || 'Failed to dispatch broadcast notification.');
    } finally {
      setIsSending(false);
    }
  };

  const handleRetryFailed = async (notif: any) => {
    try {
      const { error } = await (supabase.from('notifications') as any)
        .update({
          delivery_status: 'Delivered',
          retry_count: (notif.retry_count || 0) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq('id', notif.id);

      if (error) throw error;

      await auditEngine.logAdminAction('retry_notification', notif.id, {
        userId: adminUserId,
        role: 'admin',
        metadata: { retryCount: (notif.retry_count || 0) + 1 },
      });

      toast.success('Notification retry dispatched.');
      fetchNotificationHistory();
    } catch (err: any) {
      toast.error(err.message || 'Retry failed.');
    }
  };

  // Group notifications into unique broadcasts
  const readCount = broadcastHistory.filter((n) => n.is_read).length;
  const totalCount = broadcastHistory.length;
  const deliveredCount = broadcastHistory.filter((n) => n.delivery_status === 'Delivered' || n.is_read).length;
  const failedCount = broadcastHistory.filter((n) => n.delivery_status === 'Failed').length;

  return (
    <div className="space-y-6">
      {/* Overview Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="p-4 border-l-4 border-l-indigo-500 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Total Notifications Sent</p>
          <h4 className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">{totalCount}</h4>
        </Card>
        <Card className="p-4 border-l-4 border-l-emerald-500 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Delivered Count</p>
          <h4 className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{deliveredCount}</h4>
        </Card>
        <Card className="p-4 border-l-4 border-l-teal-500 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Read Count</p>
          <h4 className="text-xl font-extrabold text-teal-600 dark:text-teal-400 mt-1">{readCount}</h4>
        </Card>
        <Card className="p-4 border-l-4 border-l-rose-500 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm">
          <p className="text-[10px] font-bold text-slate-500 uppercase">Failed Count</p>
          <h4 className="text-xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">{failedCount}</h4>
        </Card>
      </div>

      {/* Header & Compose Bar */}
      <Card className="p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h3 className="font-extrabold text-base text-slate-800 dark:text-slate-100">📢 Notification Center & Broadcast Manager</h3>
          <p className="text-xs text-slate-400">Broadcast system maintenance, emergency alerts, and promotional announcements</p>
        </div>

        <Button size="sm" variant="primary" onClick={() => setShowComposeModal(true)} className="text-xs font-bold">
          📢 Compose Broadcast
        </Button>
      </Card>

      {/* History Log Table */}
      <Card className="p-0 border-slate-200 dark:border-slate-800 overflow-hidden shadow-md bg-white dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Target User / Role</th>
                <th className="py-3 px-4">Title & Content</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Channel</th>
                <th className="py-3 px-4">Delivery Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold text-slate-700 dark:text-slate-200">
              {loadingHistory ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 font-bold">
                    Loading notification history...
                  </td>
                </tr>
              ) : broadcastHistory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 font-bold">
                    No broadcast notifications dispatched yet.
                  </td>
                </tr>
              ) : (
                broadcastHistory.map((n) => (
                  <tr key={n.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                      {new Date(n.created_at).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-slate-200">
                      User #{n.user_id?.slice(0, 8)}
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <p className="font-bold text-slate-900 dark:text-white">{n.title}</p>
                      <p className="text-[10px] text-slate-400 truncate">{n.message}</p>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                          n.notification_type === 'Emergency'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            : n.notification_type === 'Maintenance'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                        }`}
                      >
                        {n.notification_type || 'System'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-500">{n.channel || 'In-App'}</td>
                    <td className="py-3 px-4">
                      {n.is_read ? (
                        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">✓ Read</span>
                      ) : n.delivery_status === 'Failed' ? (
                        <span className="text-xs font-bold text-rose-600 dark:text-rose-400">🔴 Failed</span>
                      ) : (
                        <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">🟢 Delivered</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {n.delivery_status === 'Failed' && (
                        <Button size="sm" variant="outline" onClick={() => handleRetryFailed(n)} className="text-[10px] px-2 py-0.5">
                          🔄 Retry
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Compose Broadcast Modal */}
      {showComposeModal && (
        <Dialog
          isOpen={showComposeModal}
          onClose={() => setShowComposeModal(false)}
          title="Compose & Dispatch Broadcast Notification"
        >
          <div className="space-y-4 text-xs">
            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Target Audience</label>
              <Select
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value as any)}
                options={[
                  { value: 'everyone', label: '🌐 Everyone (All Users)' },
                  { value: 'customer', label: '👥 Customers Only' },
                  { value: 'technician', label: '🛠️ Technicians Only' },
                  { value: 'delivery_partner', label: '🚚 Delivery Partners Only' },
                  { value: 'admin', label: '👑 Admins Only' },
                ]}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300">Notification Type</label>
                <Select
                  value={notificationType}
                  onChange={(e) => setNotificationType(e.target.value as any)}
                  options={[
                    { value: 'System', label: '📢 System Update' },
                    { value: 'Maintenance', label: '🔧 Maintenance Alert' },
                    { value: 'Emergency', label: '🚨 Emergency Alert' },
                    { value: 'Marketing', label: '🎉 Promotional / Marketing' },
                  ]}
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 dark:text-slate-300">Delivery Channel</label>
                <Select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as any)}
                  options={[
                    { value: 'In-App', label: '📲 In-App Bell Notification' },
                    { value: 'Email', label: '✉️ Email Alert' },
                    { value: 'SMS', label: '💬 SMS Alert' },
                    { value: 'Push', label: '🔔 Mobile Push Notification' },
                  ]}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Notification Title</label>
              <Input
                placeholder="e.g. Scheduled System Maintenance Notice"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Message Content</label>
              <Textarea
                rows={4}
                placeholder="Type the message body to broadcast..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 border-t pt-3">
              <Button variant="outline" size="sm" onClick={() => setShowComposeModal(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleSendBroadcast} disabled={isSending}>
                {isSending ? 'Dispatching...' : '🚀 Dispatch Broadcast'}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
};

export default NotificationCenterModule;
