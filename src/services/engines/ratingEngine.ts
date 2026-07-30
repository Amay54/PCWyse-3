/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';
import { auditEngine } from '@/utils/auditEngine';

export interface SubmitReviewParams {
  repairId: string;
  customerId: string;
  targetId: string; // technician_id or delivery_partner_id
  rating: number; // 1 to 5
  review?: string;
}

export interface RatingOverrideParams {
  adminId: string;
  targetType: 'technician' | 'delivery';
  targetId: string;
  newRating: number;
  newReviewCount: number;
  reason: string;
}

export const ratingEngine = {
  /**
   * Submit a customer review for a Technician after repair completion.
   */
  async submitTechnicianReview(params: SubmitReviewParams): Promise<{ success: boolean; error?: string }> {
    const { repairId, customerId, targetId, rating, review } = params;

    if (rating < 1 || rating > 5) {
      return { success: false, error: 'Rating must be between 1 and 5 stars.' };
    }

    try {
      // 1. Verify repair request is completed / delivered
      const { data: repair, error: repErr } = await (supabase.from('repair_requests') as any)
        .select('id, repair_status, customer_id')
        .eq('id', repairId)
        .single();

      if (repErr || !repair) {
        return { success: false, error: 'Repair request not found.' };
      }

      if (!['Completed', 'Delivered'].includes(repair.repair_status)) {
        return { success: false, error: 'Reviews can only be submitted after the repair is completed or delivered.' };
      }

      // 2. Check duplicate review
      const { data: existing } = await (supabase.from('technician_reviews') as any)
        .select('id')
        .eq('repair_id', repairId)
        .maybeSingle();

      if (existing) {
        return { success: false, error: 'You have already submitted a review for this repair.' };
      }

      // 3. Insert review
      const { error: insErr } = await (supabase.from('technician_reviews') as any).insert({
        repair_id: repairId,
        customer_id: customerId,
        technician_id: targetId,
        rating,
        review: review?.trim() || null,
      });

      if (insErr) throw insErr;

      // 4. Recalculate average rating and review count
      await this.recalculateTechnicianRating(targetId);

      return { success: true };
    } catch (err: any) {
      console.error('[RatingEngine] submitTechnicianReview error:', err);
      return { success: false, error: err.message || 'Failed to submit technician review.' };
    }
  },

  /**
   * Submit a customer review for a Delivery Partner after repair completion.
   */
  async submitDeliveryReview(params: SubmitReviewParams): Promise<{ success: boolean; error?: string }> {
    const { repairId, customerId, targetId, rating, review } = params;

    if (rating < 1 || rating > 5) {
      return { success: false, error: 'Rating must be between 1 and 5 stars.' };
    }

    try {
      // 1. Verify repair request is completed / delivered
      const { data: repair, error: repErr } = await (supabase.from('repair_requests') as any)
        .select('id, repair_status')
        .eq('id', repairId)
        .single();

      if (repErr || !repair) {
        return { success: false, error: 'Repair request not found.' };
      }

      if (!['Completed', 'Delivered'].includes(repair.repair_status)) {
        return { success: false, error: 'Reviews can only be submitted after the repair is completed or delivered.' };
      }

      // 2. Check duplicate review
      const { data: existing } = await (supabase.from('delivery_partner_reviews') as any)
        .select('id')
        .eq('repair_id', repairId)
        .maybeSingle();

      if (existing) {
        return { success: false, error: 'You have already submitted a delivery review for this repair.' };
      }

      // 3. Insert review
      const { error: insErr } = await (supabase.from('delivery_partner_reviews') as any).insert({
        repair_id: repairId,
        customer_id: customerId,
        delivery_partner_id: targetId,
        rating,
        review: review?.trim() || null,
      });

      if (insErr) throw insErr;

      // 4. Recalculate average rating and review count
      await this.recalculateDeliveryRating(targetId);

      return { success: true };
    } catch (err: any) {
      console.error('[RatingEngine] submitDeliveryReview error:', err);
      return { success: false, error: err.message || 'Failed to submit delivery review.' };
    }
  },

  /**
   * Recalculate Technician Rating
   */
  async recalculateTechnicianRating(technicianId: string): Promise<void> {
    try {
      const { data: reviews } = await (supabase.from('technician_reviews') as any)
        .select('rating')
        .eq('technician_id', technicianId);

      if (!reviews || reviews.length === 0) {
        await (supabase.from('technician_profiles') as any)
          .update({ average_rating: 0.0, total_reviews: 0 })
          .eq('id', technicianId);
        return;
      }

      const totalReviews = reviews.length;
      const sum = reviews.reduce((acc: number, r: any) => acc + (r.rating || 0), 0);
      const avg = Number((sum / totalReviews).toFixed(2));

      await (supabase.from('technician_profiles') as any)
        .update({ average_rating: avg, total_reviews: totalReviews })
        .eq('id', technicianId);
    } catch (err) {
      console.error('[RatingEngine] recalculateTechnicianRating error:', err);
    }
  },

  /**
   * Recalculate Delivery Partner Rating
   */
  async recalculateDeliveryRating(deliveryPartnerId: string): Promise<void> {
    try {
      const { data: reviews } = await (supabase.from('delivery_partner_reviews') as any)
        .select('rating')
        .eq('delivery_partner_id', deliveryPartnerId);

      if (!reviews || reviews.length === 0) {
        await (supabase.from('delivery_partner_profiles') as any)
          .update({ average_rating: 0.0, total_reviews: 0 })
          .eq('id', deliveryPartnerId);
        return;
      }

      const totalReviews = reviews.length;
      const sum = reviews.reduce((acc: number, r: any) => acc + (r.rating || 0), 0);
      const avg = Number((sum / totalReviews).toFixed(2));

      await (supabase.from('delivery_partner_profiles') as any)
        .update({ average_rating: avg, total_reviews: totalReviews })
        .eq('id', deliveryPartnerId);
    } catch (err) {
      console.error('[RatingEngine] recalculateDeliveryRating error:', err);
    }
  },

  /**
   * Admin Manual Rating Override (Requires reason & writes to admin_audit_logs)
   */
  async overrideRatingWithAudit(params: RatingOverrideParams): Promise<{ success: boolean; error?: string }> {
    const { adminId, targetType, targetId, newRating, newReviewCount, reason } = params;

    if (!reason || !reason.trim()) {
      return { success: false, error: 'Reason for rating modification is strictly required.' };
    }

    try {
      const table = targetType === 'technician' ? 'technician_profiles' : 'delivery_partner_profiles';

      // 1. Fetch current profile
      const { data: currentProf } = await (supabase.from(table) as any)
        .select('average_rating, total_reviews')
        .eq('id', targetId)
        .single();

      const previousRating = currentProf?.average_rating ?? 0;
      const previousReviews = currentProf?.total_reviews ?? 0;

      // 2. Update DB profile
      const { error: updErr } = await (supabase.from(table) as any)
        .update({
          average_rating: newRating,
          total_reviews: newReviewCount,
          updated_at: new Date().toISOString(),
        })
        .eq('id', targetId);

      if (updErr) throw updErr;

      // 3. Log to admin audit log
      await auditEngine.logAdminAction('rating_override', targetId, {
        userId: adminId,
        role: 'admin',
        metadata: {
          targetType,
          targetId,
          previousRating,
          previousReviews,
          newRating,
          newReviewCount,
          reason: reason.trim(),
          timestamp: new Date().toISOString(),
        },
      });

      return { success: true };
    } catch (err: any) {
      console.error('[RatingEngine] overrideRatingWithAudit error:', err);
      return { success: false, error: err.message || 'Failed to modify rating.' };
    }
  },

  /**
   * Admin Reset Rating to 0.0 (No reviews state)
   */
  async resetRating(adminId: string, targetType: 'technician' | 'delivery', targetId: string): Promise<{ success: boolean; error?: string }> {
    return this.overrideRatingWithAudit({
      adminId,
      targetType,
      targetId,
      newRating: 0.0,
      newReviewCount: 0,
      reason: 'Admin reset rating to initial zero state (No ratings yet).',
    });
  },
};

export default ratingEngine;
