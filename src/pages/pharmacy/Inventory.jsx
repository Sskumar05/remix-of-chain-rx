import { useMemo, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import Modal from "@/components/Modal";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { useAuth } from "@/context/AuthContext";
import { pharmacyNav } from "./_nav";
import { ShoppingBag, AlertTriangle, PackageCheck, FileText } from "lucide-react";
import StatusBadge from "@/components/StatusBadge";
import toast from "react-hot-toast";

export default function PharmacyInventory() {
  const { user } = useAuth();
  const { pharmacyInventories, getDrug, customers, sellToCustomer, orders, markOrderReceivedByPharmacy } = useSupplyChain();
  const inv = pharmacyInventories[user.id] || [];
  const myCustomers = customers.filter(c => c.pharmacyId === user.id);
  const incomingShipments = useMemo(() =>
    orders.filter(o => o.type === "pharmacy-to-distributor" && o.from === user.id && o.status === "Shipped"),
    [orders, user.id]);

  const [sellOpen, setSellOpen] = useState(null);
  const [sellForm, setSellForm] = useState({ quantity: 1, customerId: "", doctorName: "", notes: "", file: "" });

  const openSell = (batch) => {
    setSellOpen(batch);
    setSellForm({ quantity: 1, customerId: myCustomers[0]?.id || "", doctorName: "", notes: "", file: "" });
  };

  const submitSell = (e) => {
    e.preventDefault();
    if (!sellForm.customerId) return toast.error("Select a customer");
    const drug = getDrug(sellOpen.drugId);
    const isHigh = drug?.efficiency === "high";
    if (isHigh && (!sellForm.doctorName || !sellForm.file)) return toast.error("Prescription required for high-efficiency drug");
    const res = sellToCustomer({
      pharmacyId: user.id,
      batchId: sellOpen.batchId,
      quantity: Number(sellForm.quantity),
      customerId: sellForm.customerId,
      prescriptionData: isHigh ? { doctorName: sellForm.doctorName, file: sellForm.file, notes: sellForm.notes, customerId: sellForm.customerId } : null,
    });
    if (!res.ok) return toast.error(res.error);
    toast.success("Sale recorded");
    setSellOpen(null);
  };

  return (
    <DashboardLayout title="Inventory" items={pharmacyNav} accent="Pharmacy">
      {incomingShipments.length > 0 && (
        <div className="glass-card p-4 mb-5 border-primary/30" data-aos="fade-up">
          <div className="text-xs font-semibold uppercase tracking-wider text-primary mb-2">Incoming shipments awaiting receipt</div>
          <div className="space-y-2">
            {incomingShipments.map(o => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-primary/5 text-sm">
                <div>
                  <code className="font-mono text-xs text-primary">{o.id}</code>
                  <span className="ml-2 font-semibold">{getDrug(o.drugId)?.name}</span>
                  <span className="ml-2 text-muted-foreground">× {o.quantity}</span>
                </div>
                <button onClick={() => { markOrderReceivedByPharmacy(o.id); toast.success("Inventory updated"); }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-success text-success-foreground text-xs font-semibold">
                  <PackageCheck className="w-3.5 h-3.5" /> Mark received
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="glass-card overflow-hidden" data-aos="fade-up">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Batch</th>
                <th className="text-left px-4 py-3 font-semibold">Drug</th>
                <th className="text-left px-4 py-3 font-semibold">Qty</th>
                <th className="text-left px-4 py-3 font-semibold">Expiry</th>
                <th className="text-left px-4 py-3 font-semibold">Type</th>
                <th className="text-right px-4 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {inv.length === 0 && <tr><td colSpan="6" className="px-4 py-8 text-center text-muted-foreground">No stock yet.</td></tr>}
              {inv.map(b => {
                const drug = getDrug(b.drugId);
                return (
                  <tr key={b.batchId + b.sourceOrderId} className="border-t border-border hover:bg-muted/20">
                    <td className="px-4 py-3 font-mono text-xs">{b.batchId}</td>
                    <td className="px-4 py-3 font-medium">{drug?.name}</td>
                    <td className="px-4 py-3 font-semibold">{b.quantity}</td>
                    <td className="px-4 py-3 text-muted-foreground">{b.expiry}</td>
                    <td className="px-4 py-3">
                      {drug?.efficiency === "high"
                        ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-warning"><AlertTriangle className="w-3 h-3" /> High</span>
                        : <span className="text-xs text-muted-foreground">Normal</span>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => openSell(b)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90">
                        <ShoppingBag className="w-3.5 h-3.5" /> Sell
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={!!sellOpen} onClose={() => setSellOpen(null)} title={`Sell ${getDrug(sellOpen?.drugId)?.name}`}>
        {sellOpen && (() => {
          const drug = getDrug(sellOpen.drugId);
          const isHigh = drug?.efficiency === "high";
          return (
            <form onSubmit={submitSell} className="space-y-3">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="glass-card p-3"><div className="text-xs text-muted-foreground">Batch</div><div className="font-mono text-xs">{sellOpen.batchId}</div></div>
                <div className="glass-card p-3"><div className="text-xs text-muted-foreground">Available</div><div className="font-semibold">{sellOpen.quantity}</div></div>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground">Quantity</label>
                <input type="number" min="1" max={sellOpen.quantity} value={sellForm.quantity} onChange={e => setSellForm({ ...sellForm, quantity: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-background border border-input text-sm" required />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground">Customer</label>
                <select value={sellForm.customerId} onChange={e => setSellForm({ ...sellForm, customerId: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-background border border-input text-sm" required>
                  <option value="">Select…</option>
                  {myCustomers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              {isHigh && (
                <div className="p-3 rounded-lg bg-warning/5 border border-warning/30 space-y-3">
                  <div className="flex items-center gap-2 text-warning text-sm font-semibold">
                    <AlertTriangle className="w-4 h-4" /> Prescription required (high-efficiency drug)
                  </div>
                  <input value={sellForm.doctorName} onChange={e => setSellForm({ ...sellForm, doctorName: e.target.value })} placeholder="Doctor name"
                    className="w-full px-3 py-2 rounded-lg bg-background border border-input text-sm" required />
                  <input value={sellForm.file} onChange={e => setSellForm({ ...sellForm, file: e.target.value })} placeholder="Prescription file/reference"
                    className="w-full px-3 py-2 rounded-lg bg-background border border-input text-sm" required />
                  <textarea value={sellForm.notes} onChange={e => setSellForm({ ...sellForm, notes: e.target.value })} placeholder="Notes (optional)" rows="2"
                    className="w-full px-3 py-2 rounded-lg bg-background border border-input text-sm" />
                </div>
              )}
              <button type="submit" className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold">Confirm sale</button>
            </form>
          );
        })()}
      </Modal>
    </DashboardLayout>
  );
}
