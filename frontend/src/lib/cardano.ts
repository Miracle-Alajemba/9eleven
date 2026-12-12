export type ProviderMode = "demeter" | "blockfrost";

export type PreprodConfig = {
  mode: ProviderMode;
  apiKey: string;
  network: "preprod";
};

export type PreprodUtxo = {
  tx_hash: string;
  tx_index: number;
  amount: { unit: string; quantity: string }[];
  inline_datum?: string | null;
  data_hash?: string | null;
};

export type Cip30WalletInfo = {
  id: string;
  name: string;
  icon?: string;
};

export type ConnectedWallet = {
  id: string;
  name: string;
  networkId: number;
  changeAddressHex: string;
  utxoCount: number;
};

/**
 * Canonical 9eleven validator hashes from `blueprint/plutus.json` (Plutus V3).
 * Updated automatically when deployed to Preprod.
 */
export const PROTOCOL_METADATA = {
  network: "Cardano Preprod",
  plutusVersion: "Plutus V3 (Aiken v1.1.24)",
  contractsLibraryVersion: "v0.2.0",
  validators: {
    recoveryVesting: {
      name: "recovery_vesting.spend",
      hash: "22de5b9b3db7c2e9f7cef943d5c8a6e667193114328c9676276a8bb1",
      libraryModule: "contracts_library/vesting/linear",
      description:
        "Unparameterized Linear Vesting vault receiving all rescued 9eleven funds.",
    },
    emergencyVault: {
      name: "emergency_vault.{mint,spend}",
      baseHash: "9857886f84e380fc6b2d58a8be63bb38d413dc86048b4e444c6e15b6",
      libraryModule: "contracts_library/authorization + vesting/linear",
      description:
        "One-shot NFT-authenticated Emergency Vault with Dead-Man's Switch, 1-of-N Freeze, and M-of-N Rescue.",
    },
    protocolSettings: {
      name: "protocol_settings.{mint,spend}",
      baseHash: "b2585d773556c96e230449cd122cd1c632dd3221a4ebe1b7246e86a3",
      libraryModule: "contracts_library/settings/reference",
      description:
        "Timelocked global protocol configuration (min heartbeat, max guardians, global pause).",
    },
  },
  // Live Cardano Preprod deployment (verified on Preprod Cardanoscan)
  preprodDeployment: {
    recoveryVestingAddress:
      "addr_test1wq3dukum8kmu960hemu584wg5mnxwxf3zsege9nkya4ghvg0mmkaq",
    demoVaultAddress:
      "addr_test1wpfatua8g55s0ykrj6fszqzlqth2n48rj2x23f4y6xra67qx2mlzu",
    demoVaultPolicyId:
      "53d5f3a745290792c3969301005f02eea9d4e3928ca8a6a4d187dd78",
    demoVaultTxHash:
      "043d213af0ed68eef2650bed3f3e5d1f684d12b6bb008a18dd6133a976c5a3f4",
    protocolSettingsAddress:
      "addr_test1wqsd7lezndvzsjf6jupmehlh9fkm35lvwq4wtg2kgxv3ccqgeqs2c",
    protocolSettingsPolicyId:
      "20df7f229b5828493a9703bcdff72a6db8d3ec702ae5a15641991c60",
    protocolSettingsTxHash:
      "63d9bc51165f83c6fb31c46d91f955bdddccabc1d4ed7cee0479572426b253f8",
  },
};

export function getInitialPreprodConfig(): PreprodConfig {
  const demeterKey = (
    import.meta.env.VITE_DEMETER_API_KEY ??
    import.meta.env.NEXT_PUBLIC_DEMETER_API_KEY ??
    ""
  ).trim();
  const blockfrostKey = (
    import.meta.env.VITE_BLOCKFROST_API_KEY ??
    import.meta.env.NEXT_PUBLIC_BLOCKFROST_API_KEY ??
    ""
  ).trim();

  if (demeterKey) {
    return { mode: "demeter", apiKey: demeterKey, network: "preprod" };
  }
  return { mode: "blockfrost", apiKey: blockfrostKey, network: "preprod" };
}

function buildProviderRequest(
  config: PreprodConfig,
  path: string,
): { url: string; headers: Record<string, string> } {
  const cleanPath = path.startsWith("/") ? path.slice(1) : path;
  if (config.mode === "demeter") {
    return {
      url: `https://${config.apiKey}.cardano-preprod.blockfrost-m1.demeter.run/api/v0/${cleanPath}`,
      headers: {},
    };
  }
  return {
    url: `https://cardano-preprod.blockfrost.io/api/v0/${cleanPath}`,
    headers: { project_id: config.apiKey },
  };
}

export async function fetchPreprodLatestBlock(config: PreprodConfig): Promise<{
  height: number;
  slot: number;
  epoch: number;
  hash: string;
  time: number;
}> {
  if (!config.apiKey) {
    throw new Error("Supply a Preprod Demeter or Blockfrost API key first.");
  }
  const { url, headers } = buildProviderRequest(config, "blocks/latest");
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`Preprod provider returned HTTP ${res.status}`);
  }
  return res.json();
}

export async function fetchAddressUtxos(
  config: PreprodConfig,
  address: string,
): Promise<PreprodUtxo[]> {
  if (!config.apiKey || !address) return [];
  const { url, headers } = buildProviderRequest(
    config,
    `addresses/${address}/utxos`,
  );
  const res = await fetch(url, { headers });
  if (res.status === 404) return [];
  if (!res.ok) {
    throw new Error(`Preprod UTxO query returned HTTP ${res.status}`);
  }
  return res.json();
}

export function detectCip30Wallets(): Cip30WalletInfo[] {
  const w = window as unknown as {
    cardano?: Record<
      string,
      { name?: string; icon?: string; enable?: () => Promise<unknown> }
    >;
  };
  if (!w.cardano) return [];
  const knownIds = ["lace", "eternl", "nami", "vespr", "yoroi", "flint", "typhon"];
  const found: Cip30WalletInfo[] = [];
  for (const [id, api] of Object.entries(w.cardano)) {
    if (
      api &&
      typeof api === "object" &&
      typeof api.enable === "function" &&
      (knownIds.includes(id.toLowerCase()) || typeof api.name === "string")
    ) {
      found.push({ id, name: api.name ?? id, icon: api.icon });
    }
  }
  return found;
}

export async function connectCip30Wallet(id: string): Promise<ConnectedWallet> {
  const w = window as unknown as {
    cardano?: Record<
      string,
      {
        name?: string;
        enable: () => Promise<{
          getNetworkId: () => Promise<number>;
          getChangeAddress: () => Promise<string>;
          getUtxos: () => Promise<string[] | undefined>;
        }>;
      }
    >;
  };
  const entry = w.cardano?.[id];
  if (!entry) throw new Error(`Wallet "${id}" not found`);
  const api = await entry.enable();
  const [networkId, changeAddressHex, utxos] = await Promise.all([
    api.getNetworkId(),
    api.getChangeAddress(),
    api.getUtxos(),
  ]);
  return {
    id,
    name: entry.name ?? id,
    networkId,
    changeAddressHex,
    utxoCount: utxos?.length ?? 0,
  };
}

export function formatAda(lovelace: bigint | number): string {
  const n = typeof lovelace === "bigint" ? Number(lovelace) : lovelace;
  return (n / 1_000_000).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function shortHex(hex: string, head = 10, tail = 8): string {
  if (!hex || hex.length <= head + tail + 3) return hex;
  return `${hex.slice(0, head)}...${hex.slice(-tail)}`;
}
