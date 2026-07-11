/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';
import { customerTemplates } from './templates/customer/repairTemplates';
import { technicianTemplates } from './templates/technician/jobTemplates';
import { deliveryTemplates } from './templates/delivery/transitTemplates';
import { adminTemplates } from './templates/admin/alertTemplates';

import type { NotificationTemplate } from './templates/customer/repairTemplates';

export type NotificationType =
  | 'repair_submitted'
  | 'technician_assigned'
  | 'diagnosed'
  | 'repaired'
  | 'delivery_started'
  | 'completed';

export interface NotificationEvent {
  userId: string;
  type: NotificationType;
  entityId: string;
  metadata?: Record<string, any>;
}

export type NotificationTargetRole = 'customer' | 'technician' | 'delivery' | 'admin';

export interface ExtendedNotificationEvent {
  userId: string;
  role: NotificationTargetRole;
  templateName: string; // e.g. "repairSubmitted", "jobAssigned", "securityAlarm"
  entityId: string;     // e.g. repairId, invoiceId, ipAddress
  extraArg?: string;    // e.g. scheduling time or amount
  channels?: Array<'in-app' | 'email' | 'sms' | 'whatsapp' | 'push'>;
}

/**
 * Notification Engine
 *
 * Responsibilities:
 * - Event-based template compilation.
 * - Enqueues in-app alerts into database.
 * - Abstractions for SMS, Email, WhatsApp, and Push providers.
 *
 * Dependencies:
 * - Supabase Client
 * - Modular templates matching customer, technician, delivery, and admin scopes.
 *
 * Usage Example:
 * ```typescript
 * await notificationEngine.triggerExtended({
 *   userId: '123',
 *   role: 'customer',
 *   templateName: 'repairSubmitted',
 *   entityId: 'repair-456'
 * });
 * ```
 */
export const notificationEngine = {
  /**
   * Evaluates templates dynamically based on role and name and triggers dispatch channels.
   */
  async triggerExtended(
    event: ExtendedNotificationEvent
  ): Promise<{ success: boolean; error?: string }> {
    let template: NotificationTemplate | null = null;

    try {
      if (event.role === 'customer') {
        const fn = (customerTemplates as any)[event.templateName];
        if (fn) template = fn(event.entityId);
      } else if (event.role === 'technician') {
        const fn = (technicianTemplates as any)[event.templateName];
        if (fn) {
          template = event.extraArg
            ? fn(event.entityId, event.extraArg)
            : fn(event.entityId);
        }
      } else if (event.role === 'delivery') {
        const fn = (deliveryTemplates as any)[event.templateName];
        if (fn) {
          template = event.extraArg
            ? fn(event.entityId, event.extraArg)
            : fn(event.entityId);
        }
      } else if (event.role === 'admin') {
        const fn = (adminTemplates as any)[event.templateName];
        if (fn) {
          template = event.extraArg
            ? fn(event.entityId, Number(event.extraArg))
            : fn(event.entityId, 'unknown');
        }
      }

      if (!template) {
        return {
          success: false,
          error: `Template "${event.templateName}" not found for role "${event.role}".`,
        };
      }

      const { title, message } = template;

      // Map template name to database notification_type check constraint ('Repair', 'Payment', 'Delivery', 'Video', 'System')
      let notifType = 'System';
      const templateLower = event.templateName.toLowerCase();
      if (templateLower.includes('repair') || templateLower.includes('diagnos') || templateLower.includes('submitted')) {
        notifType = 'Repair';
      } else if (templateLower.includes('pay') || templateLower.includes('invoice') || templateLower.includes('payment')) {
        notifType = 'Payment';
      } else if (templateLower.includes('delivery') || templateLower.includes('courier') || templateLower.includes('started') || templateLower.includes('assign')) {
        notifType = 'Delivery';
      } else if (templateLower.includes('video') || templateLower.includes('consult') || templateLower.includes('meeting')) {
        notifType = 'Video';
      }

      // 1. Dispatch In-App alert
      const { error: dbError } = await (supabase
        .from('notifications') as any)
        .insert({
          user_id: event.userId,
          title,
          message,
          notification_type: notifType,
          is_read: false,
        });

      if (dbError) throw dbError;

      // 2. Dispatch other channels if requested (defaults to mock email/sms)
      const dispatchChannels = event.channels || ['in-app', 'email', 'sms'];

      if (dispatchChannels.includes('email')) {
        this.sendMockEmail(event.userId, title, message);
      }
      if (dispatchChannels.includes('sms')) {
        this.sendMockSMS(event.userId, message);
      }
      if (dispatchChannels.includes('whatsapp')) {
        this.sendMockWhatsApp(event.userId, message);
      }
      if (dispatchChannels.includes('push')) {
        this.sendMockPushNotification(event.userId, title, message);
      }

      return { success: true };
    } catch (err: any) {
      console.error('Extended notification dispatch failed:', err);
      return { success: false, error: err.message || 'Failed to dispatch alert.' };
    }
  },

  /**
   * Backward compatible single-event dispatch interface.
   */
  async trigger(event: {
    userId: string;
    type: string;
    entityId: string;
  }): Promise<{ success: boolean; error?: string }> {
    return this.triggerExtended({
      userId: event.userId,
      role: 'customer', // Map simple backward-compatible events to customer templates
      templateName: event.type,
      entityId: event.entityId,
    });
  },

  sendMockEmail(userId: string, subject: string, body: string) {
    console.log(`[Email Dispatcher] Target: User(${userId}) | Subject: ${subject} | Body: ${body}`);
  },

  sendMockSMS(userId: string, body: string) {
    console.log(`[SMS Dispatcher] Target: User(${userId}) | Message: ${body}`);
  },

  sendMockWhatsApp(userId: string, body: string) {
    console.log(`[WhatsApp Dispatcher] Target: User(${userId}) | Message: ${body}`);
  },

  sendMockPushNotification(userId: string, title: string, body: string) {
    console.log(`[Push Dispatcher] Target: User(${userId}) | Title: ${title} | Body: ${body}`);
  },
};
export default notificationEngine;
