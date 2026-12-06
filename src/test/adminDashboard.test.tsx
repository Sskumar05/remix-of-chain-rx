import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ProtectedRoute from "@/components/layout/ProtectedRoute";
import RoleManagement from "@/pages/admin/RoleManagement";

const mockLogout = vi.fn();
const mockAssignRole = vi.fn().mockResolvedValue({ ok: true });
const mockRevokeRole = vi.fn().mockResolvedValue({ ok: true });
const mockGetRoleForAddress = vi.fn().mockResolvedValue(0);

let mockUser: any = null;
let mockChainState: any = {
  account: null,
  role: null,
  isAdmin: false,
  adminAddress: null,
  assignRoleOnChain: mockAssignRole,
  revokeRoleOnChain: mockRevokeRole,
  getRoleForAddress: mockGetRoleForAddress,
};

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({ user: mockUser, logout: mockLogout }),
}));

vi.mock("@/context/SupplyChainContext", () => ({
  useSupplyChain: () => mockChainState,
}));

vi.mock("@/components/SplashScreen", () => ({
  default: () => <div>Splash</div>,
}));

vi.mock("@/components/layout/DashboardLayout", () => ({
  default: ({ children, title }: any) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}));

function renderAdminRoute() {
  return render(
    <MemoryRouter initialEntries={["/admin/dashboard"]}>
      <Routes>
        <Route path="/" element={<div>Home Page</div>} />
        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute role="admin">
              <div>Admin Dashboard Content</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

describe("Admin Authentication & Dashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.setItem("splash_shown", "true");
    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  it("1. Contract Admin can access Admin routes even when getRole() returns 0", () => {
    mockUser = { role: "admin", address: "0xADMIN1" };
    mockChainState = { ...mockChainState, account: "0xADMIN1", role: 0, isAdmin: true };
    renderAdminRoute();
    expect(screen.getByText("Admin Dashboard Content")).toBeInTheDocument();
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it("2. Unregistered non-Admin wallet cannot access Admin routes", () => {
    mockUser = { role: "admin", address: "0xUSER1" };
    mockChainState = { ...mockChainState, account: "0xUSER1", role: 0, isAdmin: false };
    renderAdminRoute();
    expect(screen.getByText("Home Page")).toBeInTheDocument();
    expect(mockLogout).toHaveBeenCalled();
  });

  it("3-5. Manufacturer, Distributor, and Pharmacy cannot access Admin routes", () => {
    for (const [rName, rId] of [
      ["manufacturer", 1],
      ["distributor", 2],
      ["pharmacy", 3],
    ] as const) {
      vi.clearAllMocks();
      mockUser = { role: rName, address: "0xPARTICIPANT" };
      mockChainState = { ...mockChainState, account: "0xPARTICIPANT", role: rId, isAdmin: false };
      const { unmount } = renderAdminRoute();
      expect(screen.queryByText("Admin Dashboard Content")).not.toBeInTheDocument();
      unmount();
    }
  });

  it("6. Wallet disconnect removes Admin access", () => {
    mockUser = { role: "admin", address: "0xADMIN1" };
    mockChainState = { ...mockChainState, account: null, role: null, isAdmin: false };
    renderAdminRoute();
    expect(screen.getByText("Home Page")).toBeInTheDocument();
    expect(mockLogout).toHaveBeenCalled();
  });

  it("7. RoleManagement sends no transactions on load and calls assignRoleOnChain on confirm", async () => {
    mockChainState = { ...mockChainState, account: "0xADMIN1", role: 0, isAdmin: true };
    render(
      <MemoryRouter>
        <RoleManagement />
      </MemoryRouter>
    );

    expect(mockAssignRole).not.toHaveBeenCalled();
    expect(mockRevokeRole).not.toHaveBeenCalled();

    const input = screen.getByPlaceholderText("0x...");
    fireEvent.change(input, { target: { value: "0x1111111111111111111111111111111111111111" } });
    fireEvent.click(screen.getByRole("button", { name: /Assign Role/i }));

    expect(mockAssignRole).toHaveBeenCalledWith("0x1111111111111111111111111111111111111111", 1);
  });
});
