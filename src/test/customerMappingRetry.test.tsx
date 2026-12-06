import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import React from "react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "@/context/AuthContext";
import { SupplyChainProvider, useSupplyChain } from "@/context/SupplyChainContext";

const mockSignMessage = vi.fn();
const mockGetSigner = vi.fn();
const mockGetNetwork = vi.fn();
const mockContractSellToCustomer = vi.fn();
const mockContractGetSale = vi.fn();
const mockParseLog = vi.fn();

vi.mock("ethers", async () => {
  const actual = await vi.importActual<typeof import("ethers")>("ethers");
  return {
    ...actual,
    ethers: {
      ...actual.ethers,
      BrowserProvider: vi.fn().mockImplementation(() => ({
        send: vi.fn().mockResolvedValue(["0xPharmacy00000000000000000000000000000001"]),
        getNetwork: mockGetNetwork,
        getSigner: mockGetSigner,
        getCode: vi.fn().mockResolvedValue("0x1234"),
      })),
      Contract: vi.fn().mockImplementation(() => ({
        getRole: vi.fn().mockResolvedValue(3n),
        admin: vi.fn().mockResolvedValue("0xAdmin0000000000000000000000000000000001"),
        drugCounter: vi.fn().mockResolvedValue(0n),
        batchCounter: vi.fn().mockResolvedValue(0n),
        distributorRequestCounter: vi.fn().mockResolvedValue(0n),
        pharmacyRequestCounter: vi.fn().mockResolvedValue(0n),
        shipmentCounter: vi.fn().mockResolvedValue(0n),
        sellToCustomer: mockContractSellToCustomer,
        getSale: mockContractGetSale,
        runner: { getAddress: vi.fn().mockResolvedValue("0xPharmacy00000000000000000000000000000001") },
        interface: { parseLog: mockParseLog },
      })),
    },
  };
});

function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <MemoryRouter>
      <AuthProvider>
        <SupplyChainProvider>{children}</SupplyChainProvider>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe("Customer Mapping & Retry Flow (Phase 2H-AM)", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    (window as any).ethereum = {
      request: vi.fn().mockResolvedValue(["0xPharmacy00000000000000000000000000000001"]),
      on: vi.fn(),
      removeListener: vi.fn(),
    };
    mockGetNetwork.mockResolvedValue({ chainId: 1337n });
    mockSignMessage.mockResolvedValue("0xsignednonce");
    mockGetSigner.mockResolvedValue({ signMessage: mockSignMessage });
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("1-5. Exposes mapSaleCustomerWithBackend, completes nonce->JWT->map, and handles auth/network/validation errors", async () => {
    const fetchMock = vi.fn()
      // 1st call: nonce
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ nonce: "n-123", message: "Sign n-123" }),
      })
      // 2nd call: verify
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ token: "jwt-abc" }),
      })
      // 3rd call: map
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ saleId: "7", publicConsent: false }),
      })
      // Auth rejection
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ error: "Invalid token" }),
      })
      // Network/CORS failure
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      // Validation failure (after re-auth)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ nonce: "n-456", message: "Sign n-456" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ token: "jwt-def" }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({ error: "displayName is required" }),
      });

    global.fetch = fetchMock as any;

    const { result } = renderHook(() => useSupplyChain(), { wrapper });
    expect(typeof result.current.mapSaleCustomerWithBackend).toBe("function");

    await act(async () => {
      await result.current.connectWallet(true);
    });

    // Success with publicConsent: false
    let res: any;
    await act(async () => {
      res = await result.current.mapSaleCustomerWithBackend({
        saleId: "7",
        displayName: "Sanjay",
        publicConsent: false,
      });
    });
    expect(res.ok).toBe(true);
    const mapCallBody = JSON.parse(fetchMock.mock.calls[2][1].body);
    expect(mapCallBody.publicConsent).toBe(false);

    // Auth rejection
    await act(async () => {
      res = await result.current.mapSaleCustomerWithBackend({
        saleId: "7",
        displayName: "Sanjay",
        publicConsent: false,
      });
    });
    expect(res.ok).toBe(false);
    expect(res.error).toContain("Invalid token");

    // Network/CORS failure
    await act(async () => {
      res = await result.current.mapSaleCustomerWithBackend({
        saleId: "7",
        displayName: "Sanjay",
        publicConsent: false,
      });
    });
    expect(res.ok).toBe(false);
    expect(res.error).toContain("Failed to fetch");

    // Validation failure
    await act(async () => {
      res = await result.current.mapSaleCustomerWithBackend({
        saleId: "7",
        displayName: "Sanjay",
        publicConsent: false,
      });
    });
    expect(res.ok).toBe(false);
    expect(res.error).toContain("displayName is required");
  });

  it("6-10. Normal sale returns mapping pending on failure, and retry maps without calling contract.sellToCustomer", async () => {
    const fetchMock = vi.fn()
      // Initial sale mapping fails with network error
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      // Retry succeeds
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ nonce: "n-789", message: "Sign n-789" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ token: "jwt-ghi" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ saleId: "12", publicConsent: false }),
      });

    global.fetch = fetchMock as any;

    mockContractSellToCustomer.mockResolvedValue({
      wait: vi.fn().mockResolvedValue({
        status: 1,
        hash: "0xtxhash12",
        logs: [{ address: undefined }],
      }),
    });
    mockParseLog.mockReturnValue({
      name: "DrugSold",
      args: {
        saleId: 12n,
        batchId: "BATCH-1",
        pharmacy: "0xPharmacy00000000000000000000000000000001",
        customer: "0x000000000000000000000000000000000000dEaD",
        quantity: 2n,
      },
    });
    mockContractGetSale.mockResolvedValue({ saleId: 12n });

    const { result } = renderHook(() => useSupplyChain(), { wrapper });
    await act(async () => {
      await result.current.connectWallet(true);
    });

    let saleRes: any;
    await act(async () => {
      saleRes = await result.current.sellToCustomer({
        batchId: "BATCH-1",
        drugId: "1",
        quantity: 2,
        customerAddress: "0x000000000000000000000000000000000000dEaD",
        customerId: "cust-1",
        customerName: "Sanjay",
        publicConsent: false,
      });
    });

    expect(saleRes.ok).toBe(true);
    expect(saleRes.saleId).toBe("12");
    expect(saleRes.hash).toBe("0xtxhash12");
    expect(saleRes.mappingOk).toBe(false);
    expect(saleRes.mappingError).toContain("Failed to fetch");
    expect(mockContractSellToCustomer).toHaveBeenCalledTimes(1);

    // Retry mapping only
    let retryRes: any;
    await act(async () => {
      retryRes = await result.current.mapSaleCustomerWithBackend({
        saleId: saleRes.saleId,
        displayName: "Sanjay",
        publicConsent: false,
      });
    });

    expect(retryRes.ok).toBe(true);
    expect(mockContractSellToCustomer).toHaveBeenCalledTimes(1);
  });
});
