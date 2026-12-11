import { useState, useMemo } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import StatCard from "@/components/StatCard";
import Modal from "@/components/Modal";
import { useSupplyChain } from "@/context/SupplyChainContext";
import {
  LayoutDashboard,
  Inbox,
  Truck,
  Building2,
  Plus,
  Pencil,
  Trash2,
  Search,
  Filter,
} from "lucide-react";
import toast from "react-hot-toast";

const navItems = [
  {
    to: "/admin/manufacturer",
    label: "Dashboard",
    icon: LayoutDashboard,
    end: true,
  },
  { to: "/admin/requests", label: "Distributor Requests", icon: Inbox },
  { to: "/admin/distributor", label: "Distributors", icon: Truck },
  { to: "/admin/pharmacy", label: "Pharmacies", icon: Building2 },
];

export default function PharmacyManagement() {
  const { pharmacies, distributors, upsertPharmacy, deletePharmacy, registerPharmacyOnChain } =
    useSupplyChain();
  const [registeringId, setRegisteringId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [distributorFilter, setDistributorFilter] = useState("All");
  const [loading, setLoading] = useState(false);

  const empty = {
    id: "",
    name: "",
    email: "",
    contact: "",
    address: "",
    walletAddress: "",
    distributorId: distributors[0]?.id || "",
  };

  const stats = useMemo(() => {
    const total = pharmacies.length;
    const distributorCount = new Set(pharmacies.map((p) => p.distributorId))
      .size;
    const unassigned = pharmacies.filter((p) => !p.distributorId).length;
    return { total, distributorCount, unassigned };
  }, [pharmacies]);

  const filtered = useMemo(() => {
    return pharmacies.filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.email.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesDistributor =
        distributorFilter === "All" || p.distributorId === distributorFilter;
      return matchesSearch && matchesDistributor;
    });
  }, [pharmacies, searchQuery, distributorFilter]);

  const save = async (e) => {
    e.preventDefault();
    if (!editing.name || !editing.email || !editing.distributorId || !editing.walletAddress)
      return toast.error("All fields including wallet address required");
    
    setLoading(true);
    const res = await upsertPharmacy(editing);
    setLoading(false);

    if (res.ok) {
      toast.success("Pharmacy saved & registered on blockchain");
      setEditing(null);
    } else {
      toast.error(res.error || "Failed to save pharmacy");
    }
  };

  return (
    <DashboardLayout
      title="Pharmacy Management"
      items={navItems}
      accent="Manufacturer"
    >
      <div
        className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6"
        data-aos="fade-down"
      >
        <StatCard
          icon={Building2}
          label="Total Pharmacies"
          value={stats.total}
          accent="primary"
        />
        <StatCard
          icon={Truck}
          label="Active Distributors"
          value={stats.distributorCount}
          accent="secondary"
        />
        <StatCard
          icon={Plus}
          label="Unassigned"
          value={stats.unassigned}
          accent="warning"
        />
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="flex flex-1 items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search pharmacies..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-background border border-input text-sm focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
          <div className="relative">
            <Filter className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <select
              value={distributorFilter}
              onChange={(e) => setDistributorFilter(e.target.value)}
              className="pl-9 pr-3 py-2 rounded-lg bg-background border border-input text-sm appearance-none focus:ring-2 focus:ring-primary/20 transition-all min-w-[160px]"
            >
              <option value="All">All Distributors</option>
              {distributors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <button
          onClick={() => setEditing({ ...empty, id: `p-${Date.now()}` })}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground font-semibold hover:opacity-90 transition-all shadow-lg shadow-primary/20"
        >
          <Plus className="w-4 h-4" /> Add Pharmacy
        </button>
      </div>

      <div className="glass-card overflow-hidden md:flex-1 md:min-h-0 md:flex md:flex-col" data-aos="fade-up">
        <div className="flex-1 min-h-0 min-w-0 overflow-x-auto overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-card bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-4 font-semibold">Pharmacy</th>
                <th className="text-left px-4 py-4 font-semibold">Contact</th>
                <th className="text-left px-4 py-4 font-semibold">Address</th>
                <th className="text-left px-4 py-4 font-semibold">
                  Assigned Distributor
                </th>
                <th className="text-center px-4 py-4 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan="5"
                    className="px-4 py-12 text-center text-muted-foreground italic"
                  >
                    No pharmacies found matching your criteria.
                  </td>
                </tr>
              )}
              {filtered.map((p) => {
                const d = distributors.find((x) => x.id === p.distributorId);
                return (
                  <tr
                    key={p.id}
                    className="hover:bg-muted/30 transition-colors"
                  >
                    <td className="px-4 py-4">
                      <div className="font-bold text-foreground">{p.name}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {p.email}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-muted-foreground">
                      {p.contact}
                    </td>
                    <td className="px-4 py-4 text-muted-foreground text-xs">
                      {p.address}
                    </td>
                    <td className="px-4 py-4">
                      <select
                        value={p.distributorId}
                        onChange={(e) => {
                          upsertPharmacy({
                            ...p,
                            distributorId: e.target.value,
                          });
                          toast.success("Reassigned");
                        }}
                        className="px-2 py-1 rounded bg-background border border-input text-[11px] font-medium focus:ring-1 focus:ring-primary/30 transition-all"
                      >
                        {distributors.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          disabled={!p.walletAddress || registeringId === p.id}
                          onClick={async () => {
                            if (!window.confirm(`Register ${p.name} (${p.walletAddress}) as Pharmacy on-chain?\n\nThis requires MetaMask confirmation.`)) return;
                            setRegisteringId(p.id);
                            const res = await registerPharmacyOnChain(p.walletAddress);
                            setRegisteringId(null);
                            if (res.ok) {
                              toast.success(`Registered ${p.name} as Pharmacy on-chain`);
                            } else {
                              toast.error(res.error || "On-chain registration failed");
                            }
                          }}
                          className="hidden px-2.5 py-1.5 rounded-md bg-primary/10 text-primary hover:bg-primary/20 text-xs font-semibold disabled:opacity-50 transition-colors"
                        >
                          {registeringId === p.id ? "Registering..." : "Register Pharmacy On-Chain"}
                        </button>
                        <button
                          onClick={() => setEditing(p)}
                          className="p-2 rounded-md hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Delete ${p.name}?`)) {
                              deletePharmacy(p.id);
                              toast.success("Deleted");
                            }
                          }}
                          className="p-2 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.name ? "Edit pharmacy" : "Add pharmacy"}
      >
        {editing && (
          <form onSubmit={save} className="space-y-3">
            {[
              { k: "name", label: "Name" },
              { k: "email", label: "Email", type: "email" },
              { k: "walletAddress", label: "Wallet Address (0x...)" },
              { k: "contact", label: "Contact" },
              { k: "address", label: "Address" },
            ].map((f) => (
              <div key={f.k}>
                <label className="text-xs font-semibold text-muted-foreground">
                  {f.label}
                </label>
                <input
                  type={f.type || "text"}
                  value={editing[f.k] || ""}
                  onChange={(e) =>
                    setEditing({ ...editing, [f.k]: e.target.value })
                  }
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-background border border-input text-sm"
                  required
                />
              </div>
            ))}
            <div>
              <label className="text-xs font-semibold text-muted-foreground">
                Distributor
              </label>
              <select
                value={editing.distributorId}
                onChange={(e) =>
                  setEditing({ ...editing, distributorId: e.target.value })
                }
                className="mt-1 w-full px-3 py-2 rounded-lg bg-background border border-input text-sm"
                required
              >
                <option value="">Select…</option>
                {distributors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold disabled:opacity-50"
            >
              {loading ? "Saving & Registering..." : "Save Pharmacy"}
            </button>
          </form>
        )}
      </Modal>
    </DashboardLayout>
  );
}
