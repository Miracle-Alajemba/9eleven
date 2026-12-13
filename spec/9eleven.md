# 9eleven Protocol Specification

**Version:** 0.1.0  
**Target Network:** Cardano Preprod / Mainnet (Plutus V3, Aiken v1.1.24)  
**Composable Building Blocks:** Input Output `ContractsLibrary` (`v0.2.0`) — `authorization`, `vesting/linear`, `settings`

---

## 1. Overview & Motivation

Self-custody and DeFi treasuries face two catastrophic, asymmetric failure modes:
1. **Active Key Compromise / Exploit:** An attacker obtains the owner's signing key and drains the treasury before multisig governance can react.
2. **Owner Incapacitation / Lost Keys:** The owner disappears or loses key material permanently, stranding protocol or personal assets forever.

**9eleven** solves both on Cardano's eUTxO model with a single composable state machine backed by **`ContractsLibrary`**:
- **1-of-N Instant Emergency Freeze (Circuit-Breaker):** Any single designated guardian can immediately freeze the vault on-chain in 1 transaction (`Trigger911Freeze`). Because 100% of vault value MUST remain locked in the continuing UTxO, a single rogue guardian can **never** steal funds — only halt outflows.
- **Dead-Man's Switch + M-of-N Guardian Rescue into Linear Vesting:** Funds can be rescued either when the owner's heartbeat expires (`now > last_heartbeat + heartbeat_interval`) OR when the vault is `Frozen` and M-of-N distinct guardians sign (`ExecuteRescue`). Crucially, rescued funds **cannot** be sent to an arbitrary address — the validator enforces that funds land in `recovery_vesting` (`ContractsLibrary` `vesting/linear`) with a verified inline `VestingDatum` where `beneficiary == vault.beneficiary` and `locker == vault.beneficiary`, giving the beneficiary a linear release schedule while preventing the original (or compromised) owner from invoking `Cancel` after `recovery_time`.

---

## 2. Actors & Pluggable Authorization

All authority checks use `contracts_library/authorization.{is_authorized}`, supporting both single `VerificationKey` credentials and `Script` credentials (withdraw-0 pattern, e.g. a `ContractsLibrary` Smart Wallet or DAO):

| Actor | Credential Type | Capabilities |
|---|---|---|
| **Owner** | `Credential` (Key or Script) | `CreateVault`, `Heartbeat` (+top-up), `Withdraw` (while `Active`), `Trigger911Freeze`, `Unfreeze` (with M-of-N guardians), `CloseVault` |
| **Guardians** | `List<VerificationKeyHash>` (distinct) | Any 1 guardian: `Trigger911Freeze` (value-preserving). M-of-N distinct guardians: `Unfreeze` (with owner) or `ExecuteRescue` (when `Frozen`). Any 1 guardian: `ExecuteRescue` after Dead-Man's Switch expiry. |
| **Beneficiary** | `Credential` (Key or Script) | `ExecuteRescue` after Dead-Man's Switch expiry; `Claim` linearly vested funds from `recovery_vesting` (and sole `locker` right for `Cancel` after `recovery_time`). |
| **Protocol Governance** | `propose_auth` / `apply_auth` | Timelocked updates to `protocol_settings` (`ContractsLibrary` `settings`) storing `ProtocolConfig`. |

---

## 3. Validators & Assets

1. **`emergency_vault` (Multivalidator: `mint` + `spend`)**
   - Parameters: `(seed_utxo: OutputReference, vesting_script_hash: ScriptHash)`
   - Thread Token: One-shot NFT `(own_policy, "911_VAULT")`, quantity `1` while vault is alive, burned (`-1`) on `CloseVault` or `ExecuteRescue`.
2. **`recovery_vesting` (Spending Validator — `ContractsLibrary` `vesting/linear`)**
   - Unparameterized permanent script wrapping `validate_claim` and `validate_cancel`.
3. **`protocol_settings` (Multivalidator: `mint` + `spend` — `ContractsLibrary` `settings`)**
   - Parameters: `(seed_utxo, propose_auth, apply_auth, apply_delay)`
   - Thread Token: One-shot NFT `(own_policy, "911_SETTINGS")` storing `ProtocolConfig { min_heartbeat_ms, max_guardians, global_pause }`.

---

## 4. Security Invariants

- **I1 (Thread-Token Uniqueness):** `CreateVault` requires consuming `seed_utxo` and minting strictly 1 `"911_VAULT"` token.
- **I2 (Freeze Zero-Loss):** `Trigger911Freeze` and `Unfreeze` enforce `output.lovelace >= input.lovelace` and preserve the Vault NFT and inline datum.
- **I3 (Withdraw Gated on Active):** `Withdraw` fails unconditionally if `status == Frozen`.
- **I4 (Anti-Sybil Quorum):** `datum_well_formed` rejects duplicate guardian keys (`list.unique(guardians) == guardians`) and enforces `0 < guardian_threshold <= len(guardians)`.
- **I5 (Mandatory Vesting Destination & Owner Cancel Revocation on Rescue):** `ExecuteRescue` burns the Vault NFT and requires the rescued ADA to be sent to `vesting_script_hash` with an inline `VestingDatum` matching `beneficiary == vault.beneficiary`, `locker == vault.beneficiary` (so the original or compromised owner cannot invoke `Cancel` after `recovery_time`), `end_time == start_time + recovery_vesting_duration`, `recovery_time >= end_time + 86_400_000`, and `bundle_well_formed(vesting)`.
- **I6 (Composability):** No validator asserts global tx input/output counts or exact signatory sets, adhering strictly to `ContractsLibrary` Architecture §1.1.
