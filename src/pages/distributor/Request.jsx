import { useState, useMemo } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import StatCard from "@/components/StatCard";
import Modal from "@/components/Modal";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { distributorNav } from "./_nav";
import { Send, Search, Plus, Filter, Clock, CheckCircle, XCircle, Package, ShieldCheck, Eye, CheckCircle2, AlertCircle, PackageCheck } from "lucide-react";
import toast from "react-hot-toast";
import { formatDate } from "@/lib/format";

const STATUS_MAP = { 0: "Pending", 1: "Approved", 2: "Shipped", 3: "Received", 4: "Rejected" };
const STATUS_COLORS = {
  Pending:  "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  Approved: "bg-blue-500/10  text-blue-400  border-blue-500/20",
  Shipped:  "bg-green-500/10 text-green-400  border-green-500/20",
  Received: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Rejected: "bg-red-500/10   text-red-400   border-red-500/20",
};

export default function RequestMedicine() {
  const { allBatches, distributorRequests, createDistributorOrder, fetchInventory, shipments, markOrderReceivedByDistributor, account } = useSupplyChain();

  const [searchQuery, setSearchQuery]       = useState("");
  const [statusFilter, setStatusFilter]     = useState("All");
  const [isModalOpen, setIsModalOpen]       = useState(false);
  const [submitting, setSubmitting]         = useState(false);
  const normalizeRequest = (r) => {
    if (!r) return null;
    return {
      ...r,
      requestId: r.requestId ?? r.request_id,
      drugName: r.drugName ?? r.drug_name ?? "",
      quantity: r.quantity ?? "",
      status: r.status ?? 0,
      preferredBatchId: r.preferredBatchId ?? r.preferred_batch_id ?? "",
      timestamp: r.timestamp ?? r.timestamp_chain ?? null,
    };
  };

  const [viewRequest, setViewRequest]       = useState(null);
  const [verifyResult, setVerifyResult]     = useState(null);
  const [verifying, setVerifying]           = useState(false);

  // Unique drug names from on-chain batches
  const availableDrugs = useMemo(() => {
    const names = [...new Set(allBatches.map(b => b.drugName).filter(Boolean))];
    return names.sort();
  }, [allBatches]);

  const [drugName, setDrugName]             = useState("");
  const [quantity, setQuantity]             = useState(100);
  const [preferredBatchId, setPreferredBatchId] = useState("");

  // When modal opens, default to first available drug
  const openModal = () => {
    setDrugName(availableDrugs[0] || "");
    setQuantity(100);
    setPreferredBatchId("");
    setIsModalOpen(true);
  };

  const [receiving, setReceiving] = useState(false);
  const onReceive = async (shipmentId) => {
    setReceiving(true);
    const res = await markOrderReceivedByDistributor(shipmentId, "Regional Warehouse");
    setReceiving(false);
    if (res.ok) {
      toast.success("Shipment received successfully!");
      setViewRequest(null);
      await fetchInventory();
    } else {
      toast.error(res.error || "Failed to receive shipment");
    }
  };

  // Dynamically compute status: if a request is "Shipped" (2), check if its corresponding shipment is received (>0)
  const dynamicRequests = useMemo(() => {
    return distributorRequests.map(r => {
      let currentStatus = r.status;
      if (currentStatus === 2) {
        const matchingShipment = shipments.find(s => 
          s.to.toLowerCase() === account.toLowerCase() && 
          s.drugName === r.drugName && 
          s.quantity === r.quantity
        );
        if (matchingShipment && matchingShipment.status > 0) {
          currentStatus = 3; // Received
        }
      }
      return { ...r, status: currentStatus };
    });
  }, [distributorRequests, shipments, account]);

  const stats = useMemo(() => {
    const pending  = dynamicRequests.filter(r => r.status === 0).length;
    const approved = dynamicRequests.filter(r => r.status === 1).length;
    const shipped  = dynamicRequests.filter(r => r.status === 2).length;
    const received = dynamicRequests.filter(r => r.status === 3).length;
    const rejected = dynamicRequests.filter(r => r.status === 4).length;
    return { total: dynamicRequests.length, pending, approved, shipped, received, rejected };
  }, [dynamicRequests]);

  const filtered = useMemo(() => {
    return dynamicRequests.filter(r => {
      const matchSearch = r.drugName.toLowerCase().includes(searchQuery.toLowerCase());
      const statusLabel = STATUS_MAP[r.status] || "Pending";
      const matchStatus = statusFilter === "All" || statusLabel === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [dynamicRequests, searchQuery, statusFilter]);

  const submit = async (e) => {
    e.preventDefault();
    if (!drugName || quantity <= 0) return toast.error("Please fill all fields");
    setSubmitting(true);
    try {
      const res = await createDistributorOrder({
        drugName,
        quantity: Number(quantity),
        preferredBatchId: preferredBatchId.trim()
      });
      if (res?.ok) {
        toast.success("Request submitted on blockchain!");
        setIsModalOpen(false);
        await fetchInventory();
      } else {
        toast.error(res?.error || "Transaction failed");
      }
    } catch (err) {
      toast.error(err.message || "Unknown error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout title="Request to Manufacturer" items={distributorNav} accent="Distributor">

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6" data-aos="fade-down">
        <StatCard icon={Send}         label="Total Sent"         value={stats.total}    accent="primary" />
        <StatCard icon={Clock}        label="Pending"            value={stats.pending}  accent="warning" />
        <StatCard icon={CheckCircle}  label="Appr / Shipped"     value={stats.approved + stats.shipped} accent="secondary" />
        <StatCard icon={PackageCheck} label="Received"           value={stats.received} accent="success" />
      </div>

      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6" data-aos="fade-down">
        <div className="flex flex-1 items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by medicine name…"
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-background border border-input text-sm focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
          <div className="relative">
            <Filter className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <select
              value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
              className="pl-9 pr-3 py-2 rounded-lg bg-background border border-input text-sm appearance-none focus:ring-2 focus:ring-primary/20 min-w-[140px]"
            >
              <option value="All">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Shipped">Shipped</option>
              <option value="Received">Received</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
        </div>
        <button
          onClick={openModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground font-semibold hover:opacity-90 transition-all shadow-lg shadow-primary/20"
        >
          <Plus className="w-4 h-4" /> Raise Request
        </button>
      </div>

      {/* Table */}
      <div className="glass-card overflow-hidden md:flex-1 md:min-h-0 md:flex md:flex-col" data-aos="fade-up">
        <div className="flex-1 min-h-0 min-w-0 overflow-x-auto overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-card bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-4 font-semibold">#</th>
                <th className="text-left px-4 py-4 font-semibold">Medicine</th>
                <th className="text-left px-4 py-4 font-semibold">Qty</th>
                <th className="text-left px-4 py-4 font-semibold">Preferred Batch</th>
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
                      <p>No requests yet. Click <strong>Raise Request</strong> to get started.</p>
                    </div>
                  </td>
                </tr>
              )}
              {filtered.map(r => {
                const label = STATUS_MAP[r.status] || "Pending";
                // Find matching batch for verify (if approved and has a preferred batch)
                const matchBatch = allBatches.find(b => b.batchId === r.preferredBatchId || b.drugName === r.drugName);
                return (
                  <tr key={r.requestId} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-4 font-mono text-xs text-primary font-semibold">#{r.requestId}</td>
                    <td className="px-4 py-4 font-medium">{r.drugName}</td>
                    <td className="px-4 py-4 font-semibold">{r.quantity}</td>
                    <td className="px-4 py-4 font-mono text-xs text-muted-foreground">{r.preferredBatchId || "—"}</td>
                    <td className="px-4 py-4 text-muted-foreground">{formatDate(r.timestamp * 1000)}</td>
                    <td className="px-4 py-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_COLORS[label]}`}>
                        {label}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center justify-end gap-1">
                        {/* Track / View details */}
                        <button
                          onClick={() => setViewRequest(normalizeRequest(r))}
                          title="Track Order"
                          className="p-2 rounded-md hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {/* Verify drug authenticity */}
                        <button
                          onClick={async () => {
                            const batchId = r.preferredBatchId || matchBatch?.batchId;
                            if (!batchId) return toast.error("No batch linked yet.");
                            setVerifying(true);
                            try {
                              // Pull batch details from on-chain data
                              const b = allBatches.find(x => x.batchId === batchId);
                              if (b) {
                                setVerifyResult({ authentic: b.isActive, batchId, drugName: b.drugName, manufacturer: b.manufacturer, expiry: b.expiry, mfgDate: b.mfgDate });
                              } else {
                                toast.error("Batch not found on chain.");
                              }
                            } finally {
                              setVerifying(false);
                            }
                          }}
                          title="Verify Drug Authenticity"
                          disabled={verifying}
                          className="p-2 rounded-md hidden hover:bg-success/10 text-muted-foreground hover:text-success transition-colors disabled:opacity-30"
                        >
                          <ShieldCheck className="w-4 h-4" />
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

      {/* Modal */}
      <Modal open={isModalOpen} onClose={() => setIsModalOpen(false)} title="Order from Manufacturer">
        <form onSubmit={submit} className="space-y-4 pt-2">

          {/* Medicine select */}
          <div>
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              Select Medicine *
            </label>
            {availableDrugs.length === 0 ? (
              <div className="mt-2 p-3 rounded-lg bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 text-sm">
                No medicines found on blockchain. Please ensure the manufacturer has registered batches.
              </div>
            ) : (
              <select
                value={drugName}
                onChange={e => setDrugName(e.target.value)}
                className="mt-1.5 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm focus:ring-2 focus:ring-primary/20 transition-all"
                required
              >
                {availableDrugs.map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            )}
          </div>

          {/* Quantity */}
          <div>
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Quantity *</label>
            <input
              type="number" min="1" value={quantity} onChange={e => setQuantity(e.target.value)}
              className="mt-1.5 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm focus:ring-2 focus:ring-primary/20 transition-all"
              required
            />
          </div>

          {/* Optional preferred batch */}
          <div>
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              Preferred Batch ID <span className="normal-case font-normal">(optional)</span>
            </label>
            <input
              type="text" value={preferredBatchId} onChange={e => setPreferredBatchId(e.target.value)}
              placeholder="e.g. BATCH_1234567890_1"
              className="mt-1.5 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm focus:ring-2 focus:ring-primary/20 transition-all"
            />
            {allBatches.filter(b => b.drugName === drugName && b.quantity > 0).length > 0 && (
              <div className="mt-2 space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Available batches:</div>
                {allBatches
                  .filter(b => b.drugName === drugName && b.quantity > 0)
                  .map(b => (
                    <button
                      key={b.batchId} type="button"
                      onClick={() => setPreferredBatchId(b.batchId)}
                      className="block w-full text-left text-xs font-mono px-2.5 py-1.5 rounded bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {b.batchId} — {b.quantity} units | exp: {b.expiry}
                    </button>
                  ))}
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-4">
            <button type="button" onClick={() => setIsModalOpen(false)}
              className="flex-1 py-2.5 rounded-lg border border-border font-semibold hover:bg-muted transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={submitting || availableDrugs.length === 0}
              className="flex-1 py-2.5 px-8 rounded-lg bg-primary text-primary-foreground font-semibold hover:opacity-90 shadow-lg shadow-primary/20 transition-all disabled:opacity-50">
              {submitting ? "Submitting…" : "Submit Request"}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Track Order Modal ─────────────────────────────────── */}
      <Modal open={!!viewRequest} onClose={() => setViewRequest(null)} title={`Request #${viewRequest?.requestId} Details`}>
        {viewRequest && (
          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Medicine",         value: viewRequest.drugName },
                { label: "Quantity",         value: viewRequest.quantity },
                { label: "Status",           value: STATUS_MAP[viewRequest.status] || "Pending" },
                { label: "Preferred Batch",  value: viewRequest.preferredBatchId || "None" },
                { label: "Submitted",        value: viewRequest.timestamp != null ? formatDate(Number(viewRequest.timestamp) * 1000) : "—" },
              ].map(({ label, value }) => (
                <div key={label} className="p-3 rounded-xl bg-muted/30 border border-border">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">{label}</div>
                  <div className="text-sm font-semibold break-all">{value}</div>
                </div>
              ))}
            </div>

            {/* Status timeline */}
            <div className="pt-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-3">Progress</div>
              <div className="flex items-center gap-0">
                {["Pending", "Approved", "Shipped", "Received"].map((step, i, arr) => {
                  const currentIdx = ["Pending","Approved","Shipped","Received"].indexOf(STATUS_MAP[viewRequest.status] || "Pending");
                  const done  = i <= currentIdx;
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

            {/* Mark Received Button (Only for Shipped status) */}
            {viewRequest.status === 2 && (() => {
              // Find the shipment that corresponds to this request
              const matchingShipment = shipments.find(s => 
                s.to.toLowerCase() === account.toLowerCase() && 
                s.drugName === viewRequest.drugName && 
                s.quantity === viewRequest.quantity &&
                s.status === 0 // 0 = Created/InTransit (not yet received)
              );
              
              if (matchingShipment) {
                return (
                  <div className="pt-4 border-t border-border mt-4">
                    <button
                      onClick={async () => {
                        await onReceive(matchingShipment.shipmentId);
                        // Optimistically update the view Request to Received
                        setViewRequest(prev => ({ ...prev, status: 3 }));
                      }}
                      disabled={receiving}
                      className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-success text-success-foreground font-bold uppercase hover:opacity-90 transition-all shadow-lg shadow-success/20 disabled:opacity-50"
                    >
                      <PackageCheck className="w-5 h-5" /> 
                      {receiving ? "Confirming on blockchain..." : "Mark Received"}
                    </button>
                    <p className="text-center text-[10px] text-muted-foreground mt-2">
                      Shipment Ref: <span className="font-mono">{matchingShipment.shipmentRef}</span>
                    </p>
                  </div>
                );
              }
              return null;
            })()}
          </div>
        )}
      </Modal>

      {/* ── Verify Drug Modal ─────────────────────────────────── */}
      <Modal open={!!verifyResult} onClose={() => setVerifyResult(null)} title="Drug Authenticity Verification">
        {verifyResult && (
          <div className="space-y-5 pt-2">
            <div className={`p-6 rounded-2xl border flex flex-col items-center text-center gap-3
              ${verifyResult.authentic
                ? "bg-green-500/10 border-green-500/20 text-green-400"
                : "bg-red-500/10 border-red-500/20 text-red-400"}`}>
              {verifyResult.authentic
                ? <CheckCircle2 className="w-12 h-12" />
                : <AlertCircle  className="w-12 h-12" />}
              <div>
                <div className="text-xl font-bold">
                  {verifyResult.authentic ? "Authentic Product" : "Flagged / Inactive Batch"}
                </div>
                <div className="text-sm opacity-80 mt-1">
                  {verifyResult.authentic
                    ? "This batch is active and registered on the blockchain."
                    : "This batch is no longer active. Exercise caution."}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Batch ID",     value: verifyResult.batchId },
                { label: "Drug Name",    value: verifyResult.drugName },
                { label: "Manufacturer", value: `${verifyResult.manufacturer?.slice(0,6)}…${verifyResult.manufacturer?.slice(-4)}` },
                { label: "Mfg Date",     value: verifyResult.mfgDate },
                { label: "Expiry Date",  value: verifyResult.expiry },
              ].map(({ label, value }) => (
                <div key={label} className="p-3 rounded-xl bg-muted/30 border border-border">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">{label}</div>
                  <div className="text-xs font-mono font-semibold break-all">{value}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

    </DashboardLayout>

  );
}
