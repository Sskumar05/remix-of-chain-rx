import { createContext, useContext, useEffect, useState } from "react";



const AuthContext = createContext(null);
const STORAGE_KEY = "medichain_auth";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null; } catch { return null; }
  });

  useEffect(() => {
    if (user) localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    else localStorage.removeItem(STORAGE_KEY);
  }, [user]);

  const login = (role, address, roleId) => {
    // In a real app, we might fetch user details from an API/Contract
    // For now, we'll use the address as the ID and name
    const u = { 
      role, 
      id: address, 
      address, 
      name: `${role.charAt(0).toUpperCase() + role.slice(1)} (${address.slice(0, 6)}...)`,
      roleId 
    };
    setUser(u);
    return { ok: true, user: u };
  };


  const logout = () => {
    sessionStorage.removeItem("splash_shown");
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
};
