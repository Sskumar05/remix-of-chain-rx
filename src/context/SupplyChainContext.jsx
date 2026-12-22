import { createContext, useContext, useState, useCallback, useMemo, useEffect, useRef } from "react";
import { ethers } from "ethers";
import CONTRACT_ABI from "@/utils/contractABI.json";
import { applyCustomerPurchase } from "@/utils/customerPurchase";
import { useAuth } from "@/context/AuthContext";
import toast from "react-hot-toast";

const SupplyChainContext = createContext(null);
const CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS;

export function SupplyChainProvider({ children }) {
  const { logout } = useAuth();
  const connectRequestIdRef = useRef(0);
  const backendTokenRef = useRef({ address: null, token: null });
  const [account, setAccount] = useState(null);
  const [role, setRole] = useState(null); // 0: None, 1: Manufacturer, 2: Distributor, 3: Pharmacy
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminAddress, setAdminAddress] = useState(null);
  const [provider, setProvider] = useState(null);
  const [contract, setContract] = useState(null);

  const [drugs, setDrugs] = useState([]);
  const [manufacturers] = useState([]);

  const [distributors, setDistributors] = useState(() => {
    const saved = localStorage.getItem('distributors');
    return saved ? JSON.parse(saved) : [];
  });
  
  const [pharmacies, setPharmacies] = useState(() => {
    const saved = localStorage.getItem('pharmacies');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem('distributors', JSON.stringify(distributors));
  }, [distributors]);

  useEffect(() => {
    localStorage.setItem('pharmacies', JSON.stringify(pharmacies));
  }, [pharmacies]);

  const [customers, setCustomers] = useState(() => {
    const saved = localStorage.getItem('customers');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem('customers', JSON.stringify(customers));
  }, [customers]);

  const [manufacturerBatches, setManufacturerBatches] = useState([]);
  const [distributorInventories, setDistributorInventories] = useState({});
  const [pharmacyInventories, setPharmacyInventories] = useState({});
  const [orders, setOrders] = useState(() => {
    const saved = localStorage.getItem('orders');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem('orders', JSON.stringify(orders));
  }, [orders]);

  const [blockchain, setBlockchain] = useState([]);


  const connectWallet = useCallback(async (isAuto = false) => {
    if (!window.ethereum) return alert("MetaMask not found");
    const reqId = ++connectRequestIdRef.current;
    const isStale = () => reqId !== connectRequestIdRef.current;

    try {
      const expectedChainIdRaw = import.meta.env.VITE_NETWORK_ID;
      if (!expectedChainIdRaw || !/^\d+$/.test(String(expectedChainIdRaw))) {
        if (!isStale()) toast.error("Network configuration error: VITE_NETWORK_ID is missing or invalid.");
        return null;
      }
      const expectedChainId = BigInt(expectedChainIdRaw);

      const provider = new ethers.BrowserProvider(window.ethereum);
      const accounts = await provider.send(isAuto ? "eth_accounts" : "eth_requestAccounts", []);
      if (isStale()) return null;

      if (!accounts || accounts.length === 0) {
        setAccount(null);
        setRole(null);
        setIsAdmin(false);
        setAdminAddress(null);
        setProvider(null);
        setContract(null);
        logout();
        return null;
      }

      const network = await provider.getNetwork();
      if (isStale()) return null;

      if (network.chainId !== expectedChainId) {
        toast.error(`Wrong Network! MetaMask is on Chain ID ${network.chainId}, expected ${expectedChainId}.`);
        setAccount(null);
        setRole(null);
        setIsAdmin(false);
        setAdminAddress(null);
        setProvider(null);
        setContract(null);
        logout();
        return null;
      }

      const signer = await provider.getSigner();
      if (isStale()) return null;
      
      // Verify contract deployment
      const code = await provider.getCode(CONTRACT_ADDRESS);
      if (isStale()) return null;

      if (code === "0x" || code === "0x0") {
        toast.error("Smart contract not found at the configured address. Please redeploy.");
        console.error("Contract not found at:", CONTRACT_ADDRESS);
        return null;
      }

      const contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const userRole = await contract.getRole(accounts[0]);
      if (isStale()) return null;

      let contractAdmin = null;
      try {
        contractAdmin = await contract.admin();
      } catch {
        contractAdmin = null;
      }
      if (isStale()) return null;

      // Revalidate selected account and chain immediately before committing
      const latestAccounts = await window.ethereum.request({ method: "eth_accounts" });
      if (isStale()) return null;
      if (!latestAccounts || latestAccounts.length === 0 || latestAccounts[0].toLowerCase() !== accounts[0].toLowerCase()) {
        return null;
      }
      const latestNetwork = await provider.getNetwork();
      if (isStale() || latestNetwork.chainId !== expectedChainId) {
        return null;
      }

      const adminMatch = Boolean(contractAdmin && contractAdmin.toLowerCase() === accounts[0].toLowerCase());
      setAccount(accounts[0]);
      setProvider(provider);
      setContract(contract);
      setRole(Number(userRole));
      setIsAdmin(adminMatch);
      setAdminAddress(contractAdmin);
      
      return { account: accounts[0], role: Number(userRole), isAdmin: adminMatch, adminAddress: contractAdmin };
    } catch (err) {
      if (!isStale()) console.error(err);
      return null;
    }
  }, [logout]);

  useEffect(() => {
    let mounted = true;
    const checkConnection = async () => {
      if (window.ethereum) {
        const accounts = await window.ethereum.request({ method: "eth_accounts" });
        if (mounted && accounts.length > 0) connectWallet(true);
      }
    };
    checkConnection();

    if (!window.ethereum) return;

    const handleAccountsChanged = (accounts) => {
      connectRequestIdRef.current += 1;
      logout();
      if (accounts && accounts.length > 0) {
        connectWallet(true);
      } else {
        setAccount(null);
        setRole(null);
        setIsAdmin(false);
        setAdminAddress(null);
        setProvider(null);
        setContract(null);
      }
    };

    const handleChainChanged = () => {
      connectRequestIdRef.current += 1;
      logout();
      connectWallet(true);
    };

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);

    return () => {
      mounted = false;
      connectRequestIdRef.current += 1;
      window.ethereum.removeListener("accountsChanged", handleAccountsChanged);
      window.ethereum.removeListener("chainChanged", handleChainChanged);
    };
  }, [connectWallet, logout]);

  // Helpers ---------------------------------------------------------------
  const getDrug = (id) => drugs.find(d => d.id === id) || { name: id };
  const getDistributor = (id) => distributors.find(d => d.id === id || d.walletAddress === id);
  const getPharmacy = (id) => pharmacies.find(p => p.id === id || p.walletAddress === id);
  const getCustomer = (id) => customers.find(c => c.id === id || c.walletAddress === id);
  const getOrder = (id) => orders.find(o => o.id === id);

  const fefoAllocate = (batches, drugId, qty) => {
    const eligible = batches
      .filter(b => (b.drugId === drugId || b.drugName === drugId) && b.quantity > 0)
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

  const verifyDrug = (id) => {
    const batch = allBatches.find(b => b.batchId === id);
    if (!batch) return { authentic: false };

    // Find if it was transferred to any distributors (Shipments where status is Delivered)
    const distTransfers = shipments.filter(s => (s.batchId === id || s.sourceBatchId === id) && s.status === 2 && s.to?.toLowerCase() !== account?.toLowerCase());
    
    // Find if it's in a pharmacy (Shipments where status is Delivered and to is a pharmacy)
    const pharmTransfers = shipments.filter(s => (s.batchId === id || s.sourceBatchId === id) && s.status === 2);

    // Find sales
    const drugSales = orders.filter(s => s.batchId === id);
    
    return { 
      authentic: true, 
      manufacturerBatch: batch, 
      inDistInv: distTransfers,
      inPharmInv: pharmTransfers,
      sales: drugSales
    };
  };

  const [allBatches, setAllBatches] = useState([]);
  const [distributorRequests, setDistributorRequests] = useState([]);  // my own requests (as distributor)
  const [pharmacyRequests, setPharmacyRequests] = useState([]);         // my own requests (as pharmacy)
  const [allDistributorRequests, setAllDistributorRequests] = useState([]); // all dist requests (for manufacturer)
  const [allPharmacyRequests, setAllPharmacyRequests] = useState([]);        // all pharm requests (for distributor)
  const [shipments, setShipments] = useState([]);                            // all shipments relevant to current role

  const fetchInventory = useCallback(async () => {
    if (!contract || !account) return;
    try {
      const batchIds = await contract.getAllBatchIds();

      // Load ALL batches so any role can see available drugs
      const all = [];
      for (const id of batchIds) {
        const details = await contract.batches(id);
        all.push({
          batchId: id,
          drugName: details.drugName,
          quantity: Number(details.remainingQuantity),
          totalQuantity: Number(details.totalQuantity),
          expiry: details.expiryDate,
          mfgDate: details.mfgDate,
          ipfsHash: details.ipfsHash,
          manufacturer: details.manufacturer,
          isActive: details.isActive,
          createdAt: Number(details.createdAt)
        });
      }
      setAllBatches(all);

      // Extract unique drugs from the batches to populate catalogs/dropdowns
      const uniqueDrugNames = [...new Set(all.map(b => b.drugName))];
      setDrugs(uniqueDrugNames.map(name => ({ id: name, name })));

      // Manufacturer-specific: my batches + ALL distributor requests
      if (role === 1) {
        const mBatches = all.filter(
          b => b.manufacturer.toLowerCase() === account.toLowerCase()
        );
        setManufacturerBatches(mBatches);

        // Fetch all distributor requests
        try {
          const distReqCount = await contract.distributorRequestCounter();
          const allDistReqs = [];
          for (let rid = 1; rid <= Number(distReqCount); rid++) {
            const r = await contract.distributorRequests(rid);
            allDistReqs.push({
              requestId: Number(r.requestId),
              requester: r.requester,
              drugName: r.drugName,
              quantity: Number(r.quantity),
              preferredBatchId: r.preferredBatchId,
              status: Number(r.status), // 0=Pending,1=Approved,2=Rejected,3=Shipped
              timestamp: Number(r.timestamp)
            });
          }
          setAllDistributorRequests(allDistReqs);
        } catch (e) { console.error("All dist reqs:", e); }
      }

      // Distributor-specific: my inventory + my requests + incoming shipments + all pharmacy requests
      if (role === 2) {
        const newDistInv = {};
        for (const id of batchIds) {
          const qty = await contract.distributorInventory(account, id);
          if (qty > 0n) {
            const details = all.find(b => b.batchId === id);
            if (!newDistInv[account]) newDistInv[account] = [];
            newDistInv[account].push({
              batchId: id,
              drugName: details?.drugName || id,
              quantity: Number(qty),
              expiry: details?.expiry,
              ipfsHash: details?.ipfsHash,
              manufacturer: details?.manufacturer
            });
          }
        }
        setDistributorInventories(newDistInv);

        // My requests to manufacturer
        try {
          const distReqCount = await contract.distributorRequestCounter();
          const myReqs = [];
          for (let rid = 1; rid <= Number(distReqCount); rid++) {
            const r = await contract.distributorRequests(rid);
            if (r.requester.toLowerCase() === account.toLowerCase()) {
              myReqs.push({
                requestId: Number(r.requestId),
                drugName: r.drugName,
                quantity: Number(r.quantity),
                preferredBatchId: r.preferredBatchId,
                status: Number(r.status),
                timestamp: Number(r.timestamp)
              });
            }
          }
          setDistributorRequests(myReqs);
        } catch (e) { console.error("Dist requests:", e); }

        // All pharmacy requests (distributor needs to fulfill them)
        try {
          const pharmReqCount = await contract.pharmacyRequestCounter();
          const allPhReqs = [];
          for (let rid = 1; rid <= Number(pharmReqCount); rid++) {
            const r = await contract.pharmacyRequests(rid);
            allPhReqs.push({
              requestId: Number(r.requestId),
              requester: r.requester,
              drugName: r.drugName,
              quantity: Number(r.quantity),
              status: Number(r.status),
              timestamp: Number(r.timestamp)
            });
          }
          setAllPharmacyRequests(allPhReqs);
        } catch (e) { console.error("All pharm reqs:", e); }

        // Incoming shipments addressed to this distributor
        try {
          const shipCount = await contract.shipmentCounter();
          const incoming = [];
          for (let sid = 1; sid <= Number(shipCount); sid++) {
            const s = await contract.shipments(sid);
            if (s.to.toLowerCase() === account.toLowerCase()) {
              incoming.push({
                shipmentId: Number(s.shipmentId),
                shipmentRef: s.shipmentRef,
                batchId: s.sourceBatchId,
                drugName: s.drugName,
                quantity: Number(s.quantity),
                from: s.from,
                to: s.to,
                status: Number(s.status), // 0=Created,1=InTransit,2=Delivered
                location: s.currentLocation,
                timestamp: Number(s.timestamp)
              });
            }
          }
          setShipments(incoming);
        } catch (e) { console.error("Shipments:", e); }
      }

      // Pharmacy-specific: my inventory + my requests + incoming shipments
      if (role === 3) {
        const newPhInv = {};
        for (const id of batchIds) {
          const qty = await contract.pharmacyInventory(account, id);
          if (qty > 0n) {
            const details = all.find(b => b.batchId === id);
            if (!newPhInv[account]) newPhInv[account] = [];
            newPhInv[account].push({
              batchId: id,
              drugName: details?.drugName || id,
              quantity: Number(qty),
              expiry: details?.expiry,
              ipfsHash: details?.ipfsHash
            });
          }
        }
        setPharmacyInventories(newPhInv);

        try {
          const pharmReqCount = await contract.pharmacyRequestCounter();
          const myReqs = [];
          for (let rid = 1; rid <= Number(pharmReqCount); rid++) {
            const r = await contract.pharmacyRequests(rid);
            if (r.requester.toLowerCase() === account.toLowerCase()) {
              myReqs.push({
                requestId: Number(r.requestId),
                drugName: r.drugName,
                quantity: Number(r.quantity),
                status: Number(r.status),
                timestamp: Number(r.timestamp)
              });
            }
          }
          setPharmacyRequests(myReqs);
        } catch (e) { console.error("Pharm requests:", e); }

        // Incoming shipments addressed to this pharmacy
        try {
          const shipCount = await contract.shipmentCounter();
          const incoming = [];
          for (let sid = 1; sid <= Number(shipCount); sid++) {
            const s = await contract.shipments(sid);
            if (s.to.toLowerCase() === account.toLowerCase()) {
              incoming.push({
                shipmentId: Number(s.shipmentId),
                shipmentRef: s.shipmentRef,
                batchId: s.sourceBatchId,
                drugName: s.drugName,
                quantity: Number(s.quantity),
                from: s.from,
                status: Number(s.status),
                location: s.currentLocation,
                timestamp: Number(s.timestamp)
              });
            }
          }
          setShipments(incoming);
        } catch (e) { console.error("Pharm shipments:", e); }
      }

    } catch (err) {
      console.error("Error fetching inventory:", err);
    }
  }, [contract, account, role]);

  useEffect(() => {
    if (contract && account) fetchInventory();
  }, [contract, account, fetchInventory]);

  // ---- Actions ----
  const registerBatch = useCallback(async (data) => {
    if (!contract) return { ok: false, error: "Contract not loaded" };
    try {
      const tx = await contract.registerBatch(data.drugName, BigInt(data.quantity), data.mfgDate, data.expiryDate, data.ipfsHash);
      await tx.wait();
      await fetchInventory();
      return { ok: true };
    } catch (err) {
      console.error(err);
      return { ok: false, error: err.message };
    }
  }, [contract, fetchInventory]);

  const approveAndShipDistributorOrder = useCallback(async (requestId, batchId, quantity, location) => {
    if (!contract) return { ok: false, error: "Contract not loaded" };
    try {
      // Step 1: Approve (No batchId needed anymore)
      const tx1 = await contract.approveDistributorRequest(BigInt(requestId));
      await tx1.wait();
      // Step 2: Ship
      const tx2 = await contract.shipToDistributor(BigInt(requestId), batchId, BigInt(quantity), location);
      await tx2.wait();
      await fetchInventory();
      return { ok: true };
    } catch (err) {
      console.error(err);
      return { ok: false, error: err.shortMessage || err.message };
    }
  }, [contract, fetchInventory]);

  const approveOnlyDistributorOrder = useCallback(async (requestId) => {
    if (!contract) return { ok: false, error: "Contract not loaded" };
    try {
      const tx = await contract.approveDistributorRequest(BigInt(requestId));
      await tx.wait();
      await fetchInventory();
      return { ok: true };
    } catch (err) {
      console.error(err);
      return { ok: false, error: err.shortMessage || err.message };
    }
  }, [contract, fetchInventory]);

  const shipDistributorOrder = useCallback(async (orderId, batchId, quantity, location) => {
    if (!contract) return { ok: false, error: "Contract not loaded" };
    try {
      const tx = await contract.shipToDistributor(BigInt(orderId), batchId, BigInt(quantity), location);
      await tx.wait();
      await fetchInventory();
      return { ok: true };
    } catch (err) {
      console.error(err);
      return { ok: false, error: err.message };
    }
  }, [contract, fetchInventory]);

  const markOrderReceivedByDistributor = useCallback(async (shipmentId, location) => {
    if (!contract) return { ok: false, error: "Contract not loaded" };
    try {
      const tx = await contract.receiveShipment(BigInt(shipmentId), location);
      await tx.wait();
      await fetchInventory();
      return { ok: true };
    } catch (err) {
      console.error(err);
      return { ok: false, error: err.message };
    }
  }, [contract, fetchInventory]);

  const revokeRoleOnChain = useCallback(async (address) => {
    if (!isAdmin) {
      return { ok: false, error: "Only the verified Contract Admin can revoke roles." };
    }
    if (!contract) {
      toast.error("Smart contract not loaded. Try refreshing.");
      return { ok: false, error: "Contract not loaded" };
    }
    try {
      const network = await provider.getNetwork();
      const expectedChainId = BigInt(import.meta.env.VITE_NETWORK_ID || "1337");
      if (network.chainId !== expectedChainId) {
        const msg = `Wrong Network! Your MetaMask is on Chain ID ${network.chainId}, but the app expects ${expectedChainId}.`;
        toast.error(msg);
        return { ok: false, error: msg };
      }
      const tx = await contract.revokeRole(address, { gasLimit: 200000 });
      const receipt = await tx.wait();
      if (!receipt || receipt.status !== 1) {
        return { ok: false, error: "Transaction failed on-chain." };
      }
      return { ok: true };
    } catch (err) {
      console.error(err);
      let msg = err.reason || err.shortMessage || err.message || "Transaction failed.";
      if (err.code === 4001 || msg.toLowerCase().includes("rejected")) {
        msg = "Transaction was rejected in MetaMask.";
      }
      return { ok: false, error: msg };
    }
  }, [contract, provider, isAdmin]);

  const getRoleForAddress = useCallback(async (address) => {
    if (!contract) return null;
    const r = await contract.getRole(address);
    return Number(r);
  }, [contract]);

  const registerParticipantOnChain = useCallback(async (address, expectedRoleId, methodName) => {
    if (!account || !contract || !provider) {
      return { ok: false, error: "Wallet or smart contract is not connected." };
    }
    if (role !== 1) {
      return { ok: false, error: "Only a registered Manufacturer can perform this action." };
    }
    const trimmed = typeof address === "string" ? address.trim() : "";
    if (!ethers.isAddress(trimmed) || trimmed === ethers.ZeroAddress) {
      return { ok: false, error: "Invalid or zero wallet address." };
    }
    if (trimmed.toLowerCase() === account.toLowerCase()) {
      return { ok: false, error: "Self-registration is not allowed." };
    }
    try {
      const network = await provider.getNetwork();
      const expectedChainId = BigInt(import.meta.env.VITE_NETWORK_ID || "1337");
      if (network.chainId !== expectedChainId) {
        return { ok: false, error: `Wrong Network! Expected Chain ID ${expectedChainId}, got ${network.chainId}.` };
      }

      const existingRole = Number(await contract.getRole(trimmed));
      if (existingRole !== 0) {
        return { ok: false, error: "This wallet already has an on-chain role assigned." };
      }

      const tx = await contract[methodName](trimmed, { gasLimit: 200000 });
      const receipt = await tx.wait();
      if (!receipt || receipt.status !== 1) {
        return { ok: false, error: "Transaction failed on-chain." };
      }

      const onChainRole = Number(await contract.getRole(trimmed));
      const registrar = await contract.registeredBy(trimmed);
      if (onChainRole !== expectedRoleId) {
        return { ok: false, error: "On-chain role verification failed." };
      }
      if (!registrar || registrar.toLowerCase() !== account.toLowerCase()) {
        return { ok: false, error: "On-chain registeredBy verification failed." };
      }
      return { ok: true, role: onChainRole, registeredBy: registrar };
    } catch (err) {
      let msg = err.reason || err.shortMessage || err.message || "Transaction failed.";
      if (err.code === 4001 || msg.toLowerCase().includes("rejected")) {
        msg = "Transaction was rejected in MetaMask.";
      }
      return { ok: false, error: msg };
    }
  }, [account, contract, provider, role]);

  const registerDistributorOnChain = useCallback(
    (address) => registerParticipantOnChain(address, 2, "registerDistributor"),
    [registerParticipantOnChain]
  );

  const registerPharmacyOnChain = useCallback(
    (address) => registerParticipantOnChain(address, 3, "registerPharmacy"),
    [registerParticipantOnChain]
  );

  const revokeParticipantRoleOnChain = useCallback(async (address) => {
    if (!account || !contract || !provider) {
      return { ok: false, error: "Wallet or smart contract is not connected." };
    }
    if (role !== 1) {
      return { ok: false, error: "Only a registered Manufacturer can revoke participant roles." };
    }
    const trimmed = typeof address === "string" ? address.trim() : "";
    if (!ethers.isAddress(trimmed) || trimmed === ethers.ZeroAddress) {
      return { ok: false, error: "Invalid or zero wallet address." };
    }
    try {
      const tx = await contract.revokeParticipantRole(trimmed, { gasLimit: 200000 });
      const receipt = await tx.wait();
      if (!receipt || receipt.status !== 1) {
        return { ok: false, error: "Transaction failed on-chain." };
      }
      const onChainRole = Number(await contract.getRole(trimmed));
      const registrar = await contract.registeredBy(trimmed);
      if (onChainRole !== 0 || registrar !== ethers.ZeroAddress) {
        return { ok: false, error: "On-chain revocation verification failed." };
      }
      return { ok: true };
    } catch (err) {
      let msg = err.reason || err.shortMessage || err.message || "Transaction failed.";
      if (err.code === 4001 || msg.toLowerCase().includes("rejected")) {
        msg = "Transaction was rejected in MetaMask.";
      }
      return { ok: false, error: msg };
    }
  }, [account, contract, provider, role]);

  const assignRoleOnChain = useCallback(async (address, roleId) => {
    if (!isAdmin) {
      return { ok: false, error: "Only the verified Contract Admin can assign roles." };
    }
    if (!contract) {
      toast.error("Smart contract not loaded. Try refreshing.");
      return { ok: false, error: "Contract not loaded" };
    }
    try {
      // Network validation
      const network = await provider.getNetwork();
      console.log("Current Network Chain ID:", network.chainId.toString());
      
      const expectedChainId = BigInt(import.meta.env.VITE_NETWORK_ID || "1337");
      if (network.chainId !== expectedChainId) {
        const msg = `Wrong Network! Your MetaMask is on Chain ID ${network.chainId}, but the app expects ${expectedChainId}. Please switch networks in MetaMask.`;
        toast.error(msg);
        return { ok: false, error: msg };
      }

      console.log(`Requesting MetaMask to assign role ${roleId} to ${address}...`);
      toast.loading("Please approve the transaction in MetaMask", { id: "tx" });
      
      // We add a gasLimit to prevent estimation hangs which can happen with Ganache resets
      const tx = await contract.setRole(address, roleId, { gasLimit: 200000 });
      
      toast.loading("Transaction sent! Waiting for confirmation...", { id: "tx" });
      const receipt = await tx.wait();
      if (!receipt || receipt.status !== 1) {
        toast.error("Transaction failed on-chain.", { id: "tx" });
        return { ok: false, error: "Transaction failed on-chain." };
      }
      toast.success("Blockchain registration successful!", { id: "tx" });
      return { ok: true };
    } catch (err) {
      console.error("Role assignment failed:", err);
      let msg = err.message;
      if (msg.includes("rejected")) msg = "Transaction was rejected in MetaMask.";
      if (msg.includes("nonce")) msg = "MetaMask Nonce error! Please go to Settings > Advanced > Clear activity tab data.";
      if (msg.includes("Not Admin")) msg = "Only the Contract Admin can assign roles. Check your MetaMask account.";
      if (msg.includes("Internal JSON-RPC error")) msg = "MetaMask internal error. Please RESET your MetaMask account in Settings > Advanced.";
      
      toast.error(msg, { id: "tx" });
      return { ok: false, error: msg };
    }
  }, [contract, provider]);

  const upsertDistributor = useCallback(async (dist) => {
    const addr = dist.walletAddress?.trim() || "";
    if (!dist.name?.trim() || !dist.email?.trim() || !ethers.isAddress(addr) || addr === ethers.ZeroAddress) {
      return { ok: false, error: "Valid name, email, and non-zero wallet address are required." };
    }
    setDistributors(prev => {
      const exists = prev.find(d => d.id === dist.id);
      if (exists) return prev.map(d => d.id === dist.id ? { ...d, ...dist, walletAddress: addr } : d);
      return [...prev, { ...dist, walletAddress: addr, id: dist.id || "d-" + Date.now() }];
    });
    return { ok: true };
  }, []);

  const deleteDistributor = (id) => setDistributors(prev => prev.filter(d => d.id !== id));

  const upsertPharmacy = useCallback(async (ph) => {
    const addr = ph.walletAddress?.trim() || "";
    if (!ph.name?.trim() || !ph.email?.trim() || !ethers.isAddress(addr) || addr === ethers.ZeroAddress) {
      return { ok: false, error: "Valid name, email, and non-zero wallet address are required." };
    }
    setPharmacies(prev => {
      const exists = prev.find(p => p.id === ph.id);
      if (exists) return prev.map(p => p.id === ph.id ? { ...p, ...ph, walletAddress: addr } : p);
      return [...prev, { ...ph, walletAddress: addr, id: ph.id || "p-" + Date.now() }];
    });
    return { ok: true };
  }, []);

  const deletePharmacy = (id) => setPharmacies(prev => prev.filter(p => p.id !== id));

  const createDistributorOrder = useCallback(async (data) => {
    if (!contract) return { ok: false, error: "Contract not loaded" };
    try {
      const tx = await contract.requestFromManufacturer(data.drugName, BigInt(data.quantity), data.preferredBatchId || "");
      await tx.wait();
      await fetchInventory();
      return { ok: true };
    } catch (err) {
      console.error(err);
      return { ok: false, error: err.message };
    }
  }, [contract, fetchInventory]);

  const approveAndShipPharmacyOrder = useCallback(async (orderId, batchId, quantity, location) => {
    if (!contract) return { ok: false, error: "Contract not loaded" };
    try {
      const tx1 = await contract.approvePharmacyRequest(BigInt(orderId));
      await tx1.wait();
      const tx2 = await contract.shipToPharmacy(BigInt(orderId), batchId, BigInt(quantity), location);
      await tx2.wait();
      await fetchInventory();
      return { ok: true };
    } catch (err) {
      console.error(err);
      return { ok: false, error: err.message };
    }
  }, [contract, fetchInventory]);

  const shipPharmacyOrder = useCallback(async (orderId, batchId, quantity, location) => {
    if (!contract) return { ok: false, error: "Contract not loaded" };
    try {
      const tx = await contract.shipToPharmacy(BigInt(orderId), batchId, BigInt(quantity), location);
      await tx.wait();
      await fetchInventory();
      return { ok: true };
    } catch (err) {
      console.error(err);
      return { ok: false, error: err.message };
    }
  }, [contract, fetchInventory]);

  const createPharmacyOrder = useCallback(async (data) => {
    if (!contract) return { ok: false, error: "Contract not loaded" };
    try {
      const tx = await contract.requestFromDistributor(data.drugName, BigInt(data.quantity));
      await tx.wait();
      await fetchInventory();
      return { ok: true };
    } catch (err) {
      console.error(err);
      return { ok: false, error: err.message };
    }
  }, [contract, fetchInventory]);

  const approveOnlyPharmacyOrder = useCallback(async (requestId) => {
    if (!contract) return { ok: false, error: "Contract not loaded" };
    try {
      const tx = await contract.approvePharmacyRequest(BigInt(requestId));
      await tx.wait();
      await fetchInventory();
      return { ok: true };
    } catch (err) {
      console.error(err);
      return { ok: false, error: err.shortMessage || err.message };
    }
  }, [contract, fetchInventory]);

  const markOrderReceivedByPharmacy = useCallback(async (shipmentId, location) => {
    if (!contract) return { ok: false, error: "Contract not loaded" };
    try {
      const tx = await contract.receiveFromDistributor(BigInt(shipmentId), location);
      await tx.wait();
      await fetchInventory();
      return { ok: true };
    } catch (err) {
      console.error(err);
      return { ok: false, error: err.message };
    }
  }, [contract, fetchInventory]);

  const getBackendAuthToken = useCallback(async () => {
    if (!account || !provider) {
      throw new Error("Please connect your MetaMask wallet first.");
    }
    if (role !== 3) {
      throw new Error("Only a registered Pharmacy wallet can manage customers.");
    }
    const apiBase = import.meta.env.VITE_API_URL || `http://${window.location.hostname}:4000`;
    let token =
      backendTokenRef.current.address?.toLowerCase() === account.toLowerCase()
        ? backendTokenRef.current.token
        : null;
    if (token) return { apiBase, token };

    const nonceRes = await fetch(`${apiBase}/api/auth/nonce?address=${encodeURIComponent(account)}`);
    const nonceData = await nonceRes.json().catch(() => ({}));
    if (!nonceRes.ok || !nonceData.nonce || !nonceData.message) {
      throw new Error(nonceData.error || "Failed to obtain authentication nonce.");
    }
    const signer = await provider.getSigner();
    const signature = await signer.signMessage(nonceData.message);
    const verifyRes = await fetch(`${apiBase}/api/auth/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address: account, signature, nonce: nonceData.nonce }),
    });
    const verifyData = await verifyRes.json().catch(() => ({}));
    if (!verifyRes.ok || !verifyData.token) {
      throw new Error(verifyData.error || "Wallet signature verification failed.");
    }
    token = verifyData.token;
    backendTokenRef.current = { address: account, token };
    return { apiBase, token };
  }, [account, provider, role]);

  const loadCustomers = useCallback(async () => {
    if (!account || !provider || role !== 3) return [];
    const { apiBase, token } = await getBackendAuthToken();
    const res = await fetch(`${apiBase}/api/customers`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      backendTokenRef.current = { address: null, token: null };
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Failed to load customers.");
    }
    const mapped = (data.customers || []).map((c) => ({
      id: c.id,
      name: c.display_name,
      age: c.age ?? "",
      walletAddress: c.customer_wallet,
      publicConsent: Boolean(c.public_consent),
      pharmacyId: c.pharmacy_address,
      contact: c.contact ?? "",
      physicalAddress: c.physical_address ?? "",
      purchaseCount: Number(c.purchase_count ?? 0),
      purchaseHistory: [],
    }));
    setCustomers(mapped);
    return mapped;
  }, [account, provider, role, getBackendAuthToken]);

  const upsertCustomer = useCallback(async (cust) => {
    const { apiBase, token } = await getBackendAuthToken();
    const isUpdate = Boolean(cust.id && !String(cust.id).startsWith("c-"));
    const url = isUpdate
      ? `${apiBase}/api/customers/${encodeURIComponent(cust.id)}`
      : `${apiBase}/api/customers`;
    const res = await fetch(url, {
      method: isUpdate ? "PUT" : "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        displayName: cust.name,
        customerWallet: cust.walletAddress || "",
        publicConsent: Boolean(cust.publicConsent),
        age: cust.age === "" || cust.age === undefined || cust.age === null ? null : Number(cust.age),
        contact: cust.contact ?? "",
        physicalAddress: cust.physicalAddress ?? "",
      }),
    });
    if (res.status === 401) {
      backendTokenRef.current = { address: null, token: null };
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.customer) {
      throw new Error(data.error || "Failed to save customer.");
    }
    const saved = {
      id: data.customer.id,
      name: data.customer.display_name,
      age: data.customer.age ?? "",
      walletAddress: data.customer.customer_wallet,
      publicConsent: Boolean(data.customer.public_consent),
      pharmacyId: data.customer.pharmacy_address,
      contact: data.customer.contact ?? "",
      physicalAddress: data.customer.physical_address ?? "",
      purchaseCount: Number(data.customer.purchase_count ?? 0),
      purchaseHistory: cust.purchaseHistory || [],
    };
    setCustomers((prev) => {
      const exists = prev.find((c) => c.id === saved.id);
      if (exists) return prev.map((c) => (c.id === saved.id ? saved : c));
      return [saved, ...prev];
    });
    return saved;
  }, [getBackendAuthToken]);

  const deleteCustomer = useCallback(async (id) => {
    const { apiBase, token } = await getBackendAuthToken();
    const res = await fetch(`${apiBase}/api/customers/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      backendTokenRef.current = { address: null, token: null };
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Failed to archive customer.");
    }
    setCustomers((prev) => prev.filter((c) => c.id !== id));
  }, [getBackendAuthToken]);

  const mapSaleCustomerWithBackend = useCallback(async ({ saleId, displayName, publicConsent }) => {
    if (!account || !provider) {
      return { ok: false, error: "Please connect your MetaMask wallet first." };
    }
    if (role !== 3) {
      return { ok: false, error: "Only a registered Pharmacy wallet can map customer sales." };
    }
    const parsedSaleId = Number(saleId);
    if (!Number.isInteger(parsedSaleId) || parsedSaleId <= 0) {
      return { ok: false, error: "Valid positive Sale ID is required." };
    }
    const trimmedName = typeof displayName === "string" ? displayName.trim() : "";
    if (!trimmedName) {
      return { ok: false, error: "Customer display name is required." };
    }

    const apiBase = import.meta.env.VITE_API_URL || `http://${window.location.hostname}:4000`;
    try {
      const network = await provider.getNetwork();
      const expectedChainId = BigInt(import.meta.env.VITE_NETWORK_ID || "1337");
      if (network.chainId !== expectedChainId) {
        return { ok: false, error: `Wrong Network! Expected Chain ID ${expectedChainId}, got ${network.chainId}.` };
      }

      let token =
        backendTokenRef.current.address?.toLowerCase() === account.toLowerCase()
          ? backendTokenRef.current.token
          : null;

      if (!token) {
        const nonceRes = await fetch(`${apiBase}/api/auth/nonce?address=${encodeURIComponent(account)}`);
        const nonceData = await nonceRes.json().catch(() => ({}));
        if (!nonceRes.ok || !nonceData.nonce || !nonceData.message) {
          return { ok: false, error: nonceData.error || "Failed to obtain authentication nonce." };
        }

        const signer = await provider.getSigner();
        const signature = await signer.signMessage(nonceData.message);

        const verifyRes = await fetch(`${apiBase}/api/auth/verify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ address: account, signature, nonce: nonceData.nonce }),
        });
        const verifyData = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok || !verifyData.token) {
          return { ok: false, error: verifyData.error || "Wallet signature verification failed." };
        }

        token = verifyData.token;
        backendTokenRef.current = { address: account, token };
      }

      const mapRes = await fetch(`${apiBase}/api/sales/map`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          saleId: parsedSaleId,
          displayName: trimmedName,
          publicConsent: Boolean(publicConsent),
        }),
      });
      const mapData = await mapRes.json().catch(() => ({}));
      if (mapRes.status === 401) {
        backendTokenRef.current = { address: null, token: null };
      }
      if (!mapRes.ok) {
        return { ok: false, error: mapData.error || "Failed to map customer to sale." };
      }
      return { ok: true, ...mapData };
    } catch (err) {
      let msg = err.shortMessage || err.message || "Customer mapping failed.";
      if (err.code === 4001 || msg.toLowerCase().includes("rejected")) {
        msg = "Signature request was rejected in MetaMask.";
      }
      return { ok: false, error: msg };
    }
  }, [account, provider, role]);

  const sellToCustomer = useCallback(async (data) => {
    if (!contract) return { ok: false, error: "Contract not loaded" };
    try {
      const tx = await contract.sellToCustomer(
        data.batchId, 
        BigInt(data.quantity), 
        data.customerAddress, 
        data.prescriptionIPFS || "", 
        data.qrData || ""
      );
      const receipt = await tx.wait();
      if (!receipt || receipt.status !== 1) {
        return { ok: false, error: "Sale transaction failed on-chain." };
      }

      const signerAddress = (await contract.runner?.getAddress?.()) || account;
      let extractedSaleId = null;
      let parseError = null;
      let mismatchError = null;
      const expectedContractAddr = CONTRACT_ADDRESS?.toLowerCase();

      for (const log of receipt.logs || []) {
        if (log.address && expectedContractAddr && log.address.toLowerCase() !== expectedContractAddr) {
          continue;
        }
        let parsed = null;
        try {
          parsed = contract.interface.parseLog(log);
        } catch (e) {
          parseError = e;
          continue;
        }
        if (!parsed || parsed.name !== "DrugSold") continue;

        const evSaleIdBig = parsed.args.saleId;
        const evBatch = parsed.args.batchId;
        const evPharmacy = parsed.args.pharmacy;
        const evCustomer = parsed.args.customer;
        const evQtyBig = parsed.args.quantity;

        if (evSaleIdBig === undefined || evSaleIdBig === null || evSaleIdBig <= 0n) {
          mismatchError = "DrugSold event saleId missing or invalid.";
          continue;
        }
        if (evBatch !== data.batchId) {
          mismatchError = "DrugSold event batchId mismatch.";
          continue;
        }
        if (evPharmacy?.toLowerCase() !== signerAddress?.toLowerCase()) {
          mismatchError = "DrugSold event pharmacy mismatch.";
          continue;
        }
        if (evCustomer?.toLowerCase() !== data.customerAddress?.toLowerCase()) {
          mismatchError = "DrugSold event customer mismatch.";
          continue;
        }
        if (evQtyBig !== BigInt(data.quantity)) {
          mismatchError = "DrugSold event quantity mismatch.";
          continue;
        }

        extractedSaleId = evSaleIdBig.toString();
        break;
      }

      if (!extractedSaleId) {
        const errMsg = mismatchError || (parseError ? "DrugSold event parsing failed." : "DrugSold event not found in receipt.");
        return { ok: false, hash: receipt.hash, error: `Sale confirmed on-chain, but ${errMsg}` };
      }

      const onChainSale = await contract.getSale(BigInt(extractedSaleId));
      if (!onChainSale || onChainSale.saleId?.toString() !== extractedSaleId) {
        return { ok: false, hash: receipt.hash, error: "On-chain getSale() verification failed." };
      }

      let mapRes = { ok: true };
      if (data.customerName && data.customerName.trim()) {
        mapRes = await mapSaleCustomerWithBackend({
          saleId: extractedSaleId,
          displayName: data.customerName.trim(),
          publicConsent: Boolean(data.publicConsent),
        });
      }

      // Update customer purchase history locally (match by customerId first; never match dead/zero address)
      const newPurchase = {
        saleId: extractedSaleId,
        batchId: data.batchId,
        drugId: data.drugId,
        quantity: data.quantity,
        date: Date.now(),
        sourceOrderId: data.sourceOrderId || "DIRECT",
        prescriptionData: data.prescriptionData || null
      };
      setCustomers(prev => applyCustomerPurchase(prev, {
        customerId: data.customerId,
        customerAddress: data.customerAddress,
        newPurchase,
      }));

      // Add to global orders for verification provenance
      setOrders(prev => [
        {
          id: "sale-" + Date.now(),
          batchId: data.batchId,
          customerId: data.customerId,
          quantity: data.quantity,
          date: Date.now(),
          type: "SALE"
        },
        ...prev
      ]);

      await fetchInventory();
      return {
        ok: true,
        saleId: extractedSaleId,
        hash: receipt.hash,
        mappingOk: mapRes.ok,
        mappingError: mapRes.ok ? null : mapRes.error,
      };
    } catch (err) {
      console.error(err);
      return { ok: false, error: err.message };
    }
  }, [contract, fetchInventory]);

  const value = useMemo(() => ({
    drugs, manufacturers, distributors, pharmacies,
    allBatches, manufacturerBatches, distributorInventories, pharmacyInventories,
    distributorRequests, pharmacyRequests,
    allDistributorRequests, allPharmacyRequests, shipments,
    customers, orders, blockchain,
    account, role, isAdmin, adminAddress, contract,
    assignRoleOnChain, revokeRoleOnChain, getRoleForAddress,
    registerDistributorOnChain, registerPharmacyOnChain, revokeParticipantRoleOnChain,
    getDrug, getDistributor, getPharmacy, getCustomer, getOrder,
    fefoAllocate,
    verifyDrug,
    connectWallet,
    registerBatch,
    approveAndShipDistributorOrder, shipDistributorOrder, markOrderReceivedByDistributor, approveOnlyDistributorOrder,
    upsertDistributor, deleteDistributor, upsertPharmacy, deletePharmacy,
    loadCustomers, upsertCustomer, deleteCustomer,
    createDistributorOrder, approveAndShipPharmacyOrder, shipPharmacyOrder, approveOnlyPharmacyOrder,
    createPharmacyOrder, markOrderReceivedByPharmacy, sellToCustomer,
    mapSaleCustomerWithBackend,
    fetchInventory,
    resetAppData: () => {
      localStorage.clear();
      window.location.href = "/";
    }
  }), [
    drugs, manufacturers, distributors, pharmacies,
    allBatches, manufacturerBatches, distributorInventories, pharmacyInventories,
    distributorRequests, pharmacyRequests, allDistributorRequests, allPharmacyRequests, shipments,
    customers, orders, blockchain, account, role, isAdmin, adminAddress, contract, fetchInventory,
    assignRoleOnChain, revokeRoleOnChain, getRoleForAddress,
    registerDistributorOnChain, registerPharmacyOnChain, revokeParticipantRoleOnChain,
    loadCustomers, upsertCustomer, deleteCustomer,
    mapSaleCustomerWithBackend,
    verifyDrug
  ]);


  return <SupplyChainContext.Provider value={value}>{children}</SupplyChainContext.Provider>;
}

export const useSupplyChain = () => {
  const ctx = useContext(SupplyChainContext);
  if (!ctx) throw new Error("useSupplyChain must be used inside SupplyChainProvider");
  return ctx;
};
