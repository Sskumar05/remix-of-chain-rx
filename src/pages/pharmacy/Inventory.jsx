import { useMemo, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import Modal from "@/components/Modal";
import StatCard from "@/components/StatCard";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { useAuth } from "@/context/AuthContext";
import { pharmacyNav } from "./_nav";
import { ShoppingBag, PackageCheck, Boxes, Activity, Truck, Search, Download, Printer, CheckCircle2, QrCode, ShieldCheck } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useReactToPrint } from "react-to-print";
import { useRef } from "react";
import toast from "react-hot-toast";

export default function PharmacyInventory() {
  const { user } = useAuth();
  const { 
    pharmacyInventories, 
    customers, 
    sellToCustomer, 
    mapSaleCustomerWithBackend,
    shipments, 
    markOrderReceivedByPharmacy,
    getPharmacy,
    account
  } = useSupplyChain();
  const [retryingMapping, setRetryingMapping] = useState(false);
  
  const inv = pharmacyInventories[account] || [];
  const myCustomers = useMemo(() => customers.filter(c => c.pharmacyId?.toLowerCase() === account?.toLowerCase()), [customers, account]);
  const displayName = getPharmacy(account)?.name || "Your Pharmacy";
  
  // Real shipments from blockchain
  const incomingShipments = useMemo(() =>
    shipments.filter(s => s.status === 0), // 0 = Created (In Transit)
    [shipments]);

  const stats = useMemo(() => {
    const totalBatches = inv.length;
    const totalUnits = inv.reduce((sum, b) => sum + b.quantity, 0);
    return { totalBatches, totalUnits };
  }, [inv]);

  const [searchQuery, setSearchQuery] = useState("");
  const [sellOpen, setSellOpen] = useState(null);
  const [sellForm, setSellForm] = useState({ quantity: 1, customerAddress: "", customerId: "", prescriptionIPFS: "", publicConsent: false });
  const [loading, setLoading] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(null); // Data for the receipt

  const receiptRef = useRef();
  const handlePrint = useReactToPrint({
    contentRef: receiptRef,
  });

  const filteredInv = useMemo(() => {
    return inv.filter(b => {
      return (b.drugName || "").toLowerCase().includes(searchQuery.toLowerCase()) || (b.batchId || "").toLowerCase().includes(searchQuery.toLowerCase());
    });
  }, [inv, searchQuery]);

  const openSell = (batch) => {
    setSellOpen(batch);
    setSellForm({ quantity: 1, customerAddress: "", customerId: "", prescriptionIPFS: "", publicConsent: false });
  };

  const submitSell = async (e) => {
    e.preventDefault();
    if (!sellForm.customerId) return toast.error("Please select a customer from the list");
    
    // If no wallet address, use a standard placeholder address that is non-zero
    const finalAddress = sellForm.customerAddress || "0x000000000000000000000000000000000000dEaD";
    
    const selectedCustomer = myCustomers.find(c => c.id === sellForm.customerId);
    setLoading(true);
    const res = await sellToCustomer({
      batchId: sellOpen.batchId,
      quantity: Number(sellForm.quantity),
      customerAddress: finalAddress,
      customerId: sellForm.customerId,
      customerName: selectedCustomer?.name || "",
      publicConsent: Boolean(sellForm.publicConsent),
      drugId: sellOpen.drugId || sellOpen.drugName,
      drugName: sellOpen.drugName,
      prescriptionIPFS: "", 
      qrData: `SALE-${Date.now()}-${sellOpen.batchId}`
    });
    setLoading(false);

    if (res.ok) {
      if (res.mappingOk === false && res.mappingError) {
        toast.error(`Sale #${res.saleId} confirmed on-chain, but customer display registration failed: ${res.mappingError}`);
      } else {
        toast.success(`Sale #${res.saleId} completed and recorded`);
      }
      setReceiptOpen({
        customer: selectedCustomer,
        customerName: selectedCustomer?.name || "",
        publicConsent: Boolean(sellForm.publicConsent),
        drug: sellOpen,
        quantity: sellForm.quantity,
        saleId: res.saleId,
        mappingOk: res.mappingOk,
        mappingError: res.mappingError,
        date: new Date().toLocaleString(),
        transactionHash: res.hash || "DEMO-HASH-" + Date.now()
      });
      setSellOpen(null);
    } else {
      toast.error(res.error || "Sale failed. Please try again.");
    }
  };

  const onReceive = async (orderId) => {
    setLoading(true);
    const res = await markOrderReceivedByPharmacy(orderId, "Pharmacy Storefront");
    setLoading(false);
    if (res.ok) toast.success("Inventory updated");
    else toast.error(res.error);
  };

  return (
    <DashboardLayout title="Inventory" items={pharmacyNav} accent="Pharmacy">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6 shrink-0" data-aos="fade-down">
        <StatCard icon={Boxes} label="Active Batches" value={stats.totalBatches} accent="primary" />
        <StatCard icon={Activity} label="Total Stock" value={stats.totalUnits} accent="secondary" />
        <StatCard icon={Truck} label="Incoming" value={incomingShipments.length} accent="success" />
      </div>

      <div className="mb-6 max-w-md" data-aos="fade-up">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input 
            value={searchQuery} 
            onChange={e => setSearchQuery(e.target.value)} 
            placeholder="Search by Drug Name or Batch ID..." 
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-background border border-input text-sm focus:ring-2 focus:ring-primary/20 transition-all"
          />
        </div>
      </div>

      {incomingShipments.length > 0 && (
        <div className="glass-card p-4 mb-5 border-primary/30 shrink-0" data-aos="fade-up">
          <div className="text-xs font-semibold uppercase tracking-wider text-primary mb-2">Incoming shipments awaiting receipt</div>
          <div className="space-y-2">
            {incomingShipments.map(o => (
              <div key={o.shipmentId} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-primary/5 text-sm">
                <div>
                  <code className="font-mono text-xs text-primary">#{o.shipmentId}</code>
                  <span className="ml-2 font-semibold">{o.drugName}</span>
                  <span className="ml-2 text-muted-foreground">× {o.quantity}</span>
                </div>
                <button onClick={() => onReceive(o.shipmentId)} disabled={loading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-success text-success-foreground text-xs font-semibold disabled:opacity-50">
                  <PackageCheck className="w-3.5 h-3.5" /> {loading ? "Receiving..." : "Mark received"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="glass-card overflow-hidden md:flex-1 md:min-h-0 md:flex md:flex-col" data-aos="fade-up">
        <div className="flex-1 min-h-0 min-w-0 overflow-x-auto overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-card bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-4 font-semibold">Batch</th>
                <th className="text-left px-4 py-4 font-semibold">Drug Name</th>
                <th className="text-left px-4 py-4 font-semibold">Qty</th>
                <th className="text-left px-4 py-4 font-semibold">Expiry</th>
                <th className="text-right px-4 py-4 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filteredInv.length === 0 && (
                <tr>
                  <td colSpan="5" className="px-4 py-12 text-center text-muted-foreground italic">
                    No matching items found.
                  </td>
                </tr>
              )}
              {filteredInv.map((b, i) => (
                <tr key={`${b.batchId}-${i}`} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-4">
                    <code className="text-xs text-primary font-mono">{b.batchId}</code>
                  </td>
                  <td className="px-4 py-4 font-bold">{b.drugName}</td>
                  <td className="px-4 py-4 font-semibold">{b.quantity}</td>
                  <td className="px-4 py-4 text-muted-foreground">{b.expiry || "N/A"}</td>
                  <td className="px-4 py-4 text-right">
                    <button onClick={() => openSell(b)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-bold uppercase hover:bg-primary/20 transition-all">
                      <ShoppingBag className="w-3.5 h-3.5" /> Sell
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={!!sellOpen} onClose={() => setSellOpen(null)} title={`Sell Medicine: ${sellOpen?.drugName}`}>
        {sellOpen && (
          <form onSubmit={submitSell} className="space-y-5 pt-2">
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Select Customer</label>
                <select 
                  value={sellForm.customerId} 
                  onChange={e => {
                    const c = myCustomers.find(cust => cust.id === e.target.value);
                    setSellForm({ ...sellForm, customerId: e.target.value, customerAddress: c?.walletAddress || "" });
                  }}
                  className="mt-1.5 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm focus:ring-2 focus:ring-primary/20 transition-all"
                  required
                >
                  <option value="">-- Choose registered customer --</option>
                  {myCustomers.map(c => <option key={c.id} value={c.id}>{c.name} ({c.contact})</option>)}
                </select>
                {sellForm.customerAddress && (
                  <div className="mt-1.5 px-2 py-1 rounded bg-muted/50 text-[10px] font-mono text-muted-foreground break-all">
                    Wallet: {sellForm.customerAddress}
                  </div>
                )}
              </div>
              
              <div>
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Quantity to Sell</label>
                <input type="number" min="1" max={sellOpen.quantity} value={sellForm.quantity} onChange={e => setSellForm({ ...sellForm, quantity: e.target.value })}
                  className="mt-1.5 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm focus:ring-2 focus:ring-primary/20 transition-all" required />
                <p className="mt-1.5 text-[10px] text-muted-foreground italic">Available stock: {sellOpen.quantity} units</p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-primary/5 border border-primary/10 space-y-2">
               <div className="flex justify-between items-center text-xs">
                 <span className="text-muted-foreground">Medicine:</span>
                 <span className="font-bold">{sellOpen.drugName}</span>
               </div>
               <div className="flex justify-between items-center text-xs">
                 <span className="text-muted-foreground">Batch ID:</span>
                 <span className="font-mono text-primary font-semibold">{sellOpen.batchId}</span>
               </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(sellForm.publicConsent)}
                onChange={(e) => setSellForm(f => ({ ...f, publicConsent: e.target.checked }))}
              />
              I agree to display my name publicly in QR verification.
            </label>

            <button type="submit" disabled={loading} className="w-full py-3 rounded-lg bg-primary text-primary-foreground font-bold uppercase tracking-wide shadow-lg shadow-primary/20 hover:opacity-90 transition-all disabled:opacity-50">
              {loading ? "Confirming Transaction..." : "Complete Sale"}
            </button>
          </form>
        )}
      </Modal>

      <Modal open={!!receiptOpen} onClose={() => setReceiptOpen(null)} title="Digital Sale Receipt">
        {receiptOpen && (
          <div className="space-y-6 pt-2">
            {receiptOpen.mappingOk === false ? (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                <div className="font-bold text-amber-500 text-sm">
                  Blockchain Sale Successful – Customer Display Mapping Pending
                </div>
                <div className="text-xs text-muted-foreground">
                  {receiptOpen.mappingError || "Customer display registration failed."}
                </div>
                <button
                  type="button"
                  disabled={retryingMapping}
                  onClick={async () => {
                    if (retryingMapping) return;
                    if (typeof mapSaleCustomerWithBackend !== "function") {
                      toast.error("Customer mapping service is unavailable.");
                      return;
                    }
                    setRetryingMapping(true);
                    try {
                      const retryRes = await mapSaleCustomerWithBackend({
                        saleId: receiptOpen.saleId,
                        displayName: receiptOpen.customerName,
                        publicConsent: receiptOpen.publicConsent,
                      });
                      if (retryRes.ok) {
                        toast.success(`Mapped Sale #${receiptOpen.saleId} to customer display`);
                        setReceiptOpen((prev) => prev ? { ...prev, mappingOk: true, mappingError: null } : prev);
                      } else {
                        toast.error(retryRes.error || "Retry failed");
                      }
                    } catch (err) {
                      toast.error(err?.message || "Retry failed");
                    } finally {
                      setRetryingMapping(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50"
                >
                  {retryingMapping ? "Retrying Mapping..." : "Retry Customer Mapping"}
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3 p-4 rounded-xl bg-success/10 border border-success/20 text-success">
                <CheckCircle2 className="w-6 h-6" />
                <div>
                  <div className="font-bold">Transaction Successful</div>
                  <div className="text-xs opacity-80 text-foreground">Provenance link generated and verified on chain.</div>
                </div>
              </div>
            )}

            {/* Compact Card Receipt */}
            <div ref={receiptRef} className="bg-white text-slate-900 rounded-2xl shadow-2xl font-sans border border-slate-100 relative overflow-hidden flex flex-col">
              <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-primary to-secondary" />
              
              <div className="p-6">
                <div className="flex justify-between items-start mb-6">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <ShieldCheck className="w-5 h-5 text-primary" />
                      <h2 className="text-xl font-black tracking-tight text-slate-900 uppercase">MediChain</h2>
                    </div>
                    <p className="text-[10px] text-slate-400 uppercase tracking-widest font-bold">Authenticity Certificate</p>
                  </div>
                  <div className="text-right">
                    <div className="text-[9px] text-slate-400 font-bold uppercase">Transaction Date</div>
                    <div className="text-xs font-bold">{receiptOpen.date}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-6 mb-6">
                  <div className="space-y-4">
                    <div>
                      <div className="text-[9px] text-slate-400 font-bold uppercase mb-1">Customer Details</div>
                      <div className="text-sm font-bold">{receiptOpen.customer?.name}</div>
                      <div className="text-[10px] text-slate-500">{receiptOpen.customer?.contact}</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-400 font-bold uppercase mb-1">Pharmacy Provider</div>
                      <div className="text-sm font-bold text-primary">{displayName}</div>
                    </div>
                  </div>
                  
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 flex flex-col items-center justify-center">
                    <div className="bg-white p-2 rounded-lg shadow-sm mb-2">
                      <QRCodeSVG 
                        value={`${window.location.origin}/verify/${receiptOpen.drug.batchId}${receiptOpen.saleId ? `?saleId=${receiptOpen.saleId}` : ""}`} 
                        size={80}
                        level="H"
                      />
                    </div>
                    <div className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Scan to Verify</div>
                  </div>
                </div>

                <div className="border-t-2 border-dashed border-slate-100 pt-4 mb-4">
                  <div className="flex justify-between items-end">
                    <div>
                      <div className="text-[9px] text-slate-400 font-bold uppercase mb-1">Medicine & Batch</div>
                      <div className="font-black text-lg text-slate-900 leading-none">{receiptOpen.drug.drugName}</div>
                      <div className="text-[10px] font-mono text-primary font-bold mt-1 uppercase">{receiptOpen.drug.batchId}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[9px] text-slate-400 font-bold uppercase mb-1">Qty</div>
                      <div className="text-2xl font-black text-slate-900 leading-none">x{receiptOpen.quantity}</div>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-50 text-center">
                  <div className="text-[8px] font-mono text-slate-300 truncate opacity-60">CHAIN_TX: {receiptOpen.transactionHash}</div>
                  <p className="text-[9px] text-slate-400 mt-2 italic font-medium">Verified Medication Provenance Guaranteed</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <button 
                onClick={handlePrint}
                className="flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-800 text-white font-bold uppercase tracking-wide hover:bg-slate-700 transition-all shadow-lg"
              >
                <Printer className="w-4 h-4" /> Print Bill
              </button>
              <button 
                onClick={() => setReceiptOpen(null)}
                className="flex items-center justify-center gap-2 py-3 rounded-xl bg-primary text-primary-foreground font-bold uppercase tracking-wide hover:opacity-90 transition-all shadow-lg shadow-primary/20"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
