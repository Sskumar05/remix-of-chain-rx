const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  console.log("Deploying DrugSupplyChain...");

  const DrugSupplyChain = await hre.ethers.getContractFactory("DrugSupplyChain");
  const contract = await DrugSupplyChain.deploy();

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
  process.exitCode = 1;
});
