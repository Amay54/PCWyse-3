/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/exhaustive-deps, react-hooks/set-state-in-effect */
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { videoEngine } from '@/services/engines/videoEngine';
import type { ConsultationSlot } from '@/services/engines/videoEngine';
import { auditEngine } from '@/utils/auditEngine';

const TOMORROW_DATE_STRING = new Date(Date.now() + 86400000).toISOString().split('T')[0];

export const ConsultationBooking: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  // Booking states
  const [repairs, setRepairs] = useState<any[]>([]);
  const [selectedRepairId, setSelectedRepairId] = useState('');
  const [bookingDate, setBookingDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split('T')[0];
  });
  const [availableSlots, setAvailableSlots] = useState<ConsultationSlot[]>([]);
  const [selectedSlotTime, setSelectedSlotTime] = useState('');
  const [notes, setNotes] = useState('');
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function fetchRepairs() {
    try {
      const { data, error } = await (supabase
        .from('repair_requests') as any)
        .select('id, brand, model, technician_id')
        .eq('customer_id', user?.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      
      // Filter out repairs without an assigned technician
      const assignedRepairs = (data || []).filter((r: any) => r.technician_id);
      setRepairs(assignedRepairs);

      if (assignedRepairs.length > 0) {
        setSelectedRepairId(assignedRepairs[0].id);
      }
    } catch {
      toast.error('Failed to retrieve laptop repair requests.');
    }
  }

  async function fetchAndCalculateSlots() {
    setIsLoadingSlots(true);
    try {
      const selectedRepair = repairs.find((r) => r.id === selectedRepairId);
      let query = (supabase.from('consultation_bookings') as any)
        .select('*')
        .eq('scheduled_date', bookingDate)
        .in('consultation_status', ['Booked', 'Accepted']);

      if (selectedRepair?.technician_id) {
        query = query.eq('technician_id', selectedRepair.technician_id);
      }

      const { data, error } = await query;

      if (error) throw error;

      // Map to videoEngine format
      const activeBookings = (data || []).map((booking: any) => ({
        id: booking.id,
        repairId: booking.repair_request_id,
        scheduledAt: `${booking.scheduled_date}T${booking.scheduled_time}:00.000Z`,
        durationMinutes: 30,
        status: booking.consultation_status,
        meetingLink: '',
      }));

      // Calculate availability slots
      const slots = videoEngine.calculateAvailableSlots(bookingDate, activeBookings);
      setAvailableSlots(slots);
      
      const firstFree = slots.find((s) => s.available);
      setSelectedSlotTime(firstFree ? firstFree.time : '');
    } catch {
      toast.error('Failed to compute calendar slots.');
    } finally {
      setIsLoadingSlots(false);
    }
  }

  useEffect(() => {
    if (user?.id) {
      fetchRepairs();
    }
  }, [user?.id]);

  useEffect(() => {
    if (bookingDate) {
      fetchAndCalculateSlots();
    }
  }, [bookingDate, selectedRepairId]);

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRepairId) {
      toast.warning('A valid laptop repair request ID with assigned technician is required.');
      return;
    }
    if (!selectedSlotTime) {
      toast.warning('Please select a free 30-minute booking slot.');
      return;
    }

    const selectedRepair = repairs.find((r) => r.id === selectedRepairId);
    if (!selectedRepair || !selectedRepair.technician_id) {
      toast.error('Assigned technician detail is missing for this repair request.');
      return;
    }

    setIsSubmitting(true);
    const scheduledTimestamp = `${bookingDate}T${selectedSlotTime}:00.000Z`;

    try {
      // 1. Perform database double-booking validation checks
      const isFree = await videoEngine.isSlotAvailable(bookingDate, selectedSlotTime, selectedRepair.technician_id);
      if (!isFree) {
        toast.error('The selected slot time has just been claimed. Please choose another.');
        fetchAndCalculateSlots();
        setIsSubmitting(false);
        return;
      }

      // 2. Insert booking to Supabase consultation_bookings table
      const { data: booking, error } = await (supabase
        .from('consultation_bookings') as any)
        .insert({
          repair_request_id: selectedRepairId,
          customer_id: user?.id,
          technician_id: selectedRepair.technician_id,
          scheduled_date: bookingDate,
          scheduled_time: selectedSlotTime,
          duration: '30 Minutes',
          consultation_status: 'Booked',
        })
        .select()
        .single();

      if (error) throw error;

      // 3. Request mock Video Meeting link allocation
      const roomRes = await videoEngine.createMeetingRoom(booking.id);
      if (!roomRes.success) throw new Error(roomRes.error);

      // 4. Log audit log event
      await auditEngine.logVideoConsultation(booking.id, {
        userId: user!.id,
        role: 'customer',
        metadata: { scheduled_at: scheduledTimestamp },
      });

      toast.success('Consultation call scheduled successfully!');
      navigate('/customer/dashboard');
    } catch (err: any) {
      toast.error(err.message || 'Consultation scheduling failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Schedule Video Consultation</h1>
        <p className="text-xs text-neutral mt-1">
          Review repair diagnostics or laptop quotes live on video call with your assigned technician.
        </p>
      </div>

      <Card className="p-6 border-slate-200 shadow-md">
        <form onSubmit={handleBookingSubmit} className="space-y-4">
          {/* Repair selection */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">Associated Repair Order</label>
            {repairs.length === 0 ? (
              <p className="text-xs text-danger font-semibold bg-danger-light/20 p-2.5 rounded border border-danger/20">
                You must have an active repair request in progress WITH an assigned technician to schedule a consultation.
              </p>
            ) : (
              <Select
                options={repairs.map((r) => ({
                  value: r.id,
                  label: `${r.brand} ${r.model} (${r.id.slice(0, 8)})`,
                }))}
                value={selectedRepairId}
                onChange={(e) => setSelectedRepairId(e.target.value)}
              />
            )}
          </div>

          {/* Date selection */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">Appointment Date</label>
            <Input
              type="date"
              min={TOMORROW_DATE_STRING} // minimum tomorrow
              value={bookingDate}
              onChange={(e) => setBookingDate(e.target.value)}
            />
          </div>

          {/* Slots selection */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700">Available Time Slots (Business Hours)</label>
            {isLoadingSlots ? (
              <div className="h-20 flex items-center justify-center border rounded-md">
                <span className="text-xs text-slate-400 animate-pulse font-bold">Retrieving slots...</span>
              </div>
            ) : availableSlots.length === 0 ? (
              <p className="text-xs text-neutral italic">No slots available for this date.</p>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {availableSlots.map((slot) => (
                  <button
                    key={slot.time}
                    type="button"
                    disabled={!slot.available}
                    onClick={() => setSelectedSlotTime(slot.time)}
                    className={`py-1.5 px-2 text-xs font-bold rounded border transition-all ${
                      !slot.available
                        ? 'bg-slate-100 text-slate-300 border-slate-200 cursor-not-allowed line-through'
                        : selectedSlotTime === slot.time
                        ? 'bg-primary text-white border-primary shadow-sm shadow-primary/20'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {slot.time}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Session notes */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700">Notes for Technician (Optional)</label>
            <Textarea
              placeholder="e.g. want to discuss diagnostic findings on motherboard replacement details..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <Button
            type="submit"
            loading={isSubmitting}
            disabled={repairs.length === 0 || !selectedSlotTime}
            className="w-full mt-6"
          >
            Confirm Call Booking
          </Button>
        </form>
      </Card>
    </div>
  );
};
export default ConsultationBooking;
