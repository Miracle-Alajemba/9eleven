import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  HeartPulse,
  KeyRound,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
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
  type PreprodUtxo,
} from "./lib/cardano";

type VaultState = {
  balanceLovelace: bigint;
  status: "Active" | "Frozen" | "Rescued";
  lastHeartbeatMs: number;
  heartbeatIntervalMs: number;
  guardians: { name: string; role: string; signed: boolean }[];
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
      { name: "Alpha", role: "Security Lead", signed: false },
      { name: "Beta", role: "Treasury Lead", signed: false },
      { name: "Gamma", role: "Auditor", signed: false },
    ],
    threshold: 2,
    vestingDurationMs: 45_000,
    rescuedAtMs: null,
    claimedLovelace: 0n,
  };
}

export function App() {
  const [config, setConfig] = useState<PreprodConfig>(getInitialPreprodConfig);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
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
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setWallets(detectCip30Wallets());
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4000);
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
        err instanceof Error ? err.message : "Could not connect to Preprod",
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

  const handleCheckIn = () => {
    setVault((v) => ({ ...v, lastHeartbeatMs: Date.now() }));
    flash("Heartbeat confirmed — Dead-Man's Switch timer reset.");
  };

  const handleFreeze = () => {
    setVault((v) => ({ ...v, status: "Frozen" }));
    flash("911 Freeze active — all withdrawals blocked, 100% of ADA safe.");
  };

  const handleUnfreeze = () => {
    if (signedCount < vault.threshold) return;
    setVault((v) => ({
      ...v,
      status: "Active",
      lastHeartbeatMs: Date.now(),
      guardians: v.guardians.map((g) => ({ ...g, signed: false })),
    }));
    flash("Vault unfrozen with guardian approval.");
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
    flash("Funds moved into linear recovery vesting — no instant drain possible.");
  };

  const handleClaim = () => {
    const claimable = vestedLovelace - vault.claimedLovelace;
    if (claimable <= 0n) return;
    setVault((v) => ({
      ...v,
      claimedLovelace: v.claimedLovelace + claimable,
    }));
    flash(`Claimed ${formatAda(claimable)} ADA from linear vesting.`);
  };

  const handleConnect = async (id: string) => {
    try {
      const w = await connectCip30Wallet(id);
      setConnectedWallet(w);
      flash(`Connected ${w.name} wallet.`);
    } catch {
      // user cancelled
    }
  };

  const activeStep =
    vault.status === "Active" ? 1 : vault.status === "Frozen" ? 2 : 3;

  return (
    <div className="min-h-screen bg-[#07090d] text-slate-100">
      {/* Sleek Floating Glass Navbar */}
      <div className="sticky top-0 z-30 px-4 pt-4">
        <header className="mx-auto flex max-w-3xl items-center justify-between rounded-2xl border border-white/10 bg-[#0b0f17]/80 px-4 py-2.5 shadow-lg shadow-black/40 backdrop-blur-xl">
          <a href="#" className="group flex items-center gap-2.5">
            {/* Custom Geometric 9eleven Brand Mark */}
            <svg
              width="30"
              height="30"
              viewBox="0 0 32 32"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="shrink-0 transition-transform duration-200 group-hover:scale-105"
              aria-hidden="true"
            >
              <rect
                x="1"
                y="1"
                width="30"
                height="30"
                rx="9"
                fill="#111622"
                stroke="url(#nineElevenStroke)"
                strokeWidth="1.5"
              />
              {/* Vault arch + emergency pulse bar */}
              <path
                d="M9 17.5H12.5L14.5 11.5L17.5 20.5L19.5 15H23"
                stroke="#EF4444"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="23.5" cy="9.5" r="2" fill="#EF4444" />
              <defs>
                <linearGradient
                  id="nineElevenStroke"
                  x1="1"
                  y1="1"
                  x2="31"
                  y2="31"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop stopColor="#EF4444" stopOpacity="0.7" />
                  <stop offset="1" stopColor="#334155" stopOpacity="0.4" />
                </linearGradient>
              </defs>
            </svg>
            <span className="font-display text-lg font-bold tracking-tight">
              <span className="text-red-500">9</span>
              <span className="text-white">eleven</span>
            </span>
          </a>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowKeyModal(true)}
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-white/20 hover:bg-white/[0.06] hover:text-white"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  blockInfo
                    ? "bg-emerald-400 shadow-[0_0_8px_#34d399]"
                    : "bg-amber-400"
                }`}
              />
              {blockInfo ? `Preprod #${blockInfo.height}` : "Preprod"}
            </button>

            {connectedWallet ? (
              <span className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 font-mono text-xs text-emerald-300">
                {connectedWallet.name}
              </span>
            ) : wallets.length > 0 ? (
              <button
                onClick={() => void handleConnect(wallets[0].id)}
                className="flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-slate-200"
              >
                <Wallet className="h-3.5 w-3.5" />
                Connect
              </button>
            ) : (
              <button
                onClick={() => setShowDetails((s) => !s)}
                className="rounded-xl bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-slate-200"
              >
                Contracts
              </button>
            )}
          </div>
        </header>
      </div>

      <main className="mx-auto max-w-3xl px-5 py-10">
        {/* Clear 1-Glance Value Proposition */}
        <section className="text-center">
          <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Your Cardano vault&apos;s 911 button.
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base">
            Freeze your treasury in one click if a key is stolen — or let
            trusted guardians recover it gradually if you ever lose access.
          </p>

          {/* Simple 3-Step Indicator */}
          <div className="mt-7 inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-slate-800 bg-[#0d1118] p-1.5 text-xs">
            {[
              { n: 1, label: "1. Active & Heartbeat" },
              { n: 2, label: "2. 911 Freeze" },
              { n: 3, label: "3. Safe Vesting Recovery" },
            ].map((step) => (
              <span
                key={step.n}
                className={`rounded-full px-3 py-1 font-medium transition ${
                  activeStep === step.n
                    ? step.n === 2
                      ? "bg-red-500/20 text-red-300"
                      : step.n === 3
                        ? "bg-amber-500/20 text-amber-200"
                        : "bg-emerald-500/20 text-emerald-300"
                    : "text-slate-500"
                }`}
              >
                {step.label}
              </span>
            ))}
          </div>
        </section>

        {/* Live Toast */}
        {toast && (
          <div className="mt-6 rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-2.5 text-center text-xs text-slate-200">
            {toast}
          </div>
        )}

        {providerError && (
          <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-center text-xs text-red-200">
            {providerError}
          </div>
        )}

        {/* Single Focused Vault Card */}
        <section className="mt-7 rounded-2xl border border-slate-800 bg-[#0d1118] p-6 shadow-2xl sm:p-8">
          {/* Vault Header: Balance + Status */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Protected Treasury
              </p>
              <div className="mt-1 font-mono text-3xl font-semibold text-white sm:text-4xl">
                {formatAda(vault.balanceLovelace)}{" "}
                <span className="text-base font-normal text-slate-400">ADA</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  vault.status === "Active"
                    ? "bg-emerald-500/15 text-emerald-400"
                    : vault.status === "Frozen"
                      ? "bg-red-500/15 text-red-400"
                      : "bg-amber-500/15 text-amber-300"
                }`}
              >
                {vault.status === "Active" && (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                {vault.status === "Frozen" && (
                  <ShieldAlert className="h-3.5 w-3.5" />
                )}
                {vault.status === "Rescued" && <Lock className="h-3.5 w-3.5" />}
                {vault.status === "Active"
                  ? "Vault Active"
                  : vault.status === "Frozen"
                    ? "911 Frozen"
                    : "Recovering via Vesting"}
              </span>

              {vault.status !== "Active" && (
                <button
                  onClick={() => {
                    setVault(createInitialVault());
                    flash("Demo reset to Active vault.");
                  }}
                  title="Reset demo"
                  className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:border-slate-600 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* STATE 1: ACTIVE */}
          {vault.status === "Active" && (
            <div className="mt-7 space-y-6">
              {/* Simple Heartbeat Bar */}
              <div className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <HeartPulse className="h-4 w-4 text-emerald-400" />
                    Owner Heartbeat (Dead-Man&apos;s Switch)
                  </span>
                  <span className="font-mono text-slate-200">
                    {heartbeatExpired
                      ? "Expired — Rescue Ready"
                      : `${Math.ceil(remainingMs / 1000)}s left`}
                  </span>
                </div>
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${heartbeatPct}%` }}
                  />
                </div>
              </div>

              {/* 2 Clear Primary Actions */}
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  onClick={handleCheckIn}
                  className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-5 py-3.5 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
                >
                  <Activity className="h-4 w-4" />
                  Check In (I&apos;m Safe)
                </button>

                <button
                  onClick={handleFreeze}
                  className="flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-red-500"
                >
                  <ShieldAlert className="h-4 w-4" />
                  911 Freeze Vault
                </button>
              </div>

              <p className="text-center text-xs text-slate-500">
                Any single guardian can press <strong className="text-slate-300">911 Freeze</strong> to
                halt withdrawals instantly. Funds cannot leave during a freeze.
              </p>
            </div>
          )}

          {/* STATE 2: FROZEN */}
          {vault.status === "Frozen" && (
            <div className="mt-7 space-y-6">
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs leading-relaxed text-red-200">
                <strong>Circuit-Breaker Engaged:</strong> Withdrawals are blocked
                on-chain and 100% of funds remain locked. Select{" "}
                <strong>2 of 3 guardians</strong> below to either restore access
                or safely rescue funds into linear vesting.
              </div>

              {/* Compact Guardian Pills */}
              <div className="grid gap-2.5 sm:grid-cols-3">
                {vault.guardians.map((g, i) => (
                  <button
                    key={g.name}
                    onClick={() =>
                      setVault((v) => ({
                        ...v,
                        guardians: v.guardians.map((item, idx) =>
                          idx === i ? { ...item, signed: !item.signed } : item,
                        ),
                      }))
                    }
                    className={`rounded-xl border px-3.5 py-3 text-left transition ${
                      g.signed
                        ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-200"
                        : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">{g.name}</span>
                      <span className="font-mono text-[10px]">
                        {g.signed ? "APPROVED" : "CLICK"}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {g.role}
                    </div>
                  </button>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  onClick={handleUnfreeze}
                  disabled={signedCount < vault.threshold}
                  className="flex items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-5 py-3.5 text-sm font-semibold text-sky-300 transition hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Unlock className="h-4 w-4" />
                  Unfreeze Vault ({signedCount}/2)
                </button>

                <button
                  onClick={handleRescue}
                  disabled={signedCount < vault.threshold}
                  className="flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Lock className="h-4 w-4" />
                  Rescue to Linear Vesting ({signedCount}/2)
                </button>
              </div>
            </div>
          )}

          {/* STATE 3: RESCUED INTO LINEAR VESTING */}
          {vault.status === "Rescued" && (
            <div className="mt-7 space-y-5">
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-100">
                <strong>Safe Recovery Active:</strong> The Vault NFT was burned
                and all funds were routed on-chain into{" "}
                <code className="text-amber-300">ContractsLibrary</code> Linear
                Vesting so funds release gradually instead of disappearing in one
                block.
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>Linear Vesting Progress</span>
                  <span className="font-mono font-semibold text-amber-300">
                    {vestingPct.toFixed(0)}% Unlocked
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-amber-400 transition-all duration-300"
                    style={{ width: `${vestingPct}%` }}
                  />
                </div>
                <div className="mt-2 flex justify-between font-mono text-xs text-slate-400">
                  <span>Unlocked: {formatAda(vestedLovelace)} ADA</span>
                  <span>Claimed: {formatAda(vault.claimedLovelace)} ADA</span>
                </div>
              </div>

              <button
                onClick={handleClaim}
                disabled={vestedLovelace <= vault.claimedLovelace}
                className="w-full rounded-xl bg-amber-400 px-5 py-3.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Claim Unlocked ADA
              </button>
            </div>
          )}
        </section>

        {/* Collapsible Technical & Preprod Details (Hidden by default for clarity) */}
        <section className="mt-6">
          <button
            onClick={() => setShowDetails((s) => !s)}
            className="flex w-full items-center justify-between rounded-xl border border-slate-800/80 bg-[#0d1118]/70 px-4 py-3 text-xs font-medium text-slate-400 transition hover:border-slate-700 hover:text-slate-200"
          >
            <span>Live Cardano Preprod Contracts &amp; Chain Details</span>
            {showDetails ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>

          {showDetails && (
            <div className="mt-2 space-y-3 rounded-xl border border-slate-800 bg-[#0d1118] p-4 text-xs">
              {[
                {
                  name: "emergency_vault (911_VAULT NFT)",
                  addr: PROTOCOL_METADATA.preprodDeployment.demoVaultAddress,
                  tx: PROTOCOL_METADATA.preprodDeployment.demoVaultTxHash,
                },
                {
                  name: "protocol_settings (ContractsLibrary Settings)",
                  addr: PROTOCOL_METADATA.preprodDeployment.protocolSettingsAddress,
                  tx: PROTOCOL_METADATA.preprodDeployment.protocolSettingsTxHash,
                },
                {
                  name: "recovery_vesting (ContractsLibrary Linear Vesting)",
                  addr: PROTOCOL_METADATA.preprodDeployment.recoveryVestingAddress,
                  tx: "",
                },
              ].map((item) => (
                <div
                  key={item.name}
                  className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-emerald-400">
                      {item.name}
                    </span>
                    {item.tx && (
                      <a
                        href={`https://preprod.cardanoscan.io/transaction/${item.tx}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline"
                      >
                        Preprod Tx <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <div className="mt-1 break-all font-mono text-[11px] text-slate-400">
                    {item.addr}
                  </div>
                </div>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-400">
                {config.apiKey ? (
                  <span>
                    Preprod Live UTxOs — Vault: {vaultUtxoCount ?? "…"} ·
                    Vesting: {vestingUtxoCount ?? "…"}
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5" />
                    Add a Demeter or Blockfrost Preprod key to sync live UTxOs.
                  </span>
                )}
                {connectedWallet && (
                  <span className="font-mono text-emerald-400">
                    Wallet: {shortHex(connectedWallet.changeAddressHex, 6, 4)}
                  </span>
                )}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Preprod Key Modal */}
      {showKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#0d1118] p-5 shadow-2xl">
            <h3 className="font-display text-base font-semibold text-white">
              Preprod Provider Key
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Connect to Cardano Preprod with a Demeter or Blockfrost key.
            </p>

            <div className="mt-4 flex gap-2">
              {(["demeter", "blockfrost"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setConfig((c) => ({ ...c, mode: m }))}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-semibold uppercase ${
                    config.mode === m
                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                      : "border-slate-700 bg-slate-900 text-slate-400"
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
              className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white focus:border-emerald-500 focus:outline-none"
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setShowKeyModal(false)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowKeyModal(false);
                  void syncPreprod(config);
                }}
                className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Connect
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
