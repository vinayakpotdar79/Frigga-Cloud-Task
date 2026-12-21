import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { authApi } from '../api/index.js';
import { tokenStorage } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // true while we check a stored token on first load
  const [loading, setLoading] = useState(Boolean(tokenStorage.get()));

  useEffect(() => {
    if (!tokenStorage.get()) return;
    authApi
      .me()
      .then(({ user }) => setUser(user))
      .catch(() => tokenStorage.clear()) // expired / invalid token
      .finally(() => setLoading(false));
  }, []);

  const handleAuth = useCallback(({ user, token }) => {
    tokenStorage.set(token);
    setUser(user);
  }, []);

  const login = useCallback(async (data) => handleAuth(await authApi.login(data)), [handleAuth]);
  const register = useCallback(async (data) => handleAuth(await authApi.register(data)), [handleAuth]);
  const logout = useCallback(() => {
    tokenStorage.clear();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
