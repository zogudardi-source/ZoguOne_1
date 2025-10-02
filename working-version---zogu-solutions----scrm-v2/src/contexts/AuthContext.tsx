import React, { createContext, useState, useEffect, useContext, ReactNode, useCallback } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '../services/supabase';
import { Profile } from '../types';
import { useNavigate } from 'react-router-dom';
import { useTrace } from './TraceContext';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refetchProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const { addTrace } = useTrace();

  // This single useEffect is now the definitive source of truth for session state.
  useEffect(() => {
    addTrace('Auth provider mounted. Setting up auth state listener.', 'pending');

    // The onAuthStateChange listener is the most reliable way to get session data
    // as it handles the initial session restore from storage asynchronously.
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      addTrace('Auth state change event received.', 'info', { event: _event, hasSession: !!session });

      // Handle password recovery event
      if (_event === 'PASSWORD_RECOVERY') {
        addTrace('Password recovery event detected. Navigating to reset page.', 'info');
        navigate('/reset-password');
      }
      
      // Update session and user state
      setSession(session);
      setUser(session?.user ?? null);
      
      // The first time this callback fires, the initial auth check is complete.
      // This is the guaranteed point where we know if a user is logged in or not on page load.
      setLoading(false);

      // Only log "App is ready" if it's not a recovery event, as the app isn't truly ready for general use.
      if (_event !== 'PASSWORD_RECOVERY') {
        addTrace('Initial auth state resolved. App is ready.', 'success');
      }
    });

    // Cleanup the listener when the component unmounts
    return () => {
      authListener.subscription.unsubscribe();
      addTrace('Auth provider unmounted. Listener cleaned up.', 'info');
    };
  }, [addTrace, navigate]);

  // A separate effect to fetch the user profile whenever the user state changes.
  // This decouples profile logic from session logic.
  useEffect(() => {
    if (user) {
      addTrace('User detected. Fetching profile...', 'pending', { userId: user.id });
      supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()
        .then(({ data, error }) => {
          if (error && error.code !== 'PGRST116') {
            addTrace('Profile fetch failed.', 'error', { message: error.message });
            setProfile(null);
          } else {
            addTrace('Profile fetch successful.', 'success', data);
            setProfile(data);
          }
        });
    } else {
      // If there's no user, ensure the profile is also cleared.
      setProfile(null);
    }
  }, [user, addTrace]);


  const signOut = async () => {
    addTrace('Sign out initiated.', 'pending');
    await supabase.auth.signOut();
    // The onAuthStateChange listener will automatically handle clearing user/session state.
    addTrace('Supabase signOut completed.', 'success');
    navigate('/auth', { replace: true });
  };

  const refetchProfile = useCallback(async () => {
    // This function remains the same, allowing manual profile reloads.
    addTrace('Manual profile refetch triggered.', 'pending');
    if (user) {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();
      if (error && error.code !== 'PGRST116') {
        console.error('Error refetching profile:', error);
        addTrace('Manual profile refetch failed.', 'error', { code: error.code, message: error.message });
      } else {
        setProfile(data);
        addTrace('Manual profile refetch successful.', 'success', data);
      }
    } else {
       addTrace('Cannot refetch profile, no user is logged in.', 'info');
    }
  }, [user, addTrace]);

  const value = {
    session,
    user,
    profile,
    loading,
    signOut,
    refetchProfile,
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
