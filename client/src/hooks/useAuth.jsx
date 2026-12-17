import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api.js';

const AuthContext = createContext({
  loading: true,
  authenticated: false,
  oauthEnabled: false,
  githubTokenConfigured: false,
  includePrivate: false,
  user: null,
  refreshAuth: async () => {},
  logout: async () => {},
});

export function AuthProvider({ children }) {
  const [state, setState] = useState({
    loading: true,
    authenticated: false,
    oauthEnabled: false,
    githubTokenConfigured: false,
    includePrivate: false,
    user: null,
  });

  const refreshAuth = useCallback(async () => {
    try {
      const resp = await api.get('/auth/me');
      setState({
        loading: false,
        authenticated: Boolean(resp.data?.authenticated),
        oauthEnabled: Boolean(resp.data?.oauthEnabled),
        githubTokenConfigured: Boolean(resp.data?.githubTokenConfigured),
        includePrivate: Boolean(resp.data?.includePrivate),
        user: resp.data?.user || null,
      });
    } catch {
      setState((prev) => ({ ...prev, loading: false, authenticated: false, user: null }));
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      await refreshAuth();
    }
  }, [refreshAuth]);

  return (
    <AuthContext.Provider value={{ ...state, refreshAuth, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
