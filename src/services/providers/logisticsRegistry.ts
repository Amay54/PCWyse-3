/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';
import type { LogisticsProvider, LogisticsJobRequest } from './logisticsTypes';
import { InternalProvider } from './InternalProvider';
import { ShiprocketProvider } from './ShiprocketProvider';
import { PorterProvider } from './PorterProvider';
import { BorzoProvider } from './BorzoProvider';
import { ShadowfaxProvider } from './ShadowfaxProvider';
import { DelhiveryProvider } from './DelhiveryProvider';
import { BlueDartProvider } from './BlueDartProvider';
import { DtdcProvider } from './DtdcProvider';
import { logisticsConfig } from '@/config/logistics.config';

export class LogisticsRegistry {
  private static instance: LogisticsRegistry;
  private providers: Map<string, LogisticsProvider> = new Map();

  private constructor() {
    // Register all adapters
    this.registerProvider(new InternalProvider());
    this.registerProvider(new ShiprocketProvider());
    this.registerProvider(new PorterProvider());
    this.registerProvider(new BorzoProvider());
    this.registerProvider(new ShadowfaxProvider());
    this.registerProvider(new DelhiveryProvider());
    this.registerProvider(new BlueDartProvider());
    this.registerProvider(new DtdcProvider());
  }

  public static getInstance(): LogisticsRegistry {
    if (!LogisticsRegistry.instance) {
      LogisticsRegistry.instance = new LogisticsRegistry();
    }
    return LogisticsRegistry.instance;
  }

  public registerProvider(provider: LogisticsProvider) {
    this.providers.set(provider.id, provider);
  }

  public getProvider(id: string): LogisticsProvider {
    const provider = this.providers.get(id);
    if (!provider) {
      // Fallback default
      return this.providers.get(logisticsConfig.DEFAULT_PROVIDER) || this.providers.get('internal')!;
    }
    return provider;
  }

  /**
   * Loads enabled providers from logistics_providers table.
   * Enables turning adapters on/off at DB level.
   */
  async getEnabledProviders(): Promise<LogisticsProvider[]> {
    try {
      const { data, error } = await (supabase
        .from('logistics_providers') as any)
        .select('*')
        .eq('is_enabled', true)
        .order('priority', { ascending: true });

      if (error || !data) return [this.getProvider('internal')];

      return data
        .map((row: any) => this.providers.get(row.provider_key))
        .filter((p: any): p is LogisticsProvider => p !== undefined);
    } catch {
      return [this.getProvider('internal')];
    }
  }

  /**
   * Evaluates selection strategies (Internal Only, Cheapest, Fastest, Nearest Courier, etc.)
   */
  async selectBestProvider(
    request: LogisticsJobRequest,
    strategy: string = logisticsConfig.AUTO_SELECTION_STRATEGY
  ): Promise<LogisticsProvider> {
    const enabled = await this.getEnabledProviders();
    if (enabled.length <= 1) {
      return enabled[0] || this.getProvider('internal');
    }

    if (strategy === 'internal_only') {
      return this.getProvider('internal');
    }

    try {
      if (strategy === 'cheapest') {
        const costs = await Promise.all(
          enabled.map(async (p) => {
            try {
              const res = await p.estimateCost(request);
              return { provider: p, cost: res.cost };
            } catch {
              return { provider: p, cost: Infinity };
            }
          })
        );
        costs.sort((a, b) => a.cost - b.cost);
        return costs[0].provider;
      }

      if (strategy === 'fastest') {
        const etas = await Promise.all(
          enabled.map(async (p) => {
            try {
              const eta = await p.estimateETA(request);
              return { provider: p, eta };
            } catch {
              return { provider: p, eta: Infinity };
            }
          })
        );
        etas.sort((a, b) => a.eta - b.eta);
        return etas[0].provider;
      }
    } catch (err) {
      console.warn('[LogisticsRegistry] Selection strategy failed, falling back:', err);
    }

    // Default lookup prioritizes internal, then index 0
    return enabled.find((p) => p.id === 'internal') || enabled[0] || this.getProvider('internal');
  }
}

export const logisticsRegistry = LogisticsRegistry.getInstance();
export default logisticsRegistry;
