import { Link } from "react-router-dom";
import { useEffect } from "react";
import AOS from "aos";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { Pill, Truck, Building2, Store, ShieldCheck, Activity, Boxes, Stethoscope, ArrowRight } from "lucide-react";

export default function Home() {
  const { drugs, distributors, pharmacies, orders, blockchain } = useSupplyChain();

  useEffect(() => { AOS.refreshHard?.(); }, []);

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
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center glow-primary">
              <Pill className="w-5 h-5 text-primary-foreground" strokeWidth={2.5} />
            </div>
            <div className="font-display font-bold text-lg gradient-text">MediChain</div>
          </div>
          <div className="hidden md:flex items-center gap-1 text-sm">
            <a href="#features" className="px-3 py-2 text-muted-foreground hover:text-foreground transition-colors">Features</a>
            <a href="#portals" className="px-3 py-2 text-muted-foreground hover:text-foreground transition-colors">Portals</a>
            <a href="#flow" className="px-3 py-2 text-muted-foreground hover:text-foreground transition-colors">How it works</a>
          </div>
          <Link to="/manufacturer-login" className="text-xs md:text-sm font-semibold px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity">
            Sign in
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[800px] bg-primary/10 rounded-full blur-[120px]" />
          <div className="absolute top-1/3 -left-40 w-[400px] h-[400px] bg-secondary/15 rounded-full blur-[100px]" />
        </div>
        <div className="max-w-7xl mx-auto px-4 md:px-8 pt-16 md:pt-24 pb-12">
          <div className="max-w-3xl" data-aos="fade-up" data-aos-duration="800">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              Order-level provenance · FEFO allocation · Prescription compliance
            </div>
            <h1 className="font-display text-4xl md:text-6xl lg:text-7xl font-bold leading-[1.05] tracking-tighter">
              Drug supply chain,<br />
              <span className="gradient-text">tracked end-to-end.</span>
            </h1>
            <p className="text-base md:text-lg text-muted-foreground mt-6 max-w-2xl">
              MediChain follows every order from manufacturer to patient. Approve shipments, allocate
              batches by First-Expiry-First-Out, and prove authenticity with an immutable event chain —
              all visible in real time across three role-based portals.
            </p>
            <div className="flex flex-wrap gap-3 mt-8">
              <Link to="/manufacturer-login" className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-primary text-primary-foreground font-semibold hover:opacity-90 transition-opacity glow-primary">
                Manufacturer portal <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/distributor-login" className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-card border border-border font-semibold hover:border-primary/50 transition-colors">
                Distributor
              </Link>
              <Link to="/pharmacy-login" className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-card border border-border font-semibold hover:border-primary/50 transition-colors">
                Pharmacy
              </Link>
            </div>
          </div>

          {/* Live stats */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-14" data-aos="fade-up" data-aos-delay="200">
            {stats.map(s => (
              <div key={s.label} className="glass-card p-4">
                <s.icon className="w-5 h-5 text-primary mb-2" />
                <div className="text-2xl font-display font-bold">{s.value}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{s.label}</div>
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
    </div>
  );
}
