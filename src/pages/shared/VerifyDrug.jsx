import { useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { ShieldCheck, ShieldAlert, Search } from "lucide-react";

export default function VerifyDrug({ navItems, accent }) {
  const { verifyDrug, getDrug, getDistributor, getPharmacy } = useSupplyChain();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState(null);

  const run = (e) => {
    e?.preventDefault();
    const r = verifyDrug(query.trim());
    setResult(r);
  };

  return (
    <DashboardLayout title="Verify Drug Authenticity" items={navItems} accent={accent}>
      <form onSubmit={run} className="glass-card p-4 md:p-5 mb-5" data-aos="fade-up">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Enter batch ID (e.g. B-PCM-002)"
              className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-background border border-input text-sm font-mono" />
          </div>
          <button type="submit" className="px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90">Verify</button>
        </div>
      </form>

      {result && (
        <div className="space-y-4" data-aos="fade-up">
          <div className={`glass-card p-5 ${result.authentic ? "border-success/40" : "border-destructive/40"}`}>
            <div className="flex items-center gap-3">
              {result.authentic ? <ShieldCheck className="w-10 h-10 text-success" /> : <ShieldAlert className="w-10 h-10 text-destructive" />}
              <div>
                <div className="font-display text-xl font-bold">{result.authentic ? "Authentic batch" : "Unknown batch"}</div>
                <div className="text-sm text-muted-foreground">
                  {result.authentic ? `Originally registered by manufacturer.` : "No matching record on chain."}
                </div>
              </div>
            </div>
            {result.manufacturerBatch && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5 text-sm">
                <div><div className="text-xs text-muted-foreground">Drug</div><div className="font-semibold">{getDrug(result.manufacturerBatch.drugId)?.name}</div></div>
                <div><div className="text-xs text-muted-foreground">Original qty</div><div className="font-semibold">{result.manufacturerBatch.quantity}</div></div>
                <div><div className="text-xs text-muted-foreground">Expiry</div><div className="font-semibold">{result.manufacturerBatch.expiry}</div></div>
                <div><div className="text-xs text-muted-foreground">Efficiency</div><div className="font-semibold capitalize">{result.manufacturerBatch.efficiency}</div></div>
              </div>
            )}
          </div>

          {result.usedInOrders.length > 0 && (
            <div className="glass-card p-5">
              <div className="font-display font-bold mb-3">Provenance — orders that used this batch</div>
              <div className="space-y-2">
                {result.usedInOrders.map(o => (
                  <div key={o.id} className="flex items-center justify-between p-2.5 rounded-lg bg-muted/30 text-sm">
                    <code className="font-mono text-xs text-primary">{o.id}</code>
                    <span className="text-muted-foreground">{o.type}</span>
                    <span className="font-semibold">{o.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(result.inDistInv.length > 0 || result.inPharmInv.length > 0) && (
            <div className="glass-card p-5">
              <div className="font-display font-bold mb-3">Currently held by</div>
              <div className="space-y-1.5">
                {result.inDistInv.map((b, i) => (
                  <div key={"d" + i} className="text-sm">📦 Distributor <span className="font-semibold">{getDistributor(b.distributorId)?.name}</span> — {b.quantity} units</div>
                ))}
                {result.inPharmInv.map((b, i) => (
                  <div key={"p" + i} className="text-sm">🏥 Pharmacy <span className="font-semibold">{getPharmacy(b.pharmacyId)?.name}</span> — {b.quantity} units</div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
