import { useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { useAuth } from "@/context/AuthContext";
import { pharmacyNav } from "./_nav";
import { Send, AlertTriangle } from "lucide-react";
import toast from "react-hot-toast";

export default function PharmacyRequest() {
  const { user } = useAuth();
  const { drugs, customers, createPharmacyOrder, getDrug, upsertCustomer } = useSupplyChain();
  const [drugId, setDrugId] = useState(drugs[0]?.id || "");
  const [quantity, setQuantity] = useState(50);
  const [doctorName, setDoctorName] = useState("");
  const [file, setFile] = useState("");
  const [notes, setNotes] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [newCustomer, setNewCustomer] = useState({ name: "", age: "", contact: "", address: "" });
  const [useNew, setUseNew] = useState(false);

  const drug = getDrug(drugId);
  const isHigh = drug?.efficiency === "high";
  const myCustomers = customers.filter(c => c.pharmacyId === user.id);

  const submit = (e) => {
    e.preventDefault();
    let presc = null;
    if (isHigh) {
      let cid = customerId;
      if (useNew) {
        if (!newCustomer.name || !newCustomer.contact) return toast.error("Customer name & contact required");
        cid = `c-${Date.now()}`;
        upsertCustomer({ ...newCustomer, id: cid, age: Number(newCustomer.age) || 0, pharmacyId: user.id });
      }
      if (!cid) return toast.error("Select a customer");
      if (!doctorName || !file) return toast.error("Doctor & prescription required");
      presc = { doctorName, file, notes, customerId: cid };
    }
    const order = createPharmacyOrder(user.id, drugId, Number(quantity), presc);
    if (!order) return toast.error("Failed to create order");
    toast.success(`Order ${order.id} sent to distributor`);
    setQuantity(50); setDoctorName(""); setFile(""); setNotes(""); setNewCustomer({ name: "", age: "", contact: "", address: "" });
  };

  return (
    <DashboardLayout title="Request to Distributor" items={pharmacyNav} accent="Pharmacy">
      <form onSubmit={submit} className="max-w-xl glass-card p-6 md:p-8 space-y-4" data-aos="fade-up">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-lg bg-primary/15 text-primary flex items-center justify-center"><Send className="w-5 h-5" /></div>
          <div>
            <h2 className="font-display text-lg font-bold">New medicine request</h2>
            <p className="text-xs text-muted-foreground">Sent to your assigned distributor.</p>
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-muted-foreground">Medicine</label>
          <select value={drugId} onChange={e => setDrugId(e.target.value)}
            className="mt-1 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm">
            {drugs.map(d => <option key={d.id} value={d.id}>{d.name}{d.efficiency === "high" ? " ⚠" : ""}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs font-semibold text-muted-foreground">Quantity</label>
          <input type="number" min="1" value={quantity} onChange={e => setQuantity(e.target.value)}
            className="mt-1 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm" />
        </div>

        {isHigh && (
          <div className="p-4 rounded-lg bg-warning/5 border border-warning/30 space-y-3">
            <div className="flex items-center gap-2 text-warning text-sm font-semibold">
              <AlertTriangle className="w-4 h-4" /> Prescription & customer info required
            </div>

            <div className="flex gap-2">
              <button type="button" onClick={() => setUseNew(false)}
                className={`flex-1 py-2 rounded-lg border text-xs font-semibold ${!useNew ? "border-primary bg-primary/10 text-primary" : "border-border bg-background"}`}>
                Existing customer
              </button>
              <button type="button" onClick={() => setUseNew(true)}
                className={`flex-1 py-2 rounded-lg border text-xs font-semibold ${useNew ? "border-primary bg-primary/10 text-primary" : "border-border bg-background"}`}>
                New customer
              </button>
            </div>

            {!useNew ? (
              <select value={customerId} onChange={e => setCustomerId(e.target.value)} required
                className="w-full px-3 py-2 rounded-lg bg-background border border-input text-sm">
                <option value="">Select customer…</option>
                {myCustomers.map(c => <option key={c.id} value={c.id}>{c.name} ({c.age})</option>)}
              </select>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <input value={newCustomer.name} onChange={e => setNewCustomer({ ...newCustomer, name: e.target.value })} placeholder="Name" className="px-3 py-2 rounded-lg bg-background border border-input text-sm" required />
                <input value={newCustomer.age} onChange={e => setNewCustomer({ ...newCustomer, age: e.target.value })} placeholder="Age" type="number" className="px-3 py-2 rounded-lg bg-background border border-input text-sm" />
                <input value={newCustomer.contact} onChange={e => setNewCustomer({ ...newCustomer, contact: e.target.value })} placeholder="Contact" className="px-3 py-2 rounded-lg bg-background border border-input text-sm col-span-2" required />
                <input value={newCustomer.address} onChange={e => setNewCustomer({ ...newCustomer, address: e.target.value })} placeholder="Address" className="px-3 py-2 rounded-lg bg-background border border-input text-sm col-span-2" />
              </div>
            )}

            <input value={doctorName} onChange={e => setDoctorName(e.target.value)} placeholder="Doctor name" className="w-full px-3 py-2 rounded-lg bg-background border border-input text-sm" required />
            <input value={file} onChange={e => setFile(e.target.value)} placeholder="Prescription file/reference" className="w-full px-3 py-2 rounded-lg bg-background border border-input text-sm" required />
            <textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="Notes (optional)" rows="2" className="w-full px-3 py-2 rounded-lg bg-background border border-input text-sm" />
          </div>
        )}

        <button type="submit" className="w-full py-3 rounded-lg bg-primary text-primary-foreground font-semibold hover:opacity-90 glow-primary">
          Submit request
        </button>
      </form>
    </DashboardLayout>
  );
}
