import { Package2, Send, Inbox, Building2, Search, ShieldCheck } from "lucide-react";

export const distributorNav = [
  { to: "/user/distributor/orders", label: "My Orders", icon: Package2 },
  { to: "/user/distributor/request", label: "Request Medicine", icon: Send },
  { to: "/user/distributor/pharmacy-orders", label: "Pharmacy Orders", icon: Inbox },
  { to: "/user/distributor/pharmacies", label: "My Pharmacies", icon: Building2 },
  { to: "/user/distributor/track-order", label: "Track Order", icon: Search },
  { to: "/user/distributor/verify", label: "Verify Drug", icon: ShieldCheck },
];
