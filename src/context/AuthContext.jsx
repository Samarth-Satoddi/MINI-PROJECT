import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { API_URL, handleAuthResponseStatus } from "../config/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem("token") || null);
  const [user, setUser] = useState(null);
  const [providerProfile, setProviderProfile] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem("token")));

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    setToken(null);
    setUser(null);
    setProviderProfile(null);
    setLoading(false);
  }, []);

  const login = useCallback((newToken, newUser, newProvider = null) => {
    if (newToken) {
      localStorage.setItem("token", newToken);
      setToken(newToken);
    }
    setUser(newUser || null);
    setProviderProfile(newProvider || null);
    setLoading(false);
  }, []);

  const updateUser = useCallback((nextUser) => {
    setUser((prev) => (typeof nextUser === "function" ? nextUser(prev) : nextUser));
  }, []);

  const refreshProfile = useCallback(async () => {
    const activeToken = localStorage.getItem("token");
    if (!activeToken) return;

    try {
      const response = await fetch(`${API_URL}/api/auth/me`, {
        headers: { Authorization: `Bearer ${activeToken}` }
      });
      handleAuthResponseStatus(response.status);
      if (response.ok) {
        const data = await response.json();
        setUser(data.user || null);
        setProviderProfile(data.provider || null);
      } else {
        logout();
      }
    } catch {
      // Keep current session silently if network is temporarily offline
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    (async () => {
      try {
        const response = await fetch(`${API_URL}/api/auth/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        handleAuthResponseStatus(response.status);
        if (!active) return;
        if (response.ok) {
          const data = await response.json();
          setUser(data.user || null);
          setProviderProfile(data.provider || null);
        } else {
          logout();
        }
      } catch {
        // Offline fallback
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token, logout]);

  useEffect(() => {
    const onAuthExpired = () => logout();
    window.addEventListener("auth-expired", onAuthExpired);
    return () => window.removeEventListener("auth-expired", onAuthExpired);
  }, [logout]);

  const favouriteIds = useMemo(
    () => (Array.isArray(user?.favouriteProviders) ? user.favouriteProviders.map((id) => String(id)) : []),
    [user]
  );

  const toggleFavourite = useCallback(
    async (providerId) => {
      if (!token) {
        throw new Error("Please log in to save favourite providers.");
      }
      const res = await fetch(`${API_URL}/api/auth/favourites/${providerId}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` }
      });
      handleAuthResponseStatus(res.status);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Could not update favourites.");
      }
      setUser((prev) => (prev ? { ...prev, favouriteProviders: data.favouriteProviders } : prev));
      return data;
    },
    [token]
  );

  const value = {
    token,
    user,
    providerProfile,
    setProviderProfile,
    updateUser,
    refreshProfile,
    favouriteIds,
    toggleFavourite,
    loading: Boolean(token) && loading,
    isAuthenticated: Boolean(token && user),
    isCustomer: Boolean(token && user?.role === "customer"),
    isProvider: Boolean(token && user?.role === "provider"),
    isAdmin: Boolean(token && user?.role === "admin"),
    login,
    logout
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return ctx;
}
