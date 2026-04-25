import { useMemo, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import StatCard from "@/components/StatCard";
import StatusBadge from "@/components/StatusBadge";
import Modal from "@/components/Modal";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { LayoutDashboard, Inbox, Truck, Building2, Boxes, Plus, AlertTriangle, Pill } from "lucide-react";
import { formatDate } from "@/lib/format";
import toast from "react-hot-toast";

const navItems = [
  { to: "/admin/manufacturer", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/requests", label: "Distributor Requests", icon: Inbox },
  { to: "/admin/distributor", label: "Distributors", icon: Truck },
  { to: "/admin/pharmacy", label: "Pharmacies", icon: Building2 },
];

export default function ManufacturerDashboard() {
  const { drugs, manufacturerBatches, orders, registerBatch } = useSupplyChain();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ batchId: "", drugId: "drug1", quantity: 100, expiry: "", efficiency: "normal" });

  const stats = useMemo(() => {
    const totalUnits = manufacturerBatches.reduce((s, b) => s + b.quantity, 0);
    const pending = orders.filter(o => o.type === "distributor-to-manufacturer" && o.status === "Pending").length;
    const shipped = orders.filter(o => o.type === "distributor-to-manufacturer" && o.status === "Shipped").length;
    return { totalBatches: manufacturerBatches.length, totalUnits, pending, shipped };
  }, [manufacturerBatches, orders]);

  const submit = (e) => {
    e.preventDefault();
    if (!form.batchId || !form.expiry || form.quantity <= 0) return toast.error("Fill all fields");
    if (manufacturerBatches.some(b => b.batchId === form.batchId)) return toast.error("Batch ID already exists");
    registerBatch({ ...form, quantity: Number(form.quantity) });
    toast.success(`Batch ${form.batchId} registered`);
    setOpen(false);
    setForm({ batchId: "", drugId: "drug1", quantity: 100, expiry: "", efficiency: "normal" });
  };

  return (
    <DashboardLayout title="Dashboard" items={navItems} accent="Manufacturer">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8" data-aos="fade-up">
        <StatCard icon={Boxes} label="Total batches" value={stats.totalBatches} hint={`${stats.totalUnits.toLocaleString()} units in stock`} />
        <StatCard icon={Inbox} label="Pending requests" value={stats.pending} accent="warning" />
        <StatCard icon={Truck} label="Shipped (open)" value={stats.shipped} accent="secondary" />
        <StatCard icon={Pill} label="Drug catalog" value={drugs.length} accent="success" />
      </div>

      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display text-xl font-bold">Inventory</h2>
        <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90">
          <Plus className="w-4 h-4" /> Register batch
        </button>
      </div>

      <div className="glass-card overflow-hidden" data-aos="fade-up">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Batch ID</th>
                <th className="text-left px-4 py-3 font-semibold">Drug</th>
                <th className="text-left px-4 py-3 font-semibold">Quantity</th>
                <th className="text-left px-4 py-3 font-semibold">Expiry</th>
                <th className="text-left px-4 py-3 font-semibold">Efficiency</th>
                <th className="text-left px-4 py-3 font-semibold">Manufactured</th>
              </tr>
            </thead>
            <tbody>
              {manufacturerBatches.map(b => {
                const drug = drugs.find(d => d.id === b.drugId);
                const expiringSoon = new Date(b.expiry) - new Date() < 1000 * 60 * 60 * 24 * 90;
                return (
                  <tr key={b.batchId} className="border-t border-border hover:bg-muted/20">
                    <td className="px-4 py-3 font-mono text-xs">{b.batchId}</td>
                    <td className="px-4 py-3 font-medium">{drug?.name}</td>
                    <td className="px-4 py-3">{b.quantity.toLocaleString()}</td>
                    <td className="px-4 py-3">
                      <span className={expiringSoon ? "text-warning font-semibold" : ""}>{b.expiry}</span>
                    </td>
                    <td className="px-4 py-3">
                      {b.efficiency === "high" ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-warning">
                          <AlertTriangle className="w-3 h-3" /> High
                        </span>
                      ) : <span className="text-xs text-muted-foreground">Normal</span>}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">{formatDate(b.manufacturedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Register new medicine batch">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Batch ID</label>
              <input value={form.batchId} onChange={e => setForm({ ...form, batchId: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-lg bg-background border border-input text-sm" placeholder="B-XXX-001" required />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Drug</label>
              <select value={form.drugId} onChange={e => setForm({ ...form, drugId: e.target.value, efficiency: drugs.find(d => d.id === e.target.value)?.efficiency || "normal" })}
                className="mt-1 w-full px-3 py-2 rounded-lg bg-background border border-input text-sm">
                {drugs.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Quantity</label>
              <input type="number" min="1" value={form.quantity} onChange={e => setForm({ ...form, quantity: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-lg bg-background border border-input text-sm" required />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Expiry date</label>
              <input type="date" value={form.expiry} onChange={e => setForm({ ...form, expiry: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-lg bg-background border border-input text-sm" required />
            </div>
            <div className="col-span-2">
              <label className="text-xs font-semibold text-muted-foreground">Efficiency</label>
              <div className="mt-1 flex gap-2">
                {["normal", "high"].map(eff => (
                  <button key={eff} type="button" onClick={() => setForm({ ...form, efficiency: eff })}
                    className={`flex-1 py-2 rounded-lg border text-sm font-semibold capitalize ${form.efficiency === eff ? "border-primary bg-primary/10 text-primary" : "border-border bg-background"}`}>
                    {eff}{eff === "high" && " ⚠"}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold">Register batch</button>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
