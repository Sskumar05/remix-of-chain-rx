import DashboardLayout from "@/components/layout/DashboardLayout";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { useAuth } from "@/context/AuthContext";
import { distributorNav } from "./_nav";
import { Building2, Mail, Phone, MapPin } from "lucide-react";

export default function MyPharmacies() {
  const { user } = useAuth();
  const { pharmacies, distributorInventories } = useSupplyChain();
  const mine = pharmacies.filter(p => p.distributorId === user.id);
  const myInv = distributorInventories[user.id] || [];

  return (
    <DashboardLayout title="My Pharmacies" items={distributorNav} accent="Distributor">
      <div className="grid md:grid-cols-2 gap-4" data-aos="fade-up">
        {mine.map(p => (
          <div key={p.id} className="glass-card p-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/15 text-primary flex items-center justify-center"><Building2 className="w-5 h-5" /></div>
              <div className="min-w-0 flex-1">
                <div className="font-display text-lg font-bold">{p.name}</div>
                <div className="text-xs text-muted-foreground space-y-0.5 mt-1">
                  <div className="flex items-center gap-1.5"><Mail className="w-3 h-3" /> {p.email}</div>
                  <div className="flex items-center gap-1.5"><Phone className="w-3 h-3" /> {p.contact}</div>
                  <div className="flex items-center gap-1.5"><MapPin className="w-3 h-3" /> {p.address}</div>
                </div>
              </div>
            </div>
          </div>
        ))}
        {mine.length === 0 && <div className="glass-card p-8 text-center text-muted-foreground text-sm col-span-full">No pharmacies assigned.</div>}
      </div>

      <h2 className="font-display text-lg font-bold mt-10 mb-3">Current inventory</h2>
      <div className="glass-card overflow-hidden" data-aos="fade-up">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="text-left px-4 py-3 font-semibold">Batch</th>
              <th className="text-left px-4 py-3 font-semibold">Drug</th>
              <th className="text-left px-4 py-3 font-semibold">Qty</th>
              <th className="text-left px-4 py-3 font-semibold">Expiry</th>
            </tr>
          </thead>
          <tbody>
            {myInv.map(b => (
              <tr key={b.batchId + b.sourceOrderId} className="border-t border-border">
                <td className="px-4 py-3 font-mono text-xs">{b.batchId}</td>
                <td className="px-4 py-3">{b.drugId}</td>
                <td className="px-4 py-3 font-semibold">{b.quantity}</td>
                <td className="px-4 py-3 text-muted-foreground">{b.expiry}</td>
              </tr>
            ))}
            {myInv.length === 0 && <tr><td colSpan="4" className="px-4 py-6 text-center text-muted-foreground text-sm">No stock</td></tr>}
          </tbody>
        </table>
      </div>
    </DashboardLayout>
  );
}
