import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { ethers } from "ethers";
import { config } from "../config/env.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const abiPath = path.resolve(__dirname, "../../../src/utils/contractABI.json");
const contractABI = JSON.parse(fs.readFileSync(abiPath, "utf8").replace(/^\uFEFF/, ""));

export function createBlockchainService(providerOverride = null) {
  const provider = providerOverride || new ethers.JsonRpcProvider(config.rpcUrl);
  const contract = new ethers.Contract(config.contractAddress, contractABI, provider);

  return {
    provider,
    contract,
    async getRole(address) {
      const role = await contract.getRole(address);
      return Number(role);
    },
    async getSale(saleId) {
      const s = await contract.getSale(BigInt(saleId));
      return {
        saleId: Number(s.saleId ?? s[0]),
        batchId: s.batchId ?? s[1],
        pharmacy: s.pharmacy ?? s[2],
        customer: s.customer ?? s[3],
        quantity: Number(s.quantity ?? s[4]),
        timestamp: Number(s.timestamp ?? s[5]),
      };
    },
  };
}
