import { useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import Modal from "@/components/Modal";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { LayoutDashboard, Inbox, Truck, Building2, Plus, Pencil, Trash2 } from "lucide-react";
import toast from "react-hot-toast";

const navItems = [
  { to: "/admin/manufacturer", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/requests", label: "Distributor Requests", icon: Inbox },
  { to: "/admin/distributor", label: "Distributors", icon: Truck },
  { to: "/admin/pharmacy", label: "Pharmacies", icon: Building2 },
];

export default function DistributorManagement() {
  const { distributors, pharmacies, upsertDistributor, deleteDistributor } = useSupplyChain();
  const [editing, setEditing] = useState(null);
  const empty = { id: "", name: "", email: "", contact: "", region: "", assignedPharmacies: [] };

  const save = (e) => {
    e.preventDefault();
    if (!editing.name || !editing.email) return toast.error("Name & email required");
    upsertDistributor(editing);
    toast.success("Distributor saved");
    setEditing(null);
  };

  return (
    <DashboardLayout title="Distributor Management" items={navItems} accent="Manufacturer">
      <div className="flex justify-end mb-4">
        <button onClick={() => setEditing({ ...empty, id: `d-${Date.now()}` })} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90">
          <Plus className="w-4 h-4" /> Add distributor
        </button>
      </div>

      <div className="grid md:grid-cols-2 gap-4" data-aos="fade-up">
        {distributors.map(d => (
          <div key={d.id} className="glass-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-display text-lg font-bold">{d.name}</div>
                <div className="text-xs text-muted-foreground">{d.email} · {d.contact}</div>
                <div className="mt-1 inline-block text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-secondary/15 text-secondary border border-secondary/30">{d.region}</div>
              </div>
              <div className="flex gap-1">
                <button onClick={() => setEditing(d)} className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground"><Pencil className="w-4 h-4" /></button>
                <button onClick={() => { if (confirm(`Delete ${d.name}?`)) { deleteDistributor(d.id); toast.success("Deleted"); } }} className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-border">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">Assigned pharmacies ({d.assignedPharmacies?.length || 0})</div>
              <div className="flex flex-wrap gap-1.5">
                {(d.assignedPharmacies || []).map(pid => {
                  const p = pharmacies.find(x => x.id === pid);
                  return p ? <span key={pid} className="text-xs px-2 py-0.5 rounded bg-muted text-foreground">{p.name}</span> : null;
                })}
                {(d.assignedPharmacies || []).length === 0 && <span className="text-xs text-muted-foreground">None</span>}
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.name ? "Edit distributor" : "Add distributor"}>
        {editing && (
          <form onSubmit={save} className="space-y-3">
            {[
              { k: "name", label: "Name" },
              { k: "email", label: "Email", type: "email" },
              { k: "contact", label: "Contact" },
              { k: "region", label: "Region" },
            ].map(f => (
              <div key={f.k}>
                <label className="text-xs font-semibold text-muted-foreground">{f.label}</label>
                <input type={f.type || "text"} value={editing[f.k] || ""} onChange={e => setEditing({ ...editing, [f.k]: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-background border border-input text-sm" required />
              </div>
            ))}
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Assigned pharmacies</label>
              <div className="mt-1 max-h-40 overflow-y-auto space-y-1 border border-input rounded-lg p-2">
                {pharmacies.map(p => {
                  const checked = (editing.assignedPharmacies || []).includes(p.id);
                  return (
                    <label key={p.id} className="flex items-center gap-2 px-2 py-1 rounded hover:bg-muted/50 cursor-pointer text-sm">
                      <input type="checkbox" checked={checked} onChange={e => {
                        const cur = editing.assignedPharmacies || [];
                        setEditing({ ...editing, assignedPharmacies: e.target.checked ? [...cur, p.id] : cur.filter(x => x !== p.id) });
                      }} className="accent-primary" />
                      <span>{p.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold">Save</button>
          </form>
        )}
      </Modal>
    </DashboardLayout>
  );
}
