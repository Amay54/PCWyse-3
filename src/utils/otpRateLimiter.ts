import { supabase } from '@/lib/supabase';

export const otpRateLimiter = {
  /**
   * Verifies if an OTP request is within rate limits (Max 5 requests per hour).
   */
  async checkRateLimit(repairId: string, userId: string): Promise<{ allowed: boolean; error?: string }> {
    try {
      // Call Database Rate Limiter Function
      const { error } = await (supabase.rpc as any)('check_otp_rate_limit', {
        p_repair_id: repairId,
        p_user_id: userId,
        p_max_requests: 5,
        p_window_hours: 1,
      });

      if (error) {
        if (error.message.includes('rate limit exceeded')) {
          return { allowed: false, error: 'OTP rate limit exceeded. Max 5 OTP requests allowed per hour.' };
        }
      }

      // Check Local Cooldown (60 seconds)
      const lastSentKey = `otp_cooldown_${repairId}`;
      const lastSentTime = localStorage.getItem(lastSentKey);
      if (lastSentTime) {
        const elapsedSeconds = Math.floor((Date.now() - parseInt(lastSentTime, 10)) / 1000);
        if (elapsedSeconds < 60) {
          const remaining = 60 - elapsedSeconds;
          return { allowed: false, error: `Please wait ${remaining} seconds before requesting a new OTP.` };
        }
      }

      // Record timestamp
      localStorage.setItem(lastSentKey, Date.now().toString());
      return { allowed: true };
    } catch (err: any) {
      console.warn('[OTP Rate Limiter Fallback]:', err.message);
      return { allowed: true }; // Permissive fallback
    }
  },
};

export default otpRateLimiter;
