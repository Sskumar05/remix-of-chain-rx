import { Boxes, Send, Users, Search, ShieldCheck } from "lucide-react";

export const pharmacyNav = [
  { to: "/user/pharmacy/inventory", label: "Inventory", icon: Boxes },
  { to: "/user/pharmacy/request", label: "Request", icon: Send },
  { to: "/user/pharmacy/customers", label: "Customers", icon: Users },
  { to: "/user/pharmacy/track-order", label: "Track Order", icon: Search },
  { to: "/user/pharmacy/verify", label: "Verify Drug", icon: ShieldCheck },
];
