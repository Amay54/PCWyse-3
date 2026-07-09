/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';

export type MeetingStatus = 'scheduled' | 'active' | 'completed' | 'cancelled';

export interface ConsultationSlot {
  time: string; // e.g. "09:00", "09:30"
  available: boolean;
}

export interface ConsultationBooking {
  id: string;
  repairId: string;
  scheduledAt: string; // ISO date-time
  durationMinutes: number;
  status: MeetingStatus;
  meetingLink: string | null;
}

export const videoEngine = {
  /**
   * Generates all standard 30-minute booking slots between 09:00 AM and 06:00 PM.
   */
  getBusinessTimeSlots(): string[] {
    const slots: string[] = [];
    const startHour = 9;
    const endHour = 18;

    for (let hour = startHour; hour < endHour; hour++) {
      const padHour = String(hour).padStart(2, '0');
      slots.push(`${padHour}:00`);
      slots.push(`${padHour}:30`);
    }

    return slots;
  },

  /**
   * Compiles available slots for a given day by checking overlaps with active bookings.
   */
  calculateAvailableSlots(
    dateString: string, // "YYYY-MM-DD"
    activeBookings: ConsultationBooking[]
  ): ConsultationSlot[] {
    const defaultSlots = this.getBusinessTimeSlots();
    
    return defaultSlots.map((slot) => {
      // Create slot timestamp: YYYY-MM-DDTslot:00
      const slotTimeStr = `${dateString}T${slot}:00`;
      const slotDate = new Date(slotTimeStr).getTime();

      // Check if any existing active booking overlaps this slot
      const isBooked = activeBookings.some((booking) => {
        if (booking.status === 'cancelled') return false;

        const bookingStart = new Date(booking.scheduledAt).getTime();
        const bookingEnd = bookingStart + booking.durationMinutes * 60 * 1000;

        // Slot overlaps booking if slotTime matches or falls inside duration window
        return slotDate >= bookingStart && slotDate < bookingEnd;
      });

      return {
        time: slot,
        available: !isBooked,
      };
    });
  },

  /**
   * Database check to verify if a slot time is currently free.
   */
  async isSlotAvailable(
    scheduledAt: string,
    durationMinutes: number = 30
  ): Promise<boolean> {
    const start = new Date(scheduledAt);
    const end = new Date(start.getTime() + durationMinutes * 60 * 1000);

    try {
      const { data, error } = await (supabase
        .from('consultation_bookings') as any)
        .select('id, scheduled_at, duration_minutes')
        .neq('status', 'cancelled');

      if (error) throw error;

      // Check if any booking overlaps with requested slot
      const overlaps = (data || []).some((booking: any) => {
        const bStart = new Date(booking.scheduled_at).getTime();
        const bEnd = bStart + booking.duration_minutes * 60 * 1000;

        const reqStart = start.getTime();
        const reqEnd = end.getTime();

        return reqStart < bEnd && reqEnd > bStart;
      });

      return !overlaps;
    } catch (err) {
      console.error('Booking slot validation failed:', err);
      return false;
    }
  },

  /**
   * Countdown calculations showing remaining time in text (e.g. "Starts in 10m 15s" or "Active now").
   */
  getCountdownText(scheduledAt: string, durationMinutes: number = 30): {
    status: 'upcoming' | 'active' | 'ended';
    text: string;
  } {
    const now = Date.now();
    const start = new Date(scheduledAt).getTime();
    const end = start + durationMinutes * 60 * 1000;

    if (now >= start && now < end) {
      return { status: 'active', text: 'Meeting is active now' };
    }
    if (now >= end) {
      return { status: 'ended', text: 'Meeting has ended' };
    }

    const diffMs = start - now;
    const diffMins = Math.floor(diffMs / (60 * 1000));
    const diffSecs = Math.floor((diffMs % (60 * 1000)) / 1000);

    if (diffMins > 60) {
      const diffHours = Math.floor(diffMins / 60);
      return { status: 'upcoming', text: `Starts in ${diffHours}h ${diffMins % 60}m` };
    }

    return { status: 'upcoming', text: `Starts in ${diffMins}m ${diffSecs}s` };
  },

  /**
   * Future video meeting connection mock provider (e.g. Daily.co API / Zoom integration).
   */
  async createMeetingRoom(
    bookingId: string
  ): Promise<{ success: boolean; meetingLink?: string; error?: string }> {
    // Simulate Daily.co / Zoom API room creation
    const mockRoomUrl = `https://meet.pcwyse.com/rooms/${bookingId}`;

    try {
      const { error } = await (supabase
        .from('consultation_bookings') as any)
        .update({
          meeting_link: mockRoomUrl,
          status: 'scheduled',
        })
        .eq('id', bookingId);

      if (error) throw error;

      return { success: true, meetingLink: mockRoomUrl };
    } catch (err: any) {
      console.error('Video room allocation failed:', err);
      return { success: false, error: err.message || 'Video room creation failure.' };
    }
  },
};
export default videoEngine;
