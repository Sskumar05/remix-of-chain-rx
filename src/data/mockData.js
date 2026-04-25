// Centralized mock dataset for MediChain supply chain.
// All IDs are stable so cross-references between users, orders, and batches work.

export const drugs = [
  { id: "drug1", name: "Paracetamol 500mg", efficiency: "normal", manufacturer: "m1" },
  { id: "drug2", name: "Amoxicillin 250mg", efficiency: "normal", manufacturer: "m1" },
  { id: "drug3", name: "Morphine 10mg", efficiency: "high", manufacturer: "m1" },
  { id: "drug4", name: "Oxycodone 5mg", efficiency: "high", manufacturer: "m1" },
  { id: "drug5", name: "Ibuprofen 400mg", efficiency: "normal", manufacturer: "m1" },
  { id: "drug6", name: "Diazepam 5mg", efficiency: "high", manufacturer: "m1" },
];

export const manufacturers = [
  { id: "m1", name: "PharmaCorp Industries", email: "manufacturer@example.com", contact: "+1-555-0100" },
];

export const distributors = [
  { id: "d1", name: "MediDistrib North", email: "dist1@example.com", contact: "+1-555-0201", region: "North", assignedPharmacies: ["p1", "p2"] },
  { id: "d2", name: "MediDistrib South", email: "dist2@example.com", contact: "+1-555-0202", region: "South", assignedPharmacies: ["p3"] },
];

export const pharmacies = [
  { id: "p1", name: "City Care Pharmacy", email: "pharm1@example.com", contact: "+1-555-0301", address: "12 Main St, Springfield", distributorId: "d1" },
  { id: "p2", name: "WellLife Pharmacy", email: "pharm2@example.com", contact: "+1-555-0302", address: "44 Oak Ave, Riverside", distributorId: "d1" },
  { id: "p3", name: "Sunrise Pharmacy", email: "pharm3@example.com", contact: "+1-555-0303", address: "9 Beach Rd, Coastal City", distributorId: "d2" },
];

// Manufacturer batches (master inventory)
export const manufacturerBatches = [
  { batchId: "B-PCM-001", drugId: "drug1", quantity: 1200, expiry: "2026-12-31", efficiency: "normal", manufacturedAt: "2025-01-10" },
  { batchId: "B-PCM-002", drugId: "drug1", quantity: 800, expiry: "2025-11-30", efficiency: "normal", manufacturedAt: "2024-11-15" },
  { batchId: "B-AMX-001", drugId: "drug2", quantity: 600, expiry: "2026-06-30", efficiency: "normal", manufacturedAt: "2025-02-01" },
  { batchId: "B-MOR-001", drugId: "drug3", quantity: 200, expiry: "2026-03-31", efficiency: "high", manufacturedAt: "2025-01-20" },
  { batchId: "B-OXY-001", drugId: "drug4", quantity: 150, expiry: "2026-09-30", efficiency: "high", manufacturedAt: "2025-02-15" },
  { batchId: "B-IBU-001", drugId: "drug5", quantity: 1000, expiry: "2027-01-31", efficiency: "normal", manufacturedAt: "2025-03-01" },
  { batchId: "B-DZP-001", drugId: "drug6", quantity: 100, expiry: "2026-08-31", efficiency: "high", manufacturedAt: "2025-02-10" },
];

// Distributor inventories (after receiving from manufacturer)
export const distributorInventories = {
  d1: [
    { batchId: "B-PCM-002", drugId: "drug1", quantity: 300, expiry: "2025-11-30", efficiency: "normal", sourceOrderId: "DO-001" },
    { batchId: "B-AMX-001", drugId: "drug2", quantity: 200, expiry: "2026-06-30", efficiency: "normal", sourceOrderId: "DO-002" },
  ],
  d2: [
    { batchId: "B-IBU-001", drugId: "drug5", quantity: 400, expiry: "2027-01-31", efficiency: "normal", sourceOrderId: "DO-004" },
  ],
};

// Pharmacy inventories
export const pharmacyInventories = {
  p1: [
    { batchId: "B-PCM-002", drugId: "drug1", quantity: 80, expiry: "2025-11-30", efficiency: "normal", sourceOrderId: "PO-001" },
    { batchId: "B-AMX-001", drugId: "drug2", quantity: 50, expiry: "2026-06-30", efficiency: "normal", sourceOrderId: "PO-002" },
  ],
  p2: [
    { batchId: "B-PCM-002", drugId: "drug1", quantity: 40, expiry: "2025-11-30", efficiency: "normal", sourceOrderId: "PO-003" },
  ],
  p3: [
    { batchId: "B-IBU-001", drugId: "drug5", quantity: 60, expiry: "2027-01-31", efficiency: "normal", sourceOrderId: "PO-004" },
  ],
};

export const customers = [
  { id: "c1", name: "Alice Johnson", age: 42, contact: "+1-555-0401", address: "21 Elm St", pharmacyId: "p1", purchaseHistory: [] },
  { id: "c2", name: "Bob Martinez", age: 67, contact: "+1-555-0402", address: "8 Pine Rd", pharmacyId: "p1", purchaseHistory: [] },
  { id: "c3", name: "Carol Singh", age: 35, contact: "+1-555-0403", address: "55 Maple Dr", pharmacyId: "p2", purchaseHistory: [] },
];

// Orders — both distributor->manufacturer and pharmacy->distributor
export const orders = [
  {
    id: "DO-001",
    type: "distributor-to-manufacturer",
    from: "d1",
    to: "m1",
    drugId: "drug1",
    quantity: 500,
    status: "Received",
    timeline: [
      { event: "Order created", timestamp: "2025-04-01T10:00:00Z", by: "MediDistrib North" },
      { event: "Order approved", timestamp: "2025-04-02T09:00:00Z", by: "PharmaCorp Industries" },
      { event: "Shipped to distributor", timestamp: "2025-04-03T14:00:00Z", by: "PharmaCorp Industries", batchAllocation: [{ batchId: "B-PCM-002", qty: 500 }] },
      { event: "Received by distributor", timestamp: "2025-04-05T11:00:00Z", by: "MediDistrib North" },
    ],
    createdAt: "2025-04-01T10:00:00Z",
  },
  {
    id: "DO-002",
    type: "distributor-to-manufacturer",
    from: "d1",
    to: "m1",
    drugId: "drug2",
    quantity: 300,
    status: "Received",
    timeline: [
      { event: "Order created", timestamp: "2025-04-04T08:00:00Z", by: "MediDistrib North" },
      { event: "Order approved", timestamp: "2025-04-04T15:00:00Z", by: "PharmaCorp Industries" },
      { event: "Shipped to distributor", timestamp: "2025-04-05T09:30:00Z", by: "PharmaCorp Industries", batchAllocation: [{ batchId: "B-AMX-001", qty: 300 }] },
      { event: "Received by distributor", timestamp: "2025-04-06T12:00:00Z", by: "MediDistrib North" },
    ],
    createdAt: "2025-04-04T08:00:00Z",
  },
  {
    id: "DO-003",
    type: "distributor-to-pharmacy",
    from: "d1",
    to: "p1",
    drugId: "drug1",
    quantity: 100,
    status: "Received",
    linkedPharmacyOrderId: "PO-001",
    timeline: [
      { event: "Shipped to pharmacy", timestamp: "2025-04-06T10:00:00Z", by: "MediDistrib North", batchAllocation: [{ batchId: "B-PCM-002", qty: 100 }] },
      { event: "Received by pharmacy", timestamp: "2025-04-07T11:30:00Z", by: "City Care Pharmacy" },
    ],
    createdAt: "2025-04-06T10:00:00Z",
  },
  {
    id: "DO-004",
    type: "distributor-to-manufacturer",
    from: "d2",
    to: "m1",
    drugId: "drug5",
    quantity: 600,
    status: "Pending",
    timeline: [
      { event: "Order created", timestamp: "2025-04-20T09:00:00Z", by: "MediDistrib South" },
    ],
    createdAt: "2025-04-20T09:00:00Z",
  },
  {
    id: "PO-001",
    type: "pharmacy-to-distributor",
    from: "p1",
    to: "d1",
    drugId: "drug1",
    quantity: 100,
    status: "Received",
    linkedDistributorOrderId: "DO-003",
    timeline: [
      { event: "Order created", timestamp: "2025-04-05T15:00:00Z", by: "City Care Pharmacy" },
      { event: "Shipped from distributor", timestamp: "2025-04-06T10:00:00Z", by: "MediDistrib North" },
      { event: "Received by pharmacy", timestamp: "2025-04-07T11:30:00Z", by: "City Care Pharmacy" },
    ],
    createdAt: "2025-04-05T15:00:00Z",
  },
  {
    id: "PO-002",
    type: "pharmacy-to-distributor",
    from: "p1",
    to: "d1",
    drugId: "drug3",
    quantity: 30,
    status: "Pending",
    prescriptionData: { doctorName: "Dr. Smith", customerId: "c2", file: "presc_c2_morphine.pdf", notes: "Post-surgical pain mgmt" },
    timeline: [
      { event: "Order created", timestamp: "2025-04-22T14:00:00Z", by: "City Care Pharmacy" },
    ],
    createdAt: "2025-04-22T14:00:00Z",
  },
];

// Blockchain mock — append-only event log
export const blockchain = [
  { hash: "0xa1b2c3", event: "BATCH_REGISTERED", payload: { batchId: "B-PCM-001", drugId: "drug1", quantity: 1200 }, timestamp: "2025-01-10T08:00:00Z", prevHash: "0x000000" },
  { hash: "0xa1b2c4", event: "ORDER_CREATED", payload: { orderId: "DO-001", from: "d1", to: "m1" }, timestamp: "2025-04-01T10:00:00Z", prevHash: "0xa1b2c3" },
  { hash: "0xa1b2c5", event: "ORDER_SHIPPED", payload: { orderId: "DO-001", batches: ["B-PCM-002"] }, timestamp: "2025-04-03T14:00:00Z", prevHash: "0xa1b2c4" },
];

export const seed = {
  drugs,
  manufacturers,
  distributors,
  pharmacies,
  manufacturerBatches,
  distributorInventories,
  pharmacyInventories,
  customers,
  orders,
  blockchain,
};
