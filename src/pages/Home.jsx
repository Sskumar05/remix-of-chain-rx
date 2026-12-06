import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState, useRef } from "react";
import AOS from "aos";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { Pill, Truck, Building2, Store, ShieldCheck, Activity, Boxes, Stethoscope, ArrowRight, QrCode, Upload, Search, X } from "lucide-react";
import jsQR from "jsqr";
import toast from "react-hot-toast";

export default function Home() {
  const { drugs, distributors, pharmacies, orders, blockchain } = useSupplyChain();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const [isScanning, setIsScanning] = useState(false);
  const [manualBatchId, setManualBatchId] = useState("");

  useEffect(() => { AOS.refreshHard?.(); }, []);

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsScanning(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        canvas.width = img.width;
        canvas.height = img.height;
        context.drawImage(img, 0, 0, img.width, img.height);
        const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        
        setIsScanning(false);
        if (code) {
          // Extract batch ID from URL: .../verify/BATCH-ID
          const url = code.data;
          const parts = url.split("/");
          const batchId = parts[parts.length - 1];
          if (batchId) {
            toast.success("QR Code Decoded!");
            navigate(`/verify/${batchId}`);
          } else {
            toast.error("Invalid QR Code content");
          }
        } else {
          toast.error("Could not find a valid QR code in this image");
        }
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const portals = [
    { to: "/manufacturer-login", title: "Manufacturer", desc: "Register batches, approve and ship orders.", icon: Building2, color: "from-primary/20 to-primary/5", border: "border-primary/30" },
    { to: "/distributor-login", title: "Distributor", desc: "Fulfill pharmacy orders, restock from manufacturer.", icon: Truck, color: "from-secondary/30 to-secondary/5", border: "border-secondary/40" },
    { to: "/pharmacy-login", title: "Pharmacy", desc: "Sell to customers with prescription compliance.", icon: Store, color: "from-success/20 to-success/5", border: "border-success/30" },
  ];

  const stats = [
    { icon: Boxes, label: "Registered drugs", value: drugs.length },
    { icon: Truck, label: "Distributors", value: distributors.length },
    { icon: Store, label: "Pharmacies", value: pharmacies.length },
    { icon: Activity, label: "Tracked orders", value: orders.length },
    { icon: ShieldCheck, label: "Chain events", value: blockchain.length },
  ];

  return (
    <div className="min-h-screen">
      {/* Top nav */}
      <nav className="border-b border-border/60 bg-background/60 backdrop-blur-xl sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/only_logo.png" alt="Logo" className="w-10 h-10 object-contain" />
            <div className="font-display font-bold text-xl tracking-tight text-foreground">MediChain</div>
          </div>
          <div className="hidden md:flex items-center gap-1 text-sm">
            <a href="#features" className="px-3 py-2 text-muted-foreground hover:text-foreground transition-colors font-medium">Features</a>
            <a href="#portals" className="px-3 py-2 text-muted-foreground hover:text-foreground transition-colors font-medium">Portals</a>
            <a href="#verify" className="px-3 py-2 text-primary font-bold hover:text-primary/80 transition-colors">Verify Medicine</a>
          </div>
          <Link to="/manufacturer-login" className="text-xs md:text-sm font-bold px-5 py-2.5 rounded-xl bg-primary text-primary-foreground hover:opacity-90 transition-all shadow-lg shadow-primary/20">
            Portal Access
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/40">
        <div className="absolute inset-0 -z-10">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[800px] bg-primary/10 rounded-full blur-[120px]" />
          <div className="absolute top-1/3 -left-40 w-[400px] h-[400px] bg-secondary/15 rounded-full blur-[100px]" />
        </div>
        <div className="max-w-7xl mx-auto px-4 md:px-8 pt-16 md:pt-28 pb-20">
          <div className="flex flex-col lg:flex-row gap-16 items-center">
            <div className="max-w-2xl text-center lg:text-left" data-aos="fade-up" data-aos-duration="800">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-bold uppercase tracking-wider mb-8">
                <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                Next-Gen Blockchain Provenance System
              </div>
              <h1 className="font-display text-5xl md:text-7xl font-black leading-[0.95] tracking-tighter mb-8">
                Medicine safety,<br />
                <span className="bg-gradient-to-r from-primary via-secondary to-primary bg-[length:200%_auto] animate-gradient-x bg-clip-text text-transparent">proven on-chain.</span>
              </h1>
              <p className="text-lg md:text-xl text-muted-foreground mb-10 leading-relaxed font-medium">
                MediChain ensures every pill is authentic. We track orders from the lab to the distributor, 
                and finally to your pharmacy with unhackable blockchain verification.
              </p>
              <div className="flex flex-wrap justify-center lg:justify-start gap-4">
                <a href="#verify" className="px-8 py-4 rounded-2xl bg-foreground text-background font-bold hover:opacity-90 transition-all flex items-center gap-2 shadow-2xl">
                  <ShieldCheck className="w-5 h-5 text-primary" /> Verify Your Bill
                </a>
                <a href="#portals" className="px-8 py-4 rounded-2xl bg-card border border-border font-bold hover:border-primary/40 transition-all">
                  Partner Portals
                </a>
              </div>
            </div>

            {/* Public Verification Widget */}
            <div id="verify" className="w-full max-w-md" data-aos="fade-left" data-aos-delay="200">
              <div className="glass-card p-8 border-2 border-primary/20 shadow-[0_0_50px_rgba(109,40,217,0.15)] relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
                  <QrCode className="w-32 h-32" />
                </div>
                
                <h2 className="font-display text-2xl font-bold mb-2">Patient Portal</h2>
                <p className="text-sm text-muted-foreground mb-8">Scan your digital receipt to verify your medication.</p>
                
                <div className="space-y-4">
                  {/* QR Upload */}
                  <div 
                    onClick={() => fileInputRef.current?.click()}
                    className="flex flex-col items-center justify-center p-8 rounded-2xl border-2 border-dashed border-primary/30 bg-primary/5 hover:bg-primary/10 hover:border-primary cursor-pointer transition-all group"
                  >
                    <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept="image/*" className="hidden" />
                    <div className="w-14 h-14 rounded-full bg-primary/20 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                      <Upload className="w-7 h-7 text-primary" />
                    </div>
                    <div className="font-bold text-sm">{isScanning ? "Scanning image..." : "Upload Bill QR Code"}</div>
                    <div className="text-[10px] text-muted-foreground mt-1">Supports PNG, JPG, WebP</div>
                  </div>

                  <div className="flex items-center gap-4 py-2">
                    <div className="h-px flex-1 bg-border" />
                    <div className="text-[10px] font-bold uppercase text-muted-foreground">Or enter manual ID</div>
                    <div className="h-px flex-1 bg-border" />
                  </div>

                  {/* Manual Entry */}
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <input 
                        value={manualBatchId}
                        onChange={e => setManualBatchId(e.target.value)}
                        placeholder="e.g. B-PCM-002"
                        className="w-full pl-9 pr-3 py-3 rounded-xl bg-muted/40 border-none text-sm font-mono focus:ring-2 ring-primary/20" 
                      />
                    </div>
                    <button 
                      onClick={() => manualBatchId && navigate(`/verify/${manualBatchId}`)}
                      className="px-4 py-3 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-all"
                    >
                      Verify
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Live stats */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-24" data-aos="fade-up" data-aos-delay="400">
            {stats.map(s => (
              <div key={s.label} className="glass-card p-6 border-border/40 hover:border-primary/30 transition-colors">
                <s.icon className="w-6 h-6 text-primary mb-3" />
                <div className="text-3xl font-display font-black tracking-tight">{s.value}</div>
                <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Portals */}
      <section id="portals" className="max-w-7xl mx-auto px-4 md:px-8 py-16">
        <div className="text-center mb-10" data-aos="fade-up">
          <div className="text-xs font-semibold uppercase tracking-widest text-primary mb-2">Three portals · One chain</div>
          <h2 className="font-display text-3xl md:text-4xl font-bold">Choose your role</h2>
        </div>
        <div className="grid md:grid-cols-3 gap-5">
          {portals.map((p, i) => (
            <Link key={p.to} to={p.to} data-aos="fade-up" data-aos-delay={i * 100}
              className={`group relative overflow-hidden glass-card p-6 hover:border-primary/40 transition-all hover:-translate-y-1`}>
              <div className={`absolute -top-12 -right-12 w-32 h-32 rounded-full bg-gradient-to-br ${p.color} blur-2xl opacity-70 group-hover:opacity-100 transition-opacity`} />
              <div className={`relative w-12 h-12 rounded-xl bg-gradient-to-br ${p.color} border ${p.border} flex items-center justify-center mb-4`}>
                <p.icon className="w-6 h-6 text-primary" />
              </div>
              <h3 className="font-display text-xl font-bold">{p.title}</h3>
              <p className="text-sm text-muted-foreground mt-1.5">{p.desc}</p>
              <div className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                Enter portal <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="max-w-7xl mx-auto px-4 md:px-8 py-16">
        <div className="grid md:grid-cols-3 gap-5">
          {[
            { icon: ShieldCheck, title: "Immutable event log", desc: "Every batch registration, shipment, and sale is appended to a hash-linked chain." },
            { icon: Stethoscope, title: "Prescription gating", desc: "High-efficiency drugs require doctor info and customer ID at request and at sale." },
            { icon: Boxes, title: "FEFO allocation", desc: "Manufacturer ships from earliest-expiry batches automatically — zero waste." },
          ].map((f, i) => (
            <div key={f.title} className="glass-card p-6" data-aos="fade-up" data-aos-delay={i * 100}>
              <f.icon className="w-8 h-8 text-primary mb-4" />
              <h3 className="font-display text-lg font-bold">{f.title}</h3>
              <p className="text-sm text-muted-foreground mt-2">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Flow */}
      <section id="flow" className="max-w-7xl mx-auto px-4 md:px-8 py-16">
        <div className="text-center mb-10" data-aos="fade-up">
          <h2 className="font-display text-3xl md:text-4xl font-bold">Order lifecycle</h2>
          <p className="text-muted-foreground mt-2">Pending → Approved → Shipped → Received → Sold</p>
        </div>
        <div className="glass-card p-6 md:p-10">
          <div className="grid md:grid-cols-5 gap-4">
            {["Pharmacy requests", "Distributor reviews", "Manufacturer ships", "Distributor forwards", "Pharmacy sells"].map((step, i) => (
              <div key={step} className="text-center" data-aos="fade-up" data-aos-delay={i * 80}>
                <div className="mx-auto w-12 h-12 rounded-full bg-primary/15 border-2 border-primary/40 text-primary font-display text-lg font-bold flex items-center justify-center mb-3">
                  {i + 1}
                </div>
                <div className="text-sm font-semibold">{step}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-border/60 mt-12">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 flex flex-col md:flex-row items-center justify-between gap-3 text-sm text-muted-foreground">
          <div>© {new Date().getFullYear()} MediChain · Demo system with mock data</div>
          <div className="flex gap-4">
            <a href="#features" className="hover:text-foreground">Features</a>
            <a href="#portals" className="hover:text-foreground">Portals</a>
          </div>
        </div>
      </footer>
      {/* Portals */}
      <section id="portals" className="max-w-7xl mx-auto px-4 md:px-8 py-24">
        <div className="text-center mb-16" data-aos="fade-up">
          <div className="text-xs font-bold uppercase tracking-[0.3em] text-primary mb-3">Enterprise Ecosystem</div>
          <h2 className="font-display text-4xl md:text-5xl font-black tracking-tight">Role-Based Access</h2>
          <p className="text-muted-foreground mt-4 max-w-2xl mx-auto">Access specialized tools tailored for every stage of the pharmaceutical lifecycle.</p>
        </div>
        <div className="grid md:grid-cols-3 gap-8">
          {portals.map((p, i) => (
            <Link key={p.to} to={p.to} data-aos="fade-up" data-aos-delay={i * 100}
              className="group relative overflow-hidden glass-card p-8 hover:border-primary/40 transition-all hover:-translate-y-2 shadow-xl hover:shadow-primary/5">
              <div className={`absolute -top-12 -right-12 w-40 h-40 rounded-full bg-gradient-to-br ${p.color} blur-3xl opacity-0 group-hover:opacity-40 transition-opacity duration-500`} />
              <div className={`relative w-14 h-14 rounded-2xl bg-gradient-to-br ${p.color} border ${p.border} flex items-center justify-center mb-6 group-hover:scale-110 transition-transform`}>
                <p.icon className="w-7 h-7 text-primary" />
              </div>
              <h3 className="font-display text-2xl font-bold mb-3">{p.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed mb-6">{p.desc}</p>
              <div className="inline-flex items-center gap-2 text-sm font-bold text-primary group-hover:gap-3 transition-all">
                Enter Portal <ArrowRight className="w-4 h-4" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="bg-muted/30 py-24 border-y border-border/40">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <div className="grid md:grid-cols-3 gap-8">
            {[
              { icon: ShieldCheck, title: "Immutable Provenance", desc: "Every batch movement is permanently etched into the blockchain, creating a tamper-proof audit trail for regulatory compliance." },
              { icon: Stethoscope, title: "Prescription Integrity", desc: "Automated verification of doctor credentials and patient IDs ensures high-efficiency drugs only reach the right hands." },
              { icon: Boxes, title: "FEFO Intelligent Shipping", desc: "Our proprietary algorithm automatically prioritizes batches with the earliest expiry dates, eliminating waste and maximizing safety." },
            ].map((f, i) => (
              <div key={f.title} className="p-8 rounded-3xl bg-background border border-border/40 hover:border-primary/20 transition-all group" data-aos="fade-up" data-aos-delay={i * 100}>
                <div className="w-12 h-12 rounded-xl bg-primary/5 flex items-center justify-center mb-6 group-hover:bg-primary/10 transition-colors">
                  <f.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="font-display text-xl font-bold mb-3">{f.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Flow */}
      <section id="flow" className="max-w-7xl mx-auto px-4 md:px-8 py-24">
        <div className="text-center mb-16" data-aos="fade-up">
          <h2 className="font-display text-4xl font-bold tracking-tight">The Trust Cycle</h2>
          <p className="text-muted-foreground mt-4 italic">Request → Approve → Ship → Receive → Verify</p>
        </div>
        <div className="glass-card p-8 md:p-16 border-primary/10 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-secondary/5" />
          <div className="relative grid grid-cols-2 md:grid-cols-5 gap-8">
            {["Pharmacy requests", "Distributor reviews", "Manufacturer ships", "Distributor forwards", "Pharmacy sells"].map((step, i) => (
              <div key={step} className="text-center group" data-aos="zoom-in" data-aos-delay={i * 100}>
                <div className="mx-auto w-14 h-14 rounded-2xl bg-background border-2 border-primary/20 text-primary font-display text-xl font-black flex items-center justify-center mb-4 group-hover:border-primary group-hover:scale-110 transition-all shadow-lg">
                  {i + 1}
                </div>
                <div className="text-xs font-bold uppercase tracking-wide text-foreground">{step}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-border/60 bg-muted/20">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-12 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img src="/only_logo.png" alt="Logo" className="w-8 h-8 opacity-60" />
            <div className="text-sm font-bold text-muted-foreground tracking-tight">© {new Date().getFullYear()} MediChain Technologies</div>
          </div>
          <div className="flex gap-8 text-xs font-bold uppercase tracking-widest text-muted-foreground">
            <a href="#features" className="hover:text-primary transition-colors">Safety</a>
            <a href="#portals" className="hover:text-primary transition-colors">Partners</a>
            <a href="#verify" className="hover:text-primary transition-colors">Verify</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
