import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { PROTOCOL_METADATA } from "./lib/cardano";

gsap.registerPlugin(ScrollTrigger);

type LandingProps = {
  onLaunchVault: () => void;
  onViewContracts: () => void;
};

export function Landing({ onLaunchVault, onViewContracts }: LandingProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [heroFrozen, setHeroFrozen] = useState(false);

  useEffect(() => {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (prefersReduced || !rootRef.current) return;

    const ctx = gsap.context(() => {
      gsap.from(".hero-stagger", {
        y: 22,
        opacity: 0,
        duration: 0.7,
        stagger: 0.09,
        ease: "power3.out",
        clearProps: "transform",
      });

      gsap.from(".hero-card", {
        y: 28,
        opacity: 0,
        duration: 0.85,
        delay: 0.18,
        ease: "power3.out",
        clearProps: "transform",
      });

      gsap.utils.toArray<HTMLElement>(".reveal-section").forEach((el) => {
        gsap.from(el, {
          y: 26,
          opacity: 0,
          duration: 0.7,
          ease: "power2.out",
          clearProps: "transform",
          scrollTrigger: {
            trigger: el,
            start: "top 84%",
            once: true,
          },
        });
      });

      // Ambient drifting light orbs — wide, smooth, unmistakable figure-8 motion
      gsap.to(".ambient-orb-1", {
        keyframes: [
          { x: "32vw", y: "14vh", scale: 1.18, duration: 5.5 },
          { x: "16vw", y: "42vh", scale: 0.95, duration: 5.5 },
          { x: "-10vw", y: "22vh", scale: 1.12, duration: 5.5 },
          { x: "0vw", y: "0vh", scale: 1, duration: 5.5 },
        ],
        repeat: -1,
        ease: "sine.inOut",
      });
      gsap.to(".ambient-orb-2", {
        keyframes: [
          { x: "-34vw", y: "24vh", scale: 1.2, duration: 6.5 },
          { x: "-14vw", y: "-12vh", scale: 0.96, duration: 6.5 },
          { x: "8vw", y: "18vh", scale: 1.1, duration: 6.5 },
          { x: "0vw", y: "0vh", scale: 1, duration: 6.5 },
        ],
        repeat: -1,
        ease: "sine.inOut",
      });
      gsap.to(".ambient-orb-3", {
        keyframes: [
          { x: "26vw", y: "-26vh", scale: 1.16, duration: 7.5 },
          { x: "-22vw", y: "-18vh", scale: 1.04, duration: 7.5 },
          { x: "0vw", y: "0vh", scale: 1, duration: 7.5 },
        ],
        repeat: -1,
        ease: "sine.inOut",
      });
    }, rootRef);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={rootRef} className="relative isolate space-y-24 pb-16">
      {/* GSAP-Driven Ambient Moving Lights */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="ambient-orb-1 absolute -top-20 left-[6%] h-[420px] w-[420px] rounded-full bg-red-500/22 blur-[100px] will-change-transform dark:bg-red-500/28" />
        <div className="ambient-orb-2 absolute top-[12%] right-[4%] h-[460px] w-[460px] rounded-full bg-sky-500/22 blur-[110px] will-change-transform dark:bg-indigo-500/28" />
        <div className="ambient-orb-3 absolute bottom-[4%] left-[28%] h-[380px] w-[380px] rounded-full bg-emerald-500/18 blur-[105px] will-change-transform dark:bg-emerald-400/20" />
      </div>

      {/* 1. HERO: Explains 9eleven in under 10 seconds */}
      <section className="relative z-10 grid items-center gap-8 pt-2 sm:gap-10 sm:pt-4 lg:grid-cols-12">
        <div className="min-w-0 space-y-5 sm:space-y-6 lg:col-span-7">
          <div className="hero-stagger inline-flex max-w-full items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-600 shadow-2xs sm:text-xs dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
            <span className="truncate">Cardano Plutus V3 · ContractsLibrary v0.2.0</span>
          </div>

          <h1 className="hero-stagger text-4xl font-bold leading-[1.06] tracking-[-0.03em] text-slate-900 sm:text-5xl lg:text-[54px] dark:text-white">
            Stop a treasury drain in{" "}
            <span className="font-serif-accent font-normal italic text-[#DC2626] dark:text-red-400">
              one block.
            </span>
          </h1>

          <p className="hero-stagger max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-400">
            Your Cardano vault&apos;s on-chain 911 switch—let any guardian{" "}
            <strong className="text-slate-900 dark:text-white">
              freeze a compromised key instantly
            </strong>
            , or recover lost funds safely through{" "}
            <strong className="text-slate-900 dark:text-white">
              linear vesting
            </strong>
            .
          </p>

          <div className="hero-stagger flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={onLaunchVault}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              Open Emergency Vault
              <ArrowRight className="h-4 w-4" />
            </button>

            <a
              href="#how-it-works"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
            >
              How it works
            </a>
          </div>
        </div>

        {/* Interactive 1-Click Hero Proof Widget */}
        <div className="hero-card min-w-0 lg:col-span-5">
          <div className="vault-card overflow-hidden rounded-2xl">
            <div className="p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-slate-400">
                  911_VAULT · PREPROD
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    heroFrozen
                      ? "bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-500/30"
                      : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30"
                  }`}
                >
                  {heroFrozen ? (
                    <>
                      <ShieldAlert className="h-3 w-3" />
                      Frozen
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-3 w-3" />
                      Active
                    </>
                  )}
                </span>
              </div>

              <div className="mt-4 font-mono text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
                25,000.00{" "}
                <span className="text-sm font-medium text-slate-400">ADA</span>
              </div>

              <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-white/[0.03]">
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Withdrawals</span>
                  <span
                    className={`font-mono font-semibold ${
                      heroFrozen
                        ? "text-red-600 dark:text-red-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {heroFrozen ? "BLOCKED ON-CHAIN" : "OWNER ONLY"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Funds preserved</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    100% LOCKED
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Rescue destination</span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    recovery_vesting
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:px-6 dark:border-white/10 dark:bg-white/[0.02]">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {heroFrozen
                  ? "Stolen key stopped in 1 block."
                  : "Try the 1-of-N circuit-breaker:"}
              </span>
              <button
                onClick={() => setHeroFrozen((f) => !f)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  heroFrozen
                    ? "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-white/15 dark:bg-white/10 dark:text-white"
                    : "bg-[#DC2626] text-white hover:bg-red-700"
                }`}
              >
                {heroFrozen ? "Reset" : "Test 911 Freeze"}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. THE PROBLEM WE SOLVE: Two Failure Modes */}
      <section className="reveal-section space-y-6">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Why 9eleven exists
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-[-0.03em] text-slate-900 sm:text-3xl dark:text-white">
            Two catastrophic custody failures. One on-chain protocol.
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Standard wallets make you choose between fast operational access and
            hardened security. 9eleven separates emergency braking from fund
            movement so neither an attacker nor a lost seed phrase can destroy a
            treasury.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div className="vault-card rounded-2xl p-6">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
              Compromised Key or Active Exploit
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              If an attacker obtains your signing key, waiting for a 3-of-5
              multisig takes too long. With 9eleven,{" "}
              <strong className="text-slate-800 dark:text-slate-200">
                any 1 guardian
              </strong>{" "}
              can hit the emergency freeze in a single block—halting withdrawals
              immediately while on-chain validation guarantees 100% of ADA stays
              locked.
            </p>
          </div>

          <div className="vault-card rounded-2xl p-6">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              <KeyRound className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
              Lost Seed Phrase or Incapacitated Owner
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              If you lose access permanently, your Dead-Man&apos;s Switch
              heartbeat expires and unlocks recovery. Instead of letting anyone
              drain the vault in one transaction, 9eleven routes every rescued
              lovelace strictly into{" "}
              <strong className="text-slate-800 dark:text-slate-200">
                ContractsLibrary Linear Vesting
              </strong>
              .
            </p>
          </div>
        </div>
      </section>

      {/* 3. HOW IT WORKS: 3-Step Visual Breakdown */}
      <section id="how-it-works" className="reveal-section scroll-mt-24 space-y-6">
        <div className="max-w-xl">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            How 9eleven works
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-[-0.03em] text-slate-900 sm:text-3xl dark:text-white">
            Three on-chain rules. Zero single points of failure.
          </h2>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {[
            {
              step: "01",
              icon: Clock,
              title: "Lock & Heartbeat",
              body: "Deposit ADA into a Plutus V3 vault authenticated by a one-shot 911_VAULT NFT. Check in periodically to prove liveness while operating normally.",
            },
            {
              step: "02",
              icon: ShieldAlert,
              title: "1-of-N Instant Freeze",
              body: "Any single guardian can freeze an active vault in one block. Withdrawals stop immediately and 100% of value stays locked—no rogue guardian can steal.",
            },
            {
              step: "03",
              icon: Lock,
              title: "Linear Vesting Recovery",
              body: "When the heartbeat expires or M-of-N distinct guardians co-sign rescue, the NFT burns and funds flow strictly into ContractsLibrary Linear Vesting.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="vault-card flex flex-col justify-between rounded-2xl p-6"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-xs font-semibold text-slate-400">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {item.body}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. WHO IT'S BUILT FOR: Institutional + Self-Custody */}
      <section className="reveal-section space-y-6">
        <div className="max-w-xl">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Real-world DeFi use cases
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-[-0.03em] text-slate-900 sm:text-3xl dark:text-white">
            Built for DAO treasuries and long-term holders.
          </h2>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <div className="vault-card rounded-2xl p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white">
                <Building2 className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  DAO &amp; Protocol Treasuries
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Institutional emergency braking
                </div>
              </div>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Give security leads and independent auditors a 1-of-N circuit
              breaker without granting spend authority. Compatible with Smart
              Wallet &amp; Script credentials via{" "}
              <code className="text-slate-700 dark:text-slate-200">
                contracts_library/authorization
              </code>
              .
            </p>
          </div>

          <div className="vault-card rounded-2xl p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white">
                <UserCheck className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Self-Custody &amp; On-Chain Inheritance
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Trustless recovery for families &amp; founders
                </div>
              </div>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Protect long-term ADA holdings against lost keys or unexpected
              events without trusting centralized custodians. Heirs receive
              rescued funds smoothly through on-chain linear vesting.
            </p>
          </div>
        </div>
      </section>

      {/* 5. LIVE PREPROD PROOF & FINAL CTA STRIP */}
      <section className="reveal-section vault-card rounded-2xl p-5 sm:p-8">
        <div className="grid items-center gap-6 lg:grid-cols-12 lg:gap-8">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3 sm:gap-4 lg:col-span-7">
            {[
              { value: "19 / 19", label: "Aiken unit & attack tests" },
              { value: "5-Tx", label: "Live Yaci DevKit E2E" },
              { value: "3", label: "Preprod Plutus V3 scripts" },
            ].map((stat) => (
              <div key={stat.label}>
                <div className="font-mono text-2xl font-bold text-slate-900 sm:text-3xl dark:text-white">
                  {stat.value}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-start gap-3 lg:col-span-5 lg:justify-end">
            <button
              onClick={onViewContracts}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              Preprod Contracts
            </button>
            <a
              href={`https://preprod.cardanoscan.io/transaction/${PROTOCOL_METADATA.preprodDeployment.demoVaultTxHash}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              View Live Tx
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
