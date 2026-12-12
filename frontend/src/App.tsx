import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Clock,
  Lock,
  Moon,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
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
import { Landing } from "./Landing";

type Tab = "overview" | "vault" | "contracts";
type LogoId = 1 | 2 | 3 | 4 | 5;

const LOGO_OPTIONS: { id: LogoId; name: string; desc: string }[] = [
  { id: 1, name: "1 · Vault Bars", desc: "Interlocking Swiss vault doors + red beacon" },
  { id: 2, name: "2 · Split 9|11", desc: "Bold geometric 911 architectural monogram" },
  { id: 3, name: "3 · Chamfered Vault", desc: "Octagonal custody frame + recessed alert core" },
  { id: 4, name: "4 · Circuit Breaker", desc: "Mechanical breaker switch with crimson throw" },
  { id: 5, name: "5 · Guardian Triad", desc: "3-guardian interlocking ring protecting 1 core" },
];

function LogoMark({ id, size = 28 }: { id: LogoId; size?: number }) {
  if (id === 1) {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <rect width="28" height="28" rx="7" className="fill-slate-900 dark:fill-white" />
        <rect x="6.5" y="7" width="4.5" height="14" rx="1.5" className="fill-white dark:fill-slate-950" />
        <rect x="13" y="7" width="4.5" height="14" rx="1.5" className="fill-white/45 dark:fill-slate-950/40" />
        <circle cx="21" cy="9.25" r="2.25" fill="#DC2626" />
      </svg>
    );
  }
  if (id === 2) {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <rect width="28" height="28" rx="7" className="fill-slate-900 dark:fill-white" />
        {/* Stylized geometric 9 */}
        <path
          d="M7.5 11.2C7.5 9.4 8.9 8 10.7 8C12.5 8 13.9 9.4 13.9 11.2V16.8C13.9 18.6 12.5 20 10.7 20H8.8"
          className="stroke-white dark:stroke-slate-950"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        <circle cx="10.7" cy="11.2" r="1.4" className="fill-slate-900 dark:fill-white" />
        {/* Crisp crimson 11 twin pillars */}
        <rect x="16.8" y="8" width="2.2" height="12" rx="1.1" fill="#DC2626" />
        <rect x="20.6" y="8" width="2.2" height="12" rx="1.1" fill="#DC2626" />
      </svg>
    );
  }
  if (id === 3) {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <path
          d="M9.5 2.5H18.5L25.5 9.5V18.5L18.5 25.5H9.5L2.5 18.5V9.5L9.5 2.5Z"
          className="fill-slate-900 dark:fill-white"
        />
        <path
          d="M11.2 7.5H16.8L20.5 11.2V16.8L16.8 20.5H11.2L7.5 16.8V11.2L11.2 7.5Z"
          className="stroke-white/35 dark:stroke-slate-950/30"
          strokeWidth="1.5"
        />
        <rect x="11.5" y="11.5" width="5" height="5" rx="1.2" fill="#DC2626" />
      </svg>
    );
  }
  if (id === 4) {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <rect width="28" height="28" rx="7" className="fill-slate-900 dark:fill-white" />
        <circle cx="8.5" cy="18.5" r="2.5" className="fill-white dark:fill-slate-950" />
        <circle cx="19.5" cy="18.5" r="2.5" className="fill-white/40 dark:fill-slate-950/35" />
        <path
          d="M9.8 16.6L18.5 8.5"
          stroke="#DC2626"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <circle cx="19.5" cy="8.5" r="2" fill="#DC2626" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <rect width="28" height="28" rx="7" className="fill-slate-900 dark:fill-white" />
      <path
        d="M14 6.2L21.2 19H6.8L14 6.2Z"
        className="stroke-white dark:stroke-slate-950"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="14" cy="15.2" r="2.5" fill="#DC2626" />
    </svg>
  );
}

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

export function App() {
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem("9eleven_theme");
    return saved === "dark" ? "dark" : "light";
  });
  const [logoId, setLogoId] = useState<LogoId>(() => {
    const saved = Number(localStorage.getItem("9eleven_logo"));
    return saved >= 1 && saved <= 5 ? (saved as LogoId) : 4;
  });
  const [showLogoPicker, setShowLogoPicker] = useState(false);

  const [tab, setTab] = useState<Tab>("overview");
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
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("9eleven_theme", theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("9eleven_logo", String(logoId));
  }, [logoId]);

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
    <div className="min-h-screen bg-[#F8F9FB] text-[#0F172A] transition-colors duration-200 dark:bg-[#0B0E14] dark:text-slate-100">
      {/* Institutional Sticky Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-white/10 dark:bg-[#0B0E14]/90">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
          <div className="flex items-center gap-6">
            <button
              onClick={() => setTab("overview")}
              className="flex items-center gap-2.5 text-left"
            >
              <LogoMark id={logoId} size={28} />
              <span className="text-[17px] font-bold tracking-[-0.04em] text-slate-900 dark:text-white">
                9eleven
              </span>
            </button>

            <div className="hidden h-5 w-px bg-slate-200 sm:block dark:bg-white/10" />

            <nav className="flex items-center gap-1">
              {(
                [
                  { id: "overview", label: "Overview" },
                  { id: "vault", label: "Vault" },
                  { id: "contracts", label: "Preprod Contracts" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    tab === item.id
                      ? "bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white"
                      : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {/* Logo Picker Toggle */}
            <button
              onClick={() => setShowLogoPicker((s) => !s)}
              title="Compare 5 logo options"
              className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition sm:inline-flex ${
                showLogoPicker
                  ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Logos
            </button>

            {/* Light / Dark Theme Toggle */}
            <button
              onClick={() =>
                setTheme((t) => (t === "light" ? "dark" : "light"))
              }
              aria-label="Toggle theme"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-slate-300 hover:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white"
            >
              {theme === "light" ? (
                <Moon className="h-3.5 w-3.5" />
              ) : (
                <Sun className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              onClick={() => setShowKeyModal(true)}
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-white/20"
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
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-200">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>{connectedWallet.name}</span>
                <span className="font-mono text-slate-500 dark:text-slate-400">
                  {shortHex(connectedWallet.changeAddressHex, 4, 4)}
                </span>
              </div>
            ) : wallets.length > 0 ? (
              <button
                onClick={() => void handleConnect(wallets[0].id)}
                className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
              >
                <Wallet className="h-3.5 w-3.5" />
                Connect Wallet
              </button>
            ) : (
              <button
                onClick={() => setShowKeyModal(true)}
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
              >
                Connect Preprod
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        {/* 5-Logo Selection Strip (preview live in navbar + light/dark mode) */}
        {showLogoPicker && (
          <section className="vault-card mb-8 rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Choose Your 9eleven Logo (5 Concepts)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Click any concept to preview it live in the navbar — toggle
                  Light/Dark mode to test both themes, then tell me your pick (1–5).
                </p>
              </div>
              <button
                onClick={() => setShowLogoPicker(false)}
                className="text-xs font-medium text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                Hide picker
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-5">
              {LOGO_OPTIONS.map((opt) => {
                const selected = logoId === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => setLogoId(opt.id)}
                    className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition ${
                      selected
                        ? "border-slate-900 bg-slate-900/5 ring-1 ring-slate-900 dark:border-white dark:bg-white/10 dark:ring-white"
                        : "border-slate-200 hover:border-slate-300 dark:border-white/10 dark:hover:border-white/25"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <LogoMark id={opt.id} size={34} />
                      {selected && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Active
                        </span>
                      )}
                    </div>
                    <div className="mt-3 text-xs font-semibold text-slate-900 dark:text-white">
                      {opt.name}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {notice && (
          <div className="mb-6 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm dark:border-white/10 dark:bg-[#111622] dark:text-slate-200">
            <span>{notice}</span>
            <button
              onClick={() => setNotice(null)}
              className="text-xs font-medium text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {providerError && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            {providerError}
          </div>
        )}

        {tab === "overview" ? (
          <Landing
            onLaunchVault={() => {
              setTab("vault");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onViewContracts={() => {
              setTab("contracts");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        ) : tab === "vault" ? (
          <>
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-[-0.03em] text-slate-900 sm:text-3xl dark:text-white">
                  Emergency Custody Vault
                </h1>
                <p className="mt-1.5 max-w-xl text-sm text-slate-500 dark:text-slate-400">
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Demo
                </button>
              )}
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Primary Vault Surface */}
              <section className="vault-card overflow-hidden rounded-2xl lg:col-span-7">
                <div className="p-6 sm:p-7">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Protected Balance
                      </div>
                      <div className="mt-1 font-mono text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
                        {formatAda(vault.balanceLovelace)}{" "}
                        <span className="text-base font-medium text-slate-400">
                          ADA
                        </span>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                        vault.status === "Active"
                          ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30"
                          : vault.status === "Frozen"
                            ? "bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-500/30"
                            : "bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30"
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

                  {vault.status === "Active" && (
                    <div className="mt-7 space-y-6">
                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                        <div className="flex items-center justify-between gap-4">
                          <div>
                            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              Dead-Man&apos;s Switch
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              Check in periodically to keep custody active.
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                              {heartbeatExpired
                                ? "Expired"
                                : formatCountdown(remainingMs)}
                            </span>
                            <button
                              onClick={handleCheckIn}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs transition hover:border-slate-400 hover:bg-slate-50 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
                            >
                              Check in
                            </button>
                          </div>
                        </div>
                        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                          <div
                            className="h-full rounded-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-400"
                            style={{ width: `${heartbeatPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {vault.status === "Frozen" && (
                    <div className="mt-7 space-y-5">
                      <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 text-xs leading-relaxed text-red-900 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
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
                                ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                                : "border-slate-200 bg-white text-slate-800 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:border-white/25"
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
                                    : "border-slate-300 dark:border-white/25"
                                }`}
                              >
                                {g.signed && <Check className="h-2.5 w-2.5" />}
                              </span>
                            </div>
                            <div
                              className={`mt-1 text-[11px] ${
                                g.signed
                                  ? "text-slate-300 dark:text-slate-600"
                                  : "text-slate-500 dark:text-slate-400"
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
                          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
                        >
                          <Unlock className="h-4 w-4" />
                          Unfreeze vault ({signedCount}/2)
                        </button>

                        <button
                          onClick={handleRescue}
                          disabled={signedCount < vault.threshold}
                          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                        >
                          <Lock className="h-4 w-4" />
                          Rescue to vesting ({signedCount}/2)
                        </button>
                      </div>
                    </div>
                  )}

                  {vault.status === "Rescued" && (
                    <div className="mt-7 space-y-5">
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                        Vault NFT burned. Funds are locked in{" "}
                        <strong>ContractsLibrary Linear Vesting</strong> and
                        release gradually to the beneficiary.
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                          <span>Vesting schedule</span>
                          <span className="font-mono font-semibold text-slate-900 dark:text-white">
                            {vestingPct.toFixed(0)}% unlocked
                          </span>
                        </div>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                          <div
                            className="h-full rounded-full bg-slate-900 transition-all duration-300 dark:bg-amber-400"
                            style={{ width: `${vestingPct}%` }}
                          />
                        </div>
                        <div className="mt-2.5 flex justify-between font-mono text-xs text-slate-500 dark:text-slate-400">
                          <span>
                            Available:{" "}
                            {formatAda(vestedLovelace - vault.claimedLovelace)}{" "}
                            ADA
                          </span>
                          <span>
                            Claimed: {formatAda(vault.claimedLovelace)} ADA
                          </span>
                        </div>
                      </div>

                      <button
                        onClick={handleClaim}
                        disabled={vestedLovelace <= vault.claimedLovelace}
                        className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                      >
                        Claim unlocked ADA
                      </button>
                    </div>
                  )}
                </div>

                {vault.status === "Active" && (
                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-red-100 bg-red-50/60 px-6 py-4 sm:px-7 dark:border-red-500/20 dark:bg-red-500/10">
                    <div>
                      <div className="text-xs font-semibold text-red-900 dark:text-red-200">
                        Emergency 911 Circuit-Breaker
                      </div>
                      <div className="mt-0.5 text-xs text-red-700/80 dark:text-red-300/80">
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

              {/* Right Column */}
              <aside className="space-y-5 lg:col-span-5">
                <div className="vault-card rounded-2xl p-6">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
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
                              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950"
                              : "bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-400"
                          }`}
                        >
                          {item.step}
                        </span>
                        <div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {item.title}
                          </div>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                            {item.desc}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="vault-card rounded-2xl p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Deployed on Preprod
                    </span>
                    <button
                      onClick={() => setTab("contracts")}
                      className="text-xs font-semibold text-slate-900 hover:underline dark:text-white"
                    >
                      Inspect all
                    </button>
                  </div>
                  <div className="mt-3 space-y-2 text-xs">
                    <a
                      href={`https://preprod.cardanoscan.io/transaction/${PROTOCOL_METADATA.preprodDeployment.demoVaultTxHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between rounded-lg border border-slate-200/80 px-3 py-2 text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                    >
                      <span className="font-mono font-medium">
                        emergency_vault
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                        Verified <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </a>
                    <a
                      href={`https://preprod.cardanoscan.io/transaction/${PROTOCOL_METADATA.preprodDeployment.protocolSettingsTxHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between rounded-lg border border-slate-200/80 px-3 py-2 text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                    >
                      <span className="font-mono font-medium">
                        protocol_settings
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                        Verified <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </a>
                  </div>
                </div>
              </aside>
            </div>
          </>
        ) : (
          <section className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold tracking-[-0.03em] text-slate-900 dark:text-white">
                Cardano Preprod Contracts
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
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
                      <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                        {c.title}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {c.subtitle}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {c.utxos !== null && (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                          {c.utxos} live UTxO(s)
                        </span>
                      )}
                      {c.tx ? (
                        <a
                          href={`https://preprod.cardanoscan.io/transaction/${c.tx}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                        >
                          Cardanoscan <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      ) : (
                        <a
                          href={`https://preprod.cardanoscan.io/address/${c.address}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                        >
                          Address <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-2 rounded-xl bg-slate-50 p-3.5 font-mono text-xs text-slate-600 dark:bg-white/[0.03] dark:text-slate-300">
                    <div className="break-all">
                      <span className="text-slate-400 dark:text-slate-500">
                        Address:{" "}
                      </span>
                      {c.address}
                    </div>
                    <div className="break-all">
                      <span className="text-slate-400 dark:text-slate-500">
                        Hash / Policy:{" "}
                      </span>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-white/10 dark:bg-[#111622]">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Preprod Provider Key
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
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
                      ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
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
              className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-white/15 dark:bg-slate-950 dark:text-white dark:focus:border-white"
            />

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setShowKeyModal(false)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowKeyModal(false);
                  void syncPreprod(config);
                }}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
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
