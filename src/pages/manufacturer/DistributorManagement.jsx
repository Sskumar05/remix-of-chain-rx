import { useMemo, useState } from "react";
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
  Globe,
  Users,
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

export default function DistributorManagement() {
  const { distributors, pharmacies, upsertDistributor, deleteDistributor, registerDistributorOnChain } =
    useSupplyChain();
  const [registeringId, setRegisteringId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [regionFilter, setRegionFilter] = useState("All");
  const empty = {
    id: "",
    name: "",
    email: "",
    contact: "",
    region: "",
    walletAddress: "",
    assignedPharmacies: [],
  };


  const regions = useMemo(
    () => ["All", ...new Set(distributors.map((d) => d.region))],
    [distributors],
  );

  const stats = useMemo(() => {
    const total = distributors.length;
    const regionCount = new Set(distributors.map((d) => d.region)).size;
    const totalAssigned = distributors.reduce(
      (s, d) => s + (d.assignedPharmacies?.length || 0),
      0,
    );
    return { total, regionCount, totalAssigned };
  }, [distributors]);

  const filtered = useMemo(() => {
    return distributors.filter((d) => {
      const matchesSearch =
        d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.email.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesRegion = regionFilter === "All" || d.region === regionFilter;
      return matchesSearch && matchesRegion;
    });
  }, [distributors, searchQuery, regionFilter]);

  const [loading, setLoading] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    if (!editing.name || !editing.email || !editing.walletAddress)
      return toast.error("Name, email & wallet address required");
    
    setLoading(true);
    const res = await upsertDistributor(editing);
    setLoading(false);

    if (res.ok) {
      toast.success("Distributor saved & registered on blockchain");
      setEditing(null);
    } else {
      toast.error(res.error || "Failed to save distributor");
    }
  };


  return (
    <DashboardLayout
      title="Distributor Management"
      items={navItems}
      accent="Manufacturer"
    >
      <div
        className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6"
        data-aos="fade-down"
      >
        <StatCard
          icon={Users}
          label="Total Distributors"
          value={stats.total}
          accent="primary"
        />
        <StatCard
          icon={Globe}
          label="Active Regions"
          value={stats.regionCount}
          accent="secondary"
        />
        <StatCard
          icon={Building2}
          label="Pharmacies Served"
          value={stats.totalAssigned}
          accent="success"
        />
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="flex flex-1 items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search distributors..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-background border border-input text-sm focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
          <div className="relative">
            <Filter className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="pl-9 pr-3 py-2 rounded-lg bg-background border border-input text-sm appearance-none focus:ring-2 focus:ring-primary/20 transition-all min-w-[140px]"
            >
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>
        <button
          onClick={() => setEditing({ ...empty, id: `d-${Date.now()}` })}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground font-semibold hover:opacity-90 transition-all shadow-lg shadow-primary/20"
        >
          <Plus className="w-4 h-4" /> Add Distributor
        </button>
      </div>

      <div className="glass-card overflow-hidden md:flex-1 md:min-h-0 md:flex md:flex-col" data-aos="fade-up">
        <div className="flex-1 min-h-0 min-w-0 overflow-x-auto overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-card bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-4 font-semibold">
                  Distributor
                </th>
                <th className="text-left px-4 py-4 font-semibold">Contact</th>
                <th className="text-left px-4 py-4 font-semibold">Region</th>
                <th className="text-left px-4 py-4 font-semibold">
                  Assigned Pharmacies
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
                    No distributors found matching your criteria.
                  </td>
                </tr>
              )}
              {filtered.map((d) => (
                <tr key={d.id} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-4">
                    <div className="font-bold text-foreground">{d.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {d.email}
                    </div>
                  </td>
                  <td className="px-4 py-4 text-muted-foreground">
                    {d.contact}
                  </td>
                  <td className="px-4 py-4">
                    <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-secondary/10 text-secondary font-bold border border-secondary/20">
                      {d.region}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex flex-wrap gap-1">
                      {(d.assignedPharmacies || []).slice(0, 3).map((pid) => {
                        const p = pharmacies.find((x) => x.id === pid);
                        return p ? (
                          <span
                            key={pid}
                            className="text-[10px] px-2 py-0.5 rounded bg-muted text-foreground border border-border/50"
                          >
                            {p.name}
                          </span>
                        ) : null;
                      })}
                      {(d.assignedPharmacies?.length || 0) > 3 && (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-primary/5 text-primary font-bold border border-primary/10">
                          +{d.assignedPharmacies.length - 3} more
                        </span>
                      )}
                      {(d.assignedPharmacies || []).length === 0 && (
                        <span className="text-[10px] text-muted-foreground italic">
                          None assigned
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-4 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        disabled={!d.walletAddress || registeringId === d.id}
                        onClick={async () => {
                          if (!window.confirm(`Register ${d.name} (${d.walletAddress}) as Distributor on-chain?\n\nThis requires MetaMask confirmation.`)) return;
                          setRegisteringId(d.id);
                          const res = await registerDistributorOnChain(d.walletAddress);
                          setRegisteringId(null);
                          if (res.ok) {
                            toast.success(`Registered ${d.name} as Distributor on-chain`);
                          } else {
                            toast.error(res.error || "On-chain registration failed");
                          }
                        }}
                        className="hidden px-2.5 py-1.5 rounded-md bg-primary/10 text-primary hover:bg-primary/20 text-xs font-semibold disabled:opacity-50 transition-colors"
                      >
                        {registeringId === d.id ? "Registering..." : "Register Distributor On-Chain"}
                      </button>
                      <button
                        onClick={() => setEditing(d)}
                        className="p-2 rounded-md hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Delete ${d.name}?`)) {
                            deleteDistributor(d.id);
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
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.name ? "Edit distributor" : "Add distributor"}
      >
        {editing && (
          <form onSubmit={save} className="space-y-3">
            {[
              { k: "name", label: "Name" },
              { k: "email", label: "Email", type: "email" },
              { k: "walletAddress", label: "Wallet Address (0x...)" },
              { k: "contact", label: "Contact" },
              { k: "region", label: "Region" },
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
                Assigned pharmacies
              </label>
              <div className="mt-1 max-h-40 overflow-y-auto space-y-1 border border-input rounded-lg p-2">
                {pharmacies.map((p) => {
                  const checked = (editing.assignedPharmacies || []).includes(
                    p.id,
                  );
                  return (
                    <label
                      key={p.id}
                      className="flex items-center gap-2 px-2 py-1 rounded hover:bg-muted/50 cursor-pointer text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const cur = editing.assignedPharmacies || [];
                          setEditing({
                            ...editing,
                            assignedPharmacies: e.target.checked
                              ? [...cur, p.id]
                              : cur.filter((x) => x !== p.id),
                          });
                        }}
                        className="accent-primary"
                      />
                      <span>{p.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold disabled:opacity-50"
            >
              {loading ? "Saving & Registering..." : "Save Distributor"}
            </button>

          </form>
        )}
      </Modal>
    </DashboardLayout>
  );
}
