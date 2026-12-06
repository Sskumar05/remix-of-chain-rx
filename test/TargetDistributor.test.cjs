const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("DrugSupplyChain - Target Distributor Authorization (Gate A)", function () {
  let contract;
  let admin, mfg, dist1, dist2, pharm1, other;

  beforeEach(async function () {
    [admin, mfg, dist1, dist2, pharm1, other] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("DrugSupplyChain");
    contract = await Factory.deploy();
    await contract.waitForDeployment();

    await contract.connect(admin).setRole(mfg.address, 1);
    await contract.connect(admin).setRole(dist1.address, 2);
    await contract.connect(admin).setRole(dist2.address, 2);
    await contract.connect(admin).setRole(pharm1.address, 3);

    await contract.connect(mfg).registerBatch("Paracetamol", 100, "2026-01-01", "2028-01-01", "ipfs://para");
    await contract.connect(mfg).registerBatch("Amoxicillin", 50, "2026-01-01", "2028-01-01", "ipfs://amox");
    const [paraBatchId, amoxBatchId] = await contract.getAllBatchIds();

    // Transfer 40 Paracetamol to dist1
    await contract.connect(dist1).requestFromManufacturer("Paracetamol", 40, paraBatchId);
    await contract.connect(mfg).approveDistributorRequest(1);
    await contract.connect(mfg).shipToDistributor(1, paraBatchId, 40, "Hub");
    await contract.connect(dist1).receiveShipment(1, "Dist1 Warehouse");
  });

  describe("A. Pharmacy Request Creation", function () {
    it("stores targetDistributor, rejects zero/non-distributor/non-pharmacy/zero-qty", async function () {
      await contract.connect(pharm1).requestFromDistributor(dist1.address, "Paracetamol", 15);
      const req = await contract.getPharmacyRequest(1);
      expect(req.targetDistributor).to.equal(dist1.address);
      expect(req.requester).to.equal(pharm1.address);
      expect(req.quantity).to.equal(15n);

      await expect(
        contract.connect(pharm1).requestFromDistributor(ethers.ZeroAddress, "Paracetamol", 10)
      ).to.be.revertedWith("Invalid dist");

      await expect(
        contract.connect(pharm1).requestFromDistributor(other.address, "Paracetamol", 10)
      ).to.be.revertedWith("Not dist");

      await expect(
        contract.connect(other).requestFromDistributor(dist1.address, "Paracetamol", 10)
      ).to.be.reverted;

      await expect(
        contract.connect(pharm1).requestFromDistributor(dist1.address, "Paracetamol", 0)
      ).to.be.revertedWith("Qty > 0");
    });
  });

  describe("B. Request Approval", function () {
    it("allows only targetDistributor to approve pending request", async function () {
      await contract.connect(pharm1).requestFromDistributor(dist1.address, "Paracetamol", 15);

      await expect(contract.connect(dist2).approvePharmacyRequest(1)).to.be.revertedWith("Not target dist");
      await expect(contract.connect(other).approvePharmacyRequest(1)).to.be.reverted;

      await contract.connect(dist1).approvePharmacyRequest(1);
      const req = await contract.getPharmacyRequest(1);
      expect(req.status).to.equal(1n); // Approved

      await expect(contract.connect(dist1).approvePharmacyRequest(1)).to.be.revertedWith("Not pending");
    });
  });

  describe("C. Pharmacy Shipment & Inventory Integrity", function () {
    it("enforces targetDistributor, status, qty, medicine match, single deduction, and receipt credit", async function () {
      const [paraBatchId, amoxBatchId] = await contract.getAllBatchIds();
      await contract.connect(pharm1).requestFromDistributor(dist1.address, "Paracetamol", 15);

      // Pending request cannot be shipped
      await expect(
        contract.connect(dist1).shipToPharmacy(1, paraBatchId, 15, "Dock")
      ).to.be.revertedWith("Not approved");

      await contract.connect(dist1).approvePharmacyRequest(1);

      // Wrong distributor cannot ship
      await expect(
        contract.connect(dist2).shipToPharmacy(1, paraBatchId, 15, "Dock")
      ).to.be.revertedWith("Not target dist");

      // Zero quantity rejected
      await expect(
        contract.connect(dist1).shipToPharmacy(1, paraBatchId, 0, "Dock")
      ).to.be.revertedWith("Bad qty");

      // Quantity above requested rejected
      await expect(
        contract.connect(dist1).shipToPharmacy(1, paraBatchId, 16, "Dock")
      ).to.be.revertedWith("Bad qty");

      // Wrong medicine batch rejected
      await expect(
        contract.connect(dist1).shipToPharmacy(1, amoxBatchId, 10, "Dock")
      ).to.be.revertedWith("Med mismatch");

      // Valid shipment
      await contract.connect(dist1).shipToPharmacy(1, paraBatchId, 15, "Dock");
      expect(await contract.distributorInventory(dist1.address, paraBatchId)).to.equal(25n);
      expect(await contract.pharmacyInventory(pharm1.address, paraBatchId)).to.equal(0n);

      // Duplicate shipment rejected
      await expect(
        contract.connect(dist1).shipToPharmacy(1, paraBatchId, 15, "Dock")
      ).to.be.revertedWith("Not approved");

      // Receipt credits pharmacy inventory
      await contract.connect(pharm1).receiveFromDistributor(2, "Pharmacy Store");
      expect(await contract.pharmacyInventory(pharm1.address, paraBatchId)).to.equal(15n);
    });
  });

  describe("D. Manufacturer Regression", function () {
    it("preserves manufacturer request with zero targetDistributor", async function () {
      const req = await contract.getDistributorRequest(1);
      expect(req.targetDistributor).to.equal(ethers.ZeroAddress);
      expect(req.status).to.equal(2n); // Shipped
    });
  });
});
