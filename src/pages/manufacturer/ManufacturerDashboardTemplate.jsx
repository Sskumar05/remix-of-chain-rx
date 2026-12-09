import DashboardLayout from "@/components/layout/DashboardLayout";
import { LayoutDashboard, Inbox, Truck, Building2 } from "lucide-react";

const existingNavItems = [
  { to: "/admin/manufacturer", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/requests", label: "Distributor Requests", icon: Inbox },
  { to: "/admin/distributor", label: "Distributors", icon: Truck },
  { to: "/admin/pharmacy", label: "Pharmacies", icon: Building2 },
];

export default function ManufacturerDashboardTemplate({
  pageTitle = "Manufacturer Dashboard",
  breadcrumb = "Manufacturer / Dashboard",
  children,
}) {
  return (
    <DashboardLayout title={pageTitle} items={existingNavItems} accent="Manufacturer">
      <div data-template="manufacturer-dashboard">
        {/* Header Template Area */}
        <header data-slot="header">
          <div data-slot="breadcrumb">{breadcrumb}</div>
          <h1 data-slot="page-title">{pageTitle}</h1>
          <div data-slot="notifications" />
          <div data-slot="manufacturer-profile" />
        </header>

        {/* Main Dashboard Content Template Areas */}
        <main data-slot="main-content">
          <section data-slot="welcome" />
          <section data-slot="summary-cards" />
          <section data-slot="recent-activity" />
          <section data-slot="medicine-batch-info" />
          <section data-slot="additional-content">{children}</section>
        </main>
      </div>
    </DashboardLayout>
  );
}
