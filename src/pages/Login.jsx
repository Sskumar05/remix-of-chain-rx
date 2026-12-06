import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { Pill, ArrowLeft } from "lucide-react";
import toast from "react-hot-toast";


const presets = {
  admin: {
    title: "Admin Portal",
    accent: "from-primary to-secondary",
    redirect: "/admin/dashboard",
    desc: "Manage on-chain roles (Manufacturer, Distributor, Pharmacy) as contract Admin.",
  },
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
    redirect: "/user/distributor/inventory",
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
  const { login } = useAuth();
  const { connectWallet } = useSupplyChain();
  const navigate = useNavigate();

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
          <div className="flex flex-col items-center text-center">
            <div className="mb-6">
              <img src="/only_logo.png" alt="Logo" className="w-16 h-16 object-contain" />
            </div>
            <h1 className="font-display text-2xl font-bold">{cfg.title}</h1>
            <p className="text-sm text-muted-foreground mt-1.5">{cfg.desc}</p>
          </div>

          <div className="mt-8 space-y-4">
            <button 
              onClick={async () => {
                const res = await connectWallet();
                if (res) {
                  if (role === "admin") {
                    if (!res.isAdmin) {
                      toast.error("Connected wallet is not the contract Admin.");
                      return;
                    }
                    login("admin", res.account, 0);
                    toast.success("Connected as Contract Admin");
                    navigate(cfg.redirect);
                    return;
                  }

                  // Role validation (0: None, 1: Manufacturer, 2: Distributor, 3: Pharmacy)
                  if (res.role === 0) {
                    toast.error("This wallet is unregistered (Role.None). Please contact the admin to assign a role.");
                    return;
                  }
                  const rolesMap = { 1: "manufacturer", 2: "distributor", 3: "pharmacy" };
                  if (rolesMap[res.role] !== role) {
                    toast.error(`Connected wallet is not a registered ${role}. Your role is ${rolesMap[res.role] || "Unknown"}.`);
                    return;
                  }
                  
                  // Login success
                  login(role, res.account, res.role); 
                  toast.success(`Connected as ${role}`);
                  navigate(cfg.redirect);
                }
              }}
              className="w-full py-3.5 rounded-lg bg-primary text-primary-foreground font-semibold hover:opacity-90 transition-all glow-primary flex items-center justify-center gap-2"
            >
              <img src="https://upload.wikimedia.org/wikipedia/commons/3/36/MetaMask_Fox.svg" className="w-5 h-5" alt="MetaMask" />
              Connect MetaMask
            </button>
            <div className="text-[11px] text-center text-muted-foreground mt-4 italic">
              Please ensure your MetaMask is connected to the {import.meta.env.VITE_NETWORK_NAME} network.
            </div>
          </div>


          <div className="mt-8 space-y-4 text-center">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Network Status</div>
            <div className="text-xs font-mono bg-muted/40 p-2 rounded border border-border">
              {import.meta.env.VITE_NETWORK_NAME} (ID: {import.meta.env.VITE_NETWORK_ID})
            </div>
            {role !== "admin" && (
              <div className="pt-2">
                <Link
                  to="/admin-login"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Contract Admin? Go to Admin Portal →
                </Link>
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
