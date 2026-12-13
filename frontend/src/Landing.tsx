import { type MouseEvent, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowRight,
  ArrowUpRight,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { PROTOCOL_METADATA } from "./lib/cardano";

gsap.registerPlugin(ScrollTrigger);

type LandingProps = {
  onLaunchVault: () => void;
  onViewContracts: () => void;
};

const INCIDENT_STEPS = [
  {
    id: 0,
    time: "03:14:02 UTC",
    tag: "Incident Detected",
    title: "Owner key compromised",
    desc: "An attacker obtains the owner's signing key and attempts to withdraw 25,000 ADA. On a standard wallet, the treasury is gone in one block.",
    redeemer: "Withdraw (Attempted)",
    statusLabel: "Under Attack",
    statusTone: "amber" as const,
    lockedAda: "25,000.00 ADA",
    barPct: 100,
    barColor: "bg-amber-500",
    outcome: "Alert broadcast to 3 guardians",
  },
  {
    id: 1,
    time: "03:14:22 UTC",
    tag: "1 Block Later",
    title: "Guardian Alpha triggers 911 Freeze",
    desc: "Any single guardian submits Trigger911Freeze. All withdrawals are blocked on-chain and the validator enforces 100% balance preservation.",
    redeemer: "Trigger911Freeze",
    statusLabel: "Frozen · 0 ADA Drained",
    statusTone: "red" as const,
    lockedAda: "25,000.00 ADA",
    barPct: 100,
    barColor: "bg-red-500",
    outcome: "Attacker blocked · 100% locked",
  },
  {
    id: 2,
    time: "03:21:10 UTC",
    tag: "Quorum Approved",
    title: "2-of-3 guardians execute rescue",
    desc: "Guardians Alpha and Beta co-sign ExecuteRescue. The 911_VAULT NFT burns and every lovelace routes strictly into ContractsLibrary recovery_vesting.",
    redeemer: "ExecuteRescue",
    statusLabel: "Rescued -> Vesting",
    statusTone: "sky" as const,
    lockedAda: "25,000.00 ADA",
    barPct: 100,
    barColor: "bg-sky-500",
    outcome: "Routed to recovery_vesting",
  },
  {
    id: 3,
    time: "Over 30 Days",
    tag: "Safe Recovery",
    title: "Beneficiary claims linearly over time",
    desc: "Funds unlock smoothly according to VestingDatum instead of moving in one block—eliminating both attacker drains and rogue-guardian rugs.",
    redeemer: "Vesting.Claim",
    statusLabel: "Protected & Vesting",
    statusTone: "emerald" as const,
    lockedAda: "25,000.00 ADA",
    barPct: 68,
    barColor: "bg-emerald-500",
    outcome: "100% treasury saved",
  },
];

export function Landing({ onLaunchVault, onViewContracts }: LandingProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const glintRef = useRef<HTMLDivElement>(null);
  const badgeRef = useRef<HTMLSpanElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  const simStageRef = useRef<HTMLDivElement>(null);
  const floatTweenRef = useRef<gsap.core.Tween | null>(null);

  const [heroFrozen, setHeroFrozen] = useState(false);
  const [displayBalance, setDisplayBalance] = useState("25,000.00");
  const [simStep, setSimStep] = useState(0);
  const [simPlaying, setSimPlaying] = useState(false);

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

  // Auto-play timer for the Incident Timeline Simulator
  useEffect(() => {
    if (!simPlaying) return;
    const timer = setInterval(() => {
      setSimStep((prev) => {
        if (prev >= INCIDENT_STEPS.length - 1) {
          setSimPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 2600);
    return () => clearInterval(timer);
  }, [simPlaying]);

  // Animate stage transition when simulator step changes
  useEffect(() => {
    if (!simStageRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.fromTo(
      simStageRef.current,
      { y: 10, opacity: 0.45 },
      { y: 0, opacity: 1, duration: 0.4, ease: "power2.out" },
    );
  }, [simStep]);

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
                  911_VAULT · SIMULATED PREVIEW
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
                  ? "Simulated freeze: 0 ADA leaves the vault."
                  : "Simulate the 1-of-N emergency brake:"}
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

      {/* 3.5 INTERACTIVE EMERGENCY INCIDENT TIMELINE SIMULATOR */}
      <section className="reveal-section relative z-10 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Simulated scenario · Illustrative UI walkthrough
            </span>
            <h2 className="text-2xl font-bold tracking-[-0.03em] text-slate-900 sm:text-3xl dark:text-white">
              Simulated exploit response walkthrough
            </h2>
            <p className="max-w-xl text-sm text-slate-500 dark:text-slate-400">
              An illustrative UI simulation showing how 9eleven responds to a
              compromised key. Pressing Play animates the flow locally and does
              not submit or verify on-chain transactions.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setSimStep(0);
                setSimPlaying(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
            >
              <Play className="h-3.5 w-3.5" />
              {simPlaying ? "Simulating..." : "Play Simulation"}
            </button>
            {simStep > 0 && (
              <button
                onClick={() => {
                  setSimPlaying(false);
                  setSimStep(0);
                }}
                aria-label="Reset scenario"
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Clickable 4-Step Timeline */}
          <div className="space-y-2 lg:col-span-5">
            {INCIDENT_STEPS.map((item, idx) => {
              const active = simStep === idx;
              const passed = idx < simStep;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setSimPlaying(false);
                    setSimStep(idx);
                  }}
                  className={`flex w-full items-start gap-3.5 rounded-xl border p-3.5 text-left transition ${
                    active
                      ? "border-slate-900 bg-white shadow-sm dark:border-white/30 dark:bg-white/[0.07]"
                      : "border-slate-200/80 bg-white/50 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.02] dark:hover:border-white/20"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-semibold transition ${
                      active
                        ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950"
                        : passed
                          ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                          : "bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-400"
                    }`}
                  >
                    0{idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-400">
                        {item.time}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {item.redeemer}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Animated Visual Stage */}
          <div className="vault-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-7">
            {(() => {
              const cur = INCIDENT_STEPS[simStep];
              const badgeCls =
                cur.statusTone === "red"
                  ? "bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-500/30"
                  : cur.statusTone === "amber"
                    ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30"
                    : cur.statusTone === "sky"
                      ? "bg-sky-50 text-sky-700 ring-1 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30"
                      : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30";

              return (
                <div ref={simStageRef} className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-slate-400">
                      STEP 0{cur.id + 1} · {cur.tag.toUpperCase()}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeCls}`}
                    >
                      {cur.statusLabel}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                      {cur.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {cur.desc}
                    </p>
                  </div>

                  {/* Visual Treasury Bar */}
                  <div className="rounded-xl bg-slate-50 p-4 dark:bg-white/[0.03]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">
                        Protected Treasury
                      </span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {cur.lockedAda}
                      </span>
                    </div>
                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${cur.barColor}`}
                        style={{ width: `${cur.barPct}%` }}
                      />
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400">
                        Redeemer:{" "}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {cur.redeemer}
                        </strong>
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {cur.outcome}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      onClick={() => {
                        setSimPlaying(false);
                        setSimStep((s) => Math.max(0, s - 1));
                      }}
                      disabled={simStep === 0}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
                    >
                      Previous
                    </button>

                    {simStep < INCIDENT_STEPS.length - 1 ? (
                      <button
                        onClick={() => {
                          setSimPlaying(false);
                          setSimStep((s) => s + 1);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                      >
                        Next Step
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        onClick={onLaunchVault}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
                      >
                        Open Vault Workspace
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </section>

      {/* 4. ACTUAL PREPROD DEPLOYMENT (SEPARATE FROM SIMULATIONS ABOVE) */}
      <section className="reveal-section relative z-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white/80 px-5 py-4 backdrop-blur-md sm:px-6 dark:border-white/10 dark:bg-white/[0.03]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Actual Preprod Deployment
          </span>
          <span className="font-mono text-slate-500 dark:text-slate-400">
            21 Aiken tests passing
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
