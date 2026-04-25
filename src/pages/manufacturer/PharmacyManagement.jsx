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

export default function PharmacyManagement() {
  const { pharmacies, distributors, upsertPharmacy, deletePharmacy } = useSupplyChain();
  const [editing, setEditing] = useState(null);
  const empty = { id: "", name: "", email: "", contact: "", address: "", distributorId: distributors[0]?.id || "" };

  const save = (e) => {
    e.preventDefault();
    if (!editing.name || !editing.email || !editing.distributorId) return toast.error("Fill all required fields");
    upsertPharmacy(editing);
    toast.success("Pharmacy saved");
    setEditing(null);
  };

  return (
    <DashboardLayout title="Pharmacy Management" items={navItems} accent="Manufacturer">
      <div className="flex justify-end mb-4">
        <button onClick={() => setEditing({ ...empty, id: `p-${Date.now()}` })} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90">
          <Plus className="w-4 h-4" /> Add pharmacy
        </button>
      </div>

      <div className="glass-card overflow-hidden" data-aos="fade-up">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Pharmacy</th>
                <th className="text-left px-4 py-3 font-semibold">Contact</th>
                <th className="text-left px-4 py-3 font-semibold">Address</th>
                <th className="text-left px-4 py-3 font-semibold">Distributor</th>
                <th className="text-right px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pharmacies.map(p => {
                const d = distributors.find(x => x.id === p.distributorId);
                return (
                  <tr key={p.id} className="border-t border-border hover:bg-muted/20">
                    <td className="px-4 py-3"><div className="font-semibold">{p.name}</div><div className="text-xs text-muted-foreground">{p.email}</div></td>
                    <td className="px-4 py-3">{p.contact}</td>
                    <td className="px-4 py-3 text-muted-foreground">{p.address}</td>
                    <td className="px-4 py-3">
                      <select value={p.distributorId} onChange={e => { upsertPharmacy({ ...p, distributorId: e.target.value }); toast.success("Reassigned"); }}
                        className="px-2 py-1 rounded bg-background border border-input text-xs">
                        {distributors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => setEditing(p)} className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground inline-block"><Pencil className="w-4 h-4" /></button>
                      <button onClick={() => { if (confirm(`Delete ${p.name}?`)) { deletePharmacy(p.id); toast.success("Deleted"); } }} className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive inline-block"><Trash2 className="w-4 h-4" /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.name ? "Edit pharmacy" : "Add pharmacy"}>
        {editing && (
          <form onSubmit={save} className="space-y-3">
            {[
              { k: "name", label: "Name" },
              { k: "email", label: "Email", type: "email" },
              { k: "contact", label: "Contact" },
              { k: "address", label: "Address" },
            ].map(f => (
              <div key={f.k}>
                <label className="text-xs font-semibold text-muted-foreground">{f.label}</label>
                <input type={f.type || "text"} value={editing[f.k] || ""} onChange={e => setEditing({ ...editing, [f.k]: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-background border border-input text-sm" required />
              </div>
            ))}
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Distributor</label>
              <select value={editing.distributorId} onChange={e => setEditing({ ...editing, distributorId: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-lg bg-background border border-input text-sm" required>
                <option value="">Select…</option>
                {distributors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold">Save</button>
          </form>
        )}
      </Modal>
    </DashboardLayout>
  );
}
