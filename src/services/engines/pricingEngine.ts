export type IssueCategory =
  | 'screen'
  | 'battery'
  | 'keyboard'
  | 'motherboard'
  | 'liquid_damage'
  | 'software'
  | 'other';

export type PriorityLevel = 'standard' | 'express' | 'urgent';

export interface PricingBreakdown {
  basePrice: number;
  prioritySurcharge: number;
  deliveryFee: number;
  platformFee: number;
  discountAmount: number;
  subtotal: number;
  gstAmount: number;
  totalPrice: number;
}

const baseCategoryRates: Record<IssueCategory, number> = {
  screen: 120.0,
  battery: 60.0,
  keyboard: 80.0,
  motherboard: 250.0,
  liquid_damage: 180.0,
  software: 50.0,
  other: 70.0,
};

const priorityMultipliers: Record<PriorityLevel, number> = {
  standard: 0.0, // no extra surcharge
  express: 0.3,  // +30% base rate
  urgent: 0.6,   // +60% base rate
};

const promoCodes: Record<string, number> = {
  WELCOME10: 0.1, // 10% off subtotal
  SUPER20: 0.2,   // 20% off subtotal
};

export const pricingEngine = {
  /**
   * Calculates the full financial cost breakdown of a repair order.
   */
  calculatePrice(params: {
    issueCategory: IssueCategory;
    priority: PriorityLevel;
    distanceKm?: number;
    discountCode?: string;
  }): PricingBreakdown {
    const basePrice = baseCategoryRates[params.issueCategory] || baseCategoryRates.other;
    
    // Priority calculation
    const multiplier = priorityMultipliers[params.priority] || 0;
    const prioritySurcharge = basePrice * multiplier;

    // Delivery fee ($10 flat base + $1.50 per km)
    const distance = params.distanceKm || 0;
    const deliveryFee = distance > 0 ? 10.0 + distance * 1.5 : 0.0;

    // Fixed platform service fee
    const platformFee = 5.0;

    // Subtotal before tax/promo
    const rawSubtotal = basePrice + prioritySurcharge + deliveryFee + platformFee;

    // Discount calculations
    let discountAmount = 0.0;
    if (params.discountCode) {
      const discountPercentage = promoCodes[params.discountCode.toUpperCase()] || 0.0;
      discountAmount = rawSubtotal * discountPercentage;
    }

    const subtotal = Math.max(0, rawSubtotal - discountAmount);

    // GST/Tax calculations (18% placeholder)
    const gstRate = 0.18;
    const gstAmount = subtotal * gstRate;

    const totalPrice = subtotal + gstAmount;

    return {
      basePrice: this.round(basePrice),
      prioritySurcharge: this.round(prioritySurcharge),
      deliveryFee: this.round(deliveryFee),
      platformFee: this.round(platformFee),
      discountAmount: this.round(discountAmount),
      subtotal: this.round(subtotal),
      gstAmount: this.round(gstAmount),
      totalPrice: this.round(totalPrice),
    };
  },

  /**
   * Helper utility to round figures to two decimal points.
   */
  round(val: number): number {
    return Math.round(val * 100) / 100;
  },

  /**
   * Validates if a promo code exists and returns its discount rate.
   */
  validatePromo(code: string): { isValid: boolean; discountPercentage: number } {
    const normCode = code.toUpperCase();
    if (promoCodes[normCode] !== undefined) {
      return { isValid: true, discountPercentage: promoCodes[normCode] * 100 };
    }
    return { isValid: false, discountPercentage: 0 };
  },
};
export default pricingEngine;
