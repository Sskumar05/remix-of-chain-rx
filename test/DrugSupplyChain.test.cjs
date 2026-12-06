const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("DrugSupplyChain Security & Workflow Tests", function () {
  const ROLE = {
    None: 0n,
    Manufacturer: 1n,
    Distributor: 2n,
    Pharmacy: 3n,
  };

  const SHIPMENT_STATUS = {
    Created: 0n,
    InTransit: 1n,
    Delivered: 2n,
  };

  async function deployFixture() {
    const [admin, manufacturer, manufacturer2, distributor, distributor2, pharmacy, customer, unregistered] =
      await ethers.getSigners();

    const DrugSupplyChain = await ethers.getContractFactory("DrugSupplyChain");
    const contract = await DrugSupplyChain.deploy();
    await contract.waitForDeployment();

    return {
      contract,
      admin,
      manufacturer,
      manufacturer2,
      distributor,
      distributor2,
      pharmacy,
      customer,
      unregistered,
    };
  }

  async function deployWithRolesFixture() {
    const ctx = await deployFixture();
    const { contract, admin, manufacturer, manufacturer2, distributor, pharmacy } = ctx;

    await contract.connect(admin).setRole(manufacturer.address, ROLE.Manufacturer);
    await contract.connect(admin).setRole(manufacturer2.address, ROLE.Manufacturer);
    await contract.connect(admin).setRole(distributor.address, ROLE.Distributor);
    await contract.connect(admin).setRole(pharmacy.address, ROLE.Pharmacy);

    return ctx;
  }

  async function registerSampleBatch(contract, manufacturer, quantity = 100n) {
    await contract
      .connect(manufacturer)
      .registerBatch("Amoxicillin", quantity, "2026-01-01", "2028-01-01", "QmSampleIpfsHash");
    const ids = await contract.getAllBatchIds();
    return ids[ids.length - 1];
  }

  describe("A. Constructor and Role Security", function () {
    it("1. Constructor assigns admin to deployer", async function () {
      const { contract, admin } = await deployFixture();
      expect(await contract.admin()).to.equal(admin.address);
    });

    it("2. Admin is not automatically assigned Manufacturer", async function () {
      const { contract, admin } = await deployFixture();
      expect(await contract.getRole(admin.address)).to.equal(ROLE.None);
    });

    it("3. Unregistered address has Role.None (0)", async function () {
      const { contract, unregistered } = await deployFixture();
      expect(await contract.getRole(unregistered.address)).to.equal(ROLE.None);
    });

    it("4. Unregistered address cannot register a batch", async function () {
      const { contract, unregistered } = await deployFixture();
      await expect(
        contract.connect(unregistered).registerBatch("Paracetamol", 50, "2026-01-01", "2027-01-01", "QmHash")
      ).to.be.revertedWith("Not Manufacturer");
    });

    it("5. Unregistered address cannot call protected Manufacturer functions", async function () {
      const { contract, unregistered } = await deployFixture();
      await expect(contract.connect(unregistered).approveDistributorRequest(1)).to.be.revertedWith("Not Manufacturer");
      await expect(
        contract.connect(unregistered).shipToDistributor(1, "BATCH_1", 10, "Warehouse")
      ).to.be.revertedWith("Not Manufacturer");
    });

    it("6. Unregistered address cannot call protected Distributor functions", async function () {
      const { contract, unregistered } = await deployFixture();
      await expect(
        contract.connect(unregistered).requestFromManufacturer("Paracetamol", 10, "")
      ).to.be.revertedWith("Not Distributor");
      await expect(contract.connect(unregistered).receiveShipment(1, "Hub")).to.be.revertedWith("Not Distributor");
      await expect(contract.connect(unregistered).approvePharmacyRequest(1)).to.be.revertedWith("Not Distributor");
      await expect(
        contract.connect(unregistered).shipToPharmacy(1, "BATCH_1", 10, "Hub")
      ).to.be.revertedWith("Not Distributor");
    });

    it("7. Unregistered address cannot call protected Pharmacy functions", async function () {
      const { contract, unregistered, customer } = await deployFixture();
      await expect(contract.connect(unregistered).requestFromDistributor(unregistered.address, "Paracetamol", 10)).to.be.revertedWith(
        "Not Pharmacy"
      );
      await expect(contract.connect(unregistered).receiveFromDistributor(1, "Store")).to.be.revertedWith(
        "Not Pharmacy"
      );
      await expect(
        contract.connect(unregistered).sellToCustomer("BATCH_1", 1, customer.address, "QmRx", "QR1")
      ).to.be.revertedWith("Not Pharmacy");
    });

    it("8. Only admin can call setRole() and emit RoleAssigned", async function () {
      const { contract, admin, manufacturer } = await deployFixture();
      await expect(contract.connect(admin).setRole(manufacturer.address, ROLE.Manufacturer))
        .to.emit(contract, "RoleAssigned")
        .withArgs(manufacturer.address, ROLE.Manufacturer);
      expect(await contract.getRole(manufacturer.address)).to.equal(ROLE.Manufacturer);
    });

    it("9. Non-admin cannot assign roles", async function () {
      const { contract, manufacturer, distributor } = await deployWithRolesFixture();
      await expect(
        contract.connect(manufacturer).setRole(distributor.address, ROLE.Pharmacy)
      ).to.be.revertedWith("Not Admin");
    });

    it("10. Zero address assignment reverts", async function () {
      const { contract, admin } = await deployFixture();
      await expect(contract.connect(admin).setRole(ethers.ZeroAddress, ROLE.Manufacturer)).to.be.revertedWith(
        "Zero address"
      );
    });

    it("11. Role.None assignment reverts", async function () {
      const { contract, admin, unregistered } = await deployFixture();
      await expect(contract.connect(admin).setRole(unregistered.address, ROLE.None)).to.be.revertedWith("Invalid role");
    });

    it("12. Invalid role value reverts", async function () {
      const { contract, admin, unregistered } = await deployFixture();
      await expect(contract.connect(admin).setRole(unregistered.address, 4)).to.be.revertedWith("Invalid role");
    });

    it("13. Existing role cannot be overwritten directly", async function () {
      const { contract, admin, manufacturer } = await deployWithRolesFixture();
      await expect(contract.connect(admin).setRole(manufacturer.address, ROLE.Distributor)).to.be.revertedWith(
        "Role already assigned"
      );
    });

    it("14. Admin can revoke an assigned role and emit RoleRevoked", async function () {
      const { contract, admin, manufacturer } = await deployWithRolesFixture();
      await expect(contract.connect(admin).revokeRole(manufacturer.address))
        .to.emit(contract, "RoleRevoked")
        .withArgs(manufacturer.address, ROLE.Manufacturer);
    });

    it("15. Revoked address becomes Role.None and can be reassigned", async function () {
      const { contract, admin, manufacturer } = await deployWithRolesFixture();
      await contract.connect(admin).revokeRole(manufacturer.address);
      expect(await contract.getRole(manufacturer.address)).to.equal(ROLE.None);

      await contract.connect(admin).setRole(manufacturer.address, ROLE.Distributor);
      expect(await contract.getRole(manufacturer.address)).to.equal(ROLE.Distributor);
    });
  });

  describe("B. Batch Security", function () {
    it("1. Authorized Manufacturer can register a valid batch and emit BatchRegistered", async function () {
      const { contract, manufacturer } = await deployWithRolesFixture();
      await expect(
        contract.connect(manufacturer).registerBatch("Amoxicillin", 100, "2026-01-01", "2028-01-01", "QmHash1")
      ).to.emit(contract, "BatchRegistered");

      const ids = await contract.getAllBatchIds();
      expect(ids.length).to.equal(1);
      const batch = await contract.getBatchDetails(ids[0]);
      expect(batch.drugName).to.equal("Amoxicillin");
      expect(batch.manufacturer).to.equal(manufacturer.address);
      expect(batch.totalQuantity).to.equal(100n);
      expect(batch.remainingQuantity).to.equal(100n);
      expect(batch.isActive).to.equal(true);
    });

    it("2. Distributor cannot register a batch", async function () {
      const { contract, distributor } = await deployWithRolesFixture();
      await expect(
        contract.connect(distributor).registerBatch("Amoxicillin", 100, "2026-01-01", "2028-01-01", "QmHash1")
      ).to.be.revertedWith("Not Manufacturer");
    });

    it("3. Pharmacy cannot register a batch", async function () {
      const { contract, pharmacy } = await deployWithRolesFixture();
      await expect(
        contract.connect(pharmacy).registerBatch("Amoxicillin", 100, "2026-01-01", "2028-01-01", "QmHash1")
      ).to.be.revertedWith("Not Manufacturer");
    });

    it("4. Zero quantity batch registration is rejected", async function () {
      const { contract, manufacturer } = await deployWithRolesFixture();
      await expect(
        contract.connect(manufacturer).registerBatch("Amoxicillin", 0, "2026-01-01", "2028-01-01", "QmHash1")
      ).to.be.revertedWith("Quantity > 0");
    });
  });

  describe("C. Distributor Shipment Security", function () {
    it("1. Manufacturer can approve a valid distributor request", async function () {
      const { contract, manufacturer, distributor } = await deployWithRolesFixture();
      await contract.connect(distributor).requestFromManufacturer("Amoxicillin", 25, "");
      await expect(contract.connect(manufacturer).approveDistributorRequest(1))
        .to.emit(contract, "RequestApproved")
        .withArgs(1n);
    });

    it("2. Authorized Manufacturer can ship its own batch and update remaining quantity", async function () {
      const { contract, manufacturer, distributor } = await deployWithRolesFixture();
      const batchId = await registerSampleBatch(contract, manufacturer, 100n);

      await contract.connect(distributor).requestFromManufacturer("Amoxicillin", 40, batchId);
      await contract.connect(manufacturer).approveDistributorRequest(1);

      await expect(contract.connect(manufacturer).shipToDistributor(1, batchId, 40, "Factory Dock")).to.emit(
        contract,
        "ShipmentCreated"
      );

      const batch = await contract.getBatchDetails(batchId);
      expect(batch.remainingQuantity).to.equal(60n);
      expect(batch.shippedQuantity).to.equal(40n);
    });

    it("3. Manufacturer cannot ship another manufacturer's batch", async function () {
      const { contract, manufacturer, manufacturer2, distributor } = await deployWithRolesFixture();
      const batchId = await registerSampleBatch(contract, manufacturer, 100n);

      await contract.connect(distributor).requestFromManufacturer("Amoxicillin", 20, batchId);
      await contract.connect(manufacturer2).approveDistributorRequest(1);

      await expect(
        contract.connect(manufacturer2).shipToDistributor(1, batchId, 20, "Dock 2")
      ).to.be.revertedWith("Not batch manufacturer");
    });

    it("4. Inactive / non-existent batch cannot be shipped", async function () {
      const { contract, manufacturer, distributor } = await deployWithRolesFixture();
      await contract.connect(distributor).requestFromManufacturer("Amoxicillin", 20, "");
      await contract.connect(manufacturer).approveDistributorRequest(1);

      await expect(
        contract.connect(manufacturer).shipToDistributor(1, "BATCH_NON_EXISTENT", 20, "Dock")
      ).to.be.revertedWith("Batch not active");
    });

    it("5. Insufficient remaining quantity is rejected", async function () {
      const { contract, manufacturer, distributor } = await deployWithRolesFixture();
      const batchId = await registerSampleBatch(contract, manufacturer, 30n);

      await contract.connect(distributor).requestFromManufacturer("Amoxicillin", 50, batchId);
      await contract.connect(manufacturer).approveDistributorRequest(1);

      await expect(
        contract.connect(manufacturer).shipToDistributor(1, batchId, 50, "Dock")
      ).to.be.revertedWith("Insufficient stock");
    });

    it("6. Unapproved request cannot be fulfilled", async function () {
      const { contract, manufacturer, distributor } = await deployWithRolesFixture();
      const batchId = await registerSampleBatch(contract, manufacturer, 100n);
      await contract.connect(distributor).requestFromManufacturer("Amoxicillin", 20, batchId);

      await expect(
        contract.connect(manufacturer).shipToDistributor(1, batchId, 20, "Dock")
      ).to.be.revertedWith("Request not approved");
    });
  });

  describe("D. Distributor Receipt", function () {
    async function shippedToDistributorFixture() {
      const ctx = await deployWithRolesFixture();
      const { contract, manufacturer, distributor } = ctx;
      const batchId = await registerSampleBatch(contract, manufacturer, 100n);
      await contract.connect(distributor).requestFromManufacturer("Amoxicillin", 40, batchId);
      await contract.connect(manufacturer).approveDistributorRequest(1);
      await contract.connect(manufacturer).shipToDistributor(1, batchId, 40, "Factory");
      return { ...ctx, batchId, shipmentId: 1n };
    }

    it("1. Correct Distributor can receive a valid shipment and status becomes Delivered", async function () {
      const { contract, distributor, batchId, shipmentId } = await shippedToDistributorFixture();
      await expect(contract.connect(distributor).receiveShipment(shipmentId, "Dist Warehouse"))
        .to.emit(contract, "ShipmentReceived")
        .withArgs(shipmentId, distributor.address);

      const shipment = await contract.getShipmentDetails(shipmentId);
      expect(shipment.status).to.equal(SHIPMENT_STATUS.Delivered);
      expect(await contract.getDistributorInventory(distributor.address, batchId)).to.equal(40n);
    });

    it("2. Unauthorized account cannot receive shipment", async function () {
      const { contract, admin, distributor2, shipmentId } = await shippedToDistributorFixture();
      await contract.connect(admin).setRole(distributor2.address, ROLE.Distributor);
      await expect(contract.connect(distributor2).receiveShipment(shipmentId, "Other")).to.be.revertedWith(
        "Not your shipment"
      );
    });

    it("3. Duplicate receipt is rejected and does not credit inventory twice", async function () {
      const { contract, distributor, batchId, shipmentId } = await shippedToDistributorFixture();
      await contract.connect(distributor).receiveShipment(shipmentId, "Dist Warehouse");

      await expect(contract.connect(distributor).receiveShipment(shipmentId, "Dist Warehouse")).to.be.revertedWith(
        "Already received"
      );
      expect(await contract.getDistributorInventory(distributor.address, batchId)).to.equal(40n);
    });
  });

  describe("E. Pharmacy Workflow", function () {
    async function distributorStockedFixture() {
      const ctx = await deployWithRolesFixture();
      const { contract, manufacturer, distributor } = ctx;
      const batchId = await registerSampleBatch(contract, manufacturer, 100n);
      await contract.connect(distributor).requestFromManufacturer("Amoxicillin", 50, batchId);
      await contract.connect(manufacturer).approveDistributorRequest(1);
      await contract.connect(manufacturer).shipToDistributor(1, batchId, 50, "Factory");
      await contract.connect(distributor).receiveShipment(1, "Dist Hub");
      return { ...ctx, batchId };
    }

    it("1. Distributor can approve and ship to Pharmacy, and Pharmacy receives as Delivered", async function () {
      const { contract, distributor, pharmacy, batchId } = await distributorStockedFixture();
      await contract.connect(pharmacy).requestFromDistributor(distributor.address, "Amoxicillin", 20);
      await contract.connect(distributor).approvePharmacyRequest(1);
      await contract.connect(distributor).shipToPharmacy(1, batchId, 20, "Dist Hub");

      await expect(contract.connect(pharmacy).receiveFromDistributor(2, "Pharmacy Store"))
        .to.emit(contract, "ShipmentReceived")
        .withArgs(2n, pharmacy.address);

      const shipment = await contract.getShipmentDetails(2);
      expect(shipment.status).to.equal(SHIPMENT_STATUS.Delivered);
      expect(await contract.getPharmacyInventory(pharmacy.address, batchId)).to.equal(20n);
      expect(await contract.getDistributorInventory(distributor.address, batchId)).to.equal(30n);
    });

    it("2. Unauthorized account cannot ship to Pharmacy", async function () {
      const { contract, manufacturer, distributor, pharmacy, batchId } = await distributorStockedFixture();
      await contract.connect(pharmacy).requestFromDistributor(distributor.address, "Amoxicillin", 10);
      await contract.connect(distributor).approvePharmacyRequest(1);

      await expect(
        contract.connect(manufacturer).shipToPharmacy(1, batchId, 10, "Hub")
      ).to.be.revertedWith("Not Distributor");
    });

    it("3. Duplicate pharmacy receipt is rejected", async function () {
      const { contract, distributor, pharmacy, batchId } = await distributorStockedFixture();
      await contract.connect(pharmacy).requestFromDistributor(distributor.address, "Amoxicillin", 20);
      await contract.connect(distributor).approvePharmacyRequest(1);
      await contract.connect(distributor).shipToPharmacy(1, batchId, 20, "Dist Hub");
      await contract.connect(pharmacy).receiveFromDistributor(2, "Pharmacy Store");

      await expect(contract.connect(pharmacy).receiveFromDistributor(2, "Pharmacy Store")).to.be.revertedWith(
        "Already received"
      );
    });

    it("4. Insufficient distributor quantity is rejected", async function () {
      const { contract, distributor, pharmacy, batchId } = await distributorStockedFixture();
      await contract.connect(pharmacy).requestFromDistributor(distributor.address, "Amoxicillin", 90);
      await contract.connect(distributor).approvePharmacyRequest(1);

      await expect(
        contract.connect(distributor).shipToPharmacy(1, batchId, 90, "Dist Hub")
      ).to.be.revertedWith("Insufficient distributor stock");
    });
  });

  describe("F. Pharmacy Sales", function () {
    async function pharmacyStockedFixture() {
      const ctx = await deployWithRolesFixture();
      const { contract, manufacturer, distributor, pharmacy } = ctx;
      const batchId = await registerSampleBatch(contract, manufacturer, 100n);
      await contract.connect(distributor).requestFromManufacturer("Amoxicillin", 50, batchId);
      await contract.connect(manufacturer).approveDistributorRequest(1);
      await contract.connect(manufacturer).shipToDistributor(1, batchId, 50, "Factory");
      await contract.connect(distributor).receiveShipment(1, "Dist Hub");
      await contract.connect(pharmacy).requestFromDistributor(distributor.address, "Amoxicillin", 25);
      await contract.connect(distributor).approvePharmacyRequest(1);
      await contract.connect(distributor).shipToPharmacy(1, batchId, 25, "Dist Hub");
      await contract.connect(pharmacy).receiveFromDistributor(2, "Pharmacy Store");
      return { ...ctx, batchId };
    }

    it("1. Authorized Pharmacy can sell available inventory and update inventory", async function () {
      const { contract, pharmacy, customer, batchId } = await pharmacyStockedFixture();
      await expect(contract.connect(pharmacy).sellToCustomer(batchId, 5, customer.address, "QmRx1", "QR_DATA"))
        .to.emit(contract, "DrugSold")
        .withArgs(1n, batchId, pharmacy.address, customer.address, 5n);

      expect(await contract.getPharmacyInventory(pharmacy.address, batchId)).to.equal(20n);
    });

    it("2. Sale quantity cannot exceed available inventory", async function () {
      const { contract, pharmacy, customer, batchId } = await pharmacyStockedFixture();
      await expect(
        contract.connect(pharmacy).sellToCustomer(batchId, 30, customer.address, "QmRx1", "QR_DATA")
      ).to.be.revertedWith("Insufficient pharmacy stock");
    });

    it("3. Unauthorized account cannot sell", async function () {
      const { contract, distributor, customer, batchId } = await pharmacyStockedFixture();
      await expect(
        contract.connect(distributor).sellToCustomer(batchId, 1, customer.address, "QmRx1", "QR_DATA")
      ).to.be.revertedWith("Not Pharmacy");
    });

    it("4. Invalid zero customer address is rejected", async function () {
      const { contract, pharmacy, batchId } = await pharmacyStockedFixture();
      await expect(
        contract.connect(pharmacy).sellToCustomer(batchId, 1, ethers.ZeroAddress, "QmRx1", "QR_DATA")
      ).to.be.revertedWith("Invalid customer");
    });
  });

  describe("G. Manufacturer-Based Participant Registration (Phase 2H-B)", function () {
    it("1. Manufacturer can register a Distributor and record registeredBy", async function () {
      const { contract, admin, manufacturer, unregistered } = await deployFixture();
      await contract.connect(admin).setRole(manufacturer.address, ROLE.Manufacturer);

      await expect(contract.connect(manufacturer).registerDistributor(unregistered.address))
        .to.emit(contract, "RoleAssigned")
        .withArgs(unregistered.address, ROLE.Distributor);

      expect(await contract.getRole(unregistered.address)).to.equal(ROLE.Distributor);
      expect(await contract.registeredBy(unregistered.address)).to.equal(manufacturer.address);
    });

    it("2. Manufacturer can register a Pharmacy and record registeredBy", async function () {
      const { contract, admin, manufacturer, unregistered } = await deployFixture();
      await contract.connect(admin).setRole(manufacturer.address, ROLE.Manufacturer);

      await expect(contract.connect(manufacturer).registerPharmacy(unregistered.address))
        .to.emit(contract, "RoleAssigned")
        .withArgs(unregistered.address, ROLE.Pharmacy);

      expect(await contract.getRole(unregistered.address)).to.equal(ROLE.Pharmacy);
      expect(await contract.registeredBy(unregistered.address)).to.equal(manufacturer.address);
    });

    it("3. Non-Manufacturer cannot register Distributor or Pharmacy", async function () {
      const { contract, admin, distributor, pharmacy, unregistered } = await deployWithRolesFixture();
      await expect(contract.connect(admin).registerDistributor(unregistered.address)).to.be.revertedWith("Not Manufacturer");
      await expect(contract.connect(distributor).registerDistributor(unregistered.address)).to.be.revertedWith("Not Manufacturer");
      await expect(contract.connect(pharmacy).registerPharmacy(unregistered.address)).to.be.revertedWith("Not Manufacturer");
      await expect(contract.connect(unregistered).registerPharmacy(unregistered.address)).to.be.revertedWith("Not Manufacturer");
    });

    it("4. Zero address and self-registration are rejected", async function () {
      const { contract, manufacturer } = await deployWithRolesFixture();
      await expect(contract.connect(manufacturer).registerDistributor(ethers.ZeroAddress)).to.be.revertedWith("Zero address");
      await expect(contract.connect(manufacturer).registerPharmacy(ethers.ZeroAddress)).to.be.revertedWith("Zero address");
      await expect(contract.connect(manufacturer).registerDistributor(manufacturer.address)).to.be.revertedWith("Self-registration not allowed");
      await expect(contract.connect(manufacturer).registerPharmacy(manufacturer.address)).to.be.revertedWith("Self-registration not allowed");
    });

    it("5. Duplicate registration is rejected", async function () {
      const { contract, manufacturer, distributor, pharmacy } = await deployWithRolesFixture();
      await expect(contract.connect(manufacturer).registerDistributor(distributor.address)).to.be.revertedWith("Role already assigned");
      await expect(contract.connect(manufacturer).registerPharmacy(pharmacy.address)).to.be.revertedWith("Role already assigned");
    });

    it("6. Manufacturer A cannot revoke Manufacturer B's participant, but can revoke its own", async function () {
      const { contract, admin, manufacturer, manufacturer2, unregistered } = await deployFixture();
      await contract.connect(admin).setRole(manufacturer.address, ROLE.Manufacturer);
      await contract.connect(admin).setRole(manufacturer2.address, ROLE.Manufacturer);

      await contract.connect(manufacturer).registerDistributor(unregistered.address);

      await expect(contract.connect(manufacturer2).revokeParticipantRole(unregistered.address)).to.be.revertedWith(
        "Not registered by you"
      );

      await expect(contract.connect(manufacturer).revokeParticipantRole(unregistered.address))
        .to.emit(contract, "RoleRevoked")
        .withArgs(unregistered.address, ROLE.Distributor);

      expect(await contract.getRole(unregistered.address)).to.equal(ROLE.None);
      expect(await contract.registeredBy(unregistered.address)).to.equal(ethers.ZeroAddress);
    });
  });
});
