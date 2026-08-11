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
   * Generates a cryptographically secure random 6-digit numeric OTP code string.
   * Guarantees exact 6 digits in range [100000, 999999].
   */
  generate6DigitCode(): string {
    const array = new Uint32Array(1);
    if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(array);
    } else if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(array);
    } else {
      array[0] = Math.floor(Math.random() * 4294967296);
    }
    const code = (100000 + (array[0] % 900000)).toString();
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
   * Synchronous helper for temporary in-memory OTP code generation.
   */
  generateOtp(): { code: string; expiresAt: string } {
    const code = this.generate6DigitCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    return { code, expiresAt };
  },

  /**
   * Idempotently retrieves an active unexpired unverified OTP for a repair_id,
   * or generates a new cryptographically secure 6-digit OTP if missing, expired, or forceRegenerate is true.
   */
  async getOrGenerateOtp(
    repairId: string,
    type: 'lab_receive' | 'lab_return' | 'pickup' | 'delivery' | 'freelance_arrival' | 'freelance_completion' = 'lab_receive',
    forceRegenerate: boolean = false
  ): Promise<{ success: boolean; plainOtp?: string; expiresAt?: string; error?: string; isNew?: boolean }> {
    try {
      if (!repairId) return { success: false, error: 'Repair ID required' };

      const isLabReceive = type === 'lab_receive';
      const isLabReturn = type === 'lab_return';
      const isPickup = type === 'pickup';
      const isDelivery = type === 'delivery';
      const isFreelanceArrival = type === 'freelance_arrival';
      const isFreelanceCompletion = type === 'freelance_completion';

      // 1. Query current repair request record for this specific repairId
      const { data: repair, error: fetchErr } = await (supabase.from('repair_requests') as any)
        .select('*')
        .eq('id', repairId)
        .maybeSingle();

      if (fetchErr || !repair) {
        console.error(`[otpEngine] getOrGenerateOtp failed -> repair_id ${repairId} not found in DB:`, fetchErr);
        return { success: false, error: fetchErr?.message || 'Repair request not found' };
      }

      let existingOtp: string | null = null;
      let existingExpiresAt: string | null = null;
      let isVerified = false;

      if (isLabReceive) {
        existingOtp = repair.lab_receive_otp;
        existingExpiresAt = repair.lab_receive_expires_at;
        isVerified = !!repair.lab_receive_otp_verified;
      } else if (isLabReturn) {
        existingOtp = repair.lab_return_otp;
        existingExpiresAt = repair.lab_return_expires_at;
        isVerified = !!repair.lab_return_otp_verified;
      } else if (isPickup) {
        existingOtp = repair.pickup_otp;
        existingExpiresAt = repair.pickup_expires_at;
        isVerified = !!repair.pickup_otp_verified;
      } else if (isDelivery) {
        existingOtp = repair.delivery_otp;
        existingExpiresAt = repair.delivery_expires_at;
        isVerified = !!repair.delivery_otp_verified;
      } else if (isFreelanceArrival) {
        existingOtp = repair.freelance_arrival_otp;
        existingExpiresAt = repair.freelance_arrival_expires_at;
        isVerified = !!repair.freelance_arrival_otp_verified;
      } else if (isFreelanceCompletion) {
        existingOtp = repair.freelance_completion_otp;
        existingExpiresAt = repair.freelance_completion_expires_at;
        isVerified = !!repair.freelance_completion_otp_verified;
      }

      const nowTime = Date.now();
      const hasActiveUnexpired =
        existingOtp &&
        !isVerified &&
        existingExpiresAt &&
        new Date(existingExpiresAt).getTime() > nowTime;

      // 2. Prevent duplicate generation: Return existing active OTP if present and not forceRegenerate
      if (hasActiveUnexpired && !forceRegenerate) {
        console.log(`[otpEngine] [REUSE] Active OTP exists for repair_id: ${repairId}, type: ${type}. OTP: "${existingOtp}", expires_at: ${existingExpiresAt}`);
        return {
          success: true,
          plainOtp: existingOtp!,
          expiresAt: existingExpiresAt!,
          isNew: false,
        };
      }

      // 3. Generate NEW cryptographically secure random 6-digit OTP
      const plainOtp = this.generate6DigitCode();
      const otpHash = await this.hashOtp(plainOtp);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString(); // 10 minutes expiry

      console.log(`[otpEngine] [GENERATE] New OTP created for repair_id: ${repairId}, type: ${type}, OTP: "${plainOtp}", generated_at: ${now.toISOString()}, expires_at: ${expiresAt}`);

      const updateData: Record<string, any> = {};
      if (isLabReceive) {
        updateData.lab_receive_otp = plainOtp;
        updateData.lab_receive_otp_hash = otpHash;
        updateData.lab_receive_otp_verified = false;
        updateData.lab_receive_generated_at = now.toISOString();
        updateData.lab_receive_expires_at = expiresAt;
        updateData.lab_receive_attempt_count = 0;
      } else if (isLabReturn) {
        updateData.lab_return_otp = plainOtp;
        updateData.lab_return_otp_hash = otpHash;
        updateData.lab_return_otp_verified = false;
        updateData.lab_return_generated_at = now.toISOString();
        updateData.lab_return_expires_at = expiresAt;
        updateData.lab_return_attempt_count = 0;
      } else if (isPickup) {
        updateData.pickup_otp = plainOtp;
        updateData.pickup_otp_hash = otpHash;
        updateData.pickup_otp_verified = false;
        updateData.pickup_generated_at = now.toISOString();
        updateData.pickup_expires_at = expiresAt;
        updateData.pickup_attempt_count = 0;
      } else if (isDelivery) {
        updateData.delivery_otp = plainOtp;
        updateData.delivery_otp_hash = otpHash;
        updateData.delivery_otp_verified = false;
        updateData.delivery_generated_at = now.toISOString();
        updateData.delivery_expires_at = expiresAt;
        updateData.delivery_attempt_count = 0;
      } else if (isFreelanceArrival) {
        updateData.freelance_arrival_otp = plainOtp;
        updateData.freelance_arrival_otp_hash = otpHash;
        updateData.freelance_arrival_otp_verified = false;
        updateData.freelance_arrival_generated_at = now.toISOString();
        updateData.freelance_arrival_expires_at = expiresAt;
        updateData.freelance_arrival_attempt_count = 0;
      } else if (isFreelanceCompletion) {
        updateData.freelance_completion_otp = plainOtp;
        updateData.freelance_completion_otp_hash = otpHash;
        updateData.freelance_completion_otp_verified = false;
        updateData.freelance_completion_generated_at = now.toISOString();
        updateData.freelance_completion_expires_at = expiresAt;
        updateData.freelance_completion_attempt_count = 0;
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

      return {
        success: true,
        plainOtp,
        expiresAt,
        isNew: true,
      };
    } catch (err: any) {
      console.error(`[otpEngine] getOrGenerateOtp error for repair_id: ${repairId}:`, err);
      return { success: false, error: err.message || 'OTP generation failed' };
    }
  },

  /**
   * Alias method for legacy code paths.
   */
  async generateAndSaveOtp(
    repairId: string,
    type: 'lab_receive' | 'lab_return'
  ): Promise<{ success: boolean; code?: string; plainOtp?: string; expiresAt?: string; error?: string }> {
    const res = await this.getOrGenerateOtp(repairId, type, true);
    return {
      success: res.success,
      code: res.plainOtp,
      plainOtp: res.plainOtp,
      expiresAt: res.expiresAt,
      error: res.error,
    };
  },

  /**
   * Verifies an entered OTP code against the stored OTP/hash for a specific repair_id.
   */
  async verifyOtp(
    repairId: string,
    type: 'lab_receive' | 'lab_return' | 'pickup' | 'delivery' | 'freelance_arrival' | 'freelance_completion',
    enteredOtp: string
  ): Promise<OTPVerificationResult> {
    try {
      const cleanInput = enteredOtp ? enteredOtp.trim() : '';
      console.log(`[otpEngine] [VERIFY-START] repair_id: ${repairId}, type: ${type}, entered_otp: "${cleanInput}"`);

      if (cleanInput.length !== 6 || !/^\d{6}$/.test(cleanInput)) {
        return { success: false, error: 'OTP must be exactly 6 numeric digits.' };
      }

      // Fetch current repair request details specifically for this repair_id
      const { data: repair, error: fetchErr } = await (supabase.from('repair_requests') as any)
        .select('*')
        .eq('id', repairId)
        .single();

      if (fetchErr || !repair) {
        console.error(`[otpEngine] Repair record not found for repair_id: ${repairId}`);
        return { success: false, error: 'Repair request record not found.' };
      }

      const isLabReceive = type === 'lab_receive';
      const isLabReturn = type === 'lab_return';
      const isPickup = type === 'pickup';
      const isDelivery = type === 'delivery';
      const isFreelanceArrival = type === 'freelance_arrival';
      const isFreelanceCompletion = type === 'freelance_completion';

      const storedOtp = isLabReceive
        ? repair.lab_receive_otp
        : isLabReturn
        ? repair.lab_return_otp
        : isPickup
        ? repair.pickup_otp
        : isDelivery
        ? repair.delivery_otp
        : isFreelanceArrival
        ? repair.freelance_arrival_otp
        : repair.freelance_completion_otp;

      const storedHash = isLabReceive
        ? repair.lab_receive_otp_hash
        : isLabReturn
        ? repair.lab_return_otp_hash
        : isPickup
        ? repair.pickup_otp_hash
        : isDelivery
        ? repair.delivery_otp_hash
        : isFreelanceArrival
        ? repair.freelance_arrival_otp_hash
        : repair.freelance_completion_otp_hash;

      const isVerified = isLabReceive
        ? repair.lab_receive_otp_verified
        : isLabReturn
        ? repair.lab_return_otp_verified
        : isPickup
        ? repair.pickup_otp_verified
        : isDelivery
        ? repair.delivery_otp_verified
        : isFreelanceArrival
        ? repair.freelance_arrival_otp_verified
        : repair.freelance_completion_otp_verified;

      const expiresAtStr = isLabReceive
        ? repair.lab_receive_expires_at
        : isLabReturn
        ? repair.lab_return_expires_at
        : isPickup
        ? repair.pickup_expires_at
        : isDelivery
        ? repair.delivery_expires_at
        : isFreelanceArrival
        ? repair.freelance_arrival_expires_at
        : repair.freelance_completion_expires_at;

      const generatedAtStr = isLabReceive
        ? repair.lab_receive_generated_at
        : isLabReturn
        ? repair.lab_return_generated_at
        : isPickup
        ? repair.pickup_generated_at
        : isDelivery
        ? repair.delivery_generated_at
        : isFreelanceArrival
        ? repair.freelance_arrival_generated_at
        : repair.freelance_completion_generated_at;

      const attempts = (
        isLabReceive
          ? repair.lab_receive_attempt_count
          : isLabReturn
          ? repair.lab_return_attempt_count
          : isPickup
          ? repair.pickup_attempt_count
          : isDelivery
          ? repair.delivery_attempt_count
          : isFreelanceArrival
          ? repair.freelance_arrival_attempt_count
          : repair.freelance_completion_attempt_count
      ) || 0;

      console.log(`[otpEngine] [VERIFY-DB] repair_id: ${repairId}, generated_at: ${generatedAtStr}, expires_at: ${expiresAtStr}, attempts: ${attempts}, is_verified: ${isVerified}`);

      // 1. Check if already verified
      if (isVerified) {
        console.warn(`[otpEngine] [VERIFY-REJECT] OTP for repair_id ${repairId} is ALREADY VERIFIED.`);
        return { success: false, error: 'This OTP has already been verified and cannot be reused.' };
      }

      // 2. Check maximum attempt limit
      if (attempts >= 5) {
        console.warn(`[otpEngine] [VERIFY-REJECT] Max attempts reached (${attempts}) for repair_id ${repairId}.`);
        return {
          success: false,
          error: 'Maximum OTP verification attempts (5) exceeded. Please regenerate a new OTP.',
        };
      }

      // 3. Expiration check (10 minutes)
      const nowMs = Date.now();
      if (expiresAtStr && nowMs > new Date(expiresAtStr).getTime()) {
        console.warn(`[otpEngine] [VERIFY-REJECT] OTP EXPIRED for repair_id ${repairId}. Expired at: ${expiresAtStr}, Current: ${new Date(nowMs).toISOString()}`);
        return {
          success: false,
          isExpired: true,
          error: 'OTP has expired (valid for 10 minutes). Please click Regenerate to get a new OTP.',
        };
      }

      // 4. Increment attempt count in DB
      const incrementCol = isLabReceive
        ? 'lab_receive_attempt_count'
        : isLabReturn
        ? 'lab_return_attempt_count'
        : isPickup
        ? 'pickup_attempt_count'
        : isDelivery
        ? 'delivery_attempt_count'
        : isFreelanceArrival
        ? 'freelance_arrival_attempt_count'
        : 'freelance_completion_attempt_count';

      await (supabase.from('repair_requests') as any)
        .update({ [incrementCol]: attempts + 1 })
        .eq('id', repairId);

      // 5. Match check
      const inputHash = await this.hashOtp(cleanInput);
      const isMatch = (storedOtp && cleanInput === storedOtp.trim()) || (storedHash && inputHash === storedHash);

      console.log(`[otpEngine] [VERIFY-COMPARE] entered_otp: "${cleanInput}", input_hash: "${inputHash}", stored_hash: "${storedHash}", match: ${isMatch}`);

      if (!isMatch) {
        console.warn(`[otpEngine] [VERIFY-FAILED] Incorrect OTP for repair_id ${repairId}.`);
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
      } else if (isLabReturn) {
        verifyUpdate.lab_return_otp_verified = true;
        verifyUpdate.lab_return_verified_at = nowStr;
      } else if (isPickup) {
        verifyUpdate.pickup_otp_verified = true;
        verifyUpdate.pickup_verified_at = nowStr;
      } else if (isDelivery) {
        verifyUpdate.delivery_otp_verified = true;
        verifyUpdate.delivery_verified_at = nowStr;
      } else if (isFreelanceArrival) {
        verifyUpdate.freelance_arrival_otp_verified = true;
        verifyUpdate.freelance_arrival_verified_at = nowStr;
      } else if (isFreelanceCompletion) {
        verifyUpdate.freelance_completion_otp_verified = true;
        verifyUpdate.freelance_completion_verified_at = nowStr;
      }

      await (supabase.from('repair_requests') as any)
        .update(verifyUpdate)
        .eq('id', repairId);

      await (supabase.from('delivery_assignments') as any)
        .update(verifyUpdate)
        .eq('repair_request_id', repairId);

      console.log(`[otpEngine] [VERIFY-SUCCESS] repair_id: ${repairId}, type: ${type}, timestamp: ${nowStr}`);

      return {
        success: true,
        message: isFreelanceArrival
          ? 'Customer Arrival OTP successfully verified! Technician reached location.'
          : isFreelanceCompletion
          ? 'Service Completion OTP successfully verified! Service completed.'
          : `${isLabReceive ? 'Workshop Intake' : isLabReturn ? 'Lab Return' : 'Custody'} OTP successfully verified! Custody transferred.`,
      };
    } catch (err: any) {
      console.error('[otpEngine] verifyOtp exception:', err);
      return { success: false, error: err.message || 'OTP verification system error.' };
    }
  },
};

export default otpEngine;

