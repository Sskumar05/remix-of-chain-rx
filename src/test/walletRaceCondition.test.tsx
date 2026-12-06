import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
import { SupplyChainProvider, useSupplyChain } from "@/context/SupplyChainContext";

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: any) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const mockLogout = vi.fn();
const mockToastError = vi.fn();

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({ user: null, logout: mockLogout }),
  AuthProvider: ({ children }: any) => children,
}));

vi.mock("react-hot-toast", () => ({
  default: {
    error: (...args: any[]) => mockToastError(...args),
    success: vi.fn(),
  },
}));

// Controlled ethers mock that preserves SupplyChainContext's real request-sequence logic
const providerQueue: any[] = [];
const contractQueue: any[] = [];

vi.mock("ethers", () => ({
  ethers: {
    BrowserProvider: vi.fn(function () {
      return providerQueue.shift();
    }),
    Contract: vi.fn(function (_addr: any, _abi: any, signer: any) {
      return signer?.__contract ?? contractQueue.shift();
    }),
  },
}));

function Probe() {
  const { account, role, connectWallet, contract } = useSupplyChain();
  return (
    <div>
      <div data-testid="account">{account ?? "null"}</div>
      <div data-testid="role">{role === null ? "null" : String(role)}</div>
      <div data-testid="contract-id">{(contract as any)?.__id ?? "null"}</div>
      <button onClick={() => connectWallet(false)}>Connect</button>
    </div>
  );
}

describe("SupplyChainContext Out-of-Order Async Race Condition", () => {
  let listeners: Record<string, Function[]> = {};
  let currentEthAccounts: string[] = [];

  beforeEach(() => {
    vi.clearAllMocks();
    providerQueue.length = 0;
    contractQueue.length = 0;
    listeners = {};
    currentEthAccounts = [];

    (window as any).ethereum = {
      request: vi.fn(async ({ method }: { method: string }) => {
        if (method === "eth_accounts") return currentEthAccounts;
        return [];
      }),
      on: vi.fn((event: string, cb: Function) => {
        listeners[event] = listeners[event] || [];
        listeners[event].push(cb);
      }),
      removeListener: vi.fn((event: string, cb: Function) => {
        listeners[event] = (listeners[event] || []).filter((fn) => fn !== cb);
      }),
    };
  });

  it("1. Discards older Request A (Manufacturer) when newer Request B (Distributor) resolves first", async () => {
    const reqAAccounts = createDeferred<string[]>();
    const reqARole = createDeferred<bigint>();
    const reqBAccounts = createDeferred<string[]>();
    const reqBRole = createDeferred<bigint>();

    const providerA = {
      __id: "provider-A",
      send: vi.fn(() => reqAAccounts.promise),
      getNetwork: vi.fn().mockResolvedValue({ chainId: 1337n }),
      getSigner: vi.fn(async () => ({ __contract: contractA })),
      getCode: vi.fn().mockResolvedValue("0x60806040"),
    };
    const contractA = {
      __id: "contract-A",
      getRole: vi.fn(() => reqARole.promise),
      getAllBatchIds: vi.fn().mockResolvedValue([]),
    };

    const providerB = {
      __id: "provider-B",
      send: vi.fn(() => reqBAccounts.promise),
      getNetwork: vi.fn().mockResolvedValue({ chainId: 1337n }),
      getSigner: vi.fn(async () => ({ __contract: contractB })),
      getCode: vi.fn().mockResolvedValue("0x60806040"),
    };
    const contractB = {
      __id: "contract-B",
      getRole: vi.fn(() => reqBRole.promise),
      getAllBatchIds: vi.fn().mockResolvedValue([]),
    };

    providerQueue.push(providerA, providerB);
    contractQueue.push(contractA, contractB);

    render(
      <SupplyChainProvider>
        <Probe />
      </SupplyChainProvider>
    );

    const btn = screen.getByText("Connect");

    // 1. Start Request A (Manufacturer)
    await act(async () => {
      btn.click();
    });

    // 2. Start Request B (Distributor) before A completes
    await act(async () => {
      btn.click();
    });

    // 3. Resolve Request B first
    currentEthAccounts = ["0x2222222222222222222222222222222222222222"];
    await act(async () => {
      reqBAccounts.resolve(["0x2222222222222222222222222222222222222222"]);
      reqBRole.resolve(2n); // Distributor
    });

    await waitFor(() => {
      expect(screen.getByTestId("account").textContent).toBe("0x2222222222222222222222222222222222222222");
    });
    expect(screen.getByTestId("role").textContent).toBe("2");
    expect(screen.getByTestId("contract-id").textContent).toBe("contract-B");

    // 4. Resolve Request A afterward (Manufacturer)
    await act(async () => {
      reqAAccounts.resolve(["0x1111111111111111111111111111111111111111"]);
      reqARole.resolve(1n); // Manufacturer
    });

    // 5. Verify Request A was discarded and Request B state remains intact
    expect(screen.getByTestId("account").textContent).toBe("0x2222222222222222222222222222222222222222");
    expect(screen.getByTestId("role").textContent).toBe("2");
    expect(screen.getByTestId("contract-id").textContent).toBe("contract-B");
  });

  it("2. Invalidates pending Request A when wallet disconnects or chain changes", async () => {
    const reqAAccounts = createDeferred<string[]>();

    const providerA = {
      __id: "provider-A",
      send: vi.fn(() => reqAAccounts.promise),
      getNetwork: vi.fn().mockResolvedValue({ chainId: 9999n }), // wrong network
      getSigner: vi.fn().mockResolvedValue({}),
      getCode: vi.fn().mockResolvedValue("0x60806040"),
    };
    providerQueue.push(providerA);

    render(
      <SupplyChainProvider>
        <Probe />
      </SupplyChainProvider>
    );

    await act(async () => {
      screen.getByText("Connect").click();
    });

    // Fire disconnect before Request A resolves
    await act(async () => {
      listeners["accountsChanged"][0]([]);
    });

    // Resolve Request A afterward — should NOT emit stale wrong-network error or set account
    await act(async () => {
      reqAAccounts.resolve(["0x1111111111111111111111111111111111111111"]);
    });

    expect(screen.getByTestId("account").textContent).toBe("null");
    expect(mockToastError).not.toHaveBeenCalled();
  });
});
