import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";

export default function ProtectedRoute({ role, children }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/" state={{ from: location }} replace />;
  if (role && user.role !== role) {
    const map = { manufacturer: "/admin/manufacturer", distributor: "/user/distributor/orders", pharmacy: "/user/pharmacy/inventory" };
    return <Navigate to={map[user.role] || "/"} replace />;
  }
  return children;
}
