import { useState, useMemo, useEffect } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import Modal from "@/components/Modal";
import StatCard from "@/components/StatCard";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { useAuth } from "@/context/AuthContext";
import { pharmacyNav } from "./_nav";
import { Plus, Pencil, Trash2, Eye, User, Users, ShoppingCart, Activity, ShieldCheck, Search } from "lucide-react";
import { formatDate } from "@/lib/format";
import toast from "react-hot-toast";

export default function Customers() {
  const { user } = useAuth();
  const { customers, getDrug, loadCustomers, upsertCustomer, deleteCustomer } = useSupplyChain();
  const mine = useMemo(() => customers, [customers]);

  useEffect(() => {
    loadCustomers().catch((err) => {
      toast.error(err?.message || "Failed to load customers");
    });
  }, [loadCustomers]);
  const [editing, setEditing] = useState(null);
  const [view, setView] = useState(null);
  const empty = { id: "", name: "", age: "", contact: "", walletAddress: "", physicalAddress: "", pharmacyId: user.id };
  const [searchQuery, setSearchQuery] = useState("");

  const filteredCustomers = useMemo(() => {
    return mine.filter(c => 
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
      c.contact.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [mine, searchQuery]);

  const stats = useMemo(() => {
    const totalCustomers = mine.length;
    const totalPurchases = mine.reduce((sum, c) => sum + (c.purchaseCount ?? c.purchaseHistory.length), 0);
    const avgPurchases = totalCustomers > 0 ? (totalPurchases / totalCustomers).toFixed(1) : 0;
    const highEffSales = mine.reduce((sum, c) => 
      sum + c.purchaseHistory.filter(p => getDrug(p.drugId)?.efficiency === "high").length, 0
    );
    return { totalCustomers, totalPurchases, avgPurchases, highEffSales };
  }, [mine, getDrug]);

  const save = async (e) => {
    e.preventDefault();
    if (!editing.name || !editing.contact) return toast.error("Name & Contact required");
    try {
      await upsertCustomer({ ...editing, age: Number(editing.age) || 0 });
      toast.success("Customer saved");
      setEditing(null);
    } catch (err) {
      toast.error(err?.message || "Failed to save customer");
    }
  };

  return (
    <DashboardLayout title="Customer Management" items={pharmacyNav} accent="Pharmacy">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6" data-aos="fade-down">
        <StatCard icon={Users} label="Total Customers" value={stats.totalCustomers} accent="primary" />
        <StatCard icon={ShoppingCart} label="Total Sales" value={stats.totalPurchases} accent="secondary" />
        <StatCard icon={Activity} label="Avg. Sales/Cust" value={stats.avgPurchases} accent="warning" />
        <StatCard icon={ShieldCheck} label="High Eff. Sales" value={stats.highEffSales} accent="success" />
      </div>

      <div className="mb-6 max-w-md" data-aos="fade-up">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input 
            value={searchQuery} 
            onChange={e => setSearchQuery(e.target.value)} 
            placeholder="Search by Name or Contact..." 
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-background border border-input text-sm focus:ring-2 focus:ring-primary/20 transition-all"
          />
        </div>
      </div>

      <div className="flex justify-between items-center mb-4" data-aos="fade-up">
        <h2 className="text-lg font-bold font-display">Pharmacy Customers</h2>
        <button onClick={() => setEditing({ ...empty, id: `c-${Date.now()}` })} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 shadow-lg shadow-primary/20">
          <Plus className="w-4 h-4" /> Add customer
        </button>
      </div>

      <div className="glass-card overflow-hidden md:flex-1 md:min-h-0 md:flex md:flex-col" data-aos="fade-up">
        <div className="flex-1 min-h-0 min-w-0 overflow-x-auto overflow-y-auto">
          <table className="w-full text-sm text-left">
            <thead className="sticky top-0 z-10 bg-card bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-4 font-semibold">Customer Name</th>
                <th className="px-4 py-4 font-semibold">Wallet Address</th>
                <th className="px-4 py-4 font-semibold">Age</th>
                <th className="px-4 py-4 font-semibold">Purchases</th>
                <th className="px-4 py-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filteredCustomers.map(c => (
                <tr key={c.id} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-secondary/15 text-secondary flex items-center justify-center"><User className="w-4 h-4" /></div>
                      <div>
                        <div className="font-bold">{c.name}</div>
                        <div className="text-[10px] text-muted-foreground truncate max-w-[150px]">{c.address}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-muted-foreground">{c.contact}</td>
                  <td className="px-4 py-4">{c.age || "—"}</td>
                  <td className="px-4 py-4">
                    <span className="font-semibold text-primary">{c.purchaseCount ?? c.purchaseHistory.length}</span>
                  </td>
                  <td className="px-4 py-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => setView(c)} className="hidden p-2 rounded-md hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors" title="Purchase History"><Eye className="w-4 h-4" /></button>
                      <button onClick={() => setEditing(c)} className="p-2 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors" title="Edit"><Pencil className="w-4 h-4" /></button>
                      <button onClick={async () => { if (confirm(`Delete ${c.name}?`)) { try { await deleteCustomer(c.id); toast.success("Deleted"); } catch (err) { toast.error(err?.message || "Failed to delete customer"); } } }} className="p-2 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors" title="Delete"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredCustomers.length === 0 && (
                <tr>
                  <td colSpan="5" className="px-4 py-12 text-center text-muted-foreground">
                    <div className="flex flex-col items-center gap-2">
                      <Users className="w-8 h-8 opacity-20" />
                      <p>No customers found.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.name ? "Edit Customer Details" : "Register New Customer"}>
        {editing && (
          <form onSubmit={save} className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Full Name</label>
                <input value={editing.name || ""} onChange={e => setEditing({ ...editing, name: e.target.value })}
                  className="mt-1.5 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm" required />
              </div>
              <div className="col-span-2">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Wallet Address (0x...)</label>
                <input value={editing.walletAddress || ""} onChange={e => setEditing({ ...editing, walletAddress: e.target.value })}
                  placeholder="0x..."
                  className="mt-1.5 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm font-mono" required />
              </div>
              <div>
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Age</label>
                <input type="number" value={editing.age || ""} onChange={e => setEditing({ ...editing, age: e.target.value })}
                  className="mt-1.5 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm" />
              </div>
              <div>
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Contact Number</label>
                <input value={editing.contact || ""} onChange={e => setEditing({ ...editing, contact: e.target.value })}
                  className="mt-1.5 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm" required />
              </div>
              <div className="col-span-2">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Physical Address</label>
                <textarea value={editing.physicalAddress || ""} onChange={e => setEditing({ ...editing, physicalAddress: e.target.value })}
                  className="mt-1.5 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm" rows="2" />
              </div>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold shadow-lg shadow-primary/20">Save Customer Profile</button>
          </form>
        )}
      </Modal>

      <Modal open={!!view} onClose={() => setView(null)} title={`${view?.name} — purchase history`} maxWidth="max-w-2xl">
        {view && (view.purchaseHistory.length === 0
          ? <div className="text-center text-muted-foreground text-sm py-12">
              <ShoppingCart className="w-10 h-10 mx-auto mb-2 opacity-10" />
              No purchases recorded yet.
            </div>
          : (
            <div className="space-y-3 pt-2">
              <div className="text-xs font-bold text-muted-foreground uppercase tracking-wider px-1">Recent Transactions</div>
              {view.purchaseHistory.map(p => {
                const drug = getDrug(p.drugId);
                return (
                  <div key={p.saleId} className="p-4 rounded-xl bg-muted/30 border border-border/50 hover:bg-muted/50 transition-colors">
                    <div className="flex flex-wrap justify-between gap-3 items-start">
                      <div>
                        <div className="font-bold text-base">{drug?.name} <span className="text-muted-foreground font-normal ml-1">× {p.quantity} units</span></div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-muted-foreground">
                          <div className="flex items-center gap-1">Batch: <code className="bg-muted px-1.5 py-0.5 rounded text-primary">{p.batchId}</code></div>
                          <div className="flex items-center gap-1">Order: <code className="bg-muted px-1.5 py-0.5 rounded text-primary">{p.sourceOrderId}</code></div>
                        </div>
                      </div>
                      <div className="text-xs font-semibold text-muted-foreground bg-background px-2 py-1 rounded border border-border">{formatDate(p.date)}</div>
                    </div>
                    {p.prescriptionData && (
                      <div className="mt-3 p-3 rounded-lg bg-warning/5 border border-warning/10 text-xs flex items-center gap-2">
                        <ShieldCheck className="w-3.5 h-3.5 text-warning" />
                        <div>
                          <span className="font-bold text-warning">Prescription:</span> Dr. {p.prescriptionData.doctorName} <span className="mx-1 text-border">|</span> Ref: {p.prescriptionData.file}
                        </div>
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

