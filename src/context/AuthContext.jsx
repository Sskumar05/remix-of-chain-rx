import { createContext, useContext, useEffect, useState } from "react";
import { distributors, pharmacies, manufacturers } from "@/data/mockData";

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

  const login = (role, email) => {
    let entity = null;
    if (role === "manufacturer") entity = manufacturers.find(m => m.email === email) || manufacturers[0];
    if (role === "distributor") entity = distributors.find(d => d.email === email);
    if (role === "pharmacy") entity = pharmacies.find(p => p.email === email);
    if (!entity) return { ok: false, error: "Account not found" };
    const u = { role, id: entity.id, name: entity.name, email: entity.email };
    setUser(u);
    return { ok: true, user: u };
  };

  const logout = () => setUser(null);

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
};
