const DEAD_ADDRESS = "0x000000000000000000000000000000000000dead";
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

export function applyCustomerPurchase(customers, { customerId, customerAddress, newPurchase }) {
  if (!Array.isArray(customers)) return [];

  const normalizedAddr = typeof customerAddress === "string" ? customerAddress.trim().toLowerCase() : "";
  const isValidFallbackAddr =
    Boolean(normalizedAddr) && normalizedAddr !== DEAD_ADDRESS && normalizedAddr !== ZERO_ADDRESS;

  let matched = false;
  return customers.map((c) => {
    if (matched) return c;

    const isMatch = customerId
      ? c.id === customerId
      : Boolean(isValidFallbackAddr && c.walletAddress?.trim().toLowerCase() === normalizedAddr);

    if (!isMatch) return c;

    matched = true;
    return {
      ...c,
      purchaseHistory: [newPurchase, ...(c.purchaseHistory || [])],
    };
  });
}
