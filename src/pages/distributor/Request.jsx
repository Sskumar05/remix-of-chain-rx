import { useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { useAuth } from "@/context/AuthContext";
import { distributorNav } from "./_nav";
import toast from "react-hot-toast";
import { Send } from "lucide-react";

export default function RequestMedicine() {
  const { user } = useAuth();
  const { drugs, createDistributorOrder } = useSupplyChain();
  const [drugId, setDrugId] = useState(drugs[0]?.id || "");
  const [quantity, setQuantity] = useState(100);

  const submit = (e) => {
    e.preventDefault();
    if (!drugId || quantity <= 0) return toast.error("Fill all fields");
    const order = createDistributorOrder(user.id, drugId, Number(quantity));
    toast.success(`Order ${order.id} created`);
    setQuantity(100);
  };

  return (
    <DashboardLayout title="Request Medicine" items={distributorNav} accent="Distributor">
      <div className="max-w-xl glass-card p-6 md:p-8" data-aos="fade-up">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-lg bg-primary/15 text-primary flex items-center justify-center">
            <Send className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold">Order from manufacturer</h2>
            <p className="text-xs text-muted-foreground">Creates a unique order ID with status Pending.</p>
          </div>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Medicine</label>
            <select value={drugId} onChange={e => setDrugId(e.target.value)}
              className="mt-1 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm">
              {drugs.map(d => (
                <option key={d.id} value={d.id}>{d.name}{d.efficiency === "high" ? " ⚠ (high-efficiency)" : ""}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Quantity</label>
            <input type="number" min="1" value={quantity} onChange={e => setQuantity(e.target.value)}
              className="mt-1 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm" />
          </div>
          <button type="submit" className="w-full py-3 rounded-lg bg-primary text-primary-foreground font-semibold hover:opacity-90 glow-primary">
            Submit order
          </button>
        </form>
      </div>
    </DashboardLayout>
  );
}
