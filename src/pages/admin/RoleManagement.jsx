import { useState } from "react";
import { ethers } from "ethers";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { adminNav } from "@/pages/admin/AdminDashboard";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { ShieldAlert, Search, UserPlus, UserMinus } from "lucide-react";
import toast from "react-hot-toast";

const ROLE_LABELS = {
  0: "None (Unregistered)",
  1: "Manufacturer",
  2: "Distributor",
  3: "Pharmacy",
};

export default function RoleManagement() {
  const { isAdmin, assignRoleOnChain, revokeRoleOnChain, getRoleForAddress } = useSupplyChain();
  const [targetAddress, setTargetAddress] = useState("");
  const [selectedRole, setSelectedRole] = useState("1");
  const [currentRole, setCurrentRole] = useState(null);
  const [loading, setLoading] = useState(false);

  const isValidAddress = (addr) => {
    return ethers.isAddress(addr) && addr !== ethers.ZeroAddress;
  };

  const handleCheckRole = async (e) => {
    e?.preventDefault();
    const trimmed = targetAddress.trim();
    if (!isValidAddress(trimmed)) {
      toast.error("Enter a valid non-zero Ethereum address.");
      return;
    }
    setLoading(true);
    try {
      const r = await getRoleForAddress(trimmed);
      setCurrentRole(r);
    } catch (err) {
      toast.error("Failed to read on-chain role.");
    } finally {
      setLoading(false);
    }
  };

  const handleAssign = async () => {
    if (!isAdmin) return toast.error("Only verified contract Admin can assign roles.");
    const trimmed = targetAddress.trim();
    if (!isValidAddress(trimmed)) return toast.error("Invalid or zero wallet address.");
    const roleId = Number(selectedRole);
    if (![1, 2, 3].includes(roleId)) return toast.error("Invalid role selected.");
    if (currentRole !== null && currentRole !== 0) {
      return toast.error("Address already has a role. Revoke it first before assigning a new role.");
    }

    const confirmed = window.confirm(
      `Assign ${ROLE_LABELS[roleId]} (${roleId}) to ${trimmed}?\n\nThis requires MetaMask confirmation and writes to Ganache.`
    );
    if (!confirmed) return;

    setLoading(true);
    try {
      const res = await assignRoleOnChain(trimmed, roleId);
      if (res.ok) {
        toast.success(`Assigned ${ROLE_LABELS[roleId]} to ${trimmed}`);
        const updated = await getRoleForAddress(trimmed);
        setCurrentRole(updated);
      } else {
        toast.error(res.error || "Role assignment failed.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRevoke = async () => {
    if (!isAdmin) return toast.error("Only verified contract Admin can revoke roles.");
    const trimmed = targetAddress.trim();
    if (!isValidAddress(trimmed)) return toast.error("Invalid or zero wallet address.");
    if (currentRole === 0) return toast.error("Address has no assigned role to revoke.");

    const confirmed = window.confirm(
      `Revoke on-chain role from ${trimmed}?\n\nThis requires MetaMask confirmation and writes to Ganache.`
    );
    if (!confirmed) return;

    setLoading(true);
    try {
      const res = await revokeRoleOnChain(trimmed);
      if (res.ok) {
        toast.success(`Revoked role for ${trimmed}`);
        const updated = await getRoleForAddress(trimmed);
        setCurrentRole(updated);
      } else {
        toast.error(res.error || "Role revocation failed.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout items={adminNav} title="On-Chain Role Management" accent="Admin">
      <div className="max-w-2xl space-y-6">
        <div className="glass-card p-4 border border-amber-500/30 bg-amber-500/5 flex items-start gap-3 text-sm">
          <ShieldAlert className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div>
            Assigning or revoking roles requires MetaMask confirmation and writes a transaction to Ganache.
          </div>
        </div>

        <div className="glass-card p-6 space-y-5">
          <form onSubmit={handleCheckRole} className="space-y-3">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Target Wallet Address
            </label>
            <div className="flex gap-2">
              <input
                value={targetAddress}
                onChange={(e) => {
                  setTargetAddress(e.target.value);
                  setCurrentRole(null);
                }}
                placeholder="0x..."
                className="flex-1 px-3 py-2 rounded-lg bg-background border border-border font-mono text-sm"
              />
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 rounded-lg bg-secondary text-secondary-foreground text-sm font-semibold inline-flex items-center gap-2"
              >
                <Search className="w-4 h-4" /> Check Role
              </button>
            </div>
          </form>

          {currentRole !== null && (
            <div className="p-3 rounded-lg bg-muted/40 border border-border text-sm">
              Current On-Chain Role: <span className="font-bold">{ROLE_LABELS[currentRole] || `Unknown (${currentRole})`}</span>
            </div>
          )}

          {isAdmin && (
            <div className="space-y-4 pt-2 border-t border-border">
              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Assign Role
                </label>
                <select
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
                >
                  <option value="1">Manufacturer (1)</option>
                  <option value="2">Distributor (2)</option>
                  <option value="3">Pharmacy (3)</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleAssign}
                  disabled={loading}
                  className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold inline-flex items-center gap-2"
                >
                  <UserPlus className="w-4 h-4" /> Assign Role
                </button>
                <button
                  type="button"
                  onClick={handleRevoke}
                  disabled={loading || currentRole === 0}
                  className="px-4 py-2 rounded-lg bg-destructive text-destructive-foreground text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
                >
                  <UserMinus className="w-4 h-4" /> Revoke Role
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
