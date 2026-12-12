import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Clock,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Unlock,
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
} from "./lib/cardano";

type Tab = "vault" | "contracts";

type VaultState = {
  balanceLovelace: bigint;
  status: "Active" | "Frozen" | "Rescued";
  lastHeartbeatMs: number;
  heartbeatIntervalMs: number;
  guardians: { id: string; name: string; role: string; signed: boolean }[];
  threshold: number;
  vestingDurationMs: number;
  rescuedAtMs: number | null;
  claimedLovelace: bigint;
};

function createInitialVault(): VaultState {
  return {
    balanceLovelace: 25_000_000_000n,
    status: "Active",
    lastHeartbeatMs: Date.now(),
    heartbeatIntervalMs: 180_000,
    guardians: [
      { id: "g1", name: "Alpha", role: "Security Lead", signed: false },
      { id: "g2", name: "Beta", role: "Treasury Ops", signed: false },
      { id: "g3", name: "Gamma", role: "External Auditor", signed: false },
    ],
    threshold: 2,
    vestingDurationMs: 45_000,
    rescuedAtMs: null,
    claimedLovelace: 0n,
  };
}

function NineElevenMark() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="28" height="28" rx="7" fill="#0F172A" />
      <rect x="6.5" y="7" width="4.5" height="14" rx="1.5" fill="#FFFFFF" />
      <rect
        x="13"
        y="7"
        width="4.5"
        height="14"
        rx="1.5"
        fill="#FFFFFF"
        fillOpacity="0.45"
      />
      <circle cx="21" cy="9.25" r="2.25" fill="#DC2626" />
    </svg>
  );
}

export function App() {
  const [tab, setTab] = useState<Tab>("vault");
  const [config, setConfig] = useState<PreprodConfig>(getInitialPreprodConfig);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [blockInfo, setBlockInfo] = useState<{
    height: number;
    epoch: number;
  } | null>(null);
  const [providerError, setProviderError] = useState<string | null>(null);
  const [vaultUtxoCount, setVaultUtxoCount] = useState<number | null>(null);
  const [vestingUtxoCount, setVestingUtxoCount] = useState<number | null>(null);

  const [wallets, setWallets] = useState<Cip30WalletInfo[]>([]);
  const [connectedWallet, setConnectedWallet] =
    useState<ConnectedWallet | null>(null);

  const [vault, setVault] = useState<VaultState>(createInitialVault);
  const [now, setNow] = useState(Date.now());
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setWallets(detectCip30Wallets());
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 4500);
  };

  const syncPreprod = async (cfg = config) => {
    if (!cfg.apiKey) return;
    setProviderError(null);
    try {
      const latest = await fetchPreprodLatestBlock(cfg);
      setBlockInfo({ height: latest.height, epoch: latest.epoch });
      const [vUtxos, rUtxos] = await Promise.all([
        fetchAddressUtxos(cfg, PROTOCOL_METADATA.preprodDeployment.demoVaultAddress),
        fetchAddressUtxos(
          cfg,
          PROTOCOL_METADATA.preprodDeployment.recoveryVestingAddress,
        ),
      ]);
      setVaultUtxoCount(vUtxos.length);
      setVestingUtxoCount(rUtxos.length);
    } catch (err) {
      setProviderError(
        err instanceof Error ? err.message : "Could not reach Preprod provider",
      );
    }
  };

  useEffect(() => {
    if (config.apiKey) void syncPreprod(config);
  }, []);

  const remainingMs = Math.max(
    0,
    vault.lastHeartbeatMs + vault.heartbeatIntervalMs - now,
  );
  const heartbeatExpired = remainingMs === 0;
  const heartbeatPct = Math.min(
    100,
    (remainingMs / vault.heartbeatIntervalMs) * 100,
  );
  const signedCount = vault.guardians.filter((g) => g.signed).length;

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
    return Math.min(
      100,
      ((now - vault.rescuedAtMs) / vault.vestingDurationMs) * 100,
    );
  }, [vault, now]);

  const formatCountdown = (ms: number) => {
    const totalSec = Math.ceil(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  const handleCheckIn = () => {
    setVault((v) => ({ ...v, lastHeartbeatMs: Date.now() }));
    flash("Check-in recorded. Dead-Man's Switch timer reset.");
  };

  const handleFreeze = () => {
    setVault((v) => ({ ...v, status: "Frozen" }));
    flash("Vault frozen. Withdrawals halted and 100% of ADA remains locked.");
  };

  const handleUnfreeze = () => {
    if (signedCount < vault.threshold) return;
    setVault((v) => ({
      ...v,
      status: "Active",
      lastHeartbeatMs: Date.now(),
      guardians: v.guardians.map((g) => ({ ...g, signed: false })),
    }));
    flash("Vault unfrozen with guardian quorum.");
  };

  const handleRescue = () => {
    const canRescue =
      (vault.status === "Frozen" && signedCount >= vault.threshold) ||
      (heartbeatExpired && signedCount >= 1);
    if (!canRescue) return;
    setVault((v) => ({
      ...v,
      status: "Rescued",
      rescuedAtMs: Date.now(),
    }));
    flash("Funds routed into ContractsLibrary linear vesting.");
  };

  const handleClaim = () => {
    const claimable = vestedLovelace - vault.claimedLovelace;
    if (claimable <= 0n) return;
    setVault((v) => ({
      ...v,
      claimedLovelace: v.claimedLovelace + claimable,
    }));
    flash(`Claimed ${formatAda(claimable)} ADA.`);
  };

  const handleConnect = async (id: string) => {
    try {
      const w = await connectCip30Wallet(id);
      setConnectedWallet(w);
      flash(`Connected ${w.name}.`);
    } catch {
      // cancelled
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-[#0F172A]">
      {/* Institutional Sticky Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
          <div className="flex items-center gap-6">
            <button
              onClick={() => setTab("vault")}
              className="flex items-center gap-2.5 text-left"
            >
              <NineElevenMark />
              <span className="text-[17px] font-bold tracking-[-0.04em] text-slate-900">
                9eleven
              </span>
            </button>

            <div className="hidden h-5 w-px bg-slate-200 sm:block" />

            <nav className="flex items-center gap-1">
              {(
                [
                  { id: "vault", label: "Vault" },
                  { id: "contracts", label: "Preprod Contracts" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    tab === item.id
                      ? "bg-slate-100 text-slate-900"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setShowKeyModal(true)}
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  blockInfo ? "bg-emerald-500" : "bg-amber-400"
                }`}
              />
              <span>
                {blockInfo ? `Preprod #${blockInfo.height}` : "Preprod"}
              </span>
              <SlidersHorizontal className="h-3 w-3 text-slate-400" />
            </button>

            {connectedWallet ? (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>{connectedWallet.name}</span>
                <span className="font-mono text-slate-500">
                  {shortHex(connectedWallet.changeAddressHex, 4, 4)}
                </span>
              </div>
            ) : wallets.length > 0 ? (
              <button
                onClick={() => void handleConnect(wallets[0].id)}
                className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                <Wallet className="h-3.5 w-3.5" />
                Connect Wallet
              </button>
            ) : (
              <button
                onClick={() => setShowKeyModal(true)}
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                Connect Preprod
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        {notice && (
          <div className="mb-6 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm">
            <span>{notice}</span>
            <button
              onClick={() => setNotice(null)}
              className="text-xs font-medium text-slate-400 hover:text-slate-700"
            >
              Dismiss
            </button>
          </div>
        )}

        {providerError && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {providerError}
          </div>
        )}

        {tab === "vault" ? (
          <>
            {/* Clean Page Header */}
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-[-0.03em] text-slate-900 sm:text-3xl">
                  Emergency Custody Vault
                </h1>
                <p className="mt-1.5 max-w-xl text-sm text-slate-500">
                  Halt treasury outflows in one block if a key is compromised, or
                  recover funds linearly through guardians if access is lost.
                </p>
              </div>

              {vault.status !== "Active" && (
                <button
                  onClick={() => {
                    setVault(createInitialVault());
                    flash("Demo vault reset to Active.");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Demo
                </button>
              )}
            </div>

            {/* Asymmetric 2-Column Institutional Layout */}
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Primary Vault Surface (7 cols) */}
              <section className="vault-card overflow-hidden rounded-2xl lg:col-span-7">
                <div className="p-6 sm:p-7">
                  {/* Balance + Live Status Pill */}
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-xs font-medium text-slate-500">
                        Protected Balance
                      </div>
                      <div className="mt-1 font-mono text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
                        {formatAda(vault.balanceLovelace)}{" "}
                        <span className="text-base font-medium text-slate-400">
                          ADA
                        </span>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                        vault.status === "Active"
                          ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                          : vault.status === "Frozen"
                            ? "bg-red-50 text-red-700 ring-1 ring-red-200"
                            : "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                      }`}
                    >
                      {vault.status === "Active" && (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      )}
                      {vault.status === "Frozen" && (
                        <ShieldAlert className="h-3.5 w-3.5" />
                      )}
                      {vault.status === "Rescued" && (
                        <Clock className="h-3.5 w-3.5" />
                      )}
                      {vault.status === "Active"
                        ? "Active"
                        : vault.status === "Frozen"
                          ? "Frozen · Withdrawals Halted"
                          : "Recovering · Linear Vesting"}
                    </span>
                  </div>

                  {/* STATE 1: ACTIVE */}
                  {vault.status === "Active" && (
                    <div className="mt-7 space-y-6">
                      {/* Heartbeat Timer */}
                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                        <div className="flex items-center justify-between gap-4">
                          <div>
                            <div className="text-xs font-semibold text-slate-700">
                              Dead-Man&apos;s Switch
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500">
                              Check in periodically to keep custody active.
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-sm font-semibold text-slate-900">
                              {heartbeatExpired
                                ? "Expired"
                                : formatCountdown(remainingMs)}
                            </span>
                            <button
                              onClick={handleCheckIn}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs transition hover:border-slate-400 hover:bg-slate-50"
                            >
                              Check in
                            </button>
                          </div>
                        </div>
                        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                            style={{ width: `${heartbeatPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* STATE 2: FROZEN */}
                  {vault.status === "Frozen" && (
                    <div className="mt-7 space-y-5">
                      <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 text-xs leading-relaxed text-red-900">
                        All withdrawals are blocked on-chain and{" "}
                        <strong>100% of vault funds remain locked</strong>.
                        Select <strong>2 of 3 guardians</strong> to unfreeze or
                        route funds into linear vesting.
                      </div>

                      <div className="grid gap-2.5 sm:grid-cols-3">
                        {vault.guardians.map((g, i) => (
                          <button
                            key={g.id}
                            onClick={() =>
                              setVault((v) => ({
                                ...v,
                                guardians: v.guardians.map((item, idx) =>
                                  idx === i
                                    ? { ...item, signed: !item.signed }
                                    : item,
                                ),
                              }))
                            }
                            className={`rounded-xl border p-3.5 text-left transition ${
                              g.signed
                                ? "border-slate-900 bg-slate-900 text-white"
                                : "border-slate-200 bg-white text-slate-800 hover:border-slate-300"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-semibold">
                                {g.name}
                              </span>
                              <span
                                className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                                  g.signed
                                    ? "border-emerald-400 bg-emerald-500 text-white"
                                    : "border-slate-300"
                                }`}
                              >
                                {g.signed && <Check className="h-2.5 w-2.5" />}
                              </span>
                            </div>
                            <div
                              className={`mt-1 text-[11px] ${
                                g.signed ? "text-slate-300" : "text-slate-500"
                              }`}
                            >
                              {g.role}
                            </div>
                          </button>
                        ))}
                      </div>

                      <div className="grid gap-3 pt-1 sm:grid-cols-2">
                        <button
                          onClick={handleUnfreeze}
                          disabled={signedCount < vault.threshold}
                          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Unlock className="h-4 w-4" />
                          Unfreeze vault ({signedCount}/2)
                        </button>

                        <button
                          onClick={handleRescue}
                          disabled={signedCount < vault.threshold}
                          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Lock className="h-4 w-4" />
                          Rescue to vesting ({signedCount}/2)
                        </button>
                      </div>
                    </div>
                  )}

                  {/* STATE 3: LINEAR VESTING RECOVERY */}
                  {vault.status === "Rescued" && (
                    <div className="mt-7 space-y-5">
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-amber-950">
                        Vault NFT burned. Funds are locked in{" "}
                        <strong>ContractsLibrary Linear Vesting</strong> and
                        release gradually to the beneficiary.
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                          <span>Vesting schedule</span>
                          <span className="font-mono font-semibold text-slate-900">
                            {vestingPct.toFixed(0)}% unlocked
                          </span>
                        </div>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full bg-slate-900 transition-all duration-300"
                            style={{ width: `${vestingPct}%` }}
                          />
                        </div>
                        <div className="mt-2.5 flex justify-between font-mono text-xs text-slate-500">
                          <span>
                            Available: {formatAda(vestedLovelace - vault.claimedLovelace)} ADA
                          </span>
                          <span>Claimed: {formatAda(vault.claimedLovelace)} ADA</span>
                        </div>
                      </div>

                      <button
                        onClick={handleClaim}
                        disabled={vestedLovelace <= vault.claimedLovelace}
                        className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Claim unlocked ADA
                      </button>
                    </div>
                  )}
                </div>

                {/* Signature Guarded Emergency Switch Bar (Only in Active state) */}
                {vault.status === "Active" && (
                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-red-100 bg-red-50/60 px-6 py-4 sm:px-7">
                    <div>
                      <div className="text-xs font-semibold text-red-900">
                        Emergency 911 Circuit-Breaker
                      </div>
                      <div className="mt-0.5 text-xs text-red-700/80">
                        Any 1 of 3 guardians can freeze outflows immediately.
                      </div>
                    </div>
                    <button
                      onClick={handleFreeze}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#DC2626] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-red-700"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Freeze vault
                    </button>
                  </div>
                )}
              </section>

              {/* Right Column: Quiet Protocol Guide + Preprod Verification (5 cols) */}
              <aside className="space-y-5 lg:col-span-5">
                <div className="vault-card rounded-2xl p-6">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    How protection works
                  </h2>
                  <ol className="mt-4 space-y-4">
                    {[
                      {
                        step: "01",
                        title: "Liveness heartbeat",
                        desc: "Owner checks in periodically while the vault operates normally.",
                        active: vault.status === "Active",
                      },
                      {
                        step: "02",
                        title: "1-of-N zero-loss freeze",
                        desc: "Any guardian can halt outflows in one block without touching funds.",
                        active: vault.status === "Frozen",
                      },
                      {
                        step: "03",
                        title: "Linear vesting recovery",
                        desc: "Quorum rescue routes ADA into ContractsLibrary vesting—never an instant dump.",
                        active: vault.status === "Rescued",
                      },
                    ].map((item) => (
                      <li key={item.step} className="flex gap-3.5">
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-semibold ${
                            item.active
                              ? "bg-slate-900 text-white"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {item.step}
                        </span>
                        <div>
                          <div className="text-sm font-semibold text-slate-900">
                            {item.title}
                          </div>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                            {item.desc}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="vault-card rounded-2xl p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Deployed on Preprod
                    </span>
                    <button
                      onClick={() => setTab("contracts")}
                      className="text-xs font-semibold text-slate-900 hover:underline"
                    >
                      Inspect all
                    </button>
                  </div>
                  <div className="mt-3 space-y-2 text-xs">
                    <a
                      href={`https://preprod.cardanoscan.io/transaction/${PROTOCOL_METADATA.preprodDeployment.demoVaultTxHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between rounded-lg border border-slate-200/80 px-3 py-2 text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                    >
                      <span className="font-mono font-medium">
                        emergency_vault
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        Verified <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </a>
                    <a
                      href={`https://preprod.cardanoscan.io/transaction/${PROTOCOL_METADATA.preprodDeployment.protocolSettingsTxHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between rounded-lg border border-slate-200/80 px-3 py-2 text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                    >
                      <span className="font-mono font-medium">
                        protocol_settings
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        Verified <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </a>
                  </div>
                </div>
              </aside>
            </div>
          </>
        ) : (
          /* Contracts Tab: Clean Preprod Registry for Judges & Auditors */
          <section className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold tracking-[-0.03em] text-slate-900">
                Cardano Preprod Contracts
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Plutus V3 validators built with Aiken v1.1.24 and Input Output
                ContractsLibrary v0.2.0.
              </p>
            </div>

            <div className="grid gap-4">
              {[
                {
                  title: "emergency_vault.{mint,spend}",
                  subtitle: "One-shot 911_VAULT NFT · Heartbeat, Freeze & Rescue",
                  address: PROTOCOL_METADATA.preprodDeployment.demoVaultAddress,
                  policy: PROTOCOL_METADATA.preprodDeployment.demoVaultPolicyId,
                  tx: PROTOCOL_METADATA.preprodDeployment.demoVaultTxHash,
                  utxos: vaultUtxoCount,
                },
                {
                  title: "protocol_settings.{mint,spend}",
                  subtitle: "ContractsLibrary Settings · Timelocked Protocol Config",
                  address:
                    PROTOCOL_METADATA.preprodDeployment.protocolSettingsAddress,
                  policy:
                    PROTOCOL_METADATA.preprodDeployment.protocolSettingsPolicyId,
                  tx: PROTOCOL_METADATA.preprodDeployment.protocolSettingsTxHash,
                  utxos: null,
                },
                {
                  title: "recovery_vesting.spend",
                  subtitle: "ContractsLibrary Linear Vesting · Rescue Payout Vault",
                  address:
                    PROTOCOL_METADATA.preprodDeployment.recoveryVestingAddress,
                  policy: PROTOCOL_METADATA.validators.recoveryVesting.hash,
                  tx: "",
                  utxos: vestingUtxoCount,
                },
              ].map((c) => (
                <div key={c.title} className="vault-card rounded-2xl p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="font-mono text-sm font-semibold text-slate-900">
                        {c.title}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {c.subtitle}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {c.utxos !== null && (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-700">
                          {c.utxos} live UTxO(s)
                        </span>
                      )}
                      {c.tx ? (
                        <a
                          href={`https://preprod.cardanoscan.io/transaction/${c.tx}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Cardanoscan <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      ) : (
                        <a
                          href={`https://preprod.cardanoscan.io/address/${c.address}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Address <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-2 rounded-xl bg-slate-50 p-3.5 font-mono text-xs text-slate-600">
                    <div className="break-all">
                      <span className="text-slate-400">Address: </span>
                      {c.address}
                    </div>
                    <div className="break-all">
                      <span className="text-slate-400">Hash / Policy: </span>
                      {c.policy}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Preprod Key Modal */}
      {showKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Preprod Provider Key
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Query live Cardano Preprod blocks and UTxOs with your Demeter or
              Blockfrost key.
            </p>

            <div className="mt-4 flex gap-2">
              {(["demeter", "blockfrost"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setConfig((c) => ({ ...c, mode: m }))}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-semibold capitalize transition ${
                    config.mode === m
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <input
              type="password"
              value={config.apiKey}
              onChange={(e) =>
                setConfig((c) => ({ ...c, apiKey: e.target.value.trim() }))
              }
              placeholder={
                config.mode === "demeter" ? "dmtr_blockfrost1..." : "preprod..."
              }
              className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
            />

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setShowKeyModal(false)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowKeyModal(false);
                  void syncPreprod(config);
                }}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Save &amp; sync
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
