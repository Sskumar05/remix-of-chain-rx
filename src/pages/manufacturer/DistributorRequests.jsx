import { useState, useMemo } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import StatusBadge from "@/components/StatusBadge";
import Modal from "@/components/Modal";
import Timeline from "@/components/Timeline";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { LayoutDashboard, Inbox, Truck, Building2, Check, X, Eye } from "lucide-react";
import { formatDate } from "@/lib/format";
import toast from "react-hot-toast";

const navItems = [
  { to: "/admin/manufacturer", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/requests", label: "Distributor Requests", icon: Inbox },
  { to: "/admin/distributor", label: "Distributors", icon: Truck },
  { to: "/admin/pharmacy", label: "Pharmacies", icon: Building2 },
];

export default function DistributorRequests() {
  const { orders, distributors, drugs, getDrug, getDistributor, fefoAllocate, manufacturerBatches, approveDistributorOrder, rejectDistributorOrder, shipDistributorOrder } = useSupplyChain();
  const [shipOrder, setShipOrder] = useState(null);
  const [viewOrder, setViewOrder] = useState(null);
  const [tab, setTab] = useState("pending");

  const dOrders = useMemo(() => orders.filter(o => o.type === "distributor-to-manufacturer"), [orders]);
  const filtered = useMemo(() => {
    if (tab === "pending") return dOrders.filter(o => ["Pending"].includes(o.status));
    if (tab === "approved") return dOrders.filter(o => ["Approved"].includes(o.status));
    if (tab === "shipped") return dOrders.filter(o => ["Shipped", "Received"].includes(o.status));
    return dOrders;
  }, [dOrders, tab]);

  const tabs = [
    { id: "pending", label: "Pending", count: dOrders.filter(o => o.status === "Pending").length },
    { id: "approved", label: "Approved", count: dOrders.filter(o => o.status === "Approved").length },
    { id: "shipped", label: "Shipped/Received", count: dOrders.filter(o => ["Shipped", "Received"].includes(o.status)).length },
    { id: "all", label: "All", count: dOrders.length },
  ];

  const onApprove = (id) => { approveDistributorOrder(id); toast.success("Order approved"); };
  const onReject = (id) => { rejectDistributorOrder(id, "Insufficient capacity"); toast.success("Order rejected"); };

  const allocPreview = useMemo(() => {
    if (!shipOrder) return null;
    return fefoAllocate(manufacturerBatches, shipOrder.drugId, shipOrder.quantity);
  }, [shipOrder, manufacturerBatches, fefoAllocate]);

  const confirmShip = () => {
    const res = shipDistributorOrder(shipOrder.id);
    if (!res.ok) return toast.error(res.error);
    toast.success(`Order ${shipOrder.id} shipped`);
    setShipOrder(null);
  };

  return (
    <DashboardLayout title="Distributor Requests" items={navItems} accent="Manufacturer">
      <div className="flex flex-wrap gap-1 mb-5 bg-muted/30 p-1 rounded-lg w-fit">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${tab === t.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
            {t.label} <span className="ml-1 opacity-60">({t.count})</span>
          </button>
        ))}
      </div>

      <div className="space-y-3" data-aos="fade-up">
        {filtered.length === 0 && <div className="glass-card p-8 text-center text-muted-foreground text-sm">No orders in this view.</div>}
        {filtered.map(o => {
          const drug = getDrug(o.drugId);
          const dist = getDistributor(o.from);
          return (
            <div key={o.id} className="glass-card p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <code className="text-xs font-mono px-2 py-0.5 rounded bg-primary/10 text-primary">{o.id}</code>
                    <StatusBadge status={o.status} />
                  </div>
                  <div className="font-display text-lg font-bold mt-1.5">{drug?.name} <span className="text-muted-foreground font-normal text-base">× {o.quantity.toLocaleString()}</span></div>
                  <div className="text-sm text-muted-foreground">From: <span className="text-foreground font-medium">{dist?.name}</span> · {formatDate(o.createdAt)}</div>
                </div>
                <div className="flex gap-2 flex-wrap">
                  <button onClick={() => setViewOrder(o)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-card border border-border text-xs font-semibold hover:border-primary/50">
                    <Eye className="w-3.5 h-3.5" /> Timeline
                  </button>
                  {o.status === "Pending" && (
                    <>
                      <button onClick={() => onApprove(o.id)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-success/15 text-success border border-success/30 text-xs font-semibold hover:bg-success/25">
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button onClick={() => onReject(o.id)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-destructive/15 text-destructive border border-destructive/30 text-xs font-semibold hover:bg-destructive/25">
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </>
                  )}
                  {o.status === "Approved" && (
                    <button onClick={() => setShipOrder(o)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90">
                      <Truck className="w-3.5 h-3.5" /> Ship
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Ship modal */}
      <Modal open={!!shipOrder} onClose={() => setShipOrder(null)} title={`Ship order ${shipOrder?.id}`} maxWidth="max-w-xl">
        {shipOrder && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="glass-card p-3"><div className="text-xs text-muted-foreground">Drug</div><div className="font-semibold">{getDrug(shipOrder.drugId)?.name}</div></div>
              <div className="glass-card p-3"><div className="text-xs text-muted-foreground">Quantity</div><div className="font-semibold">{shipOrder.quantity.toLocaleString()}</div></div>
              <div className="glass-card p-3 col-span-2"><div className="text-xs text-muted-foreground">Distributor</div><div className="font-semibold">{getDistributor(shipOrder.from)?.name}</div></div>
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">FEFO batch allocation (auto)</div>
              {allocPreview?.shortfall > 0 ? (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-sm">
                  Insufficient stock — short by {allocPreview.shortfall} units.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {allocPreview?.allocation.map((a, i) => (
                    <div key={i} className="flex items-center justify-between p-2.5 rounded-lg bg-primary/5 border border-primary/20 text-sm">
                      <code className="font-mono text-xs text-primary">{a.batchId}</code>
                      <span className="text-xs text-muted-foreground">expires {a.expiry}</span>
                      <span className="font-semibold">{a.qty} units</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button onClick={confirmShip} disabled={allocPreview?.shortfall > 0}
              className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold disabled:opacity-50">
              Confirm shipment
            </button>
          </div>
        )}
      </Modal>

      <Modal open={!!viewOrder} onClose={() => setViewOrder(null)} title={`Order ${viewOrder?.id}`}>
        {viewOrder && <Timeline events={viewOrder.timeline} />}
      </Modal>
    </DashboardLayout>
  );
}
