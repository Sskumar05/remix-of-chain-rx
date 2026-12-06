import { Link } from "react-router-dom";
import DashboardLayout from "@/components/layout/DashboardLayout";
import StatCard from "@/components/StatCard";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { useAuth } from "@/context/AuthContext";
import { LayoutDashboard, ShieldCheck, Users, Network, LogOut } from "lucide-react";

export const adminNav = [
  { to: "/admin/dashboard", label: "Admin Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/roles", label: "Role Management", icon: Users },
];

export default function AdminDashboard() {
  const { account, isAdmin, adminAddress } = useSupplyChain();
  const { logout } = useAuth();

  return (
    <DashboardLayout items={adminNav} title="Admin Control Center" accent="Admin">
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <StatCard
            title="Admin Status"
            value={isAdmin ? "Verified Admin" : "Not Verified"}
            icon={ShieldCheck}
            accent={isAdmin ? "success" : "destructive"}
          />
          <StatCard
            title="Connected Wallet"
            value={account ? `${account.slice(0, 6)}...${account.slice(-4)}` : "Disconnected"}
            icon={Users}
          />
          <StatCard
            title="Network"
            value={`${import.meta.env.VITE_NETWORK_NAME || "Ganache"} (ID: ${import.meta.env.VITE_NETWORK_ID || "1337"})`}
            icon={Network}
          />
        </div>

        <div className="glass-card p-6 space-y-4">
          <h2 className="font-display text-lg font-bold">Contract Admin Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-xs text-muted-foreground uppercase font-semibold">Connected Admin Address</div>
              <div className="font-mono break-all mt-1">{account || "Not connected"}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground uppercase font-semibold">On-Chain contract.admin()</div>
              <div className="font-mono break-all mt-1">{adminAddress || "Unavailable"}</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/admin/roles"
              className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition"
            >
              Manage On-Chain Roles
            </Link>
            <button
              onClick={logout}
              className="px-4 py-2 rounded-lg border border-border text-sm font-semibold hover:bg-muted/50 transition inline-flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" /> Logout
            </button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
