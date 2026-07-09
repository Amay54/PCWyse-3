import type { NotificationTemplate } from '../customer/repairTemplates';

export const technicianTemplates = {
  jobAssigned: (id: string): NotificationTemplate => ({
    title: 'New Repair Job Assigned',
    message: `You have been assigned to diagnose laptop repair #${id.slice(0, 8)}. Please review issue details.`,
  }),
  inspectionReminder: (id: string): NotificationTemplate => ({
    title: 'Pending Diagnostic Reminder',
    message: `A reminder to submit diagnostic report for repair #${id.slice(0, 8)} within scheduled SLA window.`,
  }),
  consultationScheduled: (id: string, time: string): NotificationTemplate => ({
    title: 'Video Consultation Booked',
    message: `A video consultation is scheduled with client for repair #${id.slice(0, 8)} on ${time}.`,
  }),
};
