import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ProtectedRoute from "@/components/layout/ProtectedRoute";
import { SupplyChainProvider, useSupplyChain } from "@/context/SupplyChainContext";

// Mock AuthContext
const mockLogout = vi.fn();
let mockUser: any = null;

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({ user: mockUser, logout: mockLogout }),
  AuthProvider: ({ children }: any) => children,
}));

// Mock SplashScreen so ProtectedRoute renders children immediately
vi.mock("@/components/SplashScreen", () => ({
  default: () => <div>Splash</div>,
}));

// Controlled mock for SupplyChainContext in ProtectedRoute tests
let mockChainState: any = { account: null, role: null };

vi.mock("@/context/SupplyChainContext", async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    useSupplyChain: () => mockChainState,
  };
});

function renderProtected(requiredRole = "manufacturer") {
  return render(
    <MemoryRouter initialEntries={["/protected"]}>
      <Routes>
        <Route path="/" element={<div>Home Page</div>} />
        <Route
          path="/protected"
          element={
            <ProtectedRoute role={requiredRole}>
              <div>Protected Content</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

describe("ProtectedRoute Security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.setItem("splash_shown", "true");
    mockUser = { role: "manufacturer", address: "0xAAA111" };
    mockChainState = { account: "0xAAA111", role: 1 };
  });

  it("1. Rejects null account", () => {
    mockChainState = { account: null, role: 1 };
    renderProtected("manufacturer");
    expect(screen.getByText("Home Page")).toBeInTheDocument();
    expect(mockLogout).toHaveBeenCalled();
  });

  it("2. Rejects null/unresolved live role", () => {
    mockChainState = { account: "0xAAA111", role: null };
    renderProtected("manufacturer");
    expect(screen.getByText("Home Page")).toBeInTheDocument();
    expect(mockLogout).toHaveBeenCalled();
  });

  it("3. Rejects Role.None (0)", () => {
    mockChainState = { account: "0xAAA111", role: 0 };
    renderProtected("manufacturer");
    expect(screen.getByText("Home Page")).toBeInTheDocument();
    expect(mockLogout).toHaveBeenCalled();
  });

  it("4. Rejects account mismatch (case-insensitive)", () => {
    mockChainState = { account: "0xBBB222", role: 1 };
    renderProtected("manufacturer");
    expect(screen.getByText("Home Page")).toBeInTheDocument();
    expect(mockLogout).toHaveBeenCalled();
  });

  it("5. Rejects role mismatch", () => {
    mockChainState = { account: "0xAAA111", role: 2 }; // Distributor on-chain, Manufacturer in session
    renderProtected("manufacturer");
    expect(screen.getByText("Home Page")).toBeInTheDocument();
    expect(mockLogout).toHaveBeenCalled();
  });

  it("6. Allows authenticated user with matching wallet and live role", () => {
    mockUser = { role: "manufacturer", address: "0xaaa111" };
    mockChainState = { account: "0xAAA111", role: 1 };
    renderProtected("manufacturer");
    expect(screen.getByText("Protected Content")).toBeInTheDocument();
    expect(mockLogout).not.toHaveBeenCalled();
  });
});

describe("SupplyChainContext Race Condition & Event Invalidation", () => {
  let listeners: Record<string, Function[]> = {};

  beforeEach(() => {
    vi.clearAllMocks();
    listeners = {};
    (window as any).ethereum = {
      request: vi.fn().mockResolvedValue([]),
      on: vi.fn((event: string, cb: Function) => {
        listeners[event] = listeners[event] || [];
        listeners[event].push(cb);
      }),
      removeListener: vi.fn((event: string, cb: Function) => {
        listeners[event] = (listeners[event] || []).filter((fn) => fn !== cb);
      }),
    };
  });

  it("7. Registers and cleans up accountsChanged and chainChanged listeners", () => {
    const { unmount } = render(
      <SupplyChainProvider>
        <div>App</div>
      </SupplyChainProvider>
    );
    expect(listeners["accountsChanged"]?.length).toBe(1);
    expect(listeners["chainChanged"]?.length).toBe(1);

    unmount();
    expect(listeners["accountsChanged"]?.length).toBe(0);
    expect(listeners["chainChanged"]?.length).toBe(0);
  });

  it("8. Account change, chain change, and disconnect call logout() immediately", async () => {
    render(
      <SupplyChainProvider>
        <div>App</div>
      </SupplyChainProvider>
    );

    await act(async () => {
      listeners["accountsChanged"][0]([]);
    });
    expect(mockLogout).toHaveBeenCalledTimes(1);

    await act(async () => {
      listeners["chainChanged"][0]("0x539");
    });
    expect(mockLogout).toHaveBeenCalled();
  });
});
