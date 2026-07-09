export type FeatureFlagName =
  | 'Video Consultation'
  | 'Priority Repair'
  | 'Emergency Repair'
  | 'Coupons'
  | 'Referral Program'
  | 'B2B';

/**
 * Feature Flag Engine
 *
 * Responsibilities:
 * - Maintains status flags for enterprise features.
 * - Supports run-time toggle changes without requiring code deployments.
 */
export const featureFlagEngine = {
  // In-memory default states
  flags: {
    'Video Consultation': true,
    'Priority Repair': true,
    'Emergency Repair': false, // Toggle off by default
    'Coupons': true,
    'Referral Program': false, // Toggle off by default
    'B2B': false,              // Toggle off by default
  } as Record<FeatureFlagName, boolean>,

  /**
   * Returns whether a specific feature flag is active.
   */
  isEnabled(flag: FeatureFlagName): boolean {
    // Check localStorage overrides if running inside browser
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(`ff_${flag}`);
      if (stored !== null) {
        return stored === 'true';
      }
    }
    return this.flags[flag] ?? false;
  },

  /**
   * Programmatically update flag parameters.
   */
  setFlag(flag: FeatureFlagName, enabled: boolean): void {
    this.flags[flag] = enabled;
    if (typeof window !== 'undefined') {
      localStorage.setItem(`ff_${flag}`, enabled ? 'true' : 'false');
    }
    console.log(`[Feature Flag Engine] Flag ${flag} updated to: ${enabled}`);
  },

  /**
   * Returns all flags.
   */
  getAllFlags(): Record<FeatureFlagName, boolean> {
    const all = {} as Record<FeatureFlagName, boolean>;
    const keys = Object.keys(this.flags) as FeatureFlagName[];
    keys.forEach((key) => {
      all[key] = this.isEnabled(key);
    });
    return all;
  },
};
export default featureFlagEngine;
