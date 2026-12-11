import { useMemo, useState } from "react";
import DashboardLayout from "@/components/layout/DashboardLayout";
import StatCard from "@/components/StatCard";
import StatusBadge from "@/components/StatusBadge";
import Modal from "@/components/Modal";
import { useSupplyChain } from "@/context/SupplyChainContext";
import {
  LayoutDashboard,
  Inbox,
  Truck,
  Building2,
  Boxes,
  Plus,
  AlertTriangle,
  Pill,
  Search,
} from "lucide-react";
import { formatDate } from "@/lib/format";
import { uploadToIPFS } from "@/utils/ipfs";
import toast from "react-hot-toast";
import { Upload, ImageIcon } from "lucide-react";


const navItems = [
  {
    to: "/admin/manufacturer",
    label: "Dashboard",
    icon: LayoutDashboard,
    end: true,
  },
  { to: "/admin/requests", label: "Distributor Requests", icon: Inbox },
  { to: "/admin/distributor", label: "Distributors", icon: Truck },
  { to: "/admin/pharmacy", label: "Pharmacies", icon: Building2 },
];

export default function ManufacturerDashboard() {
  const { drugs, manufacturerBatches, orders, registerBatch } =
    useSupplyChain();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    batchId: "",
    drugName: "",
    quantity: 100,
    expiry: "",
    efficiency: "normal",
  });
  const [searchQuery, setSearchQuery] = useState("");

  const filteredBatches = useMemo(() => {
    return manufacturerBatches.filter((b) => {
      const query = searchQuery.toLowerCase();
      return (
        b.batchId.toLowerCase().includes(query) ||
        b.drugName.toLowerCase().includes(query)
      );
    });
  }, [manufacturerBatches, searchQuery]);

  const stats = useMemo(() => {
    const totalUnits = manufacturerBatches.reduce((s, b) => s + b.quantity, 0);
    // Note: orders state is currently empty as per your request to remove dummy data.
    // Real orders will be fetched from blockchain in future updates.
    return {
      totalBatches: manufacturerBatches.length,
      totalUnits,
      pending: 0,
      shipped: 0,
    };
  }, [manufacturerBatches]);

  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.expiry || form.quantity <= 0 || !form.drugName)
      return toast.error("Fill all fields");

    setLoading(true);
    try {
      let ipfsHash = "";
      if (image) {
        toast.loading("Uploading image to IPFS...", { id: "ipfs" });
        ipfsHash = await uploadToIPFS(image);
        toast.success("Image uploaded to IPFS", { id: "ipfs" });
      }

      const res = await registerBatch({ 
        drugName: form.drugName,
        quantity: Number(form.quantity),
        mfgDate: new Date().toISOString().split("T")[0],
        expiryDate: form.expiry,
        ipfsHash
      });

      if (res.ok) {
        toast.success(`Batch registered on blockchain`);
        setOpen(false);
        setForm({
          batchId: "",
          drugName: "",
          quantity: 100,
          expiry: "",
          efficiency: "normal",
        });
        setImage(null);
      } else {
        toast.error(res.error || "Failed to register batch");
      }

    } catch (err) {
      console.error(err);
      toast.error("An error occurred");
    } finally {
      setLoading(false);
    }
  };


  return (
    <DashboardLayout title="Dashboard" items={navItems} accent="Manufacturer">
      <div
        className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8 shrink-0"
        data-aos="fade-up"
      >
        <StatCard
          icon={Boxes}
          label="Total batches"
          value={stats.totalBatches}
          hint={`${stats.totalUnits.toLocaleString()} units in stock`}
        />
        <StatCard
          icon={Inbox}
          label="Pending requests"
          value={stats.pending}
          accent="warning"
        />
        <StatCard
          icon={Truck}
          label="Shipped (open)"
          value={stats.shipped}
          accent="secondary"
        />
        <StatCard
          icon={Pill}
          label="Drug catalog"
          value={drugs.length}
          accent="success"
        />
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 shrink-0">
        <div>
          <h2 className="font-display text-xl font-bold">Inventory</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage and track your medicine batches
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search batches..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-4 py-2 rounded-lg bg-background border border-input text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary min-w-[240px] transition-all"
            />
          </div>
          <button
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 shadow-lg shadow-primary/20 transition-all"
          >
            <Plus className="w-4 h-4" /> Register batch
          </button>
        </div>
      </div>

      <div className="glass-card overflow-hidden md:flex-1 md:min-h-0 md:flex md:flex-col" data-aos="fade-up">
        <div className="flex-1 min-h-0 min-w-0 overflow-x-auto overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-card bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-4 font-semibold">Batch ID</th>
                <th className="text-left px-4 py-4 font-semibold">Drug</th>
                <th className="text-left px-4 py-4 font-semibold">Quantity</th>
                <th className="text-left px-4 py-4 font-semibold">Expiry</th>
                <th className="text-left px-4 py-4 font-semibold">
                  Efficiency
                </th>
                <th className="text-left px-4 py-4 font-semibold">
                  Manufactured on
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filteredBatches.map((b) => {
                const expiringSoon =
                  new Date(b.expiry) - new Date() < 1000 * 60 * 60 * 24 * 90;

                return (
                  <tr
                    key={b.batchId}
                    className="hover:bg-muted/20 transition-colors"
                  >
                    <td className="px-4 py-4 font-mono text-xs text-primary font-semibold">
                      {b.batchId}
                    </td>
                    <td className="px-4 py-4 font-medium">{b.drugName}</td>

                    <td className="px-4 py-4 font-semibold">
                      {b.quantity.toLocaleString()}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${expiringSoon ? "bg-warning/10 text-warning border border-warning/20" : "bg-muted text-muted-foreground"}`}
                      >
                        {b.expiry}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      {b.efficiency === "high" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-warning/10 text-warning text-[10px] font-bold uppercase border border-warning/20">
                          <AlertTriangle className="w-3 h-3" /> High
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Normal
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-muted-foreground text-xs">
                      {b.createdAt ? formatDate(b.createdAt * 1000) : "N/A"}
                    </td>
                  </tr>
                );
              })}
              {filteredBatches.length === 0 && (
                <tr>
                  <td
                    colSpan="6"
                    className="px-4 py-12 text-center text-muted-foreground italic"
                  >
                    No batches found matching your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Register new medicine batch"
      >
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Medicine Image</label>
              <div className="mt-1.5 flex items-center gap-4">
                <div className="w-24 h-24 rounded-xl border-2 border-dashed border-border flex items-center justify-center bg-muted/30 overflow-hidden relative group">
                  {image ? (
                    <img src={URL.createObjectURL(image)} className="w-full h-full object-cover" alt="Medicine" />
                  ) : (
                    <ImageIcon className="w-8 h-8 text-muted-foreground/40" />
                  )}
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    <Upload className="w-5 h-5 text-white" />
                  </div>
                  <input 
                    type="file" 
                    accept="image/*" 
                    onChange={e => {
                      if (e.target.files && e.target.files[0]) {
                        setImage(e.target.files[0]);
                      }
                    }}
                    className="absolute inset-0 opacity-0 cursor-pointer z-10" 
                  />
                </div>

                <div className="flex-1">
                  <p className="text-xs text-muted-foreground mb-2">Upload a clear photo of the medicine packaging. This will be stored on IPFS.</p>
                  <button type="button" onClick={() => setImage(null)} className="text-[10px] font-bold text-destructive uppercase tracking-tight hover:underline">Remove image</button>
                </div>
              </div>
            </div>
            <div className="col-span-2">
              <label className="text-xs font-semibold text-muted-foreground">
                Drug Name
              </label>
              <input
                value={form.drugName}
                onChange={(e) => setForm({ ...form, drugName: e.target.value })}
                className="mt-1 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm"
                placeholder="e.g. Paracetamol 500mg"
                required
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground">
                Quantity
              </label>
              <input
                type="number"
                min="1"
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="mt-1 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm"
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">
                Expiry date
              </label>
              <input
                type="date"
                value={form.expiry}
                onChange={(e) => setForm({ ...form, expiry: e.target.value })}
                className="mt-1 w-full px-3 py-2.5 rounded-lg bg-background border border-input text-sm"
                required
              />
            </div>
            <div className="col-span-2">
              <label className="text-xs font-semibold text-muted-foreground">
                Efficiency
              </label>
              <div className="mt-1 flex gap-2">
                {["normal", "high"].map((eff) => (
                  <button
                    key={eff}
                    type="button"
                    onClick={() => setForm({ ...form, efficiency: eff })}
                    className={`flex-1 py-2 rounded-lg border text-sm font-semibold capitalize ${form.efficiency === eff ? "border-primary bg-primary/10 text-primary" : "border-border bg-background"}`}
                  >
                    {eff}
                    {eff === "high" && " ⚠"}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-lg bg-primary text-primary-foreground font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? "Processing..." : "Register on Blockchain"}
          </button>
        </form>

      </Modal>
    </DashboardLayout>
  );
}
