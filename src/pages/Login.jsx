import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Pill, ArrowLeft } from "lucide-react";
import toast from "react-hot-toast";

const presets = {
  manufacturer: {
    title: "Manufacturer Portal",
    accent: "from-primary to-secondary",
    sample: "manufacturer@example.com",
    redirect: "/admin/manufacturer",
    hints: ["manufacturer@example.com"],
    desc: "Register batches, approve distributor orders, ship via FEFO.",
  },
  distributor: {
    title: "Distributor Portal",
    accent: "from-secondary to-primary",
    sample: "dist1@example.com",
    redirect: "/user/distributor/orders",
    hints: ["dist1@example.com", "dist2@example.com"],
    desc: "Fulfill pharmacy orders and restock from manufacturer.",
  },
  pharmacy: {
    title: "Pharmacy Portal",
    accent: "from-success to-primary",
    sample: "pharm1@example.com",
    redirect: "/user/pharmacy/inventory",
    hints: ["pharm1@example.com", "pharm2@example.com", "pharm3@example.com"],
    desc: "Sell to customers with full prescription compliance.",
  },
};

export default function Login({ role }) {
  const cfg = presets[role];
  const [email, setEmail] = useState(cfg.sample);
  const [password, setPassword] = useState("demo123");
  const { login } = useAuth();
  const navigate = useNavigate();

  const submit = (e) => {
    e.preventDefault();
    const res = login(role, email.trim().toLowerCase());
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`Welcome, ${res.user.name}`);
    navigate(cfg.redirect);
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] bg-primary/10 rounded-full blur-[120px]" />
      </div>
      <div className="w-full max-w-md">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-6">
          <ArrowLeft className="w-4 h-4" /> Back to home
        </Link>
        <div className="glass-card p-7 md:p-8" data-aos="fade-up">
          <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${cfg.accent} flex items-center justify-center mb-5 glow-primary`}>
            <Pill className="w-6 h-6 text-primary-foreground" strokeWidth={2.5} />
          </div>
          <h1 className="font-display text-2xl font-bold">{cfg.title}</h1>
          <p className="text-sm text-muted-foreground mt-1.5">{cfg.desc}</p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Email</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} required
                className="mt-1.5 w-full px-3.5 py-2.5 rounded-lg bg-background border border-input text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary" />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Password</label>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} required
                className="mt-1.5 w-full px-3.5 py-2.5 rounded-lg bg-background border border-input text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary" />
              <div className="text-[11px] text-muted-foreground mt-1.5">Demo mode — any password works.</div>
            </div>
            <button type="submit" className="w-full py-3 rounded-lg bg-primary text-primary-foreground font-semibold hover:opacity-90 transition-opacity glow-primary">
              Sign in
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-border">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2">Demo accounts</div>
            <div className="space-y-1">
              {cfg.hints.map(h => (
                <button key={h} onClick={() => setEmail(h)}
                  className="w-full text-left px-2.5 py-1.5 rounded text-xs font-mono bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
                  {h}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
