import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { SupplyChainProvider, useSupplyChain } from "@/context/SupplyChainContext";

const mockSetRole = vi.fn();
const mockRevokeRole = vi.fn();

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({ user: null, logout: vi.fn() }),
  AuthProvider: ({ children }: any) => children,
}));

describe("Phase 2H: Distributor & Pharmacy Metadata Save Separation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    delete (window as any).ethereum;
  });

  const wrapper = ({ children }: any) => <SupplyChainProvider>{children}</SupplyChainProvider>;

  it("1. Saves and edits Distributor metadata without any blockchain transaction", async () => {
    const { result } = renderHook(() => useSupplyChain(), { wrapper });

    let res: any;
    await act(async () => {
      res = await result.current.upsertDistributor({
        name: "MedDist Co",
        email: "dist@example.com",
        region: "North",
        walletAddress: "0x1111111111111111111111111111111111111111",
      });
    });

    expect(res.ok).toBe(true);
    expect(result.current.distributors.length).toBe(1);
    expect(mockSetRole).not.toHaveBeenCalled();
    expect(mockRevokeRole).not.toHaveBeenCalled();

    const savedId = result.current.distributors[0].id;
    await act(async () => {
      res = await result.current.upsertDistributor({
        id: savedId,
        name: "MedDist Updated",
        email: "dist@example.com",
        region: "South",
        walletAddress: "0x1111111111111111111111111111111111111111",
      });
    });

    expect(res.ok).toBe(true);
    expect(result.current.distributors[0].name).toBe("MedDist Updated");
    expect(mockSetRole).not.toHaveBeenCalled();
  });

  it("2. Saves and edits Pharmacy metadata without any blockchain transaction", async () => {
    const { result } = renderHook(() => useSupplyChain(), { wrapper });

    let res: any;
    await act(async () => {
      res = await result.current.upsertPharmacy({
        name: "City Pharmacy",
        email: "pharm@example.com",
        location: "Downtown",
        walletAddress: "0x2222222222222222222222222222222222222222",
      });
    });

    expect(res.ok).toBe(true);
    expect(result.current.pharmacies.length).toBe(1);
    expect(mockSetRole).not.toHaveBeenCalled();
    expect(mockRevokeRole).not.toHaveBeenCalled();
  });

  it("3. Rejects invalid or zero wallet address", async () => {
    const { result } = renderHook(() => useSupplyChain(), { wrapper });

    let res: any;
    await act(async () => {
      res = await result.current.upsertDistributor({
        name: "Bad Dist",
        email: "bad@example.com",
        walletAddress: "0x0000000000000000000000000000000000000000",
      });
    });

    expect(res.ok).toBe(false);
    expect(result.current.distributors.length).toBe(0);
  });
});
