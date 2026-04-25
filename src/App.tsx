import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as HotToaster } from "react-hot-toast";

import { AuthProvider } from "./context/AuthContext";
import { SupplyChainProvider } from "./context/SupplyChainContext";
import ProtectedRoute from "./components/layout/ProtectedRoute";

import Home from "./pages/Home";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";

import ManufacturerDashboard from "./pages/manufacturer/Dashboard";
import DistributorRequests from "./pages/manufacturer/DistributorRequests";
import DistributorManagement from "./pages/manufacturer/DistributorManagement";
import PharmacyManagement from "./pages/manufacturer/PharmacyManagement";

import DistributorOrders from "./pages/distributor/Orders";
import RequestMedicine from "./pages/distributor/Request";
import PharmacyOrders from "./pages/distributor/PharmacyOrders";
import MyPharmacies from "./pages/distributor/MyPharmacies";
import { distributorNav } from "./pages/distributor/_nav";

import PharmacyInventory from "./pages/pharmacy/Inventory";
import PharmacyRequest from "./pages/pharmacy/Request";
import Customers from "./pages/pharmacy/Customers";
import { pharmacyNav } from "./pages/pharmacy/_nav";

import TrackOrder from "./pages/shared/TrackOrder";
import VerifyDrug from "./pages/shared/VerifyDrug";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <SupplyChainProvider>
        <HotToaster position="top-right" toastOptions={{
          style: {
            background: "hsl(230 14% 14%)",
            color: "hsl(0 0% 88%)",
            border: "1px solid hsl(232 14% 20%)",
          },
        }} />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/manufacturer-login" element={<Login role="manufacturer" />} />
            <Route path="/distributor-login" element={<Login role="distributor" />} />
            <Route path="/pharmacy-login" element={<Login role="pharmacy" />} />

            {/* Manufacturer */}
            <Route path="/admin/manufacturer" element={<ProtectedRoute role="manufacturer"><ManufacturerDashboard /></ProtectedRoute>} />
            <Route path="/admin/requests" element={<ProtectedRoute role="manufacturer"><DistributorRequests /></ProtectedRoute>} />
            <Route path="/admin/distributor" element={<ProtectedRoute role="manufacturer"><DistributorManagement /></ProtectedRoute>} />
            <Route path="/admin/pharmacy" element={<ProtectedRoute role="manufacturer"><PharmacyManagement /></ProtectedRoute>} />

            {/* Distributor */}
            <Route path="/user/distributor" element={<Navigate to="/user/distributor/orders" replace />} />
            <Route path="/user/distributor/orders" element={<ProtectedRoute role="distributor"><DistributorOrders /></ProtectedRoute>} />
            <Route path="/user/distributor/request" element={<ProtectedRoute role="distributor"><RequestMedicine /></ProtectedRoute>} />
            <Route path="/user/distributor/pharmacy-orders" element={<ProtectedRoute role="distributor"><PharmacyOrders /></ProtectedRoute>} />
            <Route path="/user/distributor/pharmacies" element={<ProtectedRoute role="distributor"><MyPharmacies /></ProtectedRoute>} />
            <Route path="/user/distributor/track-order" element={<ProtectedRoute role="distributor"><TrackOrder navItems={distributorNav} accent="Distributor" /></ProtectedRoute>} />
            <Route path="/user/distributor/verify" element={<ProtectedRoute role="distributor"><VerifyDrug navItems={distributorNav} accent="Distributor" /></ProtectedRoute>} />

            {/* Pharmacy */}
            <Route path="/user/pharmacy" element={<Navigate to="/user/pharmacy/inventory" replace />} />
            <Route path="/user/pharmacy/inventory" element={<ProtectedRoute role="pharmacy"><PharmacyInventory /></ProtectedRoute>} />
            <Route path="/user/pharmacy/request" element={<ProtectedRoute role="pharmacy"><PharmacyRequest /></ProtectedRoute>} />
            <Route path="/user/pharmacy/customers" element={<ProtectedRoute role="pharmacy"><Customers /></ProtectedRoute>} />
            <Route path="/user/pharmacy/track-order" element={<ProtectedRoute role="pharmacy"><TrackOrder navItems={pharmacyNav} accent="Pharmacy" /></ProtectedRoute>} />
            <Route path="/user/pharmacy/verify" element={<ProtectedRoute role="pharmacy"><VerifyDrug navItems={pharmacyNav} accent="Pharmacy" /></ProtectedRoute>} />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </SupplyChainProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
