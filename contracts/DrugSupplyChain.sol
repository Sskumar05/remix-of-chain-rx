// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

contract DrugSupplyChain {
    
    // ---------- ENUMS ----------
    enum Role { None, Manufacturer, Distributor, Pharmacy }
    enum RequestStatus { Pending, Approved, Shipped, Received, Rejected }
    enum ShipmentStatus { Created, InTransit, Delivered }
    
    // ---------- STRUCTS ----------
    struct DrugBatch {
        string batchId;
        string drugName;
        address manufacturer;
        string mfgDate;
        string expiryDate;
        uint256 totalQuantity;
        uint256 remainingQuantity;
        uint256 shippedQuantity;
        string ipfsHash; // Added for IPFS image/doc storage
        bool isActive;
        uint256 createdAt;
    }

    
    struct Shipment {
        uint256 shipmentId;
        string shipmentRef;
        string sourceBatchId;
        string drugName;
        uint256 quantity;
        address from;
        address to;
        ShipmentStatus status;
        string currentLocation;
        uint256 timestamp;
    }
    
    struct MedicineRequest {
        uint256 requestId;
        address requester;
        string drugName;
        uint256 quantity;
        string preferredBatchId;
        RequestStatus status;
        uint256 timestamp;
        address targetDistributor;
    }
    
    struct SaleRecord {
        uint256 saleId;
        string batchId;
        address pharmacy;
        address customer;
        uint256 quantity;
        uint256 timestamp;
        string prescriptionIPFS;
        string qrCodeData;
    }
    
    // ---------- STATE VARIABLES ----------
    address public admin;
    mapping(address => Role) public roles;
    mapping(address => address) public registeredBy;
    mapping(string => DrugBatch) public batches;
    string[] public allBatchIds;
    uint256 public batchCounter;
    
    mapping(uint256 => Shipment) public shipments;
    uint256[] public allShipmentIds;
    uint256 public shipmentCounter;
    
    mapping(uint256 => MedicineRequest) public distributorRequests;
    uint256[] public allDistributorRequestIds;
    uint256 public distributorRequestCounter;
    
    mapping(uint256 => MedicineRequest) public pharmacyRequests;
    uint256[] public allPharmacyRequestIds;
    uint256 public pharmacyRequestCounter;
    
    mapping(address => uint256[]) public distributorRequestsByUser;
    mapping(address => uint256[]) public pharmacyRequestsByUser;
    
    mapping(uint256 => SaleRecord) public sales;
    uint256[] public allSaleIds;
    uint256 public saleCounter;
    
    mapping(address => mapping(string => uint256)) public distributorInventory;
    mapping(address => string[]) public distributorBatches;
    
    mapping(address => mapping(string => uint256)) public pharmacyInventory;
    mapping(address => string[]) public pharmacyBatches;
    
    // ---------- EVENTS ----------
    event BatchRegistered(string batchId, string drugName, uint256 quantity, address manufacturer);
    event RequestCreated(uint256 requestId, address requester, string drugName, uint256 quantity);
    event RequestApproved(uint256 requestId);
    event ShipmentCreated(uint256 shipmentId, string shipmentRef, string batchId, uint256 quantity, address from, address to);
    event ShipmentReceived(uint256 shipmentId, address receiver);
    event DrugSold(uint256 saleId, string batchId, address pharmacy, address customer, uint256 quantity);
    event RoleAssigned(address indexed user, Role role);
    event RoleRevoked(address indexed user, Role previousRole);
    
    // ---------- MODIFIERS ----------
    modifier onlyAdmin() {
        require(msg.sender == admin, "Not Admin");
        _;
    }

    function _checkManufacturer() internal view {
        require(roles[msg.sender] == Role.Manufacturer, "Not Manufacturer");
    }

    modifier onlyManufacturer() {
        _checkManufacturer();
        _;
    }
    
    modifier onlyDistributor() {
        require(roles[msg.sender] == Role.Distributor, "Not Distributor");
        _;
    }
    
    modifier onlyPharmacy() {
        require(roles[msg.sender] == Role.Pharmacy, "Not Pharmacy");
        _;
    }
    
    // ---------- CONSTRUCTOR ----------
    constructor() {
        admin = msg.sender;
    }
    
    // ---------- ROLE MANAGEMENT (Call by Admin only) ----------
    function setRole(address _user, uint8 _role) public onlyAdmin {
        require(_user != address(0), "Zero address");
        require(_role >= 1 && _role <= 3, "Invalid role");
        require(roles[_user] == Role.None, "Role already assigned");
        roles[_user] = Role(_role);
        emit RoleAssigned(_user, Role(_role));
    }

    function revokeRole(address _user) public onlyAdmin {
        require(_user != address(0), "Zero address");
        require(roles[_user] != Role.None, "No role assigned");
        Role previousRole = roles[_user];
        roles[_user] = Role.None;
        delete registeredBy[_user];
        emit RoleRevoked(_user, previousRole);
    }

    // ---------- PARTICIPANT REGISTRATION (Call by Manufacturer only) ----------
    function _registerParticipant(address _user, Role _role) internal {
        require(_user != address(0), "Zero address");
        require(_user != msg.sender, "Self-registration not allowed");
        require(roles[_user] == Role.None, "Role already assigned");
        roles[_user] = _role;
        registeredBy[_user] = msg.sender;
        emit RoleAssigned(_user, _role);
    }

    function registerDistributor(address _distributor) public onlyManufacturer {
        _registerParticipant(_distributor, Role.Distributor);
    }

    function registerPharmacy(address _pharmacy) public onlyManufacturer {
        _registerParticipant(_pharmacy, Role.Pharmacy);
    }

    function revokeParticipantRole(address _user) public onlyManufacturer {
        require(_user != address(0), "Zero address");
        require(roles[_user] == Role.Distributor || roles[_user] == Role.Pharmacy, "Not a participant");
        require(registeredBy[_user] == msg.sender, "Not registered by you");
        Role previousRole = roles[_user];
        roles[_user] = Role.None;
        delete registeredBy[_user];
        emit RoleRevoked(_user, previousRole);
    }
    
    // ---------- HELPER: Auto Batch ID ----------
    function generateBatchId() internal returns (string memory) {
        batchCounter++;
        return string(abi.encodePacked(
            "BATCH_",
            Strings.toString(block.timestamp),
            "_",
            Strings.toString(batchCounter)
        ));
    }
    
    // ---------- HELPER: Auto Shipment Ref ----------
    function generateShipmentRef() internal returns (string memory) {
        return string(abi.encodePacked(
            "SHIP_",
            Strings.toString(block.timestamp),
            "_",
            Strings.toString(shipmentCounter + 1)
        ));
    }
    
    // ---------- 1. MANUFACTURER: Register Batch (AUTO BATCH ID) ----------
    function registerBatch(
        string memory _drugName,
        uint256 _quantity,
        string memory _mfgDate,
        string memory _expiryDate,
        string memory _ipfsHash
    ) public onlyManufacturer {
        require(_quantity > 0, "Quantity > 0");
        string memory batchId = generateBatchId();
        
        batches[batchId] = DrugBatch({
            batchId: batchId,
            drugName: _drugName,
            manufacturer: msg.sender,
            mfgDate: _mfgDate,
            expiryDate: _expiryDate,
            totalQuantity: _quantity,
            remainingQuantity: _quantity,
            shippedQuantity: 0,
            ipfsHash: _ipfsHash,
            isActive: true,
            createdAt: block.timestamp
        });
        allBatchIds.push(batchId);
        
        emit BatchRegistered(batchId, _drugName, _quantity, msg.sender);
    }

    
    // ---------- 2. DISTRIBUTOR: Request to Manufacturer ----------
    function requestFromManufacturer(
        string memory _drugName,
        uint256 _quantity,
        string memory _preferredBatchId
    ) public onlyDistributor {
        require(_quantity > 0, "Quantity > 0");
        
        distributorRequestCounter++;
        uint256 reqId = distributorRequestCounter;
        
        distributorRequests[reqId] = MedicineRequest({
            requestId: reqId,
            requester: msg.sender,
            drugName: _drugName,
            quantity: _quantity,
            preferredBatchId: _preferredBatchId,
            status: RequestStatus.Pending,
            timestamp: block.timestamp,
            targetDistributor: address(0)
        });
        allDistributorRequestIds.push(reqId);
        distributorRequestsByUser[msg.sender].push(reqId);
        
        emit RequestCreated(reqId, msg.sender, _drugName, _quantity);
    }
    
    // ---------- 3. MANUFACTURER: Approve Request ----------
    function approveDistributorRequest(uint256 _requestId) public onlyManufacturer {
        require(distributorRequests[_requestId].status == RequestStatus.Pending, "Not pending");
        
        distributorRequests[_requestId].status = RequestStatus.Approved;
        emit RequestApproved(_requestId);
    }
    
    // ---------- 4. MANUFACTURER: Ship to Distributor (Creates unique Shipment) ----------
    function shipToDistributor(
        uint256 _requestId,
        string memory _batchId,
        uint256 _quantity,
        string memory _location
    ) public onlyManufacturer {
        require(distributorRequests[_requestId].status == RequestStatus.Approved, "Request not approved");
        DrugBatch storage batch = batches[_batchId];
        require(batch.isActive, "Batch not active");
        require(batch.manufacturer == msg.sender, "Not batch manufacturer");
        require(batch.remainingQuantity >= _quantity, "Insufficient stock");
        
        shipmentCounter++;
        string memory shipmentRef = generateShipmentRef();
        
        shipments[shipmentCounter] = Shipment({
            shipmentId: shipmentCounter,
            shipmentRef: shipmentRef,
            sourceBatchId: _batchId,
            drugName: batch.drugName,
            quantity: _quantity,
            from: msg.sender,
            to: distributorRequests[_requestId].requester,
            status: ShipmentStatus.Created,
            currentLocation: _location,
            timestamp: block.timestamp
        });
        allShipmentIds.push(shipmentCounter);
        
        batch.remainingQuantity -= _quantity;
        batch.shippedQuantity += _quantity;
        distributorRequests[_requestId].status = RequestStatus.Shipped;
        
        emit ShipmentCreated(shipmentCounter, shipmentRef, _batchId, _quantity, msg.sender, distributorRequests[_requestId].requester);
    }
    
    // ---------- 5. DISTRIBUTOR: Receive Shipment ----------
    function receiveShipment(uint256 _shipmentId, string memory _location) public onlyDistributor {
        Shipment storage shipment = shipments[_shipmentId];
        require(shipment.to == msg.sender, "Not your shipment");
        require(shipment.status == ShipmentStatus.Created, "Already received");
        
        shipment.status = ShipmentStatus.Delivered;
        shipment.currentLocation = _location;
        
        distributorInventory[msg.sender][shipment.sourceBatchId] += shipment.quantity;
        
        bool exists = false;
        for (uint i = 0; i < distributorBatches[msg.sender].length; i++) {
            if (keccak256(bytes(distributorBatches[msg.sender][i])) == keccak256(bytes(shipment.sourceBatchId))) {
                exists = true;
                break;
            }
        }
        if (!exists) {
            distributorBatches[msg.sender].push(shipment.sourceBatchId);
        }
        
        emit ShipmentReceived(_shipmentId, msg.sender);
    }
    
    // ---------- 6. PHARMACY: Request to Distributor ----------
    function requestFromDistributor(
        address _targetDistributor,
        string memory _drugName,
        uint256 _quantity
    ) public onlyPharmacy {
        require(_targetDistributor != address(0), "Invalid dist");
        require(roles[_targetDistributor] == Role.Distributor, "Not dist");
        require(_quantity > 0, "Qty > 0");
        
        pharmacyRequestCounter++;
        uint256 reqId = pharmacyRequestCounter;
        
        pharmacyRequests[reqId] = MedicineRequest({
            requestId: reqId,
            requester: msg.sender,
            drugName: _drugName,
            quantity: _quantity,
            preferredBatchId: "",
            status: RequestStatus.Pending,
            timestamp: block.timestamp,
            targetDistributor: _targetDistributor
        });
        allPharmacyRequestIds.push(reqId);
        pharmacyRequestsByUser[msg.sender].push(reqId);
        
        emit RequestCreated(reqId, msg.sender, _drugName, _quantity);
    }
    
    // ---------- 7. DISTRIBUTOR: Approve Pharmacy Request ----------
    function approvePharmacyRequest(uint256 _pharmacyRequestId) public onlyDistributor {
        require(pharmacyRequests[_pharmacyRequestId].targetDistributor == msg.sender, "Not target dist");
        require(pharmacyRequests[_pharmacyRequestId].status == RequestStatus.Pending, "Not pending");
        pharmacyRequests[_pharmacyRequestId].status = RequestStatus.Approved;
        emit RequestApproved(_pharmacyRequestId);
    }

    // ---------- 8. DISTRIBUTOR: Ship to Pharmacy ----------
    function shipToPharmacy(
        uint256 _pharmacyRequestId,
        string memory _batchId,
        uint256 _quantity,
        string memory _location
    ) public onlyDistributor {
        MedicineRequest storage req = pharmacyRequests[_pharmacyRequestId];
        require(req.requestId != 0, "No req");
        require(req.targetDistributor == msg.sender, "Not target dist");
        require(req.status == RequestStatus.Approved, "Not approved");
        require(_quantity > 0 && _quantity <= req.quantity, "Bad qty");
        require(batches[_batchId].isActive, "No batch");
        require(
            keccak256(bytes(batches[_batchId].drugName)) == keccak256(bytes(req.drugName)),
            "Med mismatch"
        );
        require(distributorInventory[msg.sender][_batchId] >= _quantity, "Insufficient distributor stock");
        
        shipmentCounter++;
        string memory shipmentRef = generateShipmentRef();
        
        shipments[shipmentCounter] = Shipment({
            shipmentId: shipmentCounter,
            shipmentRef: shipmentRef,
            sourceBatchId: _batchId,
            drugName: pharmacyRequests[_pharmacyRequestId].drugName,
            quantity: _quantity,
            from: msg.sender,
            to: pharmacyRequests[_pharmacyRequestId].requester,
            status: ShipmentStatus.Created,
            currentLocation: _location,
            timestamp: block.timestamp
        });
        allShipmentIds.push(shipmentCounter);
        
        distributorInventory[msg.sender][_batchId] -= _quantity;
        pharmacyRequests[_pharmacyRequestId].status = RequestStatus.Shipped;
        
        emit ShipmentCreated(shipmentCounter, shipmentRef, _batchId, _quantity, msg.sender, pharmacyRequests[_pharmacyRequestId].requester);
    }
    
    // ---------- 8. PHARMACY: Receive from Distributor ----------
    function receiveFromDistributor(uint256 _shipmentId, string memory _location) public onlyPharmacy {
        Shipment storage shipment = shipments[_shipmentId];
        require(shipment.to == msg.sender, "Not your shipment");
        require(shipment.status == ShipmentStatus.Created, "Already received");
        
        shipment.status = ShipmentStatus.Delivered;
        shipment.currentLocation = _location;
        
        pharmacyInventory[msg.sender][shipment.sourceBatchId] += shipment.quantity;
        
        bool exists = false;
        for (uint i = 0; i < pharmacyBatches[msg.sender].length; i++) {
            if (keccak256(bytes(pharmacyBatches[msg.sender][i])) == keccak256(bytes(shipment.sourceBatchId))) {
                exists = true;
                break;
            }
        }
        if (!exists) {
            pharmacyBatches[msg.sender].push(shipment.sourceBatchId);
        }
        
        emit ShipmentReceived(_shipmentId, msg.sender);
    }
    
    // ---------- 9. PHARMACY: Sell to Customer (with QR) ----------
    function sellToCustomer(
        string memory _batchId,
        uint256 _quantity,
        address _customer,
        string memory _prescriptionIPFS,
        string memory _qrData
    ) public onlyPharmacy {
        require(pharmacyInventory[msg.sender][_batchId] >= _quantity, "Insufficient pharmacy stock");
        require(_customer != address(0), "Invalid customer");
        
        saleCounter++;
        sales[saleCounter] = SaleRecord({
            saleId: saleCounter,
            batchId: _batchId,
            pharmacy: msg.sender,
            customer: _customer,
            quantity: _quantity,
            timestamp: block.timestamp,
            prescriptionIPFS: _prescriptionIPFS,
            qrCodeData: _qrData
        });
        allSaleIds.push(saleCounter);
        
        pharmacyInventory[msg.sender][_batchId] -= _quantity;
        
        emit DrugSold(saleCounter, _batchId, msg.sender, _customer, _quantity);
    }
    
    // ---------- 10. VERIFY DRUG ----------
    function verifyDrug(string memory _batchId) public view returns (
        bool exists,
        address manufacturer,
        string memory drugName,
        uint256 totalQuantity,
        uint256 remainingQuantity,
        string memory mfgDate,
        string memory expiryDate,
        string memory ipfsHash
    ) {
        DrugBatch memory batch = batches[_batchId];
        exists = batch.isActive;
        if (!exists) return (false, address(0), "", 0, 0, "", "", "");
        return (true, batch.manufacturer, batch.drugName, batch.totalQuantity, batch.remainingQuantity, batch.mfgDate, batch.expiryDate, batch.ipfsHash);
    }

    
    // ---------- 11. TRACK DRUG (Full History) ----------
    function getDrugHistory(string memory _batchId) public view returns (Shipment[] memory, SaleRecord[] memory) {
        uint256 count = 0;
        for (uint i = 0; i < allShipmentIds.length; i++) {
            if (keccak256(bytes(shipments[allShipmentIds[i]].sourceBatchId)) == keccak256(bytes(_batchId))) {
                count++;
            }
        }
        Shipment[] memory result = new Shipment[](count);
        uint256 idx = 0;
        for (uint i = 0; i < allShipmentIds.length; i++) {
            if (keccak256(bytes(shipments[allShipmentIds[i]].sourceBatchId)) == keccak256(bytes(_batchId))) {
                result[idx] = shipments[allShipmentIds[i]];
                idx++;
            }
        }
        
        count = 0;
        for (uint i = 0; i < allSaleIds.length; i++) {
            if (keccak256(bytes(sales[allSaleIds[i]].batchId)) == keccak256(bytes(_batchId))) {
                count++;
            }
        }
        SaleRecord[] memory salesResult = new SaleRecord[](count);
        idx = 0;
        for (uint i = 0; i < allSaleIds.length; i++) {
            if (keccak256(bytes(sales[allSaleIds[i]].batchId)) == keccak256(bytes(_batchId))) {
                salesResult[idx] = sales[allSaleIds[i]];
                idx++;
            }
        }
        return (result, salesResult);
    }
    
    // ---------- VIEW FUNCTIONS ----------
    function getAllBatchIds() public view returns (string[] memory) { return allBatchIds; }
    function getBatchDetails(string memory _batchId) public view returns (DrugBatch memory) { return batches[_batchId]; }
    function getAllShipmentIds() public view returns (uint256[] memory) { return allShipmentIds; }
    function getShipmentDetails(uint256 _shipmentId) public view returns (Shipment memory) { return shipments[_shipmentId]; }
    function getDistributorInventory(address _distributor, string memory _batchId) public view returns (uint256) { return distributorInventory[_distributor][_batchId]; }
    function getPharmacyInventory(address _pharmacy, string memory _batchId) public view returns (uint256) { return pharmacyInventory[_pharmacy][_batchId]; }
    function getAllDistributorRequests() public view returns (uint256[] memory) { return allDistributorRequestIds; }
    function getDistributorRequest(uint256 _id) public view returns (MedicineRequest memory) { return distributorRequests[_id]; }
    function getAllPharmacyRequests() public view returns (uint256[] memory) { return allPharmacyRequestIds; }
    function getPharmacyRequest(uint256 _id) public view returns (MedicineRequest memory) { return pharmacyRequests[_id]; }
    function getAllSales() public view returns (uint256[] memory) { return allSaleIds; }
    function getSale(uint256 _saleId) public view returns (SaleRecord memory) { return sales[_saleId]; }
    function getRole(address _user) public view returns (Role) { return roles[_user]; }
}

library Strings {
    function toString(uint256 value) internal pure returns (string memory) {
        if (value == 0) return "0";
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) {
            digits++;
            temp /= 10;
        }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + uint256(value % 10)));
            value /= 10;
        }
        return string(buffer);
    }
}
