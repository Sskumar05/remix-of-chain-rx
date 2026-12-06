import { ethers } from "ethers";
import CONTRACT_ABI from "@/utils/contractABI.json";

export async function verifyBatchOnChain(batchId) {
  const trimmed = typeof batchId === "string" ? batchId.trim() : "";
  if (!trimmed) {
    return { status: "invalid", authentic: false, error: "Please enter a valid Batch ID." };
  }

  const rpcUrl = import.meta.env.VITE_RPC_URL;
  const networkIdRaw = import.meta.env.VITE_NETWORK_ID;
  const contractAddress = import.meta.env.VITE_CONTRACT_ADDRESS;

  if (!rpcUrl || !networkIdRaw || !/^\d+$/.test(String(networkIdRaw)) || !contractAddress) {
    return { status: "error", authentic: false, error: "Verification service is not properly configured." };
  }

  try {
    const provider = new ethers.JsonRpcProvider(rpcUrl);
    const network = await provider.getNetwork();
    if (network.chainId !== BigInt(networkIdRaw)) {
      return { status: "error", authentic: false, error: "Connected blockchain network does not match expected chain ID." };
    }

    const code = await provider.getCode(contractAddress);
    if (!code || code === "0x" || code === "0x0") {
      return { status: "error", authentic: false, error: "Smart contract is not deployed on the configured network." };
    }

    const contract = new ethers.Contract(contractAddress, CONTRACT_ABI, provider);
    const res = await contract.verifyDrug(trimmed);

    const exists = Boolean(res.exists ?? res[0]);
    if (!exists) {
      return { status: "not_found", authentic: false };
    }

    const [shipmentsRaw, salesRaw] = await contract.getDrugHistory(trimmed);

    const manufacturerBatch = {
      batchId: trimmed,
      manufacturer: res.manufacturer ?? res[1],
      drugName: res.drugName ?? res[2],
      totalQuantity: Number(res.totalQuantity ?? res[3]),
      quantity: Number(res.remainingQuantity ?? res[4]),
      mfgDate: res.mfgDate ?? res[5],
      expiry: res.expiryDate ?? res[6],
      ipfsHash: res.ipfsHash ?? res[7],
    };

    const shipments = (shipmentsRaw || []).map((s) => ({
      shipmentId: Number(s.shipmentId ?? s[0]),
      shipmentRef: s.shipmentRef ?? s[1],
      sourceBatchId: s.sourceBatchId ?? s[2],
      drugName: s.drugName ?? s[3],
      quantity: Number(s.quantity ?? s[4]),
      from: s.from ?? s[5],
      to: s.to ?? s[6],
      status: Number(s.status ?? s[7]),
      location: s.currentLocation ?? s[8],
      timestamp: Number(s.timestamp ?? s[9]),
    }));

    let customerMap = new Map();
    const apiBase = import.meta.env.VITE_API_URL || "http://localhost:4000";
    try {
      const apiRes = await fetch(`${apiBase}/api/verify/${encodeURIComponent(trimmed)}/customers`);
      if (apiRes.ok) {
        const apiJson = await apiRes.json();
        for (const c of apiJson.customers || []) {
          customerMap.set(Number(c.saleId), c);
        }
      }
    } catch {
      // Backend unavailable; preserve blockchain verification
    }

    const sales = (salesRaw || []).map((sale) => {
      const saleId = Number(sale.saleId ?? sale[0]);
      const mapped = customerMap.get(saleId);
      return {
        saleId,
        batchId: sale.batchId ?? sale[1],
        pharmacy: sale.pharmacy ?? sale[2],
        customer: sale.customer ?? sale[3],
        quantity: Number(sale.quantity ?? sale[4]),
        timestamp: Number(sale.timestamp ?? sale[5]),
        prescriptionIPFS: sale.prescriptionIPFS ?? sale[6],
        qrCodeData: sale.qrCodeData ?? sale[7],
        customerDisplay: mapped?.customerDisplay || null,
        consentGranted: mapped?.consentGranted ?? false,
      };
    });

    return {
      status: "verified",
      authentic: true,
      manufacturerBatch,
      shipments,
      sales,
    };
  } catch (err) {
    console.error("Public verification error:", err);
    return { status: "error", authentic: false, error: "Unable to verify batch on the blockchain. Please try again later." };
  }
}
