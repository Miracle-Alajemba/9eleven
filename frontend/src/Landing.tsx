import { type MouseEvent, useEffect, useRef, useState } from "react";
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
  const cardRef = useRef<HTMLDivElement>(null);
  const glintRef = useRef<HTMLDivElement>(null);
  const badgeRef = useRef<HTMLSpanElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  const floatTweenRef = useRef<gsap.core.Tween | null>(null);

  const [heroFrozen, setHeroFrozen] = useState(false);
  const [displayBalance, setDisplayBalance] = useState("25,000.00");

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
        y: 28,
        opacity: 0,
        scale: 0.97,
        duration: 0.85,
        delay: 0.14,
        ease: "power3.out",
        clearProps: "transform",
      });

      // Smooth ADA balance roll-up
      const counter = { val: 0 };
      gsap.to(counter, {
        val: 25000,
        duration: 1.4,
        delay: 0.2,
        ease: "power3.out",
        onUpdate: () => {
          setDisplayBalance(
            counter.val.toLocaleString("en-US", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }),
          );
        },
      });

      // Subtle idle float on the vault card
      if (cardRef.current) {
        floatTweenRef.current = gsap.to(cardRef.current, {
          y: -6,
          duration: 3.2,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
          delay: 1.1,
        });
      }

      // Razor-thin top security scan beam
      gsap.fromTo(
        ".vault-scan-beam",
        { xPercent: -120 },
        {
          xPercent: 220,
          duration: 3.6,
          repeat: -1,
          repeatDelay: 1.8,
          ease: "power2.inOut",
        },
      );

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

  const handleCardMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    floatTweenRef.current?.pause();

    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rotY = (px - 0.5) * 9;
    const rotX = (0.5 - py) * 9;

    gsap.to(cardRef.current, {
      rotateX: rotX,
      rotateY: rotY,
      duration: 0.4,
      ease: "power2.out",
      transformPerspective: 900,
    });

    if (glintRef.current) {
      gsap.to(glintRef.current, {
        opacity: 1,
        x: e.clientX - rect.left - 120,
        y: e.clientY - rect.top - 120,
        duration: 0.35,
        ease: "power2.out",
      });
    }
  };

  const handleCardLeave = () => {
    if (!cardRef.current) return;
    gsap.to(cardRef.current, {
      rotateX: 0,
      rotateY: 0,
      duration: 0.65,
      ease: "elastic.out(1, 0.55)",
      onComplete: () => {
        floatTweenRef.current?.resume();
      },
    });
    if (glintRef.current) {
      gsap.to(glintRef.current, { opacity: 0, duration: 0.35 });
    }
  };

  const handleToggleFreeze = () => {
    const next = !heroFrozen;
    setHeroFrozen(next);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    if (cardRef.current) {
      gsap.fromTo(
        cardRef.current,
        { scale: 0.975 },
        { scale: 1, duration: 0.45, ease: "back.out(2.2)" },
      );
    }
    if (badgeRef.current) {
      gsap.fromTo(
        badgeRef.current,
        { scale: 0.82, opacity: 0.6 },
        { scale: 1, opacity: 1, duration: 0.4, ease: "back.out(2.5)" },
      );
    }
    if (rowsRef.current) {
      gsap.fromTo(
        rowsRef.current.children,
        { x: next ? -6 : 6, opacity: 0.55 },
        {
          x: 0,
          opacity: 1,
          duration: 0.38,
          stagger: 0.05,
          ease: "power2.out",
        },
      );
    }
  };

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
        <div
          className="hero-card min-w-0 lg:col-span-5"
          style={{ perspective: "900px" }}
        >
          <div
            ref={cardRef}
            onMouseMove={handleCardMove}
            onMouseLeave={handleCardLeave}
            className={`vault-card relative overflow-hidden rounded-2xl transition-[border-color,box-shadow] duration-300 will-change-transform ${
              heroFrozen
                ? "!border-red-500/45 shadow-[0_16px_44px_-16px_rgba(220,38,38,0.35)]"
                : ""
            }`}
          >
            {/* Specular cursor-following light glint */}
            <div
              ref={glintRef}
              aria-hidden="true"
              className={`pointer-events-none absolute top-0 left-0 h-60 w-60 rounded-full opacity-0 blur-3xl ${
                heroFrozen
                  ? "bg-red-500/20 dark:bg-red-500/25"
                  : "bg-sky-400/15 dark:bg-emerald-400/18"
              }`}
            />

            {/* Razor-thin animated top security scan beam */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] overflow-hidden"
            >
              <div
                className={`vault-scan-beam h-full w-1/2 bg-gradient-to-r from-transparent via-current to-transparent ${
                  heroFrozen ? "text-red-500" : "text-emerald-400"
                }`}
              />
            </div>

            <div className="relative z-10 p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-slate-400">
                  911_VAULT · PREPROD
                </span>
                <span
                  ref={badgeRef}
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
                {displayBalance}{" "}
                <span className="text-sm font-medium text-slate-400">ADA</span>
              </div>

              <div
                ref={rowsRef}
                className="mt-4 space-y-2 rounded-xl bg-slate-50/90 p-3.5 text-xs dark:bg-white/[0.03]"
              >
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

            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:px-6 dark:border-white/10 dark:bg-white/[0.02]">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {heroFrozen
                  ? "Withdrawals halted. 0 ADA left the vault."
                  : "Test the 1-of-N emergency brake:"}
              </span>
              <button
                onClick={handleToggleFreeze}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                  heroFrozen
                    ? "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
                    : "bg-[#DC2626] text-white shadow-xs hover:bg-red-700"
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

      {/* 3.5 ON-CHAIN SECURITY GUARANTEES */}
      <section className="reveal-section relative z-10 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-2xl font-bold tracking-[-0.03em] text-slate-900 sm:text-3xl dark:text-white">
            Enforced on-chain, not by policy
          </h2>
          <a
            href="https://github.com/Miracle-Alajemba/9eleven/blob/main/SECURITY.md"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-mono text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            SECURITY.md <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="vault-card overflow-hidden rounded-2xl">
          <div className="divide-y divide-slate-200/80 dark:divide-white/10">
            {[
              {
                threat: "Compromised owner key",
                rule: "Any 1 guardian triggers Trigger911Freeze; Withdraw fails unconditionally while Frozen.",
                test: "fail_withdraw_while_frozen",
              },
              {
                threat: "Rogue single guardian",
                rule: "Trigger911Freeze enforces output.lovelace >= input.lovelace and preserves the 911_VAULT NFT.",
                test: "fail_rogue_guardian_draining_during_freeze",
              },
              {
                threat: "Malicious rescue redirect",
                rule: "ExecuteRescue requires output credential == recovery_vesting script hash with inline VestingDatum.",
                test: "fail_rescue_to_attacker_address_instead_of_vesting",
              },
              {
                threat: "Duplicate guardian quorum bypass",
                rule: "datum_well_formed rejects duplicate keys via list.unique() before counting M-of-N signatures.",
                test: "fail_rescue_with_duplicate_guardian_in_datum",
              },
            ].map((row) => (
              <div
                key={row.threat}
                className="grid gap-2 px-5 py-4 sm:grid-cols-12 sm:items-center sm:gap-4 sm:px-6"
              >
                <div className="text-xs font-semibold text-slate-900 sm:col-span-3 dark:text-white">
                  {row.threat}
                </div>
                <div className="text-xs leading-relaxed text-slate-600 sm:col-span-6 dark:text-slate-400">
                  {row.rule}
                </div>
                <div className="sm:col-span-3 sm:text-right">
                  <span className="inline-block max-w-full truncate rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    ✓ {row.test}
                  </span>
                </div>
              </div>
            ))}
          </div>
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
