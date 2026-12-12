import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Lock,
  ShieldAlert,
  ShieldCheck,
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
        delay: 0.2,
        ease: "power3.out",
        clearProps: "transform",
      });

      gsap.from(".step-card", {
        y: 28,
        opacity: 0,
        duration: 0.65,
        stagger: 0.12,
        ease: "power2.out",
        clearProps: "transform",
        scrollTrigger: {
          trigger: ".steps-grid",
          start: "top 82%",
          once: true,
        },
      });

      gsap.from(".proof-strip", {
        y: 20,
        opacity: 0,
        duration: 0.7,
        ease: "power2.out",
        clearProps: "transform",
        scrollTrigger: {
          trigger: ".proof-strip",
          start: "top 86%",
          once: true,
        },
      });
    }, rootRef);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={rootRef} className="space-y-20 pb-12">
      {/* HERO: Explains 9eleven in under 10 seconds */}
      <section className="grid items-center gap-10 pt-4 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <div className="hero-stagger inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 shadow-2xs dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Cardano Plutus V3 · ContractsLibrary v0.2.0
          </div>

          <h1 className="hero-stagger text-4xl font-bold leading-[1.08] tracking-[-0.035em] text-slate-900 sm:text-5xl dark:text-white">
            The 911 emergency switch for Cardano treasuries.
          </h1>

          <p className="hero-stagger max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-400">
            Freeze stolen keys in <strong>one block</strong>. Recover lost
            wallets through guardians into{" "}
            <strong>linear vesting</strong>—never an instant drain.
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
        <div className="hero-card lg:col-span-5">
          <div className="vault-card overflow-hidden rounded-2xl">
            <div className="p-6">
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

            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-6 py-3.5 dark:border-white/10 dark:bg-white/[0.02]">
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

      {/* 3-STEP FLOW: Under-10-Second Visual Explanation */}
      <section id="how-it-works" className="scroll-mt-24 space-y-6">
        <div className="max-w-xl">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            How 9eleven works
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-[-0.03em] text-slate-900 sm:text-3xl dark:text-white">
            Three on-chain rules. Zero single points of failure.
          </h2>
        </div>

        <div className="steps-grid grid gap-5 md:grid-cols-3">
          {[
            {
              step: "01",
              icon: Clock,
              title: "Lock & Heartbeat",
              body: "Deposit ADA into a Plutus V3 vault backed by a one-shot 911_VAULT NFT. Check in periodically to prove you still hold your keys.",
            },
            {
              step: "02",
              icon: ShieldAlert,
              title: "1-of-N Instant Freeze",
              body: "If a key is compromised, any single guardian halts withdrawals in one block. 100% of value stays locked—no guardian can steal a lovelace.",
            },
            {
              step: "03",
              icon: Lock,
              title: "Linear Vesting Recovery",
              body: "If your heartbeat expires or M-of-N guardians approve rescue, funds move strictly into ContractsLibrary Linear Vesting—never an instant dump.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="step-card vault-card flex flex-col justify-between rounded-2xl p-6"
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

      {/* LIVE PREPROD PROOF & CTA STRIP */}
      <section className="proof-strip vault-card rounded-2xl p-6 sm:p-8">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="grid grid-cols-3 gap-4 lg:col-span-7">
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
