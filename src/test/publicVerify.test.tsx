import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { verifyBatchOnChain } from "@/utils/publicVerify";
import VerifyDrug from "@/pages/shared/VerifyDrug";

const mockGetNetwork = vi.fn();
const mockGetCode = vi.fn();
const mockVerifyDrug = vi.fn();
const mockGetDrugHistory = vi.fn();

vi.mock("ethers", () => ({
  ethers: {
    JsonRpcProvider: vi.fn(function () {
      return {
        getNetwork: mockGetNetwork,
        getCode: mockGetCode,
      };
    }),
    Contract: vi.fn(function () {
      return {
        verifyDrug: mockVerifyDrug,
        getDrugHistory: mockGetDrugHistory,
      };
    }),
  },
}));

describe("Public Blockchain Verification (publicVerify + VerifyDrug)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete (window as any).ethereum; // Ensure no MetaMask
    mockGetNetwork.mockResolvedValue({ chainId: 1337n });
    mockGetCode.mockResolvedValue("0x60806040");
  });

  it("1. Valid Drug ID returns authentic contract response", async () => {
    mockVerifyDrug.mockResolvedValue([
      true,
      "0x1111111111111111111111111111111111111111",
      "Amoxicillin",
      100n,
      60n,
      "2026-01-01",
      "2028-01-01",
      "QmHash",
    ]);
    mockGetDrugHistory.mockResolvedValue([[], []]);

    const res = await verifyBatchOnChain("BATCH_1");
    expect(res.status).toBe("verified");
    expect(res.authentic).toBe(true);
    expect(res.manufacturerBatch?.drugName).toBe("Amoxicillin");
    expect(res.manufacturerBatch?.totalQuantity).toBe(100);
    expect(res.manufacturerBatch?.quantity).toBe(60);
  });

  it("2. Unknown Drug ID returns not_found", async () => {
    mockVerifyDrug.mockResolvedValue([false, "0x0000000000000000000000000000000000000000", "", 0n, 0n, "", "", ""]);
    const res = await verifyBatchOnChain("BATCH_UNKNOWN");
    expect(res.status).toBe("not_found");
    expect(res.authentic).toBe(false);
  });

  it("3. Invalid empty input is rejected safely", async () => {
    const res = await verifyBatchOnChain("   ");
    expect(res.status).toBe("invalid");
    expect(res.authentic).toBe(false);
    expect(mockGetNetwork).not.toHaveBeenCalled();
  });

  it("4. RPC failure returns error and never authentic", async () => {
    mockGetNetwork.mockRejectedValue(new Error("ECONNREFUSED"));
    const res = await verifyBatchOnChain("BATCH_1");
    expect(res.status).toBe("error");
    expect(res.authentic).toBe(false);
  });

  it("5. Wrong chain ID is rejected", async () => {
    mockGetNetwork.mockResolvedValue({ chainId: 9999n });
    const res = await verifyBatchOnChain("BATCH_1");
    expect(res.status).toBe("error");
    expect(res.authentic).toBe(false);
    expect(res.error).toMatch(/chain ID/i);
  });

  it("6. Missing contract bytecode is handled", async () => {
    mockGetCode.mockResolvedValue("0x");
    const res = await verifyBatchOnChain("BATCH_1");
    expect(res.status).toBe("error");
    expect(res.authentic).toBe(false);
    expect(res.error).toMatch(/not deployed/i);
  });

  it("7. Shipment and sale history are mapped from contract response", async () => {
    mockVerifyDrug.mockResolvedValue([true, "0x1111", "Paracetamol", 50n, 10n, "2026-01-01", "2028-01-01", ""]);
    mockGetDrugHistory.mockResolvedValue([
      [[1n, "SHIP_1", "BATCH_1", "Paracetamol", 40n, "0x1111", "0x2222", 2n, "Hub", 1700000000n]],
      [[1n, "BATCH_1", "0x3333", "0x4444", 5n, 1700000100n, "QmRx", "QR1"]],
    ]);

    const res = await verifyBatchOnChain("BATCH_1");
    expect(res.shipments?.length).toBe(1);
    expect(res.shipments?.[0].shipmentRef).toBe("SHIP_1");
    expect(res.sales?.length).toBe(1);
    expect(res.sales?.[0].quantity).toBe(5);
  });

  it("8 & 9. VerifyDrug renders without MetaMask or AuthContext", async () => {
    mockVerifyDrug.mockResolvedValue([true, "0x1111", "Ibuprofen", 100n, 100n, "2026-01-01", "2028-01-01", ""]);
    mockGetDrugHistory.mockResolvedValue([[], []]);

    render(
      <MemoryRouter initialEntries={["/verify/BATCH_PUBLIC"]}>
        <Routes>
          <Route path="/verify/:batchId" element={<VerifyDrug />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Authentic Record")).toBeInTheDocument();
    });
    expect(screen.getByText("Ibuprofen")).toBeInTheDocument();
  });

  it("10. Stale async lookup cannot overwrite a newer Drug ID result", async () => {
    let resolveFirst!: (val: any) => void;
    const firstPromise = new Promise((res) => {
      resolveFirst = res;
    });

    mockVerifyDrug
      .mockImplementationOnce(() => firstPromise)
      .mockResolvedValueOnce([true, "0x1111", "NewDrug", 10n, 10n, "2026-01-01", "2028-01-01", ""]);
    mockGetDrugHistory.mockResolvedValue([[], []]);

    render(
      <MemoryRouter initialEntries={["/verify"]}>
        <Routes>
          <Route path="/verify" element={<VerifyDrug />} />
        </Routes>
      </MemoryRouter>
    );

    const input = screen.getByPlaceholderText("Enter Batch ID from your bill...");
    const btn = screen.getByRole("button", { name: /verify/i });

    // Start Search 1 (slow)
    fireEvent.change(input, { target: { value: "BATCH_OLD" } });
    fireEvent.click(btn);

    // Start Search 2 (fast)
    fireEvent.change(input, { target: { value: "BATCH_NEW" } });
    fireEvent.click(btn);

    await waitFor(() => {
      expect(screen.getByText("NewDrug")).toBeInTheDocument();
    });

    // Resolve Search 1 afterward
    await act(async () => {
      resolveFirst([true, "0x1111", "OldDrug", 10n, 10n, "2026-01-01", "2028-01-01", ""]);
    });

    expect(screen.getByText("NewDrug")).toBeInTheDocument();
    expect(screen.queryByText("OldDrug")).not.toBeInTheDocument();
  });

  it("11. Empty history is handled cleanly", async () => {
    mockVerifyDrug.mockResolvedValue([true, "0x1111", "Aspirin", 20n, 20n, "2026-01-01", "2028-01-01", ""]);
    mockGetDrugHistory.mockResolvedValue([[], []]);

    const res = await verifyBatchOnChain("BATCH_EMPTY_HIST");
    expect(res.status).toBe("verified");
    expect(res.shipments).toEqual([]);
    expect(res.sales).toEqual([]);
  });
});
