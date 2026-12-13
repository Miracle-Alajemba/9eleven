# 9eleven — On-Chain DeFi Emergency Vault, Circuit-Breaker & Guardian Recovery Protocol

**9eleven** is a composable Cardano Plutus V3 DeFi security protocol that gives DAO treasuries and self-custody holders an on-chain **911 emergency brake** and **trustless recovery path**, built with **`cardano-init`** and **Input Output's `ContractsLibrary` (`v0.2.0`)**.

---

## The Problem

DeFi protocols, DAO treasuries, and self-custody holders face two catastrophic, asymmetric failure modes:

1. **Active Key Compromise / Exploit:** An attacker obtains an owner's signing key and drains a treasury before slow multisig governance can coordinate.
2. **Owner Incapacitation / Lost Keys:** A founder or holder loses key material permanently, stranding treasury or personal funds on-chain forever.

Standard wallets and multisigs force an impossible trade-off between fast operational access and catastrophic-loss protection.

---

## How 9eleven Works

**9eleven** locks treasury or personal ADA inside a thread-token-authenticated Plutus V3 state machine (`emergency_vault`) paired with `ContractsLibrary`'s `vesting/linear` (`recovery_vesting`) and `settings` (`protocol_settings`):

```mermaid
stateDiagram-v2
    [*] --> Active: CreateVault (mints 1x 911_VAULT NFT)
    Active --> Active: Heartbeat (owner liveness + optional top-up)
    Active --> Active: Withdraw (owner normal spend)
    Active --> [*]: CloseVault (owner burns NFT)

    Active --> Frozen: Trigger911Freeze (any 1-of-N guardian or owner, 100% value locked)
    Frozen --> Active: Unfreeze (owner + M-of-N distinct guardians)

    Active --> RecoveryVesting: ExecuteRescue (Dead-Man's Switch expired + guardian/beneficiary)
    Frozen --> RecoveryVesting: ExecuteRescue (M-of-N distinct guardians, burns NFT)

    state RecoveryVesting {
        [*] --> Vesting: Locked at ContractsLibrary recovery_vesting
        Vesting --> BeneficiaryClaim: Claim (linear release over recovery_vesting_duration)
        Vesting --> BeneficiarySweep: Cancel (beneficiary-only after recovery_time)
    }
```

### Core Protocol Capabilities

- **1-of-N Instant Emergency Circuit-Breaker (`Trigger911Freeze`):** Any single guardian (or the owner) can freeze an `Active` vault in one transaction. On-chain validation enforces **100% value preservation** (`output.lovelace >= input.lovelace`) and NFT continuity, so a single rogue guardian can **never** steal funds — only halt outflows immediately.
- **Dead-Man's Switch (`Heartbeat`):** The owner periodically proves liveness on-chain (and can optionally top up the vault). If the owner stops checking in past `heartbeat_interval`, recovery unlocks automatically.
- **Anti-Rug Rescue into `ContractsLibrary` Linear Vesting (`ExecuteRescue`):** Whether triggered by Dead-Man's Switch expiry or by an M-of-N quorum of distinct guardians on a `Frozen` vault, rescued funds **cannot** be sent to an arbitrary address. The `emergency_vault` validator enforces on-chain that rescued ADA flows directly into **`recovery_vesting`** (`contracts_library/vesting/linear`) with a verified inline `VestingDatum` (`beneficiary == vault.beneficiary`, `locker == vault.beneficiary`, `end_time == start_time + recovery_vesting_duration`) — preventing the original or compromised owner from invoking `Cancel` after `recovery_time`.
- **Timelocked Protocol Governance (`protocol_settings`):** Global protocol guardrails (`min_heartbeat_ms`, `max_guardians`, `global_pause`) live in an NFT-backed UTxO governed by `ContractsLibrary`'s timelocked `Propose` → `Apply` pattern.

---

## Built with `cardano-init` & `ContractsLibrary`

1. **Scaffolded with `cardano-init`:** Commit `6d465f5` (the repository's first commit) was generated with `cardano-init --name 9eleven --on-chain aiken --off-chain meshjs --devnet yaci`. All `cardano-init` interface contract invariants (CIP-57 `blueprint/plutus.json`, `.env` connection seam, standalone component `Justfile`s) are preserved.
2. **Composes `ContractsLibrary` (`v0.2.0`):**

| `ContractsLibrary` Module | Used In | Role in 9eleven |
|---|---|---|
| `contracts_library/authorization` | `on-chain/lib/nine_eleven/vault_logic.ak` | Pluggable `Credential` authorization (`VerificationKey` or `Script` via withdraw-0, enabling Smart Wallet / DAO owners & beneficiaries) |
| `contracts_library/vesting/linear` + `vesting/types` | `on-chain/validators/recovery_vesting.ak` & `vault_logic.ak` | Linear vesting payout destination (`validate_claim`, `validate_cancel`, `bundle_well_formed`, `VestingDatum`) |
| `contracts_library/settings/reference` + `settings/types` | `on-chain/validators/protocol_settings.ak` | Timelocked global protocol configuration (`reference_mint`, `reference_spend`, `SettingsDatum`) |
| `@contracts-library/meshjs` (`v0.2.0`) | `off-chain/package.json` | Off-chain library dependency alongside `@meshsdk/core` v2 |

---

## Live Cardano Preprod Deployment

All three Plutus V3 validators are deployed and verifiable on **Cardano Preprod**:

| Validator | Role | Script Hash / Policy ID | Preprod Script Address | Live Preprod Tx |
|---|---|---|---|---|
| `emergency_vault.{mint,spend}` | One-shot Emergency Vault (`911_VAULT` NFT, 5 ADA locked) | `53d5f3a745290792c3969301005f02eea9d4e3928ca8a6a4d187dd78` | `addr_test1wpfatua8g55s0ykrj6fszqzlqth2n48rj2x23f4y6xra67qx2mlzu` | [`043d213a...c5a3f4`](https://preprod.cardanoscan.io/transaction/043d213af0ed68eef2650bed3f3e5d1f684d12b6bb008a18dd6133a976c5a3f4) |
| `protocol_settings.{mint,spend}` | `ContractsLibrary` Settings (`911_SETTINGS` NFT) | `20df7f229b5828493a9703bcdff72a6db8d3ec702ae5a15641991c60` | `addr_test1wqsd7lezndvzsjf6jupmehlh9fkm35lvwq4wtg2kgxv3ccqgeqs2c` | [`63d9bc51...b253f8`](https://preprod.cardanoscan.io/transaction/63d9bc51165f83c6fb31c46d91f955bdddccabc1d4ed7cee0479572426b253f8) |
| `recovery_vesting.spend` | `ContractsLibrary` Linear Vesting (unparameterized) | `22de5b9b3db7c2e9f7cef943d5c8a6e667193114328c9676276a8bb1` | `addr_test1wq3dukum8kmu960hemu584wg5mnxwxf3zsege9nkya4ghvg0mmkaq` | Permanent script address (referenced by `emergency_vault`) |

- **Vault Thread-Token NFT Unit:** `53d5f3a745290792c3969301005f02eea9d4e3928ca8a6a4d187dd783931315f5641554c54`
- **Settings Thread-Token NFT Unit:** `20df7f229b5828493a9703bcdff72a6db8d3ec702ae5a15641991c603931315f53455454494e4753`
- **Deployment Note:** `recovery_vesting` and `protocol_settings` script hashes are unchanged. The demo `emergency_vault` transaction (`043d213a...`) was deployed prior to the hardening update that sets `VestingDatum.locker == vault.beneficiary` on rescue; running `deploy-preprod` from the latest commit deploys the updated `emergency_vault` script.

---

## Security & Test Coverage

Full threat model and invariant-to-test mapping: **[SECURITY.md](./SECURITY.md)** | Protocol specification: **[spec/9eleven.md](./spec/9eleven.md)**

- **On-chain Aiken tests (`21/21 passed`, 0 errors, 0 warnings):**
  - 12 happy-path tests covering `CreateVault`, `Heartbeat` (+top-up), `Withdraw`, `Trigger911Freeze`, `Unfreeze`, `ExecuteRescue` (both Dead-Man's Switch and Frozen M-of-N quorum), `CloseVault`, `recovery_vesting` `Claim` + `Cancel`, and `protocol_settings` `Mint` / `Propose` / `Apply` / `Close`.
  - 9 adversarial `fail` tests proving resistance against withdrawing while frozen, rogue guardian draining during freeze, redirecting rescue funds to an attacker address, setting the original owner as vesting `locker`, original owner attempting `Cancel` after `recovery_time`, premature rescue before heartbeat expiry, duplicate guardian Sybil quorum bypass, extra NFT minting, and malformed `ProtocolConfig`.
- **Off-chain & Live Devnet E2E tests (`just test`):**
  - Offline MeshJS unit tests verifying blueprint bundling and deterministic Preprod address/policy derivation for all 3 validators.
  - **5-transaction live Yaci DevKit E2E test** executing real Plutus V3 transactions end-to-end:
    `CreateVault` → `Heartbeat (+top-up)` → `Trigger911Freeze` → `ExecuteRescue` (into `ContractsLibrary` `recovery_vesting`) → `Claim` (100% linear vesting payout).

---

## Quick Start

### Prerequisites
- `aiken` (`v1.1.24`), `just`, `node` (`v22+`), `yaci-devkit` (`@bloxbean/yaci-devkit@0.12`)
- Check environment with `cardano-init doctor`

### Build & Run Full Test Suite (On-Chain + Off-Chain + Devnet E2E)

```bash
just build    # Compiles Aiken Plutus V3 blueprint, MeshJS SDK, and React Preprod frontend
just test     # Runs 19 Aiken tests, MeshJS unit tests, and the 5-tx live Yaci DevKit E2E suite
```

### Run the Preprod Frontend (One Command)

1. Copy `.env.example` to `.env.local` and supply your Preprod Demeter or Blockfrost API key:
   ```bash
   cp .env.example .env.local
   # Set VITE_DEMETER_API_KEY=... or VITE_BLOCKFROST_API_KEY=...
   ```
   *(You can also enter a Demeter or Blockfrost Preprod key directly in the top bar of the UI.)*
2. Start the frontend:
   ```bash
   just frontend
   ```
   Opens at `http://localhost:3000` with CIP-30 wallet connect, interactive 911 state machine controls, and a live Preprod UTxO inspector for the deployed script addresses.

---

## Business Model & Mainnet Viability

- **B2B DAO & Protocol Treasuries:** Recurring ADA/stablecoin subscription or 0.25% protection fee for institutional emergency circuit-breakers, guardian alerting, and Smart Wallet integration.
- **B2C Self-Custody & Crypto Inheritance:** Low flat vault creation fee (e.g. 10 ADA) plus optional 0.5% recovery execution fee for trustless, non-custodial on-chain inheritance without centralized intermediaries.

---

## Repository Structure

```
9eleven/
├── on-chain/          # Aiken Plutus V3 validators (emergency_vault, recovery_vesting, protocol_settings) + 19 tests
├── off-chain/         # MeshJS v2 TypeScript SDK, Preprod deployment CLI, unit tests & live Yaci DevKit E2E test
├── devnet/            # Yaci DevKit local chain & ephemeral integration test harness
├── frontend/          # Preprod React + Tailwind dApp (CIP-30 + live Preprod chain inspector)
├── blueprint/         # Generated CIP-57 Plutus blueprint (plutus.json)
├── spec/              # Protocol specification (spec/9eleven.md)
├── SECURITY.md        # Threat model & on-chain invariant matrix
├── .env.example       # Preprod provider key template
└── Justfile           # Top-level build, test, frontend, and clean tasks
```

---

## Team

- **Miracle Alajemba** (`@Miracle-Alajemba`) — Smart Contracts (Aiken), Off-Chain SDK (MeshJS), Preprod Deployment & Frontend
