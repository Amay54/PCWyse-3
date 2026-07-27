/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';

interface AuditLogsModuleProps {
  auditLogs?: any[];
}

export const AuditLogsModule: React.FC<AuditLogsModuleProps> = ({ auditLogs = [] }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  // Filter logs
  const filteredLogs = auditLogs.filter((log) => {
    const activityStr = typeof log.activity === 'string' ? log.activity : JSON.stringify(log.activity || {});
    const searchMatch =
      activityStr.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (log.user_id || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (log.ip_address || '').includes(searchTerm);

    if (!searchMatch) return false;

    if (actionFilter === 'all') return true;
    if (actionFilter === 'admin_actions') return activityStr.includes('admin_action') || activityStr.includes('technician_') || activityStr.includes('courier_');
    if (actionFilter === 'repairs') return activityStr.includes('repair');
    if (actionFilter === 'users') return activityStr.includes('user') || activityStr.includes('login') || activityStr.includes('logout');

    return true;
  });

  const totalPages = Math.ceil(filteredLogs.length / itemsPerPage) || 1;
  const paginatedLogs = filteredLogs.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const parseActivity = (activityRaw: any) => {
    if (!activityRaw) return { action: 'Unknown Action', metadata: {} };
    if (typeof activityRaw === 'string') {
      try {
        return JSON.parse(activityRaw);
      } catch {
        return { action: activityRaw, metadata: {} };
      }
    }
    return activityRaw;
  };

  const handleExportCSV = () => {
    const headers = ['Log ID', 'User ID', 'Action', 'Metadata', 'IP Address', 'Device', 'Timestamp'];
    const rows = filteredLogs.map((log) => {
      const parsed = parseActivity(log.activity);
      return [
        log.id || '',
        log.user_id || 'System/Admin',
        `"${parsed.action || 'Unknown'}"`,
        `"${JSON.stringify(parsed.metadata || {}).replace(/"/g, '""')}"`,
        log.ip_address || 'N/A',
        `"${log.device || 'Browser'}"`,
        new Date(log.created_at || Date.now()).toLocaleString(),
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csvContent);
    link.download = `PCWyse_Audit_Logs_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  return (
    <div className="space-y-6">
      {/* Header & Filter Card */}
      <Card className="p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h3 className="font-extrabold text-base text-slate-800 dark:text-slate-100">📜 Immutable Administrative Audit Logs</h3>
            <p className="text-xs text-slate-400">Complete, tamper-proof activity trail of all system mutations and approvals</p>
          </div>
          <Button size="sm" variant="outline" onClick={handleExportCSV} className="text-xs font-bold">
            📥 Export Audit CSV ({filteredLogs.length})
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          <Input
            placeholder="Search action, User ID, IP Address..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="text-xs"
          />

          <Select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setCurrentPage(1);
            }}
            options={[
              { value: 'all', label: 'All Activity Events' },
              { value: 'admin_actions', label: '👑 Admin & Approval Actions' },
              { value: 'repairs', label: '🛠️ Repair Status Mutations' },
              { value: 'users', label: '👥 User Auth & Account Changes' },
            ]}
            className="text-xs"
          />
        </div>
      </Card>

      {/* Logs Table */}
      <Card className="p-0 border-slate-200 dark:border-slate-800 overflow-hidden shadow-md bg-white dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">User / Admin ID</th>
                <th className="py-3 px-4">Action Event</th>
                <th className="py-3 px-4">Metadata Payload</th>
                <th className="py-3 px-4">IP / Device</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold text-slate-700 dark:text-slate-200">
              {paginatedLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400 font-bold">
                    No activity logs recorded yet.
                  </td>
                </tr>
              ) : (
                paginatedLogs.map((log, idx) => {
                  const parsed = parseActivity(log.activity);
                  const actionName = parsed.action || 'activity_recorded';
                  const isAdminAction = actionName.includes('admin') || actionName.includes('technician_') || actionName.includes('courier_');

                  return (
                    <tr key={log.id || idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                        {log.created_at ? new Date(log.created_at).toLocaleString() : 'Just now'}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-slate-200">
                        {log.user_id ? `#${log.user_id.slice(0, 8)}...` : 'System'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-bold px-2 py-0.5 rounded text-[11px] ${
                            isAdminAction
                              ? 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 border border-purple-300 dark:border-purple-800'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {actionName}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[10px] text-slate-600 dark:text-slate-400 max-w-xs truncate">
                        {JSON.stringify(parsed.metadata || {})}
                      </td>
                      <td className="py-3 px-4 text-slate-400 text-[10px]">
                        <p>{log.ip_address || '127.0.0.1'}</p>
                        <p className="truncate max-w-[120px] text-[9px] text-slate-500">{log.device || 'Browser'}</p>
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
            Showing {paginatedLogs.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to{' '}
            {Math.min(currentPage * itemsPerPage, filteredLogs.length)} of {filteredLogs.length} activity records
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
    </div>
  );
};

export default AuditLogsModule;
