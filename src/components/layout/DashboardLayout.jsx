import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useSupplyChain } from "@/context/SupplyChainContext";
import { LogOut, Pill } from "lucide-react";
import toast from "react-hot-toast";

export default function DashboardLayout({ title, items = [], children, accent = "Manufacturer" }) {
  const { user, logout } = useAuth();
  const { pharmacies, distributors, resetAppData } = useSupplyChain();
  const navigate = useNavigate();

  const displayName = (() => {
    if (!user) return "";
    if (user.role === "pharmacy") {
      const p = pharmacies.find(ph => ph.walletAddress?.toLowerCase() === user.address?.toLowerCase());
      return p?.name || user.name;
    }
    if (user.role === "distributor") {
      const d = distributors.find(dis => dis.walletAddress?.toLowerCase() === user.address?.toLowerCase());
      return d?.name || user.name;
    }
    return user.name;
  })();

  const onLogout = () => {
    logout();
    toast.success("Signed out");
    navigate("/");
  };

  const isTableOnlyScroll =
    accent === "Manufacturer" ||
    accent === "Distributor" ||
    accent === "Pharmacy";

  return (
    <div className={`${isTableOnlyScroll ? "md:h-screen md:overflow-hidden" : ""} min-h-screen flex bg-background`}>
      {/* Sidebar */}
      <aside className={`hidden md:flex flex-col w-64 bg-sidebar border-r border-sidebar-border shrink-0 ${accent === "Manufacturer" || isTableOnlyScroll ? "md:sticky md:top-0 md:h-screen" : ""}`}>
        <div className="px-5 py-4 border-b border-sidebar-border flex items-center gap-3">
          <img src="/only_logo.png" alt="Logo" className="w-10 h-10 object-contain" />
          <div>
            <div className="font-display font-bold text-lg leading-none tracking-tight">MediChain</div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-primary/70 font-semibold mt-1">{accent}</div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {items.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all
                ${isActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2px_0_0_hsl(var(--primary))]"
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"}`
              }
            >
              <item.icon className="w-4 h-4" />
              {item.label}
              {item.badge ? (
                <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded-full bg-primary/20 text-primary">{item.badge}</span>
              ) : null}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-sidebar-border">
          <div className="px-2 py-2 mb-2">
            <div className="text-xs text-muted-foreground">Signed in as</div>
            <div className="text-sm font-medium truncate">{displayName}</div>
            <div className="text-[10px] text-muted-foreground truncate">{user?.address}</div>
          </div>
          <button
            onClick={() => {
              if (confirm("This will clear all local data (names, metadata) and log you out. Use this after resetting your Ganache workspace. Proceed?")) {
                resetAppData();
              }
            }}
            className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-[10px] uppercase font-bold text-muted-foreground hover:bg-muted transition-colors mb-1"
          >
            Reset Workspace Data
          </button>
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
          >
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="md:hidden fixed top-0 inset-x-0 z-40 bg-sidebar/95 backdrop-blur border-b border-sidebar-border">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <img src="/only_logo.png" alt="Logo" className="w-8 h-8 object-contain" />
            <div>
              <div className="font-display font-bold text-sm leading-none">MediChain</div>
              <div className="text-[9px] uppercase tracking-widest text-primary/70 mt-0.5">{accent}</div>
            </div>
          </div>
          <button onClick={onLogout} className="text-muted-foreground hover:text-destructive">
            <LogOut className="w-5 h-5" />
          </button>
        </div>
        <nav className="flex overflow-x-auto px-2 pb-2 gap-1 scrollbar-thin">
          {items.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap
                ${isActive ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"}`
              }
            >
              <item.icon className="w-3.5 h-3.5" />
              {item.label}
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Main */}
      <main className={`flex-1 min-w-0 pt-28 md:pt-0 ${isTableOnlyScroll ? "md:flex md:flex-col md:h-screen md:overflow-hidden" : ""}`}>
        <header className="hidden md:flex items-center justify-between px-8 py-6 border-b border-border shrink-0">
          <div>
            <h1 className="font-display text-2xl font-bold">{title}</h1>
            <p className="text-sm text-muted-foreground mt-0.5">Welcome back, {displayName}</p>
          </div>
        </header>
        <div className={`p-4 md:p-8 max-w-[1400px] ${isTableOnlyScroll ? "md:flex-1 md:min-h-0 md:flex md:flex-col md:overflow-hidden" : ""}`}>
          <div className="md:hidden mb-4">
            <h1 className="font-display text-xl font-bold">{title}</h1>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
