import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  Lock,
  Radio,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  Users,
  Wallet,
} from "lucide-react";
import {
  connectCip30Wallet,
  detectCip30Wallets,
  fetchAddressUtxos,
  fetchPreprodLatestBlock,
  formatAda,
  getInitialPreprodConfig,
  PROTOCOL_METADATA,
  shortHex,
  type Cip30WalletInfo,
  type ConnectedWallet,
  type PreprodConfig,
  type PreprodUtxo,
} from "./lib/cardano";

type SimulatedVault = {
  id: string;
  label: string;
  balanceLovelace: bigint;
  status: "Active" | "Frozen" | "Rescued";
  frozenAt: number | null;
  lastHeartbeatMs: number;
  heartbeatIntervalMs: number;
  guardians: { name: string; vkh: string; signed: boolean }[];
  threshold: number;
  beneficiary: string;
  vestingDurationMs: number;
  rescuedAtMs: number | null;
  claimedLovelace: bigint;
};

function createInitialVault(): SimulatedVault {
  const now = Date.now();
  return {
    id: "911_VAULT_01",
    label: "DAO Operations Emergency Treasury",
    balanceLovelace: 25_000_000_000n, // 25,000 ADA
    status: "Active",
    frozenAt: null,
    lastHeartbeatMs: now - 12_000,
    heartbeatIntervalMs: 180_000, // 3 minutes for live demo countdown
    guardians: [
      {
        name: "Guardian Alpha (Security Lead)",
        vkh: "22222222222222222222222222222222222222222222222222222222",
        signed: false,
      },
      {
        name: "Guardian Beta (Treasury Multisig)",
        vkh: "33333333333333333333333333333333333333333333333333333333",
        signed: false,
      },
      {
        name: "Guardian Gamma (Independent Auditor)",
        vkh: "44444444444444444444444444444444444444444444444444444444",
        signed: false,
      },
    ],
    threshold: 2,
    beneficiary: "addr_test1qz...heir_recovery_wallet",
    vestingDurationMs: 60_000, // 60s linear vesting for live demo
    rescuedAtMs: null,
    claimedLovelace: 0n,
  };
}

export function App() {
  const [config, setConfig] = useState<PreprodConfig>(getInitialPreprodConfig);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [blockInfo, setBlockInfo] = useState<{
    height: number;
    slot: number;
    epoch: number;
    hash: string;
  } | null>(null);
  const [providerError, setProviderError] = useState<string | null>(null);
  const [loadingChain, setLoadingChain] = useState(false);
  const [vestingUtxos, setVestingUtxos] = useState<PreprodUtxo[]>([]);
  const [vaultUtxos, setVaultUtxos] = useState<PreprodUtxo[]>([]);

  const [wallets, setWallets] = useState<Cip30WalletInfo[]>([]);
  const [connectedWallet, setConnectedWallet] =
    useState<ConnectedWallet | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);

  const [vault, setVault] = useState<SimulatedVault>(createInitialVault);
  const [now, setNow] = useState<number>(Date.now());
  const [activityLog, setActivityLog] = useState<
    { ts: string; action: string; detail: string; kind: "ok" | "warn" | "alert" }[]
  >([
    {
      ts: new Date().toLocaleTimeString(),
      action: "CreateVault",
      detail:
        "Minted 1x 911_VAULT one-shot NFT & locked 25,000.00 ADA with 2-of-3 guardian quorum.",
      kind: "ok",
    },
  ]);

  useEffect(() => {
    setWallets(detectCip30Wallets());
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  const refreshPreprod = async (cfg = config) => {
    if (!cfg.apiKey) {
      setBlockInfo(null);
      setProviderError(null);
      return;
    }
    setLoadingChain(true);
    setProviderError(null);
    try {
      const latest = await fetchPreprodLatestBlock(cfg);
      setBlockInfo(latest);
      const [vUtxos, eUtxos] = await Promise.all([
        fetchAddressUtxos(
          cfg,
          PROTOCOL_METADATA.preprodDeployment.recoveryVestingAddress,
        ),
        PROTOCOL_METADATA.preprodDeployment.demoVaultAddress
          ? fetchAddressUtxos(
              cfg,
              PROTOCOL_METADATA.preprodDeployment.demoVaultAddress,
            )
          : Promise.resolve([]),
      ]);
      setVestingUtxos(vUtxos);
      setVaultUtxos(eUtxos);
    } catch (err) {
      setProviderError(
        err instanceof Error ? err.message : "Failed to reach Preprod provider",
      );
    } finally {
      setLoadingChain(false);
    }
  };

  useEffect(() => {
    if (config.apiKey) {
      void refreshPreprod(config);
    }
  }, []);

  const heartbeatDeadline = vault.lastHeartbeatMs + vault.heartbeatIntervalMs;
  const remainingMs = Math.max(0, heartbeatDeadline - now);
  const heartbeatExpired = remainingMs === 0;
  const heartbeatPct = Math.min(
    100,
    Math.max(0, (remainingMs / vault.heartbeatIntervalMs) * 100),
  );

  const signedGuardiansCount = vault.guardians.filter((g) => g.signed).length;
  const canRescue =
    vault.status !== "Rescued" &&
    ((vault.status === "Frozen" && signedGuardiansCount >= vault.threshold) ||
      (heartbeatExpired && signedGuardiansCount >= 1));

  const vestedLovelace = useMemo(() => {
    if (vault.status !== "Rescued" || !vault.rescuedAtMs) return 0n;
    const elapsed = Math.max(0, now - vault.rescuedAtMs);
    if (elapsed >= vault.vestingDurationMs) return vault.balanceLovelace;
    return (
      (vault.balanceLovelace * BigInt(elapsed)) /
      BigInt(vault.vestingDurationMs)
    );
  }, [vault, now]);

  const vestingPct = useMemo(() => {
    if (vault.status !== "Rescued" || !vault.rescuedAtMs) return 0;
    const elapsed = Math.max(0, now - vault.rescuedAtMs);
    return Math.min(100, (elapsed / vault.vestingDurationMs) * 100);
  }, [vault, now]);

  const pushLog = (
    action: string,
    detail: string,
    kind: "ok" | "warn" | "alert" = "ok",
  ) => {
    setActivityLog((prev) => [
      { ts: new Date().toLocaleTimeString(), action, detail, kind },
      ...prev.slice(0, 7),
    ]);
  };

  const handleHeartbeat = () => {
    if (vault.status !== "Active") return;
    setVault((v) => ({
      ...v,
      lastHeartbeatMs: Date.now(),
      balanceLovelace: v.balanceLovelace + 500_000_000n,
    }));
    pushLog(
      "Heartbeat",
      "Owner liveness proven on-chain. Deadline reset & +500.00 ADA topped up.",
      "ok",
    );
  };

  const handleTrigger911 = () => {
    if (vault.status !== "Active") return;
    setVault((v) => ({
      ...v,
      status: "Frozen",
      frozenAt: Date.now(),
    }));
    pushLog(
      "Trigger911Freeze",
      "911 Circuit-Breaker engaged by 1-of-3 guardian! Withdrawals blocked; 100% of ADA locked.",
      "alert",
    );
  };

  const handleUnfreeze = () => {
    if (vault.status !== "Frozen" || signedGuardiansCount < vault.threshold) {
      return;
    }
    setVault((v) => ({
      ...v,
      status: "Active",
      frozenAt: null,
      lastHeartbeatMs: Date.now(),
      guardians: v.guardians.map((g) => ({ ...g, signed: false })),
    }));
    pushLog(
      "Unfreeze",
      `Owner + ${signedGuardiansCount}-of-${vault.guardians.length} guardians verified. Vault restored to Active.`,
      "ok",
    );
  };

  const handleExecuteRescue = () => {
    if (!canRescue) return;
    setVault((v) => ({
      ...v,
      status: "Rescued",
      rescuedAtMs: Date.now(),
    }));
    pushLog(
      "ExecuteRescue",
      `Vault NFT burned! ${formatAda(vault.balanceLovelace)} ADA routed into ContractsLibrary recovery_vesting (linear schedule).`,
      "warn",
    );
  };

  const handleClaimVested = () => {
    const claimable = vestedLovelace - vault.claimedLovelace;
    if (claimable <= 0n) return;
    setVault((v) => ({
      ...v,
      claimedLovelace: v.claimedLovelace + claimable,
    }));
    pushLog(
      "Vesting.Claim",
      `Beneficiary claimed ${formatAda(claimable)} ADA from ContractsLibrary linear_vesting.`,
      "ok",
    );
  };

  const handleConnectWallet = async (id: string) => {
    setWalletError(null);
    try {
      const w = await connectCip30Wallet(id);
      setConnectedWallet(w);
      pushLog(
        "CIP-30 Connected",
        `Connected ${w.name} (${w.networkId === 0 ? "Preprod/Testnet" : "Mainnet"}, ${w.utxoCount} UTxOs).`,
        "ok",
      );
    } catch (err) {
      setWalletError(
        err instanceof Error ? err.message : "Wallet connection cancelled",
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#07090d] text-slate-100">
      {/* Top Emergency Status & Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#07090d]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-red-500/40 bg-red-500/10 text-red-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-lg font-bold tracking-tight text-white">
                  9eleven
                </span>
                <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-emerald-400">
                  Cardano Preprod
                </span>
              </div>
              <p className="text-xs text-slate-400">
                DeFi Emergency Vault, Circuit-Breaker &amp; Guardian Recovery
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Preprod Provider Status Pill */}
            <button
              onClick={() => setShowKeyModal(true)}
              className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500"
            >
              <Radio
                className={`h-3.5 w-3.5 ${
                  blockInfo
                    ? "text-emerald-400"
                    : providerError
                      ? "text-red-400"
                      : "text-amber-400"
                }`}
              />
              {blockInfo ? (
                <span className="font-mono">
                  Preprod #{blockInfo.height} (Epoch {blockInfo.epoch})
                </span>
              ) : config.apiKey ? (
                <span>Preprod Key Set</span>
              ) : (
                <span>Configure Preprod Key</span>
              )}
            </button>

            {/* CIP-30 Wallet Connect */}
            {connectedWallet ? (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300">
                <Wallet className="h-3.5 w-3.5" />
                <span>{connectedWallet.name}</span>
                <span className="font-mono text-emerald-400/80">
                  {shortHex(connectedWallet.changeAddressHex, 6, 4)}
                </span>
              </div>
            ) : wallets.length > 0 ? (
              <div className="flex items-center gap-1.5">
                {wallets.slice(0, 2).map((w) => (
                  <button
                    key={w.id}
                    onClick={() => handleConnectWallet(w.id)}
                    className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-white"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    Connect {w.name}
                  </button>
                ))}
              </div>
            ) : (
              <span className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-1.5 text-xs text-slate-400">
                No CIP-30 wallet detected (interactive mode active)
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-5 py-6">
        {providerError && (
          <div className="flex items-center justify-between rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-400" />
              <span>Preprod provider error: {providerError}</span>
            </div>
            <button
              onClick={() => setShowKeyModal(true)}
              className="underline hover:text-white"
            >
              Update key
            </button>
          </div>
        )}

        {walletError && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            {walletError}
          </div>
        )}

        {/* Top KPI Strip */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800/90 bg-[#0d1118] p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Protected Treasury</span>
              <Shield className="h-4 w-4 text-slate-500" />
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-white">
              {formatAda(vault.balanceLovelace)}{" "}
              <span className="text-sm font-normal text-slate-400">ADA</span>
            </div>
            <p className="mt-1 font-mono text-[11px] text-slate-500">
              NFT: 911_VAULT · Plutus V3
            </p>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-[#0d1118] p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Circuit-Breaker Status</span>
              {vault.status === "Active" ? (
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
              ) : vault.status === "Frozen" ? (
                <ShieldAlert className="h-4 w-4 text-red-400" />
              ) : (
                <Clock className="h-4 w-4 text-amber-400" />
              )}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-semibold ${
                  vault.status === "Active"
                    ? "bg-emerald-500/15 text-emerald-400"
                    : vault.status === "Frozen"
                      ? "bg-red-500/15 text-red-400"
                      : "bg-amber-500/15 text-amber-400"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    vault.status === "Active"
                      ? "bg-emerald-400"
                      : vault.status === "Frozen"
                        ? "bg-red-500"
                        : "bg-amber-400"
                  }`}
                />
                {vault.status === "Rescued"
                  ? "Rescued -> Vesting"
                  : vault.status}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              {vault.status === "Active"
                ? "Withdrawals enabled · 1-of-N freeze armed"
                : vault.status === "Frozen"
                  ? "Withdrawals blocked · 100% value locked"
                  : "NFT burned · Linear vesting active"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-[#0d1118] p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Dead-Man&apos;s Switch</span>
              <Activity className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-white">
              {vault.status === "Rescued"
                ? "TRIGGERED"
                : heartbeatExpired
                  ? "EXPIRED"
                  : `${Math.ceil(remainingMs / 1000)}s`}
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-all duration-300 ${
                  heartbeatPct > 35
                    ? "bg-emerald-500"
                    : heartbeatPct > 15
                      ? "bg-amber-500"
                      : "bg-red-500"
                }`}
                style={{ width: `${vault.status === "Rescued" ? 0 : heartbeatPct}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-[#0d1118] p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Guardian Quorum</span>
              <Users className="h-4 w-4 text-slate-500" />
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-white">
              {signedGuardiansCount} / {vault.threshold}{" "}
              <span className="text-sm font-normal text-slate-400">
                of {vault.guardians.length}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              1-of-3 to Freeze · 2-of-3 to Unfreeze / Rescue
            </p>
          </div>
        </section>

        {/* Main Command Center Grid */}
        <section className="grid gap-6 lg:grid-cols-12">
          {/* Left 7 cols: Interactive State Machine Controls */}
          <div className="space-y-6 lg:col-span-7">
            {/* Emergency Control Panel */}
            <div className="rounded-2xl border border-slate-800/90 bg-[#0d1118] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-white">
                    {vault.label}
                  </h2>
                  <p className="font-mono text-xs text-slate-400">
                    Composes ContractsLibrary authorization + vesting/linear + settings
                  </p>
                </div>
                <button
                  onClick={() => {
                    setVault(createInitialVault());
                    pushLog("Reset", "Reset interactive vault state to Active.", "ok");
                  }}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:border-slate-500 hover:text-white"
                >
                  <RefreshCw className="h-3 w-3" />
                  Reset Demo
                </button>
              </div>

              {/* Action Buttons */}
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <button
                  onClick={handleHeartbeat}
                  disabled={vault.status !== "Active"}
                  className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Activity className="h-4 w-4" />
                  Owner Heartbeat (+500 ADA)
                </button>

                <button
                  onClick={handleTrigger911}
                  disabled={vault.status !== "Active"}
                  className="flex items-center justify-center gap-2 rounded-xl border border-red-500/60 bg-red-600/20 px-4 py-3 text-sm font-semibold text-red-300 transition hover:bg-red-600/30 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ShieldAlert className="h-4 w-4" />
                  TRIGGER 911 FREEZE (1-of-3)
                </button>

                <button
                  onClick={handleUnfreeze}
                  disabled={
                    vault.status !== "Frozen" ||
                    signedGuardiansCount < vault.threshold
                  }
                  className="flex items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-3 text-sm font-semibold text-sky-300 transition hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Unlock className="h-4 w-4" />
                  Unfreeze (Owner + {vault.threshold} Guardians)
                </button>

                <button
                  onClick={handleExecuteRescue}
                  disabled={!canRescue}
                  className="flex items-center justify-center gap-2 rounded-xl border border-amber-500/50 bg-amber-500/20 px-4 py-3 text-sm font-semibold text-amber-200 transition hover:bg-amber-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Lock className="h-4 w-4" />
                  ExecuteRescue -&gt; Linear Vesting
                </button>
              </div>

              {/* Guardian Signer Toggles */}
              <div className="mt-6">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Guardian Signatures (Distinct VKH Verification)
                  </span>
                  <span className="font-mono text-xs text-slate-400">
                    Toggle to co-sign Unfreeze / ExecuteRescue
                  </span>
                </div>
                <div className="space-y-2">
                  {vault.guardians.map((g, idx) => (
                    <button
                      key={g.vkh}
                      onClick={() =>
                        setVault((v) => ({
                          ...v,
                          guardians: v.guardians.map((item, i) =>
                            i === idx ? { ...item, signed: !item.signed } : item,
                          ),
                        }))
                      }
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                        g.signed
                          ? "border-emerald-500/50 bg-emerald-500/10"
                          : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                      }`}
                    >
                      <div>
                        <div className="text-sm font-medium text-slate-100">
                          {g.name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          vkh: {shortHex(g.vkh, 12, 8)}
                        </div>
                      </div>
                      <span
                        className={`rounded-md px-2 py-1 font-mono text-xs font-semibold ${
                          g.signed
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {g.signed ? "SIGNED" : "SIGN"}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* ContractsLibrary Recovery Linear Vesting Panel */}
              {vault.status === "Rescued" && (
                <div className="mt-6 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-amber-200">
                        ContractsLibrary Linear Vesting Active
                      </h3>
                      <p className="font-mono text-[11px] text-amber-300/80">
                        Script: {PROTOCOL_METADATA.validators.recoveryVesting.hash}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold text-amber-200">
                      {vestingPct.toFixed(0)}% Vested
                    </span>
                  </div>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-900">
                    <div
                      className="h-full bg-amber-400 transition-all duration-300"
                      style={{ width: `${vestingPct}%` }}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="font-mono text-slate-300">
                      Vested: {formatAda(vestedLovelace)} ADA · Claimed:{" "}
                      {formatAda(vault.claimedLovelace)} ADA
                    </div>
                    <button
                      onClick={handleClaimVested}
                      disabled={vestedLovelace <= vault.claimedLovelace}
                      className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-300 disabled:opacity-40"
                    >
                      Claim Vested ADA
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Transaction / Event Log */}
            <div className="rounded-2xl border border-slate-800/90 bg-[#0d1118] p-5">
              <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-400">
                State Transition Audit Log
              </h3>
              <div className="mt-3 space-y-2">
                {activityLog.map((entry, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3 rounded-lg border border-slate-800/80 bg-slate-900/40 px-3 py-2 text-xs"
                  >
                    <span className="font-mono text-slate-500">{entry.ts}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        entry.kind === "alert"
                          ? "bg-red-500/20 text-red-300"
                          : entry.kind === "warn"
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-emerald-500/20 text-emerald-300"
                      }`}
                    >
                      {entry.action}
                    </span>
                    <span className="text-slate-300">{entry.detail}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right 5 cols: Preprod Blueprint, ContractsLibrary & Live On-Chain Inspector */}
          <div className="space-y-6 lg:col-span-5">
            {/* Validators & ContractsLibrary Composition */}
            <div className="rounded-2xl border border-slate-800/90 bg-[#0d1118] p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-white">
                  On-Chain Validators (Plutus V3)
                </h3>
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                  ContractsLibrary {PROTOCOL_METADATA.contractsLibraryVersion}
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {Object.values(PROTOCOL_METADATA.validators).map((v) => (
                  <div
                    key={v.name}
                    className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-emerald-400">
                        {v.name}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {v.libraryModule}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">{v.description}</p>
                    <div className="mt-2 font-mono text-[11px] text-slate-500">
                      hash: {"hash" in v ? shortHex(v.hash, 14, 10) : shortHex(v.baseHash, 14, 10)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Preprod UTxO Explorer */}
            <div className="rounded-2xl border border-slate-800/90 bg-[#0d1118] p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-white">
                  Live Preprod Chain Inspector
                </h3>
                <button
                  onClick={() => void refreshPreprod()}
                  disabled={!config.apiKey || loadingChain}
                  className="flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:border-slate-500 disabled:opacity-40"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${loadingChain ? "animate-spin" : ""}`}
                  />
                  Sync
                </button>
              </div>

              <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-xs">
                <div className="text-slate-400">recovery_vesting Preprod Address</div>
                <div className="mt-1 break-all font-mono text-[11px] text-slate-200">
                  {PROTOCOL_METADATA.preprodDeployment.recoveryVestingAddress}
                </div>
                <a
                  href={`https://preprod.cardanoscan.io/address/${PROTOCOL_METADATA.preprodDeployment.recoveryVestingAddress}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline"
                >
                  View on Preprod Cardanoscan <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              {!config.apiKey ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
                  <KeyRound className="mx-auto mb-2 h-5 w-5 text-slate-500" />
                  <p>
                    Supply a Preprod Demeter or Blockfrost API key (via{" "}
                    <code className="text-slate-200">.env.local</code> or below) to
                    query live Preprod UTxOs.
                  </p>
                  <button
                    onClick={() => setShowKeyModal(true)}
                    className="mt-3 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-white"
                  >
                    Enter Preprod Provider Key
                  </button>
                </div>
              ) : (
                <div className="mt-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Live UTxOs at recovery_vesting</span>
                    <span className="font-mono text-emerald-400">
                      {vestingUtxos.length} UTxO(s)
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Live UTxOs at demo emergency_vault</span>
                    <span className="font-mono text-emerald-400">
                      {vaultUtxos.length} UTxO(s)
                    </span>
                  </div>
                  {blockInfo && (
                    <div className="flex items-center gap-1.5 pt-2 text-[11px] text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Connected to Cardano Preprod tip slot {blockInfo.slot}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Preprod Provider Key Modal */}
      {showKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0d1118] p-6 shadow-2xl">
            <h3 className="font-display text-lg font-semibold text-white">
              Preprod Provider Configuration
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Connect the frontend directly to Cardano Preprod using your Demeter
              or Blockfrost Preprod API key.
            </p>

            <div className="mt-4 space-y-3">
              <div className="flex gap-2">
                {(["demeter", "blockfrost"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setConfig((c) => ({ ...c, mode: m }))}
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold uppercase tracking-wider ${
                      config.mode === m
                        ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                        : "border-slate-700 bg-slate-900 text-slate-400"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div>
                <label className="text-xs font-medium text-slate-300">
                  {config.mode === "demeter"
                    ? "Demeter Preprod API Key"
                    : "Blockfrost Preprod Project ID"}
                </label>
                <input
                  type="password"
                  value={config.apiKey}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, apiKey: e.target.value.trim() }))
                  }
                  placeholder={
                    config.mode === "demeter"
                      ? "dmtr_blockfrost1..."
                      : "preprod..."
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setShowKeyModal(false)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowKeyModal(false);
                  void refreshPreprod(config);
                }}
                className="rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Save &amp; Connect Preprod
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
