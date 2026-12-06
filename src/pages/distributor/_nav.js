import { Send, Inbox, Building2, Boxes } from "lucide-react";

export const distributorNav = [
  { to: "/user/distributor/inventory", label: "Inventory", icon: Boxes },
  { to: "/user/distributor/request", label: "Request to Manufacturer", icon: Send },
  { to: "/user/distributor/pharmacy-orders", label: "Request from Pharmacy", icon: Inbox },
  { to: "/user/distributor/pharmacies", label: "My Pharmacies", icon: Building2 },
];
