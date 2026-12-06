import { useState, useEffect } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useSupplyChain } from "@/context/SupplyChainContext";
import SplashScreen from "@/components/SplashScreen";

const ROLE_MAP = { 1: "manufacturer", 2: "distributor", 3: "pharmacy" };

export default function ProtectedRoute({ role, children }) {
  const { user, logout } = useAuth();
  const { account, role: chainRole, isAdmin } = useSupplyChain();
  const location = useLocation();
  const [showSplash, setShowSplash] = useState(() => {
    return !!user && !sessionStorage.getItem("splash_shown");
  });

  useEffect(() => {
    if (user && !sessionStorage.getItem("splash_shown")) {
      setShowSplash(true);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const missingAccount = !account;
    const accountMismatch = account && user.address?.toLowerCase() !== account.toLowerCase();
    if (user.role === "admin") {
      if (missingAccount || accountMismatch || isAdmin !== true) {
        logout();
      }
      return;
    }
    const unresolvedOrNone = chainRole === null || chainRole === 0;
    const roleMismatch = ROLE_MAP[chainRole] !== user.role;
    if (missingAccount || accountMismatch || unresolvedOrNone || roleMismatch) {
      logout();
    }
  }, [user, account, chainRole, isAdmin, logout]);

  if (!user || !account) return <Navigate to="/" state={{ from: location }} replace />;

  if (user.address?.toLowerCase() !== account.toLowerCase()) {
    return <Navigate to="/" state={{ from: location }} replace />;
  }

  if (user.role === "admin") {
    if (isAdmin !== true) {
      return <Navigate to="/" state={{ from: location }} replace />;
    }
  } else if (chainRole === null || chainRole === 0 || ROLE_MAP[chainRole] !== user.role) {
    return <Navigate to="/" state={{ from: location }} replace />;
  }

  if (role && user.role !== role) {
    const map = { 
      admin: "/admin/dashboard",
      manufacturer: "/admin/manufacturer", 
      distributor: "/user/distributor/inventory", 
      pharmacy: "/user/pharmacy/inventory" 
    };
    return <Navigate to={map[user.role] || "/"} replace />;
  }

  if (showSplash) {
    return (
      <SplashScreen 
        onFinish={() => {
          sessionStorage.setItem("splash_shown", "true");
          setShowSplash(false);
        }} 
      />
    );
  }

  return children;
}
