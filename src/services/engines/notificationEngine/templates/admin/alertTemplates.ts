import type { NotificationTemplate } from '../customer/repairTemplates';

export const adminTemplates = {
  securityAlarm: (userEmail: string, ip: string): NotificationTemplate => ({
    title: 'Security Notice Alert',
    message: `Multiple failed auth checks registered on account ${userEmail} originating from IP ${ip || 'unknown'}.`,
  }),
  auditNotice: (userId: string, action: string): NotificationTemplate => ({
    title: 'Audit Incident Logged',
    message: `Admin user #${userId.slice(0, 8)} executed protected action: ${action}.`,
  }),
  refundReviewRequest: (invoiceId: string, amount: number): NotificationTemplate => ({
    title: 'Refund Review Required',
    message: `A manual refund review request has been logged for invoice #${invoiceId.slice(0, 8)} in the amount of $${amount}.`,
  }),
  cancellationReviewRequest: (repairId: string, role: string): NotificationTemplate => ({
    title: 'Cancellation Review Required',
    message: `A cancellation request requires admin review for repair #${repairId.slice(0, 8)} submitted by ${role}.`,
  }),
};
