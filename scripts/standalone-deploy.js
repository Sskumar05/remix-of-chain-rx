import { ethers } from "ethers";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  const provider = new ethers.JsonRpcProvider("http://127.0.0.1:7545");
  
  // Use the first account from Ganache
  const signer = await provider.getSigner(0);
  console.log("Deploying with account:", await signer.getAddress());

  const artifactPath = path.join(__dirname, "..", "artifacts", "contracts", "DrugSupplyChain.sol", "DrugSupplyChain.json");
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));

  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, signer);
  console.log("Deploying DrugSupplyChain...");
  const contract = await factory.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log("DrugSupplyChain deployed to:", address);

  // Update .env file
  const envPath = path.join(__dirname, "..", ".env");
  let envContent = fs.readFileSync(envPath, "utf8");
  
  if (envContent.includes("VITE_CONTRACT_ADDRESS=")) {
    envContent = envContent.replace(/VITE_CONTRACT_ADDRESS=.*/, `VITE_CONTRACT_ADDRESS=${address}`);
  } else {
    envContent += `\nVITE_CONTRACT_ADDRESS=${address}`;
  }
  
  fs.writeFileSync(envPath, envContent);
  console.log("Updated .env with new contract address.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
