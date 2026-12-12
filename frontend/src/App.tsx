import { type MouseEvent, useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Clock,
  Copy,
  Lock,
  Moon,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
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

export function NineElevenLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
    >
      <rect
        width="28"
        height="28"
        rx="7"
        className="fill-slate-900 dark:fill-white"
      />
      <path
        d="M7.5 11.2C7.5 9.4 8.9 8 10.7 8C12.5 8 13.9 9.4 13.9 11.2V16.8C13.9 18.6 12.5 20 10.7 20H8.8"
        className="stroke-white dark:stroke-slate-950"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <circle
        cx="10.7"
        cy="11.2"
        r="1.4"
        className="fill-slate-900 dark:fill-white"
      />
      <rect x="16.8" y="8" width="2.2" height="12" rx="1.1" fill="#DC2626" />
      <rect x="20.6" y="8" width="2.2" height="12" rx="1.1" fill="#DC2626" />
    </svg>
  );
}

type VaultEvent = {
  id: string;
  time: string;
  redeemer: string;
  summary: string;
  tone: "ok" | "warn" | "alert";
};

type VaultState = {
  id: string;
  name: string;
  balanceLovelace: bigint;
  status: "Active" | "Frozen" | "Rescued";
  lastHeartbeatMs: number;
  heartbeatIntervalMs: number;
  guardians: { id: string; name: string; role: string; signed: boolean }[];
  threshold: number;
  vestingDurationMs: number;
  rescuedAtMs: number | null;
  claimedLovelace: bigint;
  events: VaultEvent[];
};

function nowClock(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function createInitialVaults(): VaultState[] {
  return [
    {
      id: "vault-1",
      name: "DAO Operations Treasury",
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
      events: [
        {
          id: "e0",
          time: nowClock(),
          redeemer: "CreateVault",
          summary: "Minted 1x 911_VAULT NFT · Locked 25,000.00 ADA (2-of-3)",
          tone: "ok",
        },
      ],
    },
  ];
}

export function App() {
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem("9eleven_theme");
    return saved === "dark" ? "dark" : "light";
  });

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

  const [vaults, setVaults] = useState<VaultState[]>(createInitialVaults);
  const [selectedVaultId, setSelectedVaultId] = useState("vault-1");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newVaultName, setNewVaultName] = useState("Founder Cold Reserve");
  const [newVaultAda, setNewVaultAda] = useState("10000");
  const [newVaultThreshold, setNewVaultThreshold] = useState<2 | 3>(2);
  const [withdrawInput, setWithdrawInput] = useState("1000");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [notice, setNotice] = useState<string | null>(null);

  const vault =
    vaults.find((v) => v.id === selectedVaultId) ?? vaults[0];

  const updateCurrentVault = (updater: (v: VaultState) => VaultState) => {
    setVaults((list) =>
      list.map((item) => (item.id === vault.id ? updater(item) : item)),
    );
  };

  const copyValue = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
  };

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("9eleven_theme", theme);
  }, [theme]);

  const handleToggleTheme = (e: MouseEvent<HTMLButtonElement>) => {
    const next = theme === "light" ? "dark" : "light";
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (!doc.startViewTransition || prefersReduced) {
      setTheme(next);
      return;
    }

    const x = e.clientX;
    const y = e.clientY;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        document.documentElement.classList.toggle("dark", next === "dark");
        setTheme(next);
      });
    });

    transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 580,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    });
  };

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
    updateCurrentVault((v) => ({
      ...v,
      lastHeartbeatMs: Date.now(),
      events: [
        {
          id: `${Date.now()}`,
          time: nowClock(),
          redeemer: "Heartbeat",
          summary: "Owner liveness proven · Dead-Man's Switch reset",
          tone: "ok",
        },
        ...v.events.slice(0, 5),
      ],
    }));
    flash("Check-in recorded. Dead-Man's Switch timer reset.");
  };

  const handleTopUp = (ada: number) => {
    if (vault.status !== "Active") return;
    const addLovelace = BigInt(ada) * 1_000_000n;
    updateCurrentVault((v) => ({
      ...v,
      balanceLovelace: v.balanceLovelace + addLovelace,
      lastHeartbeatMs: Date.now(),
      events: [
        {
          id: `${Date.now()}`,
          time: nowClock(),
          redeemer: "Heartbeat (+TopUp)",
          summary: `Deposited +${ada.toLocaleString()} ADA · Timer refreshed`,
          tone: "ok",
        },
        ...v.events.slice(0, 5),
      ],
    }));
    flash(`Topped up +${ada.toLocaleString()} ADA into ${vault.name}.`);
  };

  const handleWithdraw = () => {
    if (vault.status !== "Active") return;
    const ada = Math.floor(Number(withdrawInput));
    if (!Number.isFinite(ada) || ada <= 0) return;
    const lovelace = BigInt(ada) * 1_000_000n;
    if (vault.balanceLovelace - lovelace < 2_000_000n) {
      flash("Must leave at least 2.00 ADA in the vault UTxO.");
      return;
    }
    updateCurrentVault((v) => ({
      ...v,
      balanceLovelace: v.balanceLovelace - lovelace,
      events: [
        {
          id: `${Date.now()}`,
          time: nowClock(),
          redeemer: "Withdraw",
          summary: `Owner withdrew ${ada.toLocaleString()} ADA while Active`,
          tone: "ok",
        },
        ...v.events.slice(0, 5),
      ],
    }));
    flash(`Withdrew ${ada.toLocaleString()} ADA.`);
  };

  const handleFreeze = () => {
    updateCurrentVault((v) => ({
      ...v,
      status: "Frozen",
      events: [
        {
          id: `${Date.now()}`,
          time: nowClock(),
          redeemer: "Trigger911Freeze",
          summary: "1-of-N circuit-breaker engaged · 100% balance locked",
          tone: "alert",
        },
        ...v.events.slice(0, 5),
      ],
    }));
    flash("Vault frozen. Withdrawals halted and 100% of ADA remains locked.");
  };

  const handleUnfreeze = () => {
    if (signedCount < vault.threshold) return;
    updateCurrentVault((v) => ({
      ...v,
      status: "Active",
      lastHeartbeatMs: Date.now(),
      guardians: v.guardians.map((g) => ({ ...g, signed: false })),
      events: [
        {
          id: `${Date.now()}`,
          time: nowClock(),
          redeemer: "Unfreeze",
          summary: `Owner + ${signedCount} guardians restored Active custody`,
          tone: "ok",
        },
        ...v.events.slice(0, 5),
      ],
    }));
    flash("Vault unfrozen with guardian quorum.");
  };

  const handleRescue = () => {
    const canRescue =
      (vault.status === "Frozen" && signedCount >= vault.threshold) ||
      (heartbeatExpired && signedCount >= 1);
    if (!canRescue) return;
    updateCurrentVault((v) => ({
      ...v,
      status: "Rescued",
      rescuedAtMs: Date.now(),
      events: [
        {
          id: `${Date.now()}`,
          time: nowClock(),
          redeemer: "ExecuteRescue",
          summary: `NFT burned · ${formatAda(v.balanceLovelace)} ADA sent to recovery_vesting`,
          tone: "warn",
        },
        ...v.events.slice(0, 5),
      ],
    }));
    flash("Funds routed into ContractsLibrary linear vesting.");
  };

  const handleClaim = () => {
    const claimable = vestedLovelace - vault.claimedLovelace;
    if (claimable <= 0n) return;
    updateCurrentVault((v) => ({
      ...v,
      claimedLovelace: v.claimedLovelace + claimable,
      events: [
        {
          id: `${Date.now()}`,
          time: nowClock(),
          redeemer: "Vesting.Claim",
          summary: `Beneficiary claimed ${formatAda(claimable)} ADA`,
          tone: "ok",
        },
        ...v.events.slice(0, 5),
      ],
    }));
    flash(`Claimed ${formatAda(claimable)} ADA.`);
  };

  const handleCreateVault = () => {
    const ada = Math.max(10, Math.floor(Number(newVaultAda) || 10_000));
    const id = `vault-${Date.now()}`;
    const guardians =
      newVaultThreshold === 3
        ? [
            { id: "g1", name: "Alpha", role: "Security Lead", signed: false },
            { id: "g2", name: "Beta", role: "Treasury Ops", signed: false },
            { id: "g3", name: "Gamma", role: "External Auditor", signed: false },
            { id: "g4", name: "Delta", role: "Legal Counsel", signed: false },
          ]
        : [
            { id: "g1", name: "Alpha", role: "Security Lead", signed: false },
            { id: "g2", name: "Beta", role: "Treasury Ops", signed: false },
            { id: "g3", name: "Gamma", role: "External Auditor", signed: false },
          ];
    const created: VaultState = {
      id,
      name: newVaultName.trim() || "Emergency Vault",
      balanceLovelace: BigInt(ada) * 1_000_000n,
      status: "Active",
      lastHeartbeatMs: Date.now(),
      heartbeatIntervalMs: 180_000,
      guardians,
      threshold: newVaultThreshold,
      vestingDurationMs: 45_000,
      rescuedAtMs: null,
      claimedLovelace: 0n,
      events: [
        {
          id: `${Date.now()}`,
          time: nowClock(),
          redeemer: "CreateVault",
          summary: `Minted 1x 911_VAULT NFT · Locked ${ada.toLocaleString()}.00 ADA (${newVaultThreshold}-of-${guardians.length})`,
          tone: "ok",
        },
      ],
    };
    setVaults((prev) => [...prev, created]);
    setSelectedVaultId(id);
    setShowCreateModal(false);
    flash(`Created "${created.name}" with ${ada.toLocaleString()} ADA.`);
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
    <div className="min-h-screen overflow-x-clip bg-[#F8F9FB] text-[#0F172A] transition-colors duration-200 dark:bg-[#0B0E14] dark:text-slate-100">
      {/* Redesigned Responsive 3-Zone Floating Navbar */}
      <div className="sticky top-0 z-30 px-3 pt-3 sm:px-6">
        <header className="mx-auto max-w-5xl rounded-2xl border border-slate-200/90 bg-white/90 px-3.5 py-2.5 shadow-[0_8px_30px_-16px_rgba(15,23,42,0.12)] backdrop-blur-xl sm:px-4 dark:border-white/10 dark:bg-[#101521]/90 dark:shadow-[0_12px_36px_-14px_rgba(0,0,0,0.7)]">
          <div className="flex items-center justify-between gap-2 md:grid md:grid-cols-[auto_1fr_auto] md:gap-4">
            {/* Left: Brand */}
            <button
              onClick={() => {
                setTab("overview");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="flex shrink-0 items-center gap-2 text-left"
            >
              <NineElevenLogo size={26} />
              <span className="text-[16px] font-bold tracking-[-0.04em] text-slate-900 sm:text-[17px] dark:text-white">
                9eleven
              </span>
            </button>

            {/* Center: Desktop Segmented Pill Nav */}
            <nav className="hidden justify-center md:flex">
              <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-white/10 dark:bg-white/[0.04]">
                {(
                  [
                    { id: "overview", label: "Overview" },
                    { id: "vault", label: "Vault" },
                    { id: "contracts", label: "Contracts" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setTab(item.id);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className={`rounded-lg px-3.5 py-1 text-xs font-semibold transition ${
                      tab === item.id
                        ? "bg-slate-900 text-white shadow-xs dark:bg-white dark:text-slate-950"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </nav>

            {/* Right: Theme + Preprod + Wallet */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                onClick={handleToggleTheme}
                aria-label="Toggle theme"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-600 transition hover:border-slate-300 hover:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white"
              >
                {theme === "light" ? (
                  <Moon className="h-3.5 w-3.5" />
                ) : (
                  <Sun className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                onClick={() => setShowKeyModal(true)}
                className="hidden items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 sm:flex dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-white/20 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    blockInfo ? "bg-emerald-500" : "bg-amber-400"
                  }`}
                />
                <span>{blockInfo ? `#${blockInfo.height}` : "Preprod"}</span>
                <SlidersHorizontal className="h-3 w-3 text-slate-400" />
              </button>

              {connectedWallet ? (
                <div className="flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span className="hidden sm:inline">{connectedWallet.name}</span>
                  <span className="font-mono text-[11px]">
                    {shortHex(connectedWallet.changeAddressHex, 4, 3)}
                  </span>
                </div>
              ) : wallets.length > 0 ? (
                <button
                  onClick={() => void handleConnect(wallets[0].id)}
                  className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  <span>Connect</span>
                </button>
              ) : (
                <button
                  onClick={() => setShowKeyModal(true)}
                  className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                >
                  Connect
                </button>
              )}
            </div>
          </div>

          {/* Mobile Segmented Pill Nav (zero overflow even at 320px) */}
          <nav className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 md:hidden dark:border-white/10 dark:bg-white/[0.04]">
            {(
              [
                { id: "overview", label: "Overview" },
                { id: "vault", label: "Vault" },
                { id: "contracts", label: "Contracts" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setTab(item.id);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={`rounded-lg py-1.5 text-center text-xs font-semibold transition ${
                  tab === item.id
                    ? "bg-slate-900 text-white shadow-xs dark:bg-white dark:text-slate-950"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </header>
      </div>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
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
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-[-0.03em] text-slate-900 sm:text-3xl dark:text-white">
                  Emergency Custody Vault
                </h1>
                <p className="mt-1.5 max-w-xl text-sm text-slate-500 dark:text-slate-400">
                  Halt treasury outflows in one block if a key is compromised, or
                  recover funds linearly through guardians if access is lost.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {vault.status !== "Active" && (
                  <button
                    onClick={() => {
                      const fresh = createInitialVaults();
                      setVaults(fresh);
                      setSelectedVaultId(fresh[0].id);
                      flash("Demo vault reset to Active.");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                )}
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Vault
                </button>
              </div>
            </div>

            {/* Multi-Vault Switcher Pills */}
            {vaults.length > 1 && (
              <div className="mb-5 flex flex-wrap items-center gap-2">
                {vaults.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setSelectedVaultId(item.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      item.id === vault.id
                        ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        item.status === "Active"
                          ? "bg-emerald-500"
                          : item.status === "Frozen"
                            ? "bg-red-500"
                            : "bg-amber-400"
                      }`}
                    />
                    {item.name}
                  </button>
                ))}
              </div>
            )}

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Primary Vault Surface */}
              <section className="vault-card min-w-0 overflow-hidden rounded-2xl lg:col-span-7">
                <div className="p-5 sm:p-7">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Protected Balance
                      </div>
                      <div className="mt-1 font-mono text-2xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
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
                    <div className="mt-7 space-y-4">
                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              Dead-Man&apos;s Switch · {vault.name}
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

                      {/* Owner Withdraw & Top-Up Controls (Active only) */}
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white p-2.5 dark:border-white/10 dark:bg-white/[0.02]">
                          <input
                            type="number"
                            min={1}
                            value={withdrawInput}
                            onChange={(e) => setWithdrawInput(e.target.value)}
                            aria-label="Withdraw ADA amount"
                            className="w-full min-w-0 bg-transparent px-2 font-mono text-xs text-slate-900 focus:outline-none dark:text-white"
                          />
                          <button
                            onClick={handleWithdraw}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
                          >
                            <ArrowDownLeft className="h-3.5 w-3.5" />
                            Withdraw
                          </button>
                        </div>

                        <button
                          onClick={() => handleTopUp(1000)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/15 dark:text-emerald-300"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Top Up +1,000 ADA
                        </button>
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
                              updateCurrentVault((v) => ({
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
                          Unfreeze vault ({signedCount}/{vault.threshold})
                        </button>

                        <button
                          onClick={handleRescue}
                          disabled={signedCount < vault.threshold}
                          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                        >
                          <Lock className="h-4 w-4" />
                          Rescue to vesting ({signedCount}/{vault.threshold})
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

                {/* Live On-Chain Redeemer Activity Log */}
                <div className="vault-card rounded-2xl p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      State Transitions
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {vault.events.length} event(s)
                    </span>
                  </div>
                  <div className="mt-3 space-y-2">
                    {vault.events.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs dark:border-white/10 dark:bg-white/[0.02]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mono text-[11px] font-semibold ${
                              ev.tone === "alert"
                                ? "text-red-600 dark:text-red-400"
                                : ev.tone === "warn"
                                  ? "text-amber-700 dark:text-amber-300"
                                  : "text-emerald-700 dark:text-emerald-400"
                            }`}
                          >
                            {ev.redeemer}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            {ev.time}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {ev.summary}
                        </p>
                      </div>
                    ))}
                  </div>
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
                <div key={c.title} className="vault-card min-w-0 rounded-2xl p-5 sm:p-6">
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
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 break-all">
                        <span className="text-slate-400 dark:text-slate-500">
                          Address:{" "}
                        </span>
                        {c.address}
                      </div>
                      <button
                        onClick={() => copyValue(`${c.title}-addr`, c.address)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 hover:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-white"
                      >
                        {copiedKey === `${c.title}-addr` ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-500" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 break-all">
                        <span className="text-slate-400 dark:text-slate-500">
                          Hash / Policy:{" "}
                        </span>
                        {c.policy}
                      </div>
                      <button
                        onClick={() => copyValue(`${c.title}-hash`, c.policy)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 hover:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-white"
                      >
                        {copiedKey === `${c.title}-hash` ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-500" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Professional Institutional Footer */}
      <footer className="mt-16 border-t border-slate-200/80 bg-white dark:border-white/10 dark:bg-[#0E121B]">
        <div className="mx-auto max-w-5xl px-6 py-12">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
            {/* Brand & Mission */}
            <div className="space-y-3 lg:col-span-5">
              <div className="flex items-center gap-2.5">
                <NineElevenLogo size={26} />
                <span className="text-base font-bold tracking-[-0.04em] text-slate-900 dark:text-white">
                  9eleven
                </span>
              </div>
              <p className="max-w-xs text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                On-chain emergency circuit-breaker and guardian recovery vaults
                for Cardano treasuries and self-custody.
              </p>
              <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Live on Cardano Preprod
              </div>
            </div>

            {/* Protocol Navigation */}
            <div className="space-y-2.5 lg:col-span-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Protocol
              </div>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <li>
                  <button
                    onClick={() => {
                      setTab("overview");
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="hover:text-slate-900 dark:hover:text-white"
                  >
                    Overview
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => {
                      setTab("vault");
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="hover:text-slate-900 dark:hover:text-white"
                  >
                    Emergency Vault
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => {
                      setTab("contracts");
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="hover:text-slate-900 dark:hover:text-white"
                  >
                    Preprod Contracts
                  </button>
                </li>
              </ul>
            </div>

            {/* Verified On-Chain Links */}
            <div className="space-y-2.5 lg:col-span-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Preprod Verification
              </div>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <li>
                  <a
                    href={`https://preprod.cardanoscan.io/transaction/${PROTOCOL_METADATA.preprodDeployment.demoVaultTxHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    emergency_vault Tx <ArrowUpRight className="h-3 w-3" />
                  </a>
                </li>
                <li>
                  <a
                    href={`https://preprod.cardanoscan.io/transaction/${PROTOCOL_METADATA.preprodDeployment.protocolSettingsTxHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    protocol_settings Tx <ArrowUpRight className="h-3 w-3" />
                  </a>
                </li>
                <li>
                  <a
                    href={`https://preprod.cardanoscan.io/address/${PROTOCOL_METADATA.preprodDeployment.recoveryVestingAddress}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    recovery_vesting <ArrowUpRight className="h-3 w-3" />
                  </a>
                </li>
              </ul>
            </div>

            {/* Open-Source & Stack */}
            <div className="space-y-2.5 lg:col-span-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Resources
              </div>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <li>
                  <a
                    href="https://github.com/Miracle-Alajemba/9eleven"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    GitHub Repo <ArrowUpRight className="h-3 w-3" />
                  </a>
                </li>
                <li>
                  <a
                    href="https://github.com/Miracle-Alajemba/9eleven/blob/main/SECURITY.md"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Security Model <ArrowUpRight className="h-3 w-3" />
                  </a>
                </li>
                <li>
                  <a
                    href="https://github.com/Miracle-Alajemba/9eleven/blob/main/spec/9eleven.md"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Protocol Spec <ArrowUpRight className="h-3 w-3" />
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-6 text-[11px] text-slate-400 dark:border-white/10 dark:text-slate-500">
            <span>
              © 2026 9eleven Protocol · Built with cardano-init &amp; Input
              Output ContractsLibrary v0.2.0
            </span>
            <span className="font-mono">Plutus V3 · Apache-2.0</span>
          </div>
        </div>
      </footer>

      {/* Create New Vault Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-white/10 dark:bg-[#111622]">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Create Emergency Vault
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Configure a one-shot 911_VAULT NFT with guardian quorum and linear
              vesting recovery.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Vault Label
                </label>
                <input
                  type="text"
                  value={newVaultName}
                  onChange={(e) => setNewVaultName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-white/15 dark:bg-slate-950 dark:text-white dark:focus:border-white"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Initial Deposit (ADA)
                </label>
                <input
                  type="number"
                  min={10}
                  value={newVaultAda}
                  onChange={(e) => setNewVaultAda(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-white/15 dark:bg-slate-950 dark:text-white dark:focus:border-white"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Guardian Quorum
                </label>
                <div className="mt-1 flex gap-2">
                  {([2, 3] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setNewVaultThreshold(t)}
                      className={`flex-1 rounded-lg border py-1.5 text-xs font-semibold transition ${
                        newVaultThreshold === t
                          ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                      }`}
                    >
                      {t === 2 ? "2-of-3 Guardians" : "3-of-4 Guardians"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateVault}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
              >
                Deploy Vault
              </button>
            </div>
          </div>
        </div>
      )}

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
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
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
