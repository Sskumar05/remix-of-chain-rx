import { useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import Modal from "@/components/Modal";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { useAuth } from "@/context/AuthContext";
import { pharmacyNav } from "./_nav";
import { Plus, Pencil, Trash2, Eye, User } from "lucide-react";
import { formatDate } from "@/lib/format";
import toast from "react-hot-toast";

export default function Customers() {
  const { user } = useAuth();
  const { customers, getDrug, upsertCustomer, deleteCustomer } = useSupplyChain();
  const mine = customers.filter(c => c.pharmacyId === user.id);
  const [editing, setEditing] = useState(null);
  const [view, setView] = useState(null);
  const empty = { id: "", name: "", age: "", contact: "", address: "", pharmacyId: user.id };

  const save = (e) => {
    e.preventDefault();
    if (!editing.name || !editing.contact) return toast.error("Name & contact required");
    upsertCustomer({ ...editing, age: Number(editing.age) || 0 });
    toast.success("Customer saved");
    setEditing(null);
  };

  return (
    <DashboardLayout title="Customer Management" items={pharmacyNav} accent="Pharmacy">
      <div className="flex justify-end mb-4">
        <button onClick={() => setEditing({ ...empty, id: `c-${Date.now()}` })} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90">
          <Plus className="w-4 h-4" /> Add customer
        </button>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4" data-aos="fade-up">
        {mine.map(c => (
          <div key={c.id} className="glass-card p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-secondary/15 text-secondary flex items-center justify-center"><User className="w-5 h-5" /></div>
                <div className="min-w-0">
                  <div className="font-display font-bold truncate">{c.name}</div>
                  <div className="text-xs text-muted-foreground">Age {c.age || "—"} · {c.contact}</div>
                  <div className="text-xs text-muted-foreground truncate">{c.address}</div>
                </div>
              </div>
              <div className="flex gap-0.5">
                <button onClick={() => setView(c)} className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-primary"><Eye className="w-4 h-4" /></button>
                <button onClick={() => setEditing(c)} className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground"><Pencil className="w-4 h-4" /></button>
                <button onClick={() => { if (confirm(`Delete ${c.name}?`)) { deleteCustomer(c.id); toast.success("Deleted"); } }} className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-border text-xs text-muted-foreground">
              Purchases: <span className="text-foreground font-semibold">{c.purchaseHistory.length}</span>
            </div>
          </div>
        ))}
        {mine.length === 0 && <div className="glass-card p-8 text-center text-muted-foreground text-sm col-span-full">No customers yet.</div>}
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.name ? "Edit customer" : "Add customer"}>
        {editing && (
          <form onSubmit={save} className="space-y-3">
            {[
              { k: "name", label: "Name" },
              { k: "age", label: "Age", type: "number" },
              { k: "contact", label: "Contact" },
              { k: "address", label: "Address" },
            ].map(f => (
              <div key={f.k}>
                <label className="text-xs font-semibold text-muted-foreground">{f.label}</label>
                <input type={f.type || "text"} value={editing[f.k] || ""} onChange={e => setEditing({ ...editing, [f.k]: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-background border border-input text-sm" />
              </div>
            ))}
            <button type="submit" className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold">Save</button>
          </form>
        )}
      </Modal>

      <Modal open={!!view} onClose={() => setView(null)} title={`${view?.name} — purchase history`} maxWidth="max-w-2xl">
        {view && (view.purchaseHistory.length === 0
          ? <div className="text-center text-muted-foreground text-sm py-6">No purchases yet.</div>
          : (
            <div className="space-y-2">
              {view.purchaseHistory.map(p => {
                const drug = getDrug(p.drugId);
                return (
                  <div key={p.saleId} className="glass-card p-3">
                    <div className="flex flex-wrap justify-between gap-2 items-start">
                      <div>
                        <div className="font-semibold">{drug?.name} <span className="text-muted-foreground font-normal">× {p.quantity}</span></div>
                        <div className="text-xs text-muted-foreground">Batch <code>{p.batchId}</code> · Order <code>{p.sourceOrderId}</code></div>
                      </div>
                      <div className="text-xs text-muted-foreground">{formatDate(p.date)}</div>
                    </div>
                    {p.prescriptionData && (
                      <div className="mt-2 p-2 rounded bg-warning/5 border border-warning/20 text-xs">
                        Dr. {p.prescriptionData.doctorName} · {p.prescriptionData.file}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        )}
      </Modal>
    </DashboardLayout>
  );
}
