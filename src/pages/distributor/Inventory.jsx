import { useMemo, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import StatCard from "@/components/StatCard";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { distributorNav } from "./_nav";
import { Boxes, Activity, Truck, Search, PackageCheck } from "lucide-react";
import { formatDate } from "@/lib/format";
import toast from "react-hot-toast";


export default function DistributorInventory() {
  const { account, distributorInventories } = useSupplyChain();

  // distributorInventories is keyed by wallet address
  const inv = (account && distributorInventories[account]) || [];

  const [searchQuery, setSearchQuery] = useState("");

  const stats = useMemo(() => ({
    totalBatches: inv.length,
    totalUnits:   inv.reduce((sum, b) => sum + b.quantity, 0),
  }), [inv]);

  const filteredInv = useMemo(() =>
    inv.filter(b =>
      (b.drugName || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.batchId.toLowerCase().includes(searchQuery.toLowerCase())
    ), [inv, searchQuery]);

  return (
    <DashboardLayout title="Inventory" items={distributorNav} accent="Distributor">

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6 shrink-0" data-aos="fade-down">
        <StatCard icon={Boxes}    label="Active Batches" value={stats.totalBatches} accent="primary" />
        <StatCard icon={Activity} label="Total Stock"    value={stats.totalUnits}   accent="secondary" />
      </div>

      {/* Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-end gap-4 mb-6" data-aos="fade-up">
        <div className="relative max-w-sm w-full">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by Drug Name or Batch ID..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-background border border-input text-sm focus:ring-2 focus:ring-primary/20 transition-all"
          />
        </div>
      </div>

      {/* Stock Table */}
      <div className="glass-card overflow-hidden md:flex-1 md:min-h-0 md:flex md:flex-col" data-aos="fade-up">
        <div className="flex-1 min-h-0 min-w-0 overflow-x-auto overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-card bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-4 font-semibold w-16">Image</th>
                <th className="text-left px-4 py-4 font-semibold">Batch ID</th>
                <th className="text-left px-4 py-4 font-semibold">Drug Name</th>
                <th className="text-left px-4 py-4 font-semibold">Quantity</th>
                <th className="text-left px-4 py-4 font-semibold">Expiry Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filteredInv.length === 0 && (
                <tr>
                  <td colSpan="5" className="px-4 py-12 text-center text-muted-foreground italic">
                    No stock found in inventory.
                  </td>
                </tr>
              )}
              {filteredInv.map(b => (
                <tr key={b.batchId} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-4">
                    {b.ipfsHash ? (
                      <img src={`https://gateway.pinata.cloud/ipfs/${b.ipfsHash}`}
                        className="w-10 h-10 rounded shadow-sm object-cover border border-border" alt="Drug" />
                    ) : (
                      <div className="w-10 h-10 rounded bg-muted flex items-center justify-center border border-border">
                        <Boxes className="w-5 h-5 text-muted-foreground/30" />
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-4 font-mono text-xs text-primary font-semibold">{b.batchId}</td>
                  <td className="px-4 py-4 font-medium">{b.drugName}</td>
                  <td className="px-4 py-4 font-semibold">{b.quantity}</td>
                  <td className="px-4 py-4 text-muted-foreground">{b.expiry}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

    </DashboardLayout>
  );
}
