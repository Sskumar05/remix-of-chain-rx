import { useMemo, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import StatusBadge from "@/components/StatusBadge";
import Modal from "@/components/Modal";
import Timeline from "@/components/Timeline";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { useAuth } from "@/context/AuthContext";
import { distributorNav } from "./_nav";
import { Eye, PackageCheck } from "lucide-react";
import { formatDate } from "@/lib/format";
import toast from "react-hot-toast";

export default function DistributorOrders() {
  const { user } = useAuth();
  const { orders, getDrug, getPharmacy, markOrderReceivedByDistributor } = useSupplyChain();
  const [tab, setTab] = useState("from-mfg");
  const [viewOrder, setViewOrder] = useState(null);

  const fromMfg = useMemo(() => orders.filter(o => o.type === "distributor-to-manufacturer" && o.from === user.id), [orders, user.id]);
  const toPharm = useMemo(() => orders.filter(o => o.type === "distributor-to-pharmacy" && o.from === user.id), [orders, user.id]);

  return (
    <DashboardLayout title="My Orders" items={distributorNav} accent="Distributor">
      <div className="flex gap-1 mb-5 bg-muted/30 p-1 rounded-lg w-fit">
        {[
          { id: "from-mfg", label: `From Manufacturer (${fromMfg.length})` },
          { id: "to-pharm", label: `To Pharmacies (${toPharm.length})` },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold ${tab === t.id ? "bg-background shadow-sm" : "text-muted-foreground"}`}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="space-y-3" data-aos="fade-up">
        {(tab === "from-mfg" ? fromMfg : toPharm).map(o => {
          const drug = getDrug(o.drugId);
          const counterparty = tab === "from-mfg" ? "PharmaCorp Industries" : getPharmacy(o.to)?.name;
          return (
            <div key={o.id} className="glass-card p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <code className="text-xs font-mono px-2 py-0.5 rounded bg-primary/10 text-primary">{o.id}</code>
                    <StatusBadge status={o.status} />
                  </div>
                  <div className="font-display text-lg font-bold mt-1.5">{drug?.name} <span className="text-muted-foreground font-normal text-base">× {o.quantity}</span></div>
                  <div className="text-sm text-muted-foreground">{tab === "from-mfg" ? "From" : "To"}: <span className="text-foreground font-medium">{counterparty}</span> · {formatDate(o.createdAt)}</div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setViewOrder(o)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-card border border-border text-xs font-semibold hover:border-primary/50">
                    <Eye className="w-3.5 h-3.5" /> Timeline
                  </button>
                  {tab === "from-mfg" && o.status === "Shipped" && (
                    <button onClick={() => { markOrderReceivedByDistributor(o.id); toast.success("Marked received — inventory updated"); }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-success text-success-foreground text-xs font-semibold hover:opacity-90">
                      <PackageCheck className="w-3.5 h-3.5" /> Mark received
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {(tab === "from-mfg" ? fromMfg : toPharm).length === 0 && (
          <div className="glass-card p-8 text-center text-muted-foreground text-sm">No orders yet.</div>
        )}
      </div>

      <Modal open={!!viewOrder} onClose={() => setViewOrder(null)} title={`Order ${viewOrder?.id}`}>
        {viewOrder && <Timeline events={viewOrder.timeline} />}
      </Modal>
    </DashboardLayout>
  );
}
