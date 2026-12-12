import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowRight,
  ArrowUpRight,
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
        y: 20,
        opacity: 0,
        duration: 0.7,
        stagger: 0.08,
        ease: "power3.out",
        clearProps: "transform",
      });

      gsap.from(".hero-card", {
        y: 24,
        opacity: 0,
        duration: 0.8,
        delay: 0.16,
        ease: "power3.out",
        clearProps: "transform",
      });

      gsap.utils.toArray<HTMLElement>(".reveal-section").forEach((el) => {
        gsap.from(el, {
          y: 22,
          opacity: 0,
          duration: 0.65,
          ease: "power2.out",
          clearProps: "transform",
          scrollTrigger: {
            trigger: el,
            start: "top 86%",
            once: true,
          },
        });
      });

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
    <div ref={rootRef} className="relative isolate space-y-20 pb-12 sm:space-y-24">
      {/* GSAP-Driven Ambient Moving Lights */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="ambient-orb-1 absolute -top-20 left-[6%] h-[420px] w-[420px] rounded-full bg-red-500/20 blur-[100px] will-change-transform dark:bg-red-500/26" />
        <div className="ambient-orb-2 absolute top-[12%] right-[4%] h-[460px] w-[460px] rounded-full bg-sky-500/20 blur-[110px] will-change-transform dark:bg-indigo-500/26" />
        <div className="ambient-orb-3 absolute bottom-[4%] left-[28%] h-[380px] w-[380px] rounded-full bg-emerald-500/16 blur-[105px] will-change-transform dark:bg-emerald-400/18" />
      </div>

      {/* 1. HERO */}
      <section className="relative z-10 grid items-center gap-8 pt-2 sm:gap-12 sm:pt-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <div className="hero-stagger inline-flex max-w-full items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-[11px] font-medium text-slate-600 shadow-2xs sm:text-xs dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
            <span className="truncate">
              Cardano Plutus V3 · ContractsLibrary v0.2.0
            </span>
          </div>

          <h1 className="hero-stagger font-hero text-4xl font-normal leading-[1.03] tracking-[-0.02em] text-slate-900 sm:text-5xl lg:text-[62px] dark:text-white">
            The 911 emergency switch for{" "}
            <span className="italic text-[#DC2626] dark:text-red-400">
              Cardano
            </span>{" "}
            treasuries.
          </h1>

          <p className="hero-stagger max-w-lg text-base leading-relaxed text-slate-600 dark:text-slate-400">
            Any guardian can freeze a compromised vault in one block. If keys
            are lost, funds recover gradually through on-chain linear vesting.
          </p>

          <div className="hero-stagger flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={onLaunchVault}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              Open Vault
              <ArrowRight className="h-4 w-4" />
            </button>

            <a
              href="#how-it-works"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/90 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
            >
              See how it works
            </a>
          </div>
        </div>

        {/* Live Interactive Circuit-Breaker Preview */}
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
                  <span>Balance preserved</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    100% LOCKED
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Rescue contract</span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    recovery_vesting
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:px-6 dark:border-white/10 dark:bg-white/[0.02]">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {heroFrozen
                  ? "Withdrawals halted. 0 ADA left the vault."
                  : "Test the 1-of-N emergency brake:"}
              </span>
              <button
                onClick={() => setHeroFrozen((f) => !f)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  heroFrozen
                    ? "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-white/15 dark:bg-white/10 dark:text-white"
                    : "bg-[#DC2626] text-white hover:bg-red-700"
                }`}
              >
                {heroFrozen ? "Reset" : "Freeze Vault"}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. HOW IT WORKS: Clean 3-column hairline grid (zero boxy fluff) */}
      <section
        id="how-it-works"
        className="reveal-section relative z-10 scroll-mt-24 border-t border-slate-200/80 pt-12 dark:border-white/10"
      >
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-2xl font-bold tracking-[-0.03em] text-slate-900 sm:text-3xl dark:text-white">
            How the protocol works
          </h2>
          <span className="font-mono text-xs text-slate-400">
            Enforced in Plutus V3
          </span>
        </div>

        <div className="grid gap-8 md:grid-cols-3">
          {[
            {
              step: "01",
              title: "Lock & check in",
              body: "Deposit ADA into a vault backed by a one-shot 911_VAULT NFT. Reset your heartbeat timer whenever you use the treasury.",
            },
            {
              step: "02",
              title: "Freeze in one block",
              body: "If an owner key leaks, any single guardian can halt withdrawals immediately. Value preservation guarantees no guardian can steal.",
            },
            {
              step: "03",
              title: "Recover via linear vesting",
              body: "When the heartbeat expires or a guardian quorum approves rescue, the NFT burns and funds move strictly into ContractsLibrary linear vesting.",
            },
          ].map((item) => (
            <div key={item.step} className="space-y-2.5">
              <div className="font-mono text-xs font-semibold text-slate-400">
                {item.step}
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {item.title}
              </h3>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. WHO IT'S FOR: Direct 2-column split */}
      <section className="reveal-section relative z-10 grid gap-5 md:grid-cols-2">
        <div className="vault-card rounded-2xl p-6">
          <div className="font-mono text-xs font-medium text-slate-400">
            DAO &amp; Protocol Treasuries
          </div>
          <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
            Emergency braking without spend keys
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Give security leads or auditors a 1-of-N freeze switch while keeping
            daily treasury control with your owner key or Smart Wallet script
            via{" "}
            <code className="text-xs text-slate-800 dark:text-slate-200">
              contracts_library/authorization
            </code>
            .
          </p>
        </div>

        <div className="vault-card rounded-2xl p-6">
          <div className="font-mono text-xs font-medium text-slate-400">
            Self-Custody &amp; Inheritance
          </div>
          <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
            Recovery without lawyers or custodians
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Protect long-term ADA holdings against lost seed phrases. If your
            heartbeat lapses, heirs claim funds on-chain over a linear vesting
            schedule instead of losing access permanently.
          </p>
        </div>
      </section>

      {/* 4. VERIFIED ON PREPROD */}
      <section className="reveal-section relative z-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white/80 px-5 py-4 backdrop-blur-md sm:px-6 dark:border-white/10 dark:bg-white/[0.03]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Deployed on Cardano Preprod
          </span>
          <span className="font-mono text-slate-500 dark:text-slate-400">
            19 Aiken tests passing
          </span>
          <span className="font-mono text-slate-500 dark:text-slate-400">
            5-tx Yaci DevKit E2E
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={onViewContracts}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
          >
            Inspect Contracts
          </button>
          <a
            href={`https://preprod.cardanoscan.io/transaction/${PROTOCOL_METADATA.preprodDeployment.demoVaultTxHash}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
          >
            Cardanoscan
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </section>
    </div>
  );
}
