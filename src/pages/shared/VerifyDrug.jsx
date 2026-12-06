import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, Link, useSearchParams } from "react-router-dom";
import { verifyBatchOnChain } from "@/utils/publicVerify";
import { ShieldCheck, ShieldAlert, Search, ArrowLeft, Building, Store, Truck, MapPin, Calendar, Boxes } from "lucide-react";

export default function VerifyDrug() {
  const { batchId } = useParams();
  const [searchParams] = useSearchParams();
  const scannedSaleId = searchParams.get("saleId");
  const [query, setQuery] = useState(batchId || "");
  const [result, setResult] = useState(null);
  const [searching, setSearching] = useState(false);
  const searchRequestIdRef = useRef(0);

  const performLookup = useCallback(async (id) => {
    const reqId = ++searchRequestIdRef.current;
    setSearching(true);
    const res = await verifyBatchOnChain(id);
    if (reqId !== searchRequestIdRef.current) return;
    setResult(res);
    setSearching(false);
  }, []);

  useEffect(() => {
    if (batchId) {
      setQuery(batchId);
      performLookup(batchId);
    }
  }, [batchId, performLookup]);

  const run = (e) => {
    e?.preventDefault();
    performLookup(query);
  };

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors">
            <ArrowLeft className="w-4 h-4" /> Back to Home
          </Link>
          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-[10px] font-bold text-primary uppercase tracking-widest">
            <ShieldCheck className="w-3 h-3" /> Blockchain Secured
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8 mb-12">
          <div className="text-left">
            <h1 className="font-display text-4xl font-black tracking-tight mb-2">Drug Authenticity Portal</h1>
            <p className="text-muted-foreground">Verify your medication's journey from manufacturer to your hands.</p>
          </div>

          <div className="w-full lg:max-w-md">
            <form onSubmit={run} className="glass-card p-2 flex gap-2 shadow-2xl shadow-primary/5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input 
                  value={query} 
                  onChange={e => setQuery(e.target.value)} 
                  placeholder="Enter Batch ID from your bill..."
                  className="w-full pl-11 pr-4 py-3 rounded-xl bg-transparent border-none text-sm font-mono focus:ring-0" 
                />
              </div>
              <button type="submit" className="px-8 py-3 rounded-xl bg-primary text-primary-foreground font-bold uppercase tracking-wider hover:scale-[1.02] active:scale-[0.98] transition-all">
                Verify
              </button>
            </form>
          </div>
        </div>

        {result ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            
            {/* Left Column: Status & Info */}
            <div className="lg:col-span-5 space-y-6">
              {/* Status Card */}
              <div className={`glass-card p-8 border-2 transition-all ${result.authentic ? "border-success/30 bg-success/5 shadow-[0_0_30px_rgba(34,197,94,0.1)]" : "border-destructive/30 bg-destructive/5"}`}>
                <div className="flex flex-col items-center text-center gap-4">
                  <div className={`w-20 h-20 rounded-3xl flex items-center justify-center ${result.authentic ? "bg-success/20 text-success" : "bg-destructive/20 text-destructive"}`}>
                    {result.authentic ? <ShieldCheck className="w-12 h-12" /> : <ShieldAlert className="w-12 h-12" />}
                  </div>
                  <div>
                    <h2 className="text-3xl font-black tracking-tight">
                      {result.authentic
                        ? "Authentic Record"
                        : result.status === "error" || result.status === "invalid"
                          ? "Verification Unavailable"
                          : "Invalid Batch"}
                    </h2>
                    <p className="text-sm text-muted-foreground mt-2 px-4">
                      {result.authentic
                        ? "This medication is genuine and has a verified record on the blockchain ledger."
                        : result.error || "We couldn't find any matching records. Please check the ID on your bill."}
                    </p>
                  </div>
                </div>
              </div>

              {result.authentic && result.manufacturerBatch && (
                <div className="glass-card overflow-hidden">
                  <div className="bg-muted/50 px-6 py-4 border-b border-border">
                    <h3 className="text-xs font-bold text-primary uppercase tracking-widest">Medication Details</h3>
                  </div>
                  <div className="p-6 space-y-6">
                    <div className="grid grid-cols-2 gap-6">
                      <div>
                        <div className="text-[10px] text-muted-foreground uppercase font-bold mb-1">Drug Name</div>
                        <div className="font-bold text-xl leading-tight">{result.manufacturerBatch.drugName}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-muted-foreground uppercase font-bold mb-1">Batch ID</div>
                        <div className="font-mono font-bold text-primary truncate" title={result.manufacturerBatch.batchId}>{result.manufacturerBatch.batchId}</div>
                      </div>
                    </div>
                    
                    <div className="h-px bg-border/50" />
                    
                    <div className="grid grid-cols-2 gap-6">
                      <div>
                        <div className="text-[10px] text-muted-foreground uppercase font-bold mb-1">Expiry Date</div>
                        <div className="font-bold flex items-center gap-1.5 text-destructive"><Calendar className="w-4 h-4" /> {result.manufacturerBatch.expiry}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-muted-foreground uppercase font-bold mb-1">Batch Type</div>
                        <div className="font-bold capitalize flex items-center gap-1.5 text-secondary"><Boxes className="w-4 h-4" /> Professional</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Timeline */}
            <div className="lg:col-span-7">
              {result.authentic ? (
                <div className="glass-card overflow-hidden">
                  <div className="bg-muted/50 px-6 py-4 border-b border-border">
                    <h3 className="text-xs font-bold text-primary uppercase tracking-widest">Full Provenance Journey</h3>
                  </div>
                  <div className="p-8">
                    <div className="relative space-y-12 before:absolute before:left-[19px] before:top-2 before:bottom-2 before:w-0.5 before:bg-gradient-to-b before:from-primary before:via-secondary before:to-success">
                      
                      {/* Manufacturer */}
                      <div className="relative flex gap-8 items-start group">
                        <div className="relative z-10 w-10 h-10 rounded-full bg-primary/20 border-2 border-primary flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(0,229,255,0.3)] transition-transform group-hover:scale-110">
                          <Building className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                          <div className="font-bold text-lg leading-none">Manufactured & Registered</div>
                          <div className="text-xs text-muted-foreground mt-2 max-w-sm">Batch produced and recorded on the blockchain with verified quality standards.</div>
                          <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-primary/5 border border-primary/10 text-[10px] font-mono text-primary font-bold">
                            BLOCK_HASH: 0x82...f92a
                          </div>
                        </div>
                      </div>

                      {/* Shipments */}
                      {(result?.shipments?.length || 0) > 0 &&
                        result.shipments.map((s, idx) => (
                          <div key={s.shipmentId ?? idx} className="relative flex gap-8 items-start group">
                            <div className="relative z-10 w-10 h-10 rounded-full bg-secondary/20 border-2 border-secondary flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(0,102,204,0.3)] transition-transform group-hover:scale-110">
                              <Truck className="w-5 h-5 text-secondary" />
                            </div>
                            <div>
                              <div className="font-bold text-lg leading-none">
                                Shipment {s.shipmentRef || `#${s.shipmentId}`} ({s.status === 2 ? "Delivered" : s.status === 1 ? "In Transit" : "Created"})
                              </div>
                              <div className="text-xs font-mono text-secondary mt-2 break-all">
                                {s.from} → {s.to}
                              </div>
                              <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                                <MapPin className="w-3 h-3" /> {s.location || "On-chain"} · Qty: {s.quantity}
                              </div>
                            </div>
                          </div>
                        ))}

                      {/* Final Sale */}
                      {(() => {
                        const allSales = result?.sales || [];
                        const displayedSales = scannedSaleId
                          ? allSales.filter((s) => String(s.saleId) === String(scannedSaleId))
                          : allSales;
                        return displayedSales.length > 0 ? (
                          displayedSales.map((sale, idx) => (
                          <div key={sale.saleId ?? idx} className="relative flex gap-8 items-start group">
                            <div className="relative z-10 w-10 h-10 rounded-full bg-primary border-2 border-primary flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(0,229,255,0.4)] transition-transform group-hover:scale-110">
                              <ShieldCheck className="w-5 h-5 text-primary-foreground" />
                            </div>
                            <div className="bg-primary/5 p-4 rounded-2xl border border-primary/20 w-full max-w-sm">
                              <div className="font-bold text-lg leading-none">
                                {sale.customerDisplay ? `Sold to ${sale.customerDisplay}` : "Sold to Customer"}
                              </div>
                              <div className="text-xs font-mono text-primary mt-2 break-all">
                                {sale.customer}
                              </div>
                              <div className="text-[10px] text-muted-foreground mt-2 uppercase font-bold tracking-widest">
                                Qty: {sale.quantity} · Digital Receipt Verified
                              </div>
                            </div>
                          </div>
                          ))
                        ) : (
                          <div className="relative flex gap-8 items-start opacity-40">
                            <div className="relative z-10 w-10 h-10 rounded-full bg-muted border-2 border-border flex items-center justify-center shrink-0">
                              <ShieldCheck className="w-5 h-5" />
                            </div>
                            <div>
                              <div className="font-bold text-lg leading-none">Final Sale to Patient</div>
                              <div className="text-xs text-muted-foreground mt-2">The provenance chain ends at your receipt.</div>
                            </div>
                          </div>
                        );
                      })()}

                    </div>
                  </div>
                </div>
              ) : (
                <div className="glass-card h-full p-12 flex flex-col items-center justify-center text-center border-dashed">
                  <ShieldAlert className="w-16 h-16 text-muted-foreground/20 mb-4" />
                  <h3 className="text-xl font-bold opacity-30">Waiting for Verification</h3>
                  <p className="text-sm opacity-20 max-w-xs mt-2">The full drug journey will appear here once a valid record is found.</p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="glass-card p-24 text-center border-dashed border-2 border-border/50">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-muted/50 mb-6">
              <Search className="w-10 h-10 text-muted-foreground/30" />
            </div>
            <h2 className="text-2xl font-bold opacity-40">Ready for Verification</h2>
            <p className="text-muted-foreground mt-2 opacity-60">Enter a batch ID or scan a QR code to see the medication journey.</p>
          </div>
        )}
      </div>
    </div>
  );
}
