/**
 * Utility functions for validating profile input fields.
 */

export const validationEngine = {
  /**
   * Validates 10-digit Indian mobile numbers starting with 6, 7, 8, or 9.
   */
  validatePhone(phone: string): { isValid: boolean; error?: string } {
    const cleaned = (phone || '').trim();
    if (!cleaned) {
      return { isValid: false, error: 'Phone number is required.' };
    }
    const phoneRegex = /^[6-9]\d{9}$/;
    if (!phoneRegex.test(cleaned)) {
      return { isValid: false, error: 'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.' };
    }
    return { isValid: true };
  },

  /**
   * Validates optional 10-digit Indian alternate phone number.
   */
  validateAlternatePhone(phone: string): { isValid: boolean; error?: string } {
    const cleaned = (phone || '').trim();
    if (!cleaned) return { isValid: true }; // Optional
    const phoneRegex = /^[6-9]\d{9}$/;
    if (!phoneRegex.test(cleaned)) {
      return { isValid: false, error: 'Alternate phone number must be a valid 10-digit Indian mobile number.' };
    }
    return { isValid: true };
  },

  /**
   * Validates 11-character Indian Financial System Code (IFSC).
   * Format: 4 letters, 0, 6 characters (alphanumeric).
   */
  validateIFSC(ifsc: string): { isValid: boolean; error?: string } {
    const cleaned = (ifsc || '').trim().toUpperCase();
    if (!cleaned) return { isValid: true }; // Optional if field not entered
    const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;
    if (!ifscRegex.test(cleaned)) {
      return { isValid: false, error: 'IFSC Code must be 11 characters (e.g. HDFC0001234: 4 letters, 0, 6 alphanumeric).' };
    }
    return { isValid: true };
  },

  /**
   * Validates UPI ID format (username@bankhandle).
   */
  validateUPI(upi: string): { isValid: boolean; error?: string } {
    const cleaned = (upi || '').trim();
    if (!cleaned) return { isValid: true }; // Optional
    const upiRegex = /^[\w.-]+@[\w.-]+$/;
    if (!upiRegex.test(cleaned)) {
      return { isValid: false, error: 'Please enter a valid UPI ID (e.g. user@okhdfc or name@upi).' };
    }
    return { isValid: true };
  },

  /**
   * Validates 15-character GSTIN format.
   */
  validateGST(gst: string): { isValid: boolean; error?: string } {
    const cleaned = (gst || '').trim().toUpperCase();
    if (!cleaned) return { isValid: true }; // Optional
    const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
    if (!gstRegex.test(cleaned)) {
      return { isValid: false, error: 'Please enter a valid 15-digit GSTIN (e.g. 29AAAAA1111A1Z1).' };
    }
    return { isValid: true };
  },

  /**
   * Validates 6-digit Indian Postal Pincode.
   */
  validatePincode(pincode: string): { isValid: boolean; error?: string } {
    const cleaned = (pincode || '').trim();
    if (!cleaned) return { isValid: true }; // Optional
    const pinRegex = /^\d{6}$/;
    if (!pinRegex.test(cleaned)) {
      return { isValid: false, error: 'Pincode must be a 6-digit number.' };
    }
    return { isValid: true };
  },

  /**
   * Validates Bank Account Number (9 to 18 digits).
   */
  validateAccountNumber(accountNumber: string): { isValid: boolean; error?: string } {
    const cleaned = (accountNumber || '').trim();
    if (!cleaned) return { isValid: true }; // Optional
    const accRegex = /^\d{9,18}$/;
    if (!accRegex.test(cleaned)) {
      return { isValid: false, error: 'Bank account number must be between 9 and 18 digits.' };
    }
    return { isValid: true };
  },
};
