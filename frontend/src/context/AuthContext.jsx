import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadSession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest('/auth/me');
      setUser(data.user);
      setSettings(data.settings);
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const login = async (email, password) => {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: { email, password },
      token: null,
    });
    setStoredToken(data.token);
    setUser(data.user);
    setSettings(data.settings);
    return data.user;
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
    setSettings(null);
  };

  const refreshProfile = async () => {
    const data = await apiRequest('/auth/me');
    setUser(data.user);
    setSettings(data.settings);
    return data;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        loading,
        login,
        logout,
        setUser,
        setSettings,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
