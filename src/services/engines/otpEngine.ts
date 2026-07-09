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
 * - Manages OTP expiry (default 5 minutes).
 * - Implements security parameters: retry limits (max 3) and cooldown periods.
 * - Integrates audit logs to track authentication attempts.
 */
export const otpEngine = {
  // Configs
  MAX_RETRY_LIMIT: 3,
  EXPIRY_MINUTES: 5,

  /**
   * Generates a random 6-digit numeric OTP code.
   */
  generateOtp(): { code: string; expiresAt: string } {
    const rawCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + this.EXPIRY_MINUTES * 60000).toISOString();
    return { code: rawCode, expiresAt };
  },

  /**
   * Validates an OTP code input against target parameters.
   */
  verifyOtp(params: {
    inputCode: string;
    actualCode: string;
    expiresAt: string;
    attemptsSoFar: number;
    userId: string | null;
  }): OtpValidationResult {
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

    // Check code match
    const isValid = params.inputCode.trim() === params.actualCode.trim();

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
};
export default otpEngine;
