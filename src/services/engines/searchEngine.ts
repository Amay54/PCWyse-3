/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/lib/supabase';

export interface SearchOptions {
  query?: string;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  filters?: Record<string, any>;
}

export interface SearchResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * Search Engine
 *
 * Responsibilities:
 * - Pagination, Sorting, Filtering, and Keyword matches on tables.
 * - Customer search (filtering by role = customer).
 * - Technician search (filtering by role = technician).
 * - Delivery partner search (filtering by role = delivery_partner).
 * - Repair request lookup (matching status, brand, model).
 * - Global admin search (across profiles & requests).
 *
 * Dependencies:
 * - Supabase Client
 *
 * Usage Example:
 * ```typescript
 * const results = await searchEngine.searchRepairs({ query: 'MacBook', filters: { status: 'submitted' } });
 * ```
 */
export const searchEngine = {
  /**
   * Universal helper querying dynamic tables with filters, search text, sorting, and pagination.
   */
  async baseSearch<T>(
    tableName: string,
    searchColumns: string[],
    options: SearchOptions
  ): Promise<SearchResult<T>> {
    const page = options.page || 1;
    const pageSize = options.pageSize || 10;
    const sortBy = options.sortBy || 'created_at';
    const sortOrder = options.sortOrder || 'desc';

    try {
      let query = supabase.from(tableName).select('*', { count: 'exact' });

      // Apply keyword matching (Full-Text Search simulation using ILIKE)
      if (options.query && searchColumns.length > 0) {
        const clauses = searchColumns.map((col) => `${col}.ilike.%${options.query}%`).join(',');
        query = query.or(clauses);
      }

      // Apply filters
      if (options.filters) {
        Object.entries(options.filters).forEach(([key, val]) => {
          if (val !== undefined && val !== null && val !== '') {
            query = query.eq(key, val);
          }
        });
      }

      // Apply Sorting
      query = query.order(sortBy, { ascending: sortOrder === 'asc' });

      // Apply Pagination bounds
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      query = query.range(from, to);

      const { data, count, error } = await (query as any);

      if (error) throw error;

      return {
        data: (data as T[]) || [],
        total: count || 0,
        page,
        pageSize,
      };
    } catch (err: any) {
      console.error(`Search on table "${tableName}" failed:`, err);
      return { data: [], total: 0, page, pageSize };
    }
  },

  /**
   * Queries customer user list.
   */
  searchCustomers(options: SearchOptions): Promise<SearchResult<any>> {
    const filters = { ...options.filters, role: 'customer' };
    return this.baseSearch('profiles', ['full_name', 'email', 'phone'], {
      ...options,
      filters,
    });
  },

  /**
   * Queries technician user list.
   */
  searchTechnicians(options: SearchOptions): Promise<SearchResult<any>> {
    const filters = { ...options.filters, role: 'technician' };
    return this.baseSearch('profiles', ['full_name', 'email', 'phone'], {
      ...options,
      filters,
    });
  },

  /**
   * Queries delivery partner user list.
   */
  searchDeliveryPartners(options: SearchOptions): Promise<SearchResult<any>> {
    const filters = { ...options.filters, role: 'delivery_partner' };
    return this.baseSearch('profiles', ['full_name', 'email', 'phone'], {
      ...options,
      filters,
    });
  },

  /**
   * Queries repair requests list.
   */
  searchRepairs(options: SearchOptions): Promise<SearchResult<any>> {
    return this.baseSearch('repair_requests', ['brand', 'model', 'laptop_serial', 'issue_description'], options);
  },

  /**
   * Runs queries across multiple schemas (Global Search).
   */
  async globalAdminSearch(text: string): Promise<{
    profiles: any[];
    repairs: any[];
  }> {
    if (!text) return { profiles: [], repairs: [] };
    
    const [profilesRes, repairsRes] = await Promise.all([
      this.baseSearch('profiles', ['full_name', 'email', 'phone'], { query: text, pageSize: 5 }),
      this.baseSearch('repair_requests', ['brand', 'model', 'laptop_serial'], { query: text, pageSize: 5 }),
    ]);

    return {
      profiles: profilesRes.data,
      repairs: repairsRes.data,
    };
  },
};
export default searchEngine;
