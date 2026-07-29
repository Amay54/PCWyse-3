/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { authService } from '@/services/api/auth';
import type { Profile } from '@/services/api/auth';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  isAuthenticated: boolean;
  role: Profile['role'] | null;
  isVerified: boolean;
  accountStatus: Profile['account_status'] | null;
  isProfileComplete: boolean;
  refreshProfile: (silent?: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchAndSetProfile = async (userId: string, currentUser?: User | null, showLoading = true) => {
    if (showLoading) {
      setLoading(true);
    }
    try {
      let userProfile = await authService.getProfile(userId);
      if (userProfile && currentUser) {
        // Post-suspension security check: Immediately invalidate session if user is suspended
        if ((userProfile.account_status || '').toLowerCase() === 'suspended') {
          console.warn('[AuthContext] Suspended account detected. Invalidating session and forcing sign out.');
          setProfile(userProfile);
          setUser(null);
          setSession(null);
          await supabase.auth.signOut();
          if (showLoading) setLoading(false);
          return;
        }

        // Auto-sync admin role to user_metadata so PostgreSQL RLS auth.jwt() recognizes admin status
        if (userProfile.role === 'admin' && currentUser.user_metadata?.role !== 'admin') {
          supabase.auth.updateUser({ data: { role: 'admin' } }).catch(console.error);
        }

        const isEmailConfirmed = !!currentUser.email_confirmed_at;
        const isOauth = currentUser.app_metadata?.provider && currentUser.app_metadata.provider !== 'email';
        
        if (isEmailConfirmed || isOauth) {
          // Only execute database update if account status needs activation
          if (userProfile.account_status === 'Pending' || (!userProfile.is_verified && (userProfile.account_status || '').toLowerCase() !== 'suspended')) {
            userProfile = await authService.updateProfile(userId, {
              is_verified: true,
              account_status: 'Active',
              last_login: new Date().toISOString(),
            });
          }
        }
      }
      setProfile(userProfile);
    } catch (err) {
      console.error("Error fetching user profile:", err);
      setProfile(null);
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  const refreshProfile = async (silent = true) => {
    if (user) {
      await fetchAndSetProfile(user.id, user, !silent);
    }
  };

  useEffect(() => {
    // 1. Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchAndSetProfile(session.user.id, session.user);
      } else {
        setLoading(false);
      }
    });

    // 2. Subscribe to auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, currentSession) => {
        setSession(currentSession);
        setUser(currentSession?.user ?? null);

        // DO NOT refetch profile or trigger DB updates on TOKEN_REFRESHED (window focus / background token refresh)
        if (event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'INITIAL_SESSION') {
          if (currentSession?.user) {
            await fetchAndSetProfile(currentSession.user.id, currentSession.user, false);
          }
        } else if (!currentSession?.user) {
          setProfile(null);
          setLoading(false);
        }
      }
    );

    // 3. Background dispatch queue processor loop (Local dev fallback trigger)
    const queueInterval = setInterval(async () => {
      try {
        await supabase.rpc('process_dispatch_queue');
      } catch {
        // Silent catch for local environments
      }
    }, 10000);

    return () => {
      subscription.unsubscribe();
      clearInterval(queueInterval);
    };
  }, []);

  // Compute profile completion status based on Role requirements
  const checkProfileCompleteness = (): boolean => {
    if (!profile) return false;
    
    // Customer requires phone number and full name
    if (profile.role === 'customer') {
      return !!profile.phone_number && !!profile.full_name;
    }
    
    // Technician and Delivery Partner require basic details
    // We will do deeper feature completeness validation during profile onboarding
    return !!profile.phone_number && !!profile.full_name;
  };

  const value: AuthContextType = {
    user,
    session,
    profile,
    loading,
    isAuthenticated: !!user,
    role: profile?.role ?? null,
    isVerified: profile?.is_verified ?? false,
    accountStatus: profile?.account_status ?? null,
    isProfileComplete: checkProfileCompleteness(),
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
