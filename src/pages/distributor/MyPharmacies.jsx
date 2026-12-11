import { useState, useMemo } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import StatCard from "@/components/StatCard";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { useAuth } from "@/context/AuthContext";
import { distributorNav } from "./_nav";
import { Building2, Mail, Phone, MapPin, Search, Users, Map, ShieldCheck } from "lucide-react";

export default function MyPharmacies() {
  const { user } = useAuth();
  const { pharmacies, distributors } = useSupplyChain();
  const [searchQuery, setSearchQuery] = useState("");

  const mine = useMemo(() => {
    const myDist = distributors.find(d => d.walletAddress?.toLowerCase() === user.address?.toLowerCase());
    if (!myDist) return pharmacies;
    const assigned = pharmacies.filter(p => p.distributorId === myDist.id);
    return assigned.length > 0 ? assigned : pharmacies;
  }, [pharmacies, distributors, user.address]);

  const stats = useMemo(() => {
    const total = mine.length;
    const cities = new Set(mine.map(p => p.address.split(",").pop().trim())).size;
    return { total, cities };
  }, [mine]);

  const filtered = useMemo(() => {
    return mine.filter(p => 
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
      p.address.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.email.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [mine, searchQuery]);

  return (
    <DashboardLayout title="My Pharmacies" items={distributorNav} accent="Distributor">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6" data-aos="fade-down">
        <StatCard icon={Building2} label="Registered Pharmacies" value={stats.total} accent="primary" />
        <StatCard icon={Map} label="Regions Covered" value={stats.cities} accent="secondary" />
        <StatCard icon={ShieldCheck} label="Verified Status" value="100%" accent="success" />
        <StatCard icon={Users} label="Total Partnerships" value={stats.total} accent="warning" />
      </div>

      <div className="mb-6 max-w-md" data-aos="fade-up">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input 
            value={searchQuery} 
            onChange={e => setSearchQuery(e.target.value)} 
            placeholder="Search by Name, Address or Email..." 
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-background border border-input text-sm focus:ring-2 focus:ring-primary/20 transition-all"
          />
        </div>
      </div>

      <div className="glass-card overflow-hidden md:flex-1 md:min-h-0 md:flex md:flex-col" data-aos="fade-up">
        <div className="flex-1 min-h-0 min-w-0 overflow-x-auto overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-card bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-4 font-semibold">Pharmacy Name</th>
                <th className="text-left px-4 py-4 font-semibold">Contact Details</th>
                <th className="text-left px-4 py-4 font-semibold">Location</th>
                <th className="text-right px-4 py-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan="4" className="px-4 py-12 text-center text-muted-foreground">
                    No pharmacies found.
                  </td>
                </tr>
              )}
              {filtered.map(p => (
                <tr key={p.id} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-4">
                    <div className="font-bold text-foreground">{p.name}</div>
                    <div className="text-[10px] text-primary font-mono mt-0.5 uppercase tracking-tighter font-bold">{p.id}</div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Mail className="w-3 h-3" /> {p.email}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Phone className="w-3 h-3" /> {p.contact}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-start gap-1.5 text-xs text-muted-foreground max-w-[200px]">
                      <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                      <span>{p.address}</span>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-right">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-success/10 text-success text-[10px] font-bold uppercase border border-success/20">
                      Active Partner
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}

