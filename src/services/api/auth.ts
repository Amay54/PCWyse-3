import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database.types';

export type Profile = Database['public']['Tables']['profiles']['Row'];

export const authService = {
  /**
   * Signs up a new user with metadata that triggers public.profiles creation.
   */
  async signUp(
    email: string,
    password: string,
    fullName: string,
    phoneNumber: string,
    role: 'customer' | 'technician' | 'delivery_partner'
  ) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          phone_number: phoneNumber,
          role: role,
        },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });

    if (error) throw error;
    return data;
  },

  /**
   * Logs in a user with email and password.
   */
  async signIn(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) throw error;
    return data;
  },

  /**
   * Initiates Google OAuth sign-in.
   */
  async signInWithGoogle() {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });

    if (error) throw error;
    return data;
  },

  /**
   * Logs out the current user session.
   */
  async signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },

  /**
   * Sends password reset email link.
   */
  async resetPasswordForEmail(email: string) {
    const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    if (error) throw error;
    return data;
  },

  /**
   * Updates current user's password.
   */
  async updatePassword(password: string) {
    const { data, error } = await supabase.auth.updateUser({
      password,
    });

    if (error) throw error;
    return data;
  },

  /**
   * Retrieves profile row for the logged-in user.
   */
  async getProfile(userId: string): Promise<Profile | null> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('auth_user_id', userId)
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  /**
   * Updates profile information.
   */
  async updateProfile(userId: string, updates: Database['public']['Tables']['profiles']['Update']) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase.from('profiles') as any)
      .update(updates)
      .eq('auth_user_id', userId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },
};
