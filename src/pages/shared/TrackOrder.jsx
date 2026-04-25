import { useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import StatusBadge from "@/components/StatusBadge";
import Timeline from "@/components/Timeline";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { Search } from "lucide-react";

export default function TrackOrder({ navItems, accent, basePath }) {
  const { orders, getDrug } = useSupplyChain();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState(null);
  const [error, setError] = useState("");

  const search = (e) => {
    e?.preventDefault();
    const o = orders.find(x => x.id.toLowerCase() === query.trim().toLowerCase());
    if (!o) { setError("No order with that ID."); setFound(null); return; }
    setError(""); setFound(o);
  };

  return (
    <DashboardLayout title="Track Order" items={navItems} accent={accent}>
      <form onSubmit={search} className="glass-card p-4 md:p-5 mb-5" data-aos="fade-up">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Enter order ID (e.g. DO-001 or PO-001)"
              className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-background border border-input text-sm font-mono" />
          </div>
          <button type="submit" className="px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90">Track</button>
        </div>
        {error && <div className="text-xs text-destructive mt-2">{error}</div>}
        <div className="text-[11px] text-muted-foreground mt-2">Try: {orders.slice(0, 4).map(o => <code key={o.id} className="mx-1 cursor-pointer hover:text-primary" onClick={() => { setQuery(o.id); setError(""); setFound(o); }}>{o.id}</code>)}</div>
      </form>

      {found && (
        <div className="glass-card p-5 md:p-6" data-aos="fade-up">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
            <div>
              <code className="text-xs font-mono px-2 py-0.5 rounded bg-primary/10 text-primary">{found.id}</code>
              <div className="font-display text-2xl font-bold mt-2">{getDrug(found.drugId)?.name}</div>
              <div className="text-sm text-muted-foreground">Quantity: {found.quantity} · Type: {found.type}</div>
            </div>
            <StatusBadge status={found.status} />
          </div>
          <Timeline events={found.timeline} />
        </div>
      )}
    </DashboardLayout>
  );
}
