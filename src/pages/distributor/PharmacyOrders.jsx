import { useMemo, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import StatCard from "@/components/StatCard";
import Modal from "@/components/Modal";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { useAuth } from "@/context/AuthContext";
import { distributorNav } from "./_nav";
import {
  Truck, Package, Clock, CheckCircle, Inbox,
  Search, ArrowUpRight, AlertTriangle
} from "lucide-react";
import { formatDate } from "@/lib/format";
import toast from "react-hot-toast";

const STATUS_MAP = { 0: "Pending", 1: "Approved", 2: "Shipped", 3: "Received", 4: "Rejected" };
const STATUS_COLORS = {
  Pending:  "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  Approved: "bg-blue-500/10  text-blue-400  border-blue-500/20",
  Shipped:  "bg-green-500/10 text-green-400  border-green-500/20",
  Received: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Rejected: "bg-red-500/10   text-red-400   border-red-500/20",
};

export default function PharmacyOrders() {
  const { user } = useAuth();
  const {
    allPharmacyRequests,
    distributorInventories,
    approveAndShipPharmacyOrder,
    shipPharmacyOrder,
    approveOnlyPharmacyOrder,
    createDistributorOrder,
    fetchInventory,
    account,
    getPharmacy,
    pharmacies,
    distributors,
  } = useSupplyChain();

  const [tab, setTab]               = useState("open");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading]       = useState(false);
  const [shipModal, setShipModal]   = useState(null);
  const [restocked, setRestocked]   = useState({}); // { requestId: true }

  const myInv = distributorInventories[account] || [];

  const myPharmacies = useMemo(() => {
    const myDist = distributors.find(d => d.walletAddress?.toLowerCase() === account?.toLowerCase());
    if (!myDist) return [];
    return pharmacies.filter(p => p.distributorId === myDist.id).map(p => p.walletAddress?.toLowerCase());
  }, [pharmacies, distributors, account]);

  const filteredRequests = useMemo(() => {
    // If the distributor is registered in our local system, show only their assigned pharmacies
    if (myPharmacies.length > 0) {
      return allPharmacyRequests.filter(r => myPharmacies.includes(r.requester.toLowerCase()));
    }
    // Otherwise (e.g., new Ganache workspace/unknown account), show all requests so nothing is hidden
    return allPharmacyRequests;
  }, [allPharmacyRequests, myPharmacies]);

  const stats = useMemo(() => {
    const total   = filteredRequests.length;
    const pending = filteredRequests.filter(r => r.status === 0).length;
    const shipped = filteredRequests.filter(r => r.status === 2 || r.status === 3).length;
    return { total, pending, shipped };
  }, [filteredRequests]);

  const filtered = useMemo(() => {
    let list = tab === "open"
      ? filteredRequests.filter(r => r.status === 0)
      : filteredRequests.filter(r => r.status === 2 || r.status === 3);
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(r =>
        r.drugName.toLowerCase().includes(q) ||
        String(r.requestId).includes(q)
      );
    }
    return list;
  }, [allPharmacyRequests, tab, searchQuery]);

  const stockFor = (drugName) =>
    myInv.filter(b => b.drugName === drugName).reduce((s, b) => s + b.quantity, 0);

  const openShipModal = (req, isAlreadyApproved = false) => {
    const eligible = myInv.filter(b => b.drugName === req.drugName && b.quantity >= req.quantity);
    setShipModal({ request: req, eligible, isAlreadyApproved });
  };

  const confirmShip = async (batchId) => {
    if (!shipModal) return;
    const { request, isAlreadyApproved } = shipModal;
    setLoading(true);
    let res;
    if (isAlreadyApproved) {
      res = await shipPharmacyOrder(request.requestId, batchId, request.quantity, "Main Warehouse");
    } else {
      res = await approveAndShipPharmacyOrder(request.requestId, batchId, request.quantity, "Main Warehouse");
    }
    setLoading(false);
    if (res.ok) {
      toast.success(`Request #${request.requestId} shipped to pharmacy!`);
      setShipModal(null);
      await fetchInventory();
    } else {
      toast.error(res.error || "Transaction failed");
    }
  };

  const handleApproveOnly = async (req) => {
    setLoading(true);
    const res = await approveOnlyPharmacyOrder(req.requestId);
    setLoading(false);
    if (res.ok) {
      toast.success("Order approved! Please restock from Manufacturer to fulfill it.");
      await fetchInventory();
    } else {
      toast.error(res.error || "Failed to approve");
    }
  };

  const onRequestMfg = async (req) => {
    setLoading(true);
    const res = await createDistributorOrder({ drugName: req.drugName, quantity: req.quantity });
    setLoading(false);
    if (res.ok) {
      toast.success("Restock request sent to manufacturer!");
      setRestocked(prev => ({ ...prev, [req.requestId]: true }));
    } else {
      toast.error(res.error || "Failed to create restock request");
    }
  };

  return (
    <DashboardLayout title="Pharmacy Orders" items={distributorNav} accent="Distributor">

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6" data-aos="fade-down">
        <StatCard icon={Inbox}       label="Total Requests" value={stats.total}   accent="primary" />
        <StatCard icon={Clock}       label="Pending"        value={stats.pending} accent="warning" />
        <StatCard icon={CheckCircle} label="Shipped"        value={stats.shipped} accent="success" />
      </div>

      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6" data-aos="fade-up">
        <div className="flex gap-1 bg-muted/30 p-1 rounded-lg w-fit">
          {[
            { id: "open",    label: "Open Orders",   count: stats.pending },
            { id: "history", label: "Order History", count: stats.shipped },
          ].map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all
                ${tab === t.id ? "bg-background shadow-sm text-primary" : "text-muted-foreground hover:text-foreground"}`}>
              {t.label} <span className="ml-1 opacity-60">({t.count})</span>
            </button>
          ))}
        </div>
        <div className="relative max-w-sm w-full">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by ID or Drug Name..."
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
                <th className="text-left px-4 py-4 font-semibold">Pharmacy</th>
                <th className="text-left px-4 py-4 font-semibold">Medicine</th>
                <th className="text-left px-4 py-4 font-semibold">Qty / My Stock</th>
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
                      <p>No pharmacy orders {tab === "open" ? "pending" : "in history"}.</p>
                    </div>
                  </td>
                </tr>
              )}
              {filtered.map(r => {
                const label    = STATUS_MAP[r.status] || "Pending";
                const stock    = stockFor(r.drugName);
                const canShip  = stock >= r.quantity;
                return (
                  <tr key={r.requestId} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-4 font-mono text-xs text-primary font-semibold">#{r.requestId}</td>
                    <td className="px-4 py-4">
                      <div className="font-bold text-foreground">
                        {getPharmacy(r.requester)?.name || "Unknown Pharmacy"}
                      </div>
                      <div className="text-[10px] text-muted-foreground font-mono">
                        {r.requester.slice(0, 6)}…{r.requester.slice(-4)}
                      </div>
                    </td>
                    <td className="px-4 py-4 font-bold">{r.drugName}</td>
                    <td className="px-4 py-4">
                      <div className="font-semibold">{r.quantity} units</div>
                      <div className={`text-[10px] mt-1 font-bold flex items-center gap-1 ${canShip ? "text-success" : "text-warning"}`}>
                        {canShip ? <CheckCircle className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                        My Stock: {stock}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-muted-foreground">{formatDate(r.timestamp * 1000)}</td>
                    <td className="px-4 py-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_COLORS[label]}`}>
                        {label}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right">
                      {r.status === 0 && (
                        <div className="flex items-center justify-end gap-2">
                          {canShip ? (
                            <button
                              onClick={() => openShipModal(r, false)}
                              disabled={loading}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-success text-success-foreground text-[10px] font-bold uppercase hover:opacity-90 transition-all shadow-sm disabled:opacity-50"
                            >
                              <Truck className="w-3.5 h-3.5" /> Approve & Ship
                            </button>
                          ) : (
                            <>
                              <button
                                onClick={() => handleApproveOnly(r)}
                                disabled={loading}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500 text-white text-[10px] font-bold uppercase hover:opacity-90 transition-all shadow-sm disabled:opacity-50"
                              >
                                <CheckCircle className="w-3.5 h-3.5" /> Approve Only
                              </button>
                              {!restocked[r.requestId] && (
                                <button
                                  onClick={() => onRequestMfg(r)}
                                  disabled={loading}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-yellow-500/15 text-yellow-400 border border-yellow-500/30 text-[10px] font-bold uppercase hover:bg-yellow-500/25 transition-all disabled:opacity-50"
                                >
                                  <ArrowUpRight className="w-3.5 h-3.5" /> Restock
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                      {r.status === 1 && (
                        <div className="flex items-center justify-end gap-2">
                          {canShip ? (
                            <button
                              onClick={() => openShipModal(r, true)}
                              disabled={loading}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-success text-success-foreground text-[10px] font-bold uppercase hover:opacity-90 transition-all shadow-sm disabled:opacity-50"
                            >
                              <Truck className="w-3.5 h-3.5" /> Ship Order
                            </button>
                          ) : (
                            <span className="text-[10px] font-bold uppercase text-yellow-500 opacity-80">Awaiting Stock</span>
                          )}
                        </div>
                      )}
                      {(r.status === 2 || r.status === 3) && (
                        <span className="text-xs text-muted-foreground italic">Shipped ✓</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ship Modal */}
      <Modal open={!!shipModal} onClose={() => setShipModal(null)} title={shipModal?.isAlreadyApproved ? `Ship Request #${shipModal?.request?.requestId} to Pharmacy` : `Approve & Ship Request #${shipModal?.request?.requestId} to Pharmacy`}>
        {shipModal && (
          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Medicine",  value: shipModal.request.drugName },
                { label: "Quantity",  value: shipModal.request.quantity },
                { label: "Pharmacy",  value: `${shipModal.request.requester.slice(0,6)}…${shipModal.request.requester.slice(-4)}` },
              ].map(({ label, value }) => (
                <div key={label} className="p-3 rounded-xl bg-muted/30 border border-border">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">{label}</div>
                  <div className="text-sm font-semibold break-all">{value}</div>
                </div>
              ))}
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">Select Batch to Ship From</div>
              {shipModal.eligible.length === 0 ? (
                <div className="p-3 rounded-lg bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 text-sm flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  No batch in your inventory has enough stock for this order.
                </div>
              ) : (
                <div className="space-y-2">
                  {shipModal.eligible.map(b => (
                    <button
                      key={b.batchId}
                      onClick={() => confirmShip(b.batchId)}
                      disabled={loading}
                      className="w-full flex items-center justify-between p-3 rounded-lg bg-primary/5 border border-primary/20 hover:bg-primary/10 transition-colors text-sm disabled:opacity-50"
                    >
                      <code className="font-mono text-xs text-primary">{b.batchId}</code>
                      <span className="text-xs text-muted-foreground">exp: {b.expiry}</span>
                      <span className="font-semibold">{b.quantity} in stock</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

    </DashboardLayout>
  );
}
