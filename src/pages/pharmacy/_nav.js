import { Boxes, Send, Users } from "lucide-react";

export const pharmacyNav = [
  { to: "/user/pharmacy/inventory", label: "Inventory", icon: Boxes },
  { to: "/user/pharmacy/request", label: "Request to Distributor", icon: Send },
  { to: "/user/pharmacy/customers", label: "Customers", icon: Users },
];
