import { useMemo, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import StatusBadge from "@/components/StatusBadge";
import Modal from "@/components/Modal";
import Timeline from "@/components/Timeline";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { useAuth } from "@/context/AuthContext";
import { distributorNav } from "./_nav";
import { Truck, Package, Eye, AlertTriangle, FileText, ArrowUpRight } from "lucide-react";
import { formatDate } from "@/lib/format";
import toast from "react-hot-toast";

export default function PharmacyOrders() {
  const { user } = useAuth();
  const { orders, getDrug, getPharmacy, distributorInventories, shipPharmacyOrder, requestFromManufacturerForPharmacyOrder, getCustomer } = useSupplyChain();
  const [view, setView] = useState(null);
  const [tab, setTab] = useState("open");

  const myInv = distributorInventories[user.id] || [];
  const myPharmOrders = useMemo(() => orders.filter(o => o.type === "pharmacy-to-distributor" && o.to === user.id), [orders, user.id]);
  const filtered = tab === "open"
    ? myPharmOrders.filter(o => ["Pending", "Waiting for stock"].includes(o.status))
    : myPharmOrders.filter(o => ["Shipped", "Received"].includes(o.status));

  const stockFor = (drugId) => myInv.filter(b => b.drugId === drugId).reduce((s, b) => s + b.quantity, 0);

  const onShip = (order) => {
    const res = shipPharmacyOrder(order.id);
    if (!res.ok) return toast.error(res.error);
    toast.success(`Shipped — order ${res.doId}`);
  };
  const onRequestMfg = (order) => {
    const r = requestFromManufacturerForPharmacyOrder(order.id);
    if (r) toast.success(`Restock order ${r.id} created`);
  };

  return (
    <DashboardLayout title="Incoming Pharmacy Orders" items={distributorNav} accent="Distributor">
      <div className="flex gap-1 mb-5 bg-muted/30 p-1 rounded-lg w-fit">
        {[{ id: "open", label: "Open" }, { id: "history", label: "History" }].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold ${tab === t.id ? "bg-background shadow-sm" : "text-muted-foreground"}`}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="space-y-3" data-aos="fade-up">
        {filtered.length === 0 && <div className="glass-card p-8 text-center text-muted-foreground text-sm">No orders here.</div>}
        {filtered.map(o => {
          const drug = getDrug(o.drugId);
          const ph = getPharmacy(o.from);
          const stock = stockFor(o.drugId);
          const canShip = stock >= o.quantity;
          return (
            <div key={o.id} className="glass-card p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <code className="text-xs font-mono px-2 py-0.5 rounded bg-primary/10 text-primary">{o.id}</code>
                    <StatusBadge status={o.status} />
                    {drug?.efficiency === "high" && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-warning/15 text-warning border border-warning/30">
                        <AlertTriangle className="w-3 h-3" /> High-efficiency
                      </span>
                    )}
                  </div>
                  <div className="font-display text-lg font-bold mt-1.5">{drug?.name} <span className="text-muted-foreground font-normal text-base">× {o.quantity}</span></div>
                  <div className="text-sm text-muted-foreground">From: <span className="text-foreground font-medium">{ph?.name}</span> · {formatDate(o.createdAt)}</div>
                  <div className="text-xs text-muted-foreground mt-1">Your stock: <span className={canShip ? "text-success font-semibold" : "text-warning font-semibold"}>{stock} units</span></div>
                  {o.prescriptionData && (
                    <div className="mt-2 p-2.5 rounded-lg bg-warning/5 border border-warning/20 text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-warning"><FileText className="w-3.5 h-3.5" /> Prescription attached</div>
                      <div className="mt-1 text-muted-foreground">
                        Dr. {o.prescriptionData.doctorName} · Patient: {getCustomer(o.prescriptionData.customerId)?.name || o.prescriptionData.customerId}
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex gap-2 flex-wrap">
                  <button onClick={() => setView(o)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-card border border-border text-xs font-semibold hover:border-primary/50">
                    <Eye className="w-3.5 h-3.5" /> Timeline
                  </button>
                  {tab === "open" && o.status !== "Waiting for stock" && (
                    canShip ? (
                      <button onClick={() => onShip(o)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90">
                        <Truck className="w-3.5 h-3.5" /> Ship to pharmacy
                      </button>
                    ) : (
                      <button onClick={() => onRequestMfg(o)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-warning/15 text-warning border border-warning/30 text-xs font-semibold hover:bg-warning/25">
                        <ArrowUpRight className="w-3.5 h-3.5" /> Request from manufacturer
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <Modal open={!!view} onClose={() => setView(null)} title={`Order ${view?.id}`}>
        {view && <Timeline events={view.timeline} />}
      </Modal>
    </DashboardLayout>
  );
}
