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
  status: string;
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
    _dateString: string, // "YYYY-MM-DD"
    activeBookings: ConsultationBooking[]
  ): ConsultationSlot[] {
    const defaultSlots = this.getBusinessTimeSlots();
    
    return defaultSlots.map((slot) => {
      // Check if any existing active booking overlaps this slot
      const isBooked = activeBookings.some((booking) => {
        const st = (booking.status || '').toLowerCase();
        if (st === 'cancelled' || st === 'completed') return false;

        const bookingTime = booking.scheduledAt.includes('T')
          ? booking.scheduledAt.split('T')[1].slice(0, 5)
          : booking.scheduledAt;

        return bookingTime === slot;
      });

      return {
        time: slot,
        available: !isBooked,
      };
    });
  },

  /**
   * Database check to verify if a slot time is currently free.
   * Only active bookings ('Booked', 'Accepted') for the SAME technician block a slot.
   */
  async isSlotAvailable(
    scheduledDateOrTimestamp: string,
    timeOrDuration?: string | number,
    technicianId?: string
  ): Promise<boolean> {
    let scheduledDate = scheduledDateOrTimestamp;
    let scheduledTime = typeof timeOrDuration === 'string' ? timeOrDuration : '';

    if (scheduledDateOrTimestamp.includes('T')) {
      const parts = scheduledDateOrTimestamp.split('T');
      scheduledDate = parts[0];
      scheduledTime = parts[1].slice(0, 5);
    }

    try {
      let query = (supabase
        .from('consultation_bookings') as any)
        .select('id, scheduled_date, scheduled_time, consultation_status')
        .eq('scheduled_date', scheduledDate)
        .in('consultation_status', ['Booked', 'Accepted']);

      if (technicianId) {
        query = query.eq('technician_id', technicianId);
      }

      const { data, error } = await query;
      if (error) throw error;

      const targetTimePrefix = scheduledTime.slice(0, 5);
      const overlaps = (data || []).some((booking: any) => {
        const bTime = (booking.scheduled_time || '').slice(0, 5);
        return bTime === targetTimePrefix;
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
    const mockRoomUrl = `https://meet.pcwyse.com/rooms/${bookingId}`;

    try {
      const { error } = await (supabase
        .from('consultation_bookings') as any)
        .update({
          meeting_link: mockRoomUrl,
          consultation_status: 'Booked',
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

