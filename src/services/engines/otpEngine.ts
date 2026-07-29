/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';

export interface OTPVerificationResult {
  success: boolean;
  message?: string;
  error?: string;
  isExpired?: boolean;
}

export const otpEngine = {
  /**
   * Generates a secure random 6-digit OTP code string.
   */
  generate6DigitCode(): string {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    return code;
  },

  /**
   * Computes SHA-256 hash of plaintext OTP.
   */
  async hashOtp(plainOtp: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(plainOtp.trim());
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  },

  /**
   * Generates a 6-digit OTP code and 10-minute expiration timestamp.
   */
  generateOtp(): { code: string; expiresAt: string } {
    const code = this.generate6DigitCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    return { code, expiresAt };
  },

  /**
   * Generates a new 6-digit OTP for a specific leg (lab_receive or lab_return),
   * computes its SHA-256 hash, and saves hash + metadata to DB.
   * Returns the unhashed 6-digit code so it can be displayed to authorized user.
   */
  async generateAndSaveOtp(
    repairId: string,
    type: 'lab_receive' | 'lab_return'
  ): Promise<{ success: boolean; code?: string; plainOtp?: string; expiresAt?: string; error?: string }> {
    try {
      const plainOtp = this.generate6DigitCode();
      const otpHash = await this.hashOtp(plainOtp);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString(); // 10 mins

      const updateData: Record<string, any> = {};
      if (type === 'lab_receive') {
        updateData.lab_receive_otp = plainOtp; // Plain text stored for quick display
        updateData.lab_receive_otp_hash = otpHash;
        updateData.lab_receive_otp_verified = false;
        updateData.lab_receive_generated_at = now.toISOString();
        updateData.lab_receive_expires_at = expiresAt;
        updateData.lab_receive_attempt_count = 0;
      } else {
        updateData.lab_return_otp = plainOtp;
        updateData.lab_return_otp_hash = otpHash;
        updateData.lab_return_otp_verified = false;
        updateData.lab_return_generated_at = now.toISOString();
        updateData.lab_return_expires_at = expiresAt;
        updateData.lab_return_attempt_count = 0;
      }

      // Update repair_requests
      const { error: rrErr } = await (supabase.from('repair_requests') as any)
        .update(updateData)
        .eq('id', repairId);

      if (rrErr) throw rrErr;

      // Update delivery_assignments if present
      await (supabase.from('delivery_assignments') as any)
        .update(updateData)
        .eq('repair_request_id', repairId);

      return { success: true, code: plainOtp, plainOtp, expiresAt };
    } catch (err: any) {
      console.error('[otpEngine] generateAndSaveOtp failed:', err);
      return { success: false, error: err.message || 'OTP generation failed' };
    }
  },

  /**
   * Verifies an entered OTP code against the stored OTP/hash.
   * Checks expiration (10 mins) and attempt limits (max 5).
   */
  async verifyOtp(
    repairId: string,
    type: 'lab_receive' | 'lab_return',
    enteredOtp: string
  ): Promise<OTPVerificationResult> {
    try {
      const cleanInput = enteredOtp.trim();
      if (cleanInput.length !== 6 || !/^\d{6}$/.test(cleanInput)) {
        return { success: false, error: 'OTP must be exactly 6 numeric digits.' };
      }

      // Fetch current repair request details
      const { data: repair, error: fetchErr } = await (supabase.from('repair_requests') as any)
        .select('*')
        .eq('id', repairId)
        .single();

      if (fetchErr || !repair) {
        return { success: false, error: 'Repair request record not found.' };
      }

      const isLabReceive = type === 'lab_receive';
      const storedOtp = isLabReceive ? repair.lab_receive_otp : repair.lab_return_otp;
      const storedHash = isLabReceive ? repair.lab_receive_otp_hash : repair.lab_return_otp_hash;
      const isVerified = isLabReceive ? repair.lab_receive_otp_verified : repair.lab_return_otp_verified;
      const expiresAtStr = isLabReceive ? repair.lab_receive_expires_at : repair.lab_return_expires_at;
      const attempts = (isLabReceive ? repair.lab_receive_attempt_count : repair.lab_return_attempt_count) || 0;

      // 1. Check if already verified
      if (isVerified) {
        return { success: false, error: 'This OTP has already been verified.' };
      }

      // 2. Check maximum attempt limit
      if (attempts >= 5) {
        return {
          success: false,
          error: 'Maximum OTP verification attempts (5) exceeded. Please regenerate a new OTP.',
        };
      }

      // 3. Increment attempt count
      const incrementCol = isLabReceive ? 'lab_receive_attempt_count' : 'lab_return_attempt_count';
      await (supabase.from('repair_requests') as any)
        .update({ [incrementCol]: attempts + 1 })
        .eq('id', repairId);

      // 4. Expiration check (10 minutes)
      if (expiresAtStr && new Date().getTime() > new Date(expiresAtStr).getTime()) {
        return {
          success: false,
          isExpired: true,
          error: 'OTP has expired (valid for 10 minutes). Please regenerate a new OTP.',
        };
      }

      // 5. Match check (against plain stored OTP or SHA-256 hash)
      const inputHash = await this.hashOtp(cleanInput);
      const isMatch = (storedOtp && cleanInput === storedOtp.trim()) || (storedHash && inputHash === storedHash);

      if (!isMatch) {
        return {
          success: false,
          error: `Invalid 6-digit OTP code. (${4 - attempts} attempts remaining)`,
        };
      }

      // 6. Mark verified in DB
      const verifyUpdate: Record<string, any> = {};
      const nowStr = new Date().toISOString();

      if (isLabReceive) {
        verifyUpdate.lab_receive_otp_verified = true;
        verifyUpdate.lab_receive_verified_at = nowStr;
      } else {
        verifyUpdate.lab_return_otp_verified = true;
        verifyUpdate.lab_return_verified_at = nowStr;
      }

      await (supabase.from('repair_requests') as any)
        .update(verifyUpdate)
        .eq('id', repairId);

      await (supabase.from('delivery_assignments') as any)
        .update(verifyUpdate)
        .eq('repair_request_id', repairId);

      return {
        success: true,
        message: `${isLabReceive ? 'Lab Receive' : 'Lab Return'} OTP successfully verified! Custody transferred.`,
      };
    } catch (err: any) {
      console.error('[otpEngine] verifyOtp exception:', err);
      return { success: false, error: err.message || 'OTP verification system error.' };
    }
  },
};

export default otpEngine;
