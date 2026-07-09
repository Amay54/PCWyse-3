import { supabase } from '@/lib/supabase';
import type { AppRole } from './permissionEngine';

export interface AuditPayload {
  userId: string | null;
  role: AppRole | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
}

const writeLog = async (
  action: string,
  payload: AuditPayload
) => {
  const device = typeof window !== 'undefined' ? window.navigator.userAgent : 'Server';
  const activityDetail = JSON.stringify({
    action,
    role: payload.role,
    metadata: payload.metadata || {},
  });

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from('activity_logs') as any).insert({
      user_id: payload.userId || null,
      activity: activityDetail,
      ip_address: payload.ipAddress || null,
      device: device,
    });
    if (error) throw error;
  } catch (err) {
    console.error('Audit Engine logging failed:', err);
  }
};

export const auditEngine = {
  logLogin(payload: AuditPayload) {
    return writeLog('login', payload);
  },

  logLogout(payload: AuditPayload) {
    return writeLog('logout', payload);
  },

  logRepairCreated(repairId: string, payload: AuditPayload) {
    return writeLog('repair_created', {
      ...payload,
      metadata: { ...payload.metadata, repair_id: repairId },
    });
  },

  logRepairStatus(repairId: string, fromStatus: string, toStatus: string, payload: AuditPayload) {
    return writeLog('repair_status_change', {
      ...payload,
      metadata: { ...payload.metadata, repair_id: repairId, from_status: fromStatus, to_status: toStatus },
    });
  },

  logAssignment(assignmentId: string, payload: AuditPayload) {
    return writeLog('assignment_assigned', {
      ...payload,
      metadata: { ...payload.metadata, assignment_id: assignmentId },
    });
  },

  logPayment(paymentId: string, payload: AuditPayload) {
    return writeLog('payment_completed', {
      ...payload,
      metadata: { ...payload.metadata, payment_id: paymentId },
    });
  },

  logRefund(paymentId: string, amount: number, payload: AuditPayload) {
    return writeLog('payment_refunded', {
      ...payload,
      metadata: { ...payload.metadata, payment_id: paymentId, refund_amount: amount },
    });
  },

  logAdminAction(action: string, targetId: string, payload: AuditPayload) {
    return writeLog(`admin_action_${action}`, {
      ...payload,
      metadata: { ...payload.metadata, target_id: targetId },
    });
  },

  logCustomerAction(action: string, payload: AuditPayload) {
    return writeLog(`customer_action_${action}`, payload);
  },

  logTechnicianAction(action: string, payload: AuditPayload) {
    return writeLog(`technician_action_${action}`, payload);
  },

  logDeliveryAction(action: string, payload: AuditPayload) {
    return writeLog(`delivery_action_${action}`, payload);
  },

  logVideoConsultation(bookingId: string, payload: AuditPayload) {
    return writeLog('video_consultation_booked', {
      ...payload,
      metadata: { ...payload.metadata, booking_id: bookingId },
    });
  },

  logSecurityEvent(eventType: string, severity: 'low' | 'medium' | 'high', payload: AuditPayload) {
    return writeLog(`security_event_${eventType}`, {
      ...payload,
      metadata: { ...payload.metadata, severity },
    });
  },
};
