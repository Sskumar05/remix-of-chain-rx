import { createContext, useContext, useState, useCallback, useMemo } from "react";
import { seed } from "@/data/mockData";

const SupplyChainContext = createContext(null);

const newId = (prefix) => `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 999)}`;
const nowIso = () => new Date().toISOString();

// Simple mock hash
const hashStr = (s) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h << 5) - h + s.charCodeAt(i) | 0;
  return "0x" + Math.abs(h).toString(16).padStart(8, "0");
};

export function SupplyChainProvider({ children }) {
  const [drugs, setDrugs] = useState(seed.drugs);
  const [manufacturers] = useState(seed.manufacturers);
  const [distributors, setDistributors] = useState(seed.distributors);
  const [pharmacies, setPharmacies] = useState(seed.pharmacies);
  const [manufacturerBatches, setManufacturerBatches] = useState(seed.manufacturerBatches);
  const [distributorInventories, setDistributorInventories] = useState(seed.distributorInventories);
  const [pharmacyInventories, setPharmacyInventories] = useState(seed.pharmacyInventories);
  const [customers, setCustomers] = useState(seed.customers);
  const [orders, setOrders] = useState(seed.orders);
  const [blockchain, setBlockchain] = useState(seed.blockchain);

  const appendBlockchain = useCallback((event, payload) => {
    setBlockchain(prev => {
      const prevHash = prev.length ? prev[prev.length - 1].hash : "0x000000";
      const ts = nowIso();
      const hash = hashStr(event + JSON.stringify(payload) + ts + prevHash);
      return [...prev, { hash, event, payload, timestamp: ts, prevHash }];
    });
  }, []);

  // Helpers ---------------------------------------------------------------
  const getDrug = (id) => drugs.find(d => d.id === id);
  const getDistributor = (id) => distributors.find(d => d.id === id);
  const getPharmacy = (id) => pharmacies.find(p => p.id === id);
  const getCustomer = (id) => customers.find(c => c.id === id);
  const getOrder = (id) => orders.find(o => o.id === id);

  // FEFO selection of batches for a drug
  const fefoAllocate = (batches, drugId, qty) => {
    const eligible = batches
      .filter(b => b.drugId === drugId && b.quantity > 0)
      .sort((a, b) => new Date(a.expiry) - new Date(b.expiry));
    const allocation = [];
    let remaining = qty;
    for (const b of eligible) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, b.quantity);
      allocation.push({ batchId: b.batchId, qty: take, expiry: b.expiry });
      remaining -= take;
    }
    return { allocation, shortfall: remaining };
  };

  // ---- Manufacturer actions ----
  const registerBatch = (batch) => {
    const newBatch = { ...batch, manufacturedAt: nowIso() };
    setManufacturerBatches(prev => [...prev, newBatch]);
    appendBlockchain("BATCH_REGISTERED", newBatch);
    return newBatch;
  };

  const approveDistributorOrder = (orderId) => {
    setOrders(prev => prev.map(o => o.id === orderId ? {
      ...o,
      status: "Approved",
      timeline: [...o.timeline, { event: "Order approved", timestamp: nowIso(), by: manufacturers[0].name }],
    } : o));
    appendBlockchain("ORDER_APPROVED", { orderId });
  };

  const rejectDistributorOrder = (orderId, reason) => {
    setOrders(prev => prev.map(o => o.id === orderId ? {
      ...o,
      status: "Rejected",
      timeline: [...o.timeline, { event: `Order rejected${reason ? `: ${reason}` : ""}`, timestamp: nowIso(), by: manufacturers[0].name }],
    } : o));
    appendBlockchain("ORDER_REJECTED", { orderId, reason });
  };

  const shipDistributorOrder = (orderId) => {
    const order = orders.find(o => o.id === orderId);
    if (!order) return { ok: false, error: "Order not found" };
    const { allocation, shortfall } = fefoAllocate(manufacturerBatches, order.drugId, order.quantity);
    if (shortfall > 0) return { ok: false, error: `Insufficient stock. Short by ${shortfall} units.` };

    // Reduce manufacturer batch quantities
    setManufacturerBatches(prev => {
      const map = new Map(prev.map(b => [b.batchId, { ...b }]));
      for (const a of allocation) {
        const b = map.get(a.batchId);
        if (b) b.quantity -= a.qty;
      }
      return Array.from(map.values());
    });

    setOrders(prev => prev.map(o => o.id === orderId ? {
      ...o,
      status: "Shipped",
      shippedBatches: allocation,
      timeline: [...o.timeline, { event: "Shipped to distributor", timestamp: nowIso(), by: manufacturers[0].name, batchAllocation: allocation }],
    } : o));
    appendBlockchain("ORDER_SHIPPED", { orderId, batches: allocation.map(a => a.batchId) });
    return { ok: true, allocation };
  };

  const markOrderReceivedByDistributor = (orderId) => {
    const order = orders.find(o => o.id === orderId);
    if (!order || !order.shippedBatches) {
      // Use timeline batchAllocation if shippedBatches not set
      const allocation = order?.timeline?.find(e => e.batchAllocation)?.batchAllocation || [];
      addToDistributorInventory(order.from, order.drugId, allocation, orderId);
    } else {
      addToDistributorInventory(order.from, order.drugId, order.shippedBatches, orderId);
    }
    setOrders(prev => prev.map(o => o.id === orderId ? {
      ...o,
      status: "Received",
      timeline: [...o.timeline, { event: "Received by distributor", timestamp: nowIso(), by: getDistributor(o.from)?.name }],
    } : o));
    appendBlockchain("ORDER_RECEIVED", { orderId, by: order.from });
  };

  const addToDistributorInventory = (distributorId, drugId, allocation, sourceOrderId) => {
    setDistributorInventories(prev => {
      const arr = [...(prev[distributorId] || [])];
      const drug = getDrug(drugId);
      for (const a of allocation) {
        const existing = arr.find(b => b.batchId === a.batchId);
        if (existing) existing.quantity += a.qty;
        else arr.push({ batchId: a.batchId, drugId, quantity: a.qty, expiry: a.expiry, efficiency: drug?.efficiency || "normal", sourceOrderId });
      }
      return { ...prev, [distributorId]: arr };
    });
  };

  // ---- Distributor actions ----
  const createDistributorOrder = (distributorId, drugId, quantity) => {
    const id = newId("DO");
    const order = {
      id, type: "distributor-to-manufacturer",
      from: distributorId, to: "m1",
      drugId, quantity, status: "Pending",
      timeline: [{ event: "Order created", timestamp: nowIso(), by: getDistributor(distributorId)?.name }],
      createdAt: nowIso(),
    };
    setOrders(prev => [order, ...prev]);
    appendBlockchain("ORDER_CREATED", { orderId: id, from: distributorId, to: "m1" });
    return order;
  };

  const shipPharmacyOrder = (pharmacyOrderId) => {
    const pOrder = orders.find(o => o.id === pharmacyOrderId);
    if (!pOrder) return { ok: false, error: "Order not found" };
    const distInv = distributorInventories[pOrder.to] || [];
    const { allocation, shortfall } = fefoAllocate(distInv, pOrder.drugId, pOrder.quantity);
    if (shortfall > 0) return { ok: false, error: `Insufficient distributor stock. Short by ${shortfall} units.` };

    // Reduce distributor inventory
    setDistributorInventories(prev => {
      const arr = (prev[pOrder.to] || []).map(b => ({ ...b }));
      for (const a of allocation) {
        const b = arr.find(x => x.batchId === a.batchId);
        if (b) b.quantity -= a.qty;
      }
      return { ...prev, [pOrder.to]: arr.filter(b => b.quantity > 0) };
    });

    // Create distributor->pharmacy order
    const doId = newId("DO");
    const dpOrder = {
      id: doId, type: "distributor-to-pharmacy",
      from: pOrder.to, to: pOrder.from,
      drugId: pOrder.drugId, quantity: pOrder.quantity, status: "Shipped",
      shippedBatches: allocation,
      linkedPharmacyOrderId: pharmacyOrderId,
      timeline: [{ event: "Shipped to pharmacy", timestamp: nowIso(), by: getDistributor(pOrder.to)?.name, batchAllocation: allocation }],
      createdAt: nowIso(),
    };

    setOrders(prev => [
      dpOrder,
      ...prev.map(o => o.id === pharmacyOrderId ? {
        ...o,
        status: "Shipped",
        linkedDistributorOrderId: doId,
        timeline: [...o.timeline, { event: "Shipped from distributor", timestamp: nowIso(), by: getDistributor(pOrder.to)?.name }],
      } : o),
    ]);
    appendBlockchain("ORDER_SHIPPED", { orderId: doId, linked: pharmacyOrderId, batches: allocation.map(a => a.batchId) });
    return { ok: true, doId, allocation };
  };

  const requestFromManufacturerForPharmacyOrder = (pharmacyOrderId) => {
    const pOrder = orders.find(o => o.id === pharmacyOrderId);
    if (!pOrder) return null;
    const distOrder = createDistributorOrder(pOrder.to, pOrder.drugId, pOrder.quantity);
    setOrders(prev => prev.map(o => o.id === pharmacyOrderId ? {
      ...o,
      status: "Waiting for stock",
      timeline: [...o.timeline, { event: `Stock requested from manufacturer (${distOrder.id})`, timestamp: nowIso(), by: getDistributor(pOrder.to)?.name }],
    } : o));
    return distOrder;
  };

  // ---- Pharmacy actions ----
  const createPharmacyOrder = (pharmacyId, drugId, quantity, prescriptionData = null) => {
    const ph = getPharmacy(pharmacyId);
    if (!ph) return null;
    const id = newId("PO");
    const order = {
      id, type: "pharmacy-to-distributor",
      from: pharmacyId, to: ph.distributorId,
      drugId, quantity, status: "Pending",
      prescriptionData,
      timeline: [{ event: "Order created", timestamp: nowIso(), by: ph.name }],
      createdAt: nowIso(),
    };
    setOrders(prev => [order, ...prev]);
    appendBlockchain("ORDER_CREATED", { orderId: id, from: pharmacyId, to: ph.distributorId });
    return order;
  };

  const markOrderReceivedByPharmacy = (pharmacyOrderId) => {
    const pOrder = orders.find(o => o.id === pharmacyOrderId);
    if (!pOrder) return;
    // Find linked distributor->pharmacy order with batches
    const linked = pOrder.linkedDistributorOrderId
      ? orders.find(o => o.id === pOrder.linkedDistributorOrderId)
      : null;
    const allocation = linked?.shippedBatches || [];
    addToPharmacyInventory(pOrder.from, pOrder.drugId, allocation, pharmacyOrderId);

    setOrders(prev => prev.map(o => {
      if (o.id === pharmacyOrderId) return {
        ...o, status: "Received",
        timeline: [...o.timeline, { event: "Received by pharmacy", timestamp: nowIso(), by: getPharmacy(o.from)?.name }],
      };
      if (linked && o.id === linked.id) return {
        ...o, status: "Received",
        timeline: [...o.timeline, { event: "Received by pharmacy", timestamp: nowIso(), by: getPharmacy(pOrder.from)?.name }],
      };
      return o;
    }));
    appendBlockchain("ORDER_RECEIVED", { orderId: pharmacyOrderId, by: pOrder.from });
  };

  const addToPharmacyInventory = (pharmacyId, drugId, allocation, sourceOrderId) => {
    setPharmacyInventories(prev => {
      const arr = [...(prev[pharmacyId] || [])];
      const drug = getDrug(drugId);
      for (const a of allocation) {
        const existing = arr.find(b => b.batchId === a.batchId);
        if (existing) existing.quantity += a.qty;
        else arr.push({ batchId: a.batchId, drugId, quantity: a.qty, expiry: a.expiry, efficiency: drug?.efficiency || "normal", sourceOrderId });
      }
      return { ...prev, [pharmacyId]: arr };
    });
  };

  const sellToCustomer = ({ pharmacyId, batchId, quantity, customerId, prescriptionData }) => {
    const inv = pharmacyInventories[pharmacyId] || [];
    const batch = inv.find(b => b.batchId === batchId);
    if (!batch || batch.quantity < quantity) return { ok: false, error: "Insufficient stock" };

    setPharmacyInventories(prev => {
      const arr = (prev[pharmacyId] || []).map(b => b.batchId === batchId ? { ...b, quantity: b.quantity - quantity } : b);
      return { ...prev, [pharmacyId]: arr.filter(b => b.quantity > 0) };
    });

    const sale = {
      saleId: newId("SALE"),
      drugId: batch.drugId,
      batchId, quantity,
      date: nowIso(),
      pharmacyId,
      prescriptionData: prescriptionData || null,
      sourceOrderId: batch.sourceOrderId,
    };
    setCustomers(prev => prev.map(c => c.id === customerId ? { ...c, purchaseHistory: [...c.purchaseHistory, sale] } : c));

    // Append final timeline event to source pharmacy order
    if (batch.sourceOrderId) {
      setOrders(prev => prev.map(o => o.id === batch.sourceOrderId ? {
        ...o,
        timeline: [...o.timeline, { event: `Sold to customer (${quantity} units)`, timestamp: nowIso(), by: getPharmacy(pharmacyId)?.name, customerId }],
      } : o));
    }
    appendBlockchain("DRUG_SOLD", { batchId, quantity, customerId, pharmacyId });
    return { ok: true, sale };
  };

  // ---- Distributor management (manufacturer side) ----
  const upsertDistributor = (dist) => {
    setDistributors(prev => {
      const exists = prev.find(d => d.id === dist.id);
      if (exists) return prev.map(d => d.id === dist.id ? { ...d, ...dist } : d);
      return [...prev, { ...dist, id: dist.id || newId("d"), assignedPharmacies: dist.assignedPharmacies || [] }];
    });
  };
  const deleteDistributor = (id) => setDistributors(prev => prev.filter(d => d.id !== id));

  const upsertPharmacy = (ph) => {
    setPharmacies(prev => {
      const exists = prev.find(p => p.id === ph.id);
      if (exists) return prev.map(p => p.id === ph.id ? { ...p, ...ph } : p);
      return [...prev, { ...ph, id: ph.id || newId("p") }];
    });
    // Sync distributor.assignedPharmacies
    setDistributors(prev => prev.map(d => ({
      ...d,
      assignedPharmacies: d.id === ph.distributorId
        ? Array.from(new Set([...(d.assignedPharmacies || []), ph.id]))
        : (d.assignedPharmacies || []).filter(pid => pid !== ph.id),
    })));
  };
  const deletePharmacy = (id) => {
    setPharmacies(prev => prev.filter(p => p.id !== id));
    setDistributors(prev => prev.map(d => ({ ...d, assignedPharmacies: (d.assignedPharmacies || []).filter(pid => pid !== id) })));
  };

  // ---- Customer CRUD ----
  const upsertCustomer = (c) => {
    setCustomers(prev => {
      const exists = prev.find(x => x.id === c.id);
      if (exists) return prev.map(x => x.id === c.id ? { ...x, ...c } : x);
      return [...prev, { ...c, id: c.id || newId("c"), purchaseHistory: c.purchaseHistory || [] }];
    });
  };
  const deleteCustomer = (id) => setCustomers(prev => prev.filter(c => c.id !== id));

  // Verify drug — find provenance
  const verifyDrug = (batchId) => {
    const mb = manufacturerBatches.find(b => b.batchId === batchId);
    const usedInOrders = orders.filter(o =>
      (o.shippedBatches || []).some(a => a.batchId === batchId) ||
      (o.timeline || []).some(t => (t.batchAllocation || []).some(a => a.batchId === batchId))
    );
    const inDistInv = Object.entries(distributorInventories).flatMap(([dId, arr]) =>
      arr.filter(b => b.batchId === batchId).map(b => ({ ...b, distributorId: dId }))
    );
    const inPharmInv = Object.entries(pharmacyInventories).flatMap(([pId, arr]) =>
      arr.filter(b => b.batchId === batchId).map(b => ({ ...b, pharmacyId: pId }))
    );
    return { authentic: !!mb, manufacturerBatch: mb, usedInOrders, inDistInv, inPharmInv };
  };

  const value = useMemo(() => ({
    // data
    drugs, manufacturers, distributors, pharmacies,
    manufacturerBatches, distributorInventories, pharmacyInventories,
    customers, orders, blockchain,
    // helpers
    getDrug, getDistributor, getPharmacy, getCustomer, getOrder,
    fefoAllocate, verifyDrug,
    // manufacturer
    registerBatch, approveDistributorOrder, rejectDistributorOrder, shipDistributorOrder,
    upsertDistributor, deleteDistributor, upsertPharmacy, deletePharmacy,
    // distributor
    createDistributorOrder, markOrderReceivedByDistributor,
    shipPharmacyOrder, requestFromManufacturerForPharmacyOrder,
    // pharmacy
    createPharmacyOrder, markOrderReceivedByPharmacy, sellToCustomer,
    upsertCustomer, deleteCustomer,
    setDrugs,
  }), [drugs, distributors, pharmacies, manufacturerBatches, distributorInventories, pharmacyInventories, customers, orders, blockchain]);

  return <SupplyChainContext.Provider value={value}>{children}</SupplyChainContext.Provider>;
}

export const useSupplyChain = () => {
  const ctx = useContext(SupplyChainContext);
  if (!ctx) throw new Error("useSupplyChain must be used inside SupplyChainProvider");
  return ctx;
};
