import { describe, it, expect } from "vitest";
import { applyCustomerPurchase } from "@/utils/customerPurchase";

const DEAD_ADDR = "0x000000000000000000000000000000000000dEaD";
const ZERO_ADDR = "0x0000000000000000000000000000000000000000";
const VALID_ADDR = "0x3333333333333333333333333333333333333333";

function makeCustomers() {
  return [
    { id: "c-karthi", name: "Karthi", walletAddress: DEAD_ADDR, purchaseHistory: Array(7).fill({ saleId: "1" }) },
    { id: "c-suren", name: "Suren", walletAddress: DEAD_ADDR, purchaseHistory: Array(6).fill({ saleId: "2" }) },
    { id: "c-valid", name: "ValidCust", walletAddress: VALID_ADDR, purchaseHistory: [] },
  ];
}

const samplePurchase = { saleId: "10", batchId: "BATCH_1", quantity: 1 };

describe("Phase 2H-AB: applyCustomerPurchase Pure Unit Tests", () => {
  it("1. Karthi ID match updates only Karthi (7 -> 8); Suren remains 6", () => {
    const next = applyCustomerPurchase(makeCustomers(), {
      customerId: "c-karthi",
      customerAddress: DEAD_ADDR,
      newPurchase: samplePurchase,
    });
    expect(next.find((c) => c.id === "c-karthi")?.purchaseHistory.length).toBe(8);
    expect(next.find((c) => c.id === "c-suren")?.purchaseHistory.length).toBe(6);
  });

  it("2. Suren ID match updates only Suren (6 -> 7); Karthi remains 7", () => {
    const next = applyCustomerPurchase(makeCustomers(), {
      customerId: "c-suren",
      customerAddress: DEAD_ADDR,
      newPurchase: samplePurchase,
    });
    expect(next.find((c) => c.id === "c-suren")?.purchaseHistory.length).toBe(7);
    expect(next.find((c) => c.id === "c-karthi")?.purchaseHistory.length).toBe(7);
  });

  it("3. Shared dead-address placeholders: ID selects only intended customer", () => {
    const next = applyCustomerPurchase(makeCustomers(), {
      customerId: "c-suren",
      customerAddress: DEAD_ADDR,
      newPurchase: samplePurchase,
    });
    expect(next[0].purchaseHistory.length).toBe(7);
    expect(next[1].purchaseHistory.length).toBe(7);
  });

  it("4. Missing customerId + dead address updates nobody", () => {
    const next = applyCustomerPurchase(makeCustomers(), {
      customerAddress: DEAD_ADDR,
      newPurchase: samplePurchase,
    });
    expect(next[0].purchaseHistory.length).toBe(7);
    expect(next[1].purchaseHistory.length).toBe(6);
  });

  it("5. Missing customerId + zero address updates nobody", () => {
    const customers = [
      { id: "c-zero", name: "Zero", walletAddress: ZERO_ADDR, purchaseHistory: [] },
    ];
    const next = applyCustomerPurchase(customers, {
      customerAddress: ZERO_ADDR,
      newPurchase: samplePurchase,
    });
    expect(next[0].purchaseHistory.length).toBe(0);
  });

  it("6. customerId takes priority over wallet fallback", () => {
    const next = applyCustomerPurchase(makeCustomers(), {
      customerId: "c-karthi",
      customerAddress: VALID_ADDR,
      newPurchase: samplePurchase,
    });
    expect(next.find((c) => c.id === "c-karthi")?.purchaseHistory.length).toBe(8);
    expect(next.find((c) => c.id === "c-valid")?.purchaseHistory.length).toBe(0);
  });

  it("7. Valid wallet fallback works only when customerId is absent", () => {
    const next = applyCustomerPurchase(makeCustomers(), {
      customerAddress: VALID_ADDR,
      newPurchase: samplePurchase,
    });
    expect(next.find((c) => c.id === "c-valid")?.purchaseHistory.length).toBe(1);
    expect(next.find((c) => c.id === "c-karthi")?.purchaseHistory.length).toBe(7);
  });

  it("8. Unknown customerId updates nobody even if wallet matches", () => {
    const next = applyCustomerPurchase(makeCustomers(), {
      customerId: "c-unknown",
      customerAddress: VALID_ADDR,
      newPurchase: samplePurchase,
    });
    expect(next.find((c) => c.id === "c-valid")?.purchaseHistory.length).toBe(0);
  });

  it("9. Input data is not mutated", () => {
    const original = makeCustomers();
    const snapshot = JSON.stringify(original);
    applyCustomerPurchase(original, {
      customerId: "c-karthi",
      customerAddress: DEAD_ADDR,
      newPurchase: samplePurchase,
    });
    expect(JSON.stringify(original)).toBe(snapshot);
  });
});
