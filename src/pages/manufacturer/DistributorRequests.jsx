import { useState, useMemo } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import StatCard from "@/components/StatCard";
import Modal from "@/components/Modal";
import { useSupplyChain } from "@/context/SupplyChainContext";
import {
  LayoutDashboard, Inbox, Truck, Building2,
  Search, Boxes, Clock, CheckCircle, Package
} from "lucide-react";
import { formatDate } from "@/lib/format";
import toast from "react-hot-toast";

const navItems = [
  { to: "/admin/manufacturer", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/requests",     label: "Distributor Requests", icon: Inbox },
  { to: "/admin/distributor",  label: "Distributors", icon: Truck },
  { to: "/admin/pharmacy",     label: "Pharmacies", icon: Building2 },
];

const STATUS_MAP = { 0: "Pending", 1: "Approved", 2: "Shipped", 3: "Received", 4: "Rejected" };
const STATUS_COLORS = {
  Pending:  "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  Approved: "bg-blue-500/10  text-blue-400  border-blue-500/20",
  Shipped:  "bg-green-500/10 text-green-400  border-green-500/20",
  Received: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Rejected: "bg-red-500/10   text-red-400   border-red-500/20",
};

export default function DistributorRequests() {
  const {
    allDistributorRequests,
    manufacturerBatches,
    fefoAllocate,
    approveAndShipDistributorOrder,
    approveOnlyDistributorOrder,
    shipDistributorOrder,
    fetchInventory,
    allBatches,
    getDistributor,
  } = useSupplyChain();

  const [tab, setTab]               = useState("pending");
  const [searchQuery, setSearchQuery] = useState("");
  const [shipModal, setShipModal]   = useState(null); // { request, allocation }
  const [loading, setLoading]       = useState(false);

  const stats = useMemo(() => {
    const pending  = allDistributorRequests.filter(r => r.status === 0).length;
    const approved = allDistributorRequests.filter(r => r.status === 1).length;
    const shipped  = allDistributorRequests.filter(r => r.status === 2 || r.status === 3).length;
    return { total: allDistributorRequests.length, pending, approved, shipped };
  }, [allDistributorRequests]);

  const filtered = useMemo(() => {
    let list = allDistributorRequests;
    if (tab === "pending")  list = list.filter(r => r.status === 0);
    if (tab === "approved") list = list.filter(r => r.status === 1);
    if (tab === "shipped")  list = list.filter(r => r.status === 2 || r.status === 3);
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(r =>
        r.drugName.toLowerCase().includes(q) ||
        String(r.requestId).includes(q) ||
        r.requester.toLowerCase().includes(q)
      );
    }
    return list;
  }, [allDistributorRequests, tab, searchQuery]);

  const tabs = [
    { id: "pending",  label: "Pending",        count: stats.pending  },
    { id: "approved", label: "Approved",        count: stats.approved },
    { id: "shipped",  label: "Shipped/Received", count: stats.shipped  },
    { id: "all",      label: "All",             count: stats.total    },
  ];

  // Open ship modal — auto-allocate FEFO batch
  const openShipModal = (req, isAlreadyApproved = false) => {
    // Use allBatches since manufacturerBatches only has my batches
    const myBatches = allBatches.filter(b => b.quantity > 0);
    const alloc = fefoAllocate(myBatches, req.drugName, req.quantity);
    setShipModal({ request: req, allocation: alloc, isAlreadyApproved });
  };

  const confirmShip = async () => {
    if (!shipModal) return;
    const { request, allocation, isAlreadyApproved } = shipModal;
    if (!allocation?.allocation?.length || allocation.shortfall > 0) {
      return toast.error("Insufficient batch stock to fulfil this order");
    }
    const { batchId, qty } = allocation.allocation[0];
    setLoading(true);
    let res;
    if (isAlreadyApproved) {
      res = await shipDistributorOrder(request.requestId, batchId, qty, "Central Distribution Center");
    } else {
      res = await approveAndShipDistributorOrder(
        request.requestId, batchId, qty, "Central Distribution Center"
      );
    }
    setLoading(false);
    if (res.ok) {
      toast.success(`Request #${request.requestId} shipped!`);
      setShipModal(null);
      await fetchInventory();
    } else {
      toast.error(res.error || "Transaction failed");
    }
  };

  const handleApproveOnly = async (req) => {
    setLoading(true);
    const res = await approveOnlyDistributorOrder(req.requestId);
    setLoading(false);
    if (res.ok) {
      toast.success("Order approved! Please manufacture stock to fulfill it.");
      await fetchInventory();
    } else {
      toast.error(res.error || "Failed to approve");
    }
  };

  return (
    <DashboardLayout title="Distributor Requests" items={navItems} accent="Manufacturer">

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6" data-aos="fade-down">
        <StatCard icon={Inbox}       label="Total Requests"  value={stats.total}    accent="primary"   />
        <StatCard icon={Clock}       label="Pending"         value={stats.pending}  accent="warning"   />
        <StatCard icon={CheckCircle} label="Approved"        value={stats.approved} accent="primary"   />
        <StatCard icon={Truck}       label="Shipped"         value={stats.shipped}  accent="success"   />
      </div>

      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <select
          aria-label="Filter requests by status"
          value={tab}
          onChange={e => setTab(e.target.value)}
          className="px-3 py-2 rounded-lg bg-background border border-input text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all w-fit"
        >
          {tabs.map(t => (
            <option key={t.id} value={t.id}>
              {t.label} ({t.count})
            </option>
          ))}
        </select>
        <div className="relative max-w-sm w-full">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by ID, Drug, or Address..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-background border border-input text-sm focus:ring-2 focus:ring-primary/20 transition-all"
          />
        </div>
      </div>

      {/* Table */}
      <div className="glass-card overflow-hidden md:flex-1 md:min-h-0 md:flex md:flex-col" data-aos="fade-up">
        <div className="flex-1 min-h-0 min-w-0 overflow-x-auto overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-card bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-4 font-semibold">#</th>
                <th className="text-left px-4 py-4 font-semibold">Distributor</th>
                <th className="text-left px-4 py-4 font-semibold">Medicine</th>
                <th className="text-left px-4 py-4 font-semibold">Qty</th>
                <th className="text-left px-4 py-4 font-semibold">Date</th>
                <th className="text-left px-4 py-4 font-semibold">Status</th>
                <th className="text-right px-4 py-4 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan="7" className="px-4 py-12 text-center text-muted-foreground">
                    <div className="flex flex-col items-center gap-2">
                      <Package className="w-8 h-8 opacity-20" />
                      <p>No requests found.</p>
                    </div>
                  </td>
                </tr>
              )}
              {filtered.map(r => {
                const label = STATUS_MAP[r.status] || "Pending";
                return (
                  <tr key={r.requestId} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-4 font-mono text-xs text-primary font-semibold">#{r.requestId}</td>
                    <td className="px-4 py-4">
                      <div className="font-bold text-foreground">
                        {getDistributor(r.requester)?.name || "Unknown Distributor"}
                      </div>
                      <div className="text-[10px] text-muted-foreground font-mono">
                        {r.requester.slice(0, 6)}…{r.requester.slice(-4)}
                      </div>
                    </td>
                    <td className="px-4 py-4 font-medium">{r.drugName}</td>
                    <td className="px-4 py-4 font-semibold">{r.quantity.toLocaleString()}</td>
                    <td className="px-4 py-4 text-muted-foreground">{formatDate(r.timestamp * 1000)}</td>
                    <td className="px-4 py-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_COLORS[label]}`}>
                        {label}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right">
                      {(() => {
                        const availableStock = allBatches.filter(b => b.drugName === r.drugName && b.quantity > 0).reduce((sum, b) => sum + b.quantity, 0);
                        const canShip = availableStock >= r.quantity;

                        if (r.status === 0) { // Pending
                          if (canShip) {
                            return (
                              <button
                                onClick={() => openShipModal(r, false)}
                                disabled={loading}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-[10px] font-bold uppercase hover:opacity-90 transition-all shadow-sm disabled:opacity-50"
                              >
                                <Truck className="w-3.5 h-3.5" /> Approve & Ship
                              </button>
                            );
                          } else {
                            return (
                              <button
                                onClick={() => handleApproveOnly(r)}
                                disabled={loading}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500 text-white text-[10px] font-bold uppercase hover:opacity-90 transition-all shadow-sm disabled:opacity-50"
                              >
                                <CheckCircle className="w-3.5 h-3.5" /> Approve Only
                              </button>
                            );
                          }
                        }
                        
                        if (r.status === 1) { // Approved
                          if (canShip) {
                            return (
                              <button
                                onClick={() => openShipModal(r, true)}
                                disabled={loading}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-[10px] font-bold uppercase hover:opacity-90 transition-all shadow-sm disabled:opacity-50"
                              >
                                <Truck className="w-3.5 h-3.5" /> Ship Order
                              </button>
                            );
                          } else {
                            return (
                              <span className="text-[10px] font-bold uppercase text-yellow-500 opacity-80">Awaiting Stock</span>
                            );
                          }
                        }

                        if (r.status === 2 || r.status === 3) {
                          return <span className="text-xs text-muted-foreground italic">Shipped ✓</span>;
                        }
                        
                        return null;
                      })()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ship Modal */}
      <Modal open={!!shipModal} onClose={() => setShipModal(null)} title={shipModal?.isAlreadyApproved ? `Ship Request #${shipModal?.request?.requestId}` : `Approve & Ship Request #${shipModal?.request?.requestId}`}>
        {shipModal && (
          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Medicine", value: shipModal.request.drugName },
                { label: "Requested Qty", value: shipModal.request.quantity.toLocaleString() },
                { label: "Distributor", value: `${shipModal.request.requester.slice(0,6)}…${shipModal.request.requester.slice(-4)}` },
                { label: "Preferred Batch", value: shipModal.request.preferredBatchId || "None" },
              ].map(({ label, value }) => (
                <div key={label} className="p-3 rounded-xl bg-muted/30 border border-border">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">{label}</div>
                  <div className="text-sm font-semibold break-all">{value}</div>
                </div>
              ))}
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">FEFO Batch Allocation (auto)</div>
              {shipModal.allocation?.shortfall > 0 ? (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-sm">
                  ⚠️ Insufficient stock — short by {shipModal.allocation.shortfall} units for {shipModal.request.drugName}.
                </div>
              ) : shipModal.allocation?.allocation?.length ? (
                <div className="space-y-2">
                  {shipModal.allocation.allocation.map((a, i) => (
                    <div key={i} className="flex items-center justify-between p-2.5 rounded-lg bg-primary/5 border border-primary/20 text-sm">
                      <code className="font-mono text-xs text-primary">{a.batchId}</code>
                      <span className="text-xs text-muted-foreground">exp: {a.expiry}</span>
                      <span className="font-semibold">{a.qty} units</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-muted/30 text-muted-foreground text-sm">
                  No batches available for {shipModal.request.drugName}.
                </div>
              )}
            </div>

            <button
              onClick={confirmShip}
              disabled={loading || shipModal.allocation?.shortfall > 0 || !shipModal.allocation?.allocation?.length}
              className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold hover:opacity-90 disabled:opacity-40 transition-all"
            >
              {loading ? "Processing on blockchain…" : (shipModal.isAlreadyApproved ? "✓ Confirm Shipment" : "✓ Confirm Approve & Ship")}
            </button>
          </div>
        )}
      </Modal>

    </DashboardLayout>
  );
}
