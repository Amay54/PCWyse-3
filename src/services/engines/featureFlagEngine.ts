/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';

export type StandardFeatureKey =
  | 'laptop_booking'
  | 'mobile_booking'
  | 'tablet_booking'
  | 'tv_repair'
  | 'ac_repair'
  | 'refrigerator_repair'
  | 'washing_machine_repair'
  | 'microwave_repair'
  | 'camera_repair'
  | 'printer_repair'
  | 'gaming_console_repair'
  | 'smart_watch_repair'
  | 'coming_soon_cards'
  | 'offers_section'
  | 'blog_section'
  | 'referral_program'
  | 'insurance'
  | 'video_consultation'
  | 'ai_diagnosis'
  | string;

export interface FeatureFlagRecord {
  id: string;
  feature_key: string;
  display_name: string;
  description: string;
  category: string;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * Enterprise Feature Flag Engine
 * Database-driven feature flags with real-time reactive sync and fallback cache.
 */
class FeatureFlagEngine {
  private cache: Map<string, boolean> = new Map();

  constructor() {
    this.initDefaults();
  }

  private initDefaults() {
    const defaults: Record<string, boolean> = {
      laptop_booking: true,
      mobile_booking: true,
      tablet_booking: true,
      tv_repair: false,
      ac_repair: false,
      refrigerator_repair: false,
      washing_machine_repair: false,
      microwave_repair: false,
      camera_repair: false,
      printer_repair: false,
      gaming_console_repair: false,
      smart_watch_repair: false,
      coming_soon_cards: true,
      offers_section: true,
      blog_section: true,
      referral_program: false,
      insurance: false,
      video_consultation: true,
      ai_diagnosis: false,
    };

    Object.entries(defaults).forEach(([key, val]) => {
      this.cache.set(key, val);
    });
  }

  /**
   * Load flags from Supabase feature_flags table.
   */
  async loadFlags(): Promise<FeatureFlagRecord[]> {
    try {
      const { data, error } = await (supabase
        .from('feature_flags') as any)
        .select('*')
        .order('category', { ascending: true })
        .order('display_name', { ascending: true });

      if (error) throw error;

      if (data && data.length > 0) {
        data.forEach((flag: FeatureFlagRecord) => {
          this.cache.set(flag.feature_key, flag.is_enabled);
          if (typeof window !== 'undefined') {
            localStorage.setItem(`ff_${flag.feature_key}`, flag.is_enabled ? 'true' : 'false');
          }
        });
        return data;
      }
    } catch (err) {
      console.warn('[FeatureFlagEngine] Falling back to local cache/defaults:', err);
    }
    return [];
  }

  /**
   * Synchronously check if a feature flag is enabled.
   */
  isEnabled(key: StandardFeatureKey): boolean {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(`ff_${key}`);
      if (stored !== null) {
        return stored === 'true';
      }
    }
    return this.cache.get(key) ?? false;
  }

  /**
   * Toggle a feature flag in DB and update local cache.
   */
  async toggleFlag(featureKey: string, isEnabled: boolean): Promise<boolean> {
    this.cache.set(featureKey, isEnabled);
    if (typeof window !== 'undefined') {
      localStorage.setItem(`ff_${featureKey}`, isEnabled ? 'true' : 'false');
    }

    try {
      const { error } = await (supabase
        .from('feature_flags') as any)
        .update({
          is_enabled: isEnabled,
          updated_at: new Date().toISOString(),
        })
        .eq('feature_key', featureKey);

      if (error) throw error;
      return true;
    } catch (err) {
      console.error(`[FeatureFlagEngine] Failed to toggle flag ${featureKey}:`, err);
      return false;
    }
  }

  /**
   * Get all flags as a simple key-value record.
   */
  getAllFlags(): Record<string, boolean> {
    const result: Record<string, boolean> = {};
    this.cache.forEach((val, key) => {
      result[key] = val;
    });
    return result;
  }
}

export const featureFlagEngine = new FeatureFlagEngine();
export default featureFlagEngine;
