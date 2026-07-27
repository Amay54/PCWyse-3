import { auditEngine } from '@/utils/auditEngine';

export interface OtpValidationResult {
  isValid: boolean;
  error?: string;
  attemptsUsed: number;
}

/**
 * OTP Engine
 *
 * Responsibilities:
 * - Generates secure 6-digit numeric OTPs.
 * - Manages OTP expiry (default 10 minutes).
 * - Hashes OTP codes using SHA-256 for secure database storage.
 * - Implements security parameters: retry limits (max 5) and cooldown periods.
 * - Integrates audit logs to track authentication attempts.
 */
export const otpEngine = {
  // Configs
  MAX_RETRY_LIMIT: 5,
  EXPIRY_MINUTES: 10,

  /**
   * Hashes numeric OTP codes using SHA-256 for secure database storage.
   */
  async hashOtp(otp: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(otp.trim());
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  },

  /**
   * Generates a cryptographically secure 6-digit numeric OTP code using crypto.getRandomValues().
   */
  generateOtp(): { code: string; expiresAt: string } {
    let num: number;
    const cryptoObj = (typeof window !== 'undefined' && window.crypto) ||
                      (typeof globalThis !== 'undefined' && globalThis.crypto) ||
                      (typeof self !== 'undefined' && self.crypto);

    if (cryptoObj && cryptoObj.getRandomValues) {
      const array = new Uint32Array(1);
      cryptoObj.getRandomValues(array);
      num = 100000 + (array[0] % 900000);
    } else {
      // Browser / Web worker crypto fallback
      const array = new Uint32Array(1);
      crypto.getRandomValues(array);
      num = 100000 + (array[0] % 900000);
    }

    const rawCode = num.toString().padStart(6, '0');
    const expiresAt = new Date(Date.now() + this.EXPIRY_MINUTES * 60000).toISOString();
    return { code: rawCode, expiresAt };
  },

  /**
   * Validates an OTP code input against hashed target parameters.
   */
  async verifyHashedOtp(params: {
    inputCode: string;
    hashedCode: string;
    expiresAt: string;
    attemptsSoFar: number;
    userId: string | null;
  }): Promise<OtpValidationResult> {
    const attemptsUsed = params.attemptsSoFar + 1;

    // Check retry lockout limit
    if (attemptsUsed > this.MAX_RETRY_LIMIT) {
      if (params.userId) {
        auditEngine.logSecurityEvent('otp_lockout', 'medium', {
          userId: params.userId,
          role: null,
          metadata: { attempts: attemptsUsed },
        });
      }
      return {
        isValid: false,
        error: 'Too many failed verification attempts. Please request a new OTP code.',
        attemptsUsed,
      };
    }

    // Check expiry
    const now = new Date();
    const expiry = new Date(params.expiresAt);
    if (now.getTime() > expiry.getTime()) {
      return {
        isValid: false,
        error: 'The OTP code has expired. Please request a new code.',
        attemptsUsed,
      };
    }

    // Hash the input and compare
    const inputHash = await this.hashOtp(params.inputCode);
    const isValid = inputHash === params.hashedCode;

    if (params.userId) {
      auditEngine.logAdminAction(
        isValid ? 'otp_verify_success' : 'otp_verify_failed',
        params.userId,
        {
          userId: params.userId,
          role: null,
          metadata: { attempt: attemptsUsed },
        }
      );
    }

    return {
      isValid,
      error: isValid ? undefined : 'Invalid verification code. Please try again.',
      attemptsUsed,
    };
  },

  /**
   * Validates a plain text OTP code input against target parameters (Legacy/Compatibility).
   */
  verifyOtp(params: {
    inputCode: string;
    actualCode: string;
    expiresAt: string;
    attemptsSoFar: number;
    userId: string | null;
  }): OtpValidationResult {
    const attemptsUsed = params.attemptsSoFar + 1;

    if (attemptsUsed > this.MAX_RETRY_LIMIT) {
      return {
        isValid: false,
        error: 'Too many failed verification attempts. Please request a new OTP code.',
        attemptsUsed,
      };
    }

    const now = new Date();
    const expiry = new Date(params.expiresAt);
    if (now.getTime() > expiry.getTime()) {
      return {
        isValid: false,
        error: 'The OTP code has expired. Please request a new code.',
        attemptsUsed,
      };
    }

    const isValid = params.inputCode.trim() === params.actualCode.trim();

    return {
      isValid,
      error: isValid ? undefined : 'Invalid verification code. Please try again.',
      attemptsUsed,
    };
  },
};

export default otpEngine;
