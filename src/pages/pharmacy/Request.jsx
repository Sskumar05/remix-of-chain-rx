import { useState, useMemo } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import StatCard from "@/components/StatCard";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { useAuth } from "@/context/AuthContext";
import { pharmacyNav } from "./_nav";
import { Send, Search, ShieldCheck, Plus, Eye, Filter, Clock, CheckCircle, XCircle, PackageCheck } from "lucide-react";
import toast from "react-hot-toast";
import Modal from "@/components/Modal";
import Timeline from "@/components/Timeline";
import { formatDate } from "@/lib/format";

export default function PharmacyRequest() {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [viewOrder, setViewOrder] = useState(null);
  const [drugName, setDrugName] = useState("");
  const [quantity, setQuantity] = useState(50);
  const [loading, setLoading] = useState(false);
  const [receiving, setReceiving] = useState(false);

  const {
    createPharmacyOrder,
    pharmacyRequests,
    verifyDrug,
    drugs,
    shipments,
    account,
    markOrderReceivedByPharmacy,
    fetchInventory
  } = useSupplyChain();

  const STATUS_MAP = { 0: "Pending", 1: "Approved", 2: "Shipped", 3: "Received", 4: "Rejected" };
  const STATUS_COLORS = {
    Pending: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
    Approved: "bg-blue-500/10  text-blue-400  border-blue-500/20",
    Shipped: "bg-green-500/10 text-green-400  border-green-500/20",
    Received: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    Rejected: "bg-red-500/10   text-red-400   border-red-500/20",
  };

  const dynamicRequests = useMemo(() => {
    return pharmacyRequests.map(r => {
      let currentStatus = r.status;
      if (currentStatus === 2) {
        const matchingShipment = shipments.find(s =>
          s.drugName === r.drugName &&
          Number(s.quantity) === Number(r.quantity) &&
          s.status === 2 // 2 = Delivered in ShipmentStatus
        );
        if (matchingShipment) {
          currentStatus = 3; // Received in RequestStatus
        }
      }
      return { ...r, status: currentStatus };
    });
  }, [pharmacyRequests, shipments, account]);

  const stats = useMemo(() => {
    const pending = dynamicRequests.filter(r => r.status === 0).length;
    const approved = dynamicRequests.filter(r => r.status === 1).length;
    const shipped = dynamicRequests.filter(r => r.status === 2).length;
    const received = dynamicRequests.filter(r => r.status === 3).length;
    const rejected = dynamicRequests.filter(r => r.status === 4).length;
    return { total: dynamicRequests.length, pending, approved, shipped, received, rejected };
  }, [dynamicRequests]);

  const filteredOrders = useMemo(() => {
    return dynamicRequests.filter(r => {
      const matchSearch = r.drugName.toLowerCase().includes(searchQuery.toLowerCase());
      const statusLabel = STATUS_MAP[r.status] || "Pending";
      const matchStatus = statusFilter === "All" || statusLabel === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [dynamicRequests, searchQuery, statusFilter]);

  const onReceive = async (order) => {
    const matchingShipment = shipments.find(s =>
      s.drugName === order.drugName &&
      Number(s.quantity) === Number(order.quantity) &&
      s.status === 0 // 0 = Created
    );
    if (!matchingShipment) return toast.error("No matching shipment found");

    setReceiving(true);
    const res = await markOrderReceivedByPharmacy(matchingShipment.shipmentId, "Pharmacy Storefront");
    setReceiving(false);
    if (res.ok) {
      toast.success("Medicine received and added to inventory!");
      await fetchInventory();
    } else {
      toast.error(res.error || "Failed to receive shipment");
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!drugName) return toast.error("Drug name required");
    setLoading(true);
    const res = await createPharmacyOrder({ drugName, quantity: Number(quantity) });
    setLoading(false);
    if (res.ok) {
      toast.success(`Order sent to distributor on blockchain`);
      setIsRequestModalOpen(false);
      setDrugName("");
      setQuantity(50);
    } else {
      toast.error(res.error);
    }
  };

  const handleVerify = (order) => {
    // This part would ideally call the verifyDrug on the blockchain
    toast.info("Blockchain verification feature coming soon");
  };

  return (
    <DashboardLayout title="Request to Distributor" items={pharmacyNav} accent="Pharmacy">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-6" data-aos="fade-down">
        <StatCard icon={Send} label="Total Sent" value={stats.total} accent="primary" />
        <StatCard icon={Clock} label="Pending" value={stats.pending} accent="warning" />
        <StatCard icon={CheckCircle} label="Approved" value={stats.approved} accent="secondary" />
        <StatCard icon={PackageCheck} label="Received" value={stats.received} accent="success" />
        <StatCard icon={XCircle} label="Rejected" value={stats.rejected} accent="danger" />
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6" data-aos="fade-down">
        <div className="flex flex-1 items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search by ID or Medicine..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-background border border-input text-sm focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
          <div className="relative">
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-lg bg-background border border-input text-sm focus:ring-2 focus:ring-primary/20 transition-all min-w-[140px]"
            >
              <option value="All">All Status</option>
              {Object.values(STATUS_MAP).map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
        <button onClick={() => setIsRequestModalOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 shadow-lg shadow-primary/20 transition-all">
          <Plus className="w-4 h-4" /> Raise request
        </button>
      </div>

      <div className="glass-card overflow-hidden md:flex-1 md:min-h-0 md:flex md:flex-col" data-aos="fade-up">
        <div className="flex-1 min-h-0 min-w-0 overflow-x-auto overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-card bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-4 font-semibold">ID</th>
                <th className="text-left px-4 py-4 font-semibold">Medicine</th>
                <th className="text-left px-4 py-4 font-semibold">Qty</th>
                <th className="text-left px-4 py-4 font-semibold">Date</th>
                <th className="text-left px-4 py-4 font-semibold">Status</th>
                <th className="text-right px-4 py-4 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filteredOrders.length === 0 && (
                <tr>
                  <td colSpan="6" className="px-4 py-12 text-center text-muted-foreground italic">
                    No requests found.
                  </td>
                </tr>
              )}
              {filteredOrders.map(o => {
                const label = STATUS_MAP[o.status] || "Pending";
                return (
                  <tr key={o.requestId} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-4 font-mono text-xs text-primary font-semibold">#{o.requestId}</td>
                    <td className="px-4 py-4 font-bold">{o.drugName}</td>
                    <td className="px-4 py-4 font-semibold">{o.quantity} units</td>
                    <td className="px-4 py-4 text-muted-foreground">{formatDate(o.timestamp * 1000)}</td>
                    <td className="px-4 py-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${STATUS_COLORS[label]}`}>
                        {label}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button onClick={() => setViewOrder(o)} className="p-2 rounded-md hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors">
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={isRequestModalOpen} onClose={() => setIsRequestModalOpen(false)} title="Raise Medicine Request">
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Select Medicine</label>
            <select
              value={drugName}
              onChange={e => setDrugName(e.target.value)}
              className="mt-1.5 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm"
              required
            >
              <option value="">-- Choose Medicine --</option>
              {drugs.map(d => (
                <option key={d.id} value={d.name}>{d.name}</option>
              ))}
            </select>
            {drugs.length === 0 && (
              <p className="mt-1 text-[10px] text-warning font-semibold italic">No medicines in catalog yet.</p>
            )}
          </div>
          <div>
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Quantity</label>
            <input type="number" min="1" value={quantity} onChange={e => setQuantity(e.target.value)}
              className="mt-1.5 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm" required />
          </div>
          <button type="submit" disabled={loading}
            className="w-full py-3 rounded-lg bg-primary text-primary-foreground font-semibold hover:opacity-90 shadow-lg shadow-primary/20 transition-all disabled:opacity-50"
          >
            {loading ? "Submitting..." : "Submit Request to Distributor"}
          </button>
        </form>
      </Modal>

      <Modal open={!!viewOrder} onClose={() => setViewOrder(null)} title="Request Details & Tracking">
        {viewOrder && (
          <div className="space-y-6 pt-2">
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Request ID", value: `#${viewOrder.requestId}` },
                { label: "Medicine", value: viewOrder.drugName },
                { label: "Quantity", value: `${viewOrder.quantity} Units` },
                { label: "Status", value: STATUS_MAP[viewOrder.status] || "Pending" },
                { label: "Submitted On", value: formatDate(viewOrder.timestamp * 1000) },
              ].map(({ label, value }) => (
                <div key={label} className="p-3 rounded-xl bg-muted/30 border border-border">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">{label}</div>
                  <div className="text-sm font-semibold break-all">{value}</div>
                </div>
              ))}
            </div>

            {/* Status timeline */}
            <div className="pt-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-3">Progress Timeline</div>
              <div className="flex items-center gap-0">
                {["Pending", "Approved", "Shipped", "Received"].map((step, i, arr) => {
                  const currentIdx = ["Pending", "Approved", "Shipped", "Received"].indexOf(STATUS_MAP[viewOrder.status] || "Pending");
                  const done = i <= currentIdx;
                  return (
                    <div key={step} className="flex items-center flex-1 last:flex-none">
                      <div className={`flex flex-col items-center gap-1 ${done ? "text-primary" : "text-muted-foreground"}`}>
                        <div className={`w-7 h-7 rounded-full border-2 flex items-center justify-center text-[10px] font-bold transition-colors
                          ${done ? "border-primary bg-primary/10 text-primary" : "border-border bg-muted/20"}`}>
                          {i + 1}
                        </div>
                        <span className="text-[9px] font-semibold whitespace-nowrap">{step}</span>
                      </div>
                      {i < arr.length - 1 && (
                        <div className={`flex-1 h-0.5 mx-1 rounded ${i < currentIdx ? "bg-primary" : "bg-border"}`} />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Action button in modal */}
            {viewOrder.status === 2 && (() => {
              const matchingShipment = shipments.find(s =>
                s.drugName === viewOrder.drugName &&
                Number(s.quantity) === Number(viewOrder.quantity) &&
                s.status === 0
              );

              if (matchingShipment) {
                return (
                  <div className="pt-4 border-t border-border mt-4">
                    <button
                      onClick={async () => {
                        await onReceive(viewOrder);
                        setViewOrder(prev => ({ ...prev, status: 3 }));
                      }}
                      disabled={receiving}
                      className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-success text-success-foreground font-bold uppercase hover:opacity-90 transition-all shadow-lg shadow-success/20 disabled:opacity-50"
                    >
                      <PackageCheck className="w-5 h-5" />
                      {receiving ? "Processing..." : "Mark As Received"}
                    </button>
                  </div>
                );
              }
              return null;
            })()}
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
