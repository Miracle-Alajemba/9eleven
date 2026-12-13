# 9eleven Security Model & Invariant Matrix

This document maps every realistic threat against **9eleven** to the exact on-chain Plutus V3 invariant enforced in `on-chain/` and the corresponding automated Aiken test that verifies it.

---

## Threat Model & On-Chain Defenses

| Threat / Attack Vector | On-Chain Invariant | Validator Location | Verified By Test |
|---|---|---|---|
| **Compromised owner key draining a frozen vault** | `Withdraw` requires `datum.status == Active`; any spend while `Frozen` fails unconditionally. | `vault_logic.ak` (`validate_withdraw`) | `fail_withdraw_while_frozen` |
| **Single rogue guardian stealing funds via Freeze** | `Trigger911Freeze` requires `output.lovelace >= input.lovelace`, identical script address, `911_VAULT` NFT preserved, and no reference script attached. A 1-of-N guardian can *only* halt outflows. | `vault_logic.ak` (`validate_freeze`) | `fail_rogue_guardian_draining_during_freeze` |
| **Malicious guardian(s) redirecting rescued funds to attacker address** | `ExecuteRescue` enforces `output.address.payment_credential == Script(vesting_script_hash)` (`ContractsLibrary` `recovery_vesting`) with an inline `VestingDatum` matching `vault.beneficiary` (as both `beneficiary` and `locker`) and `recovery_vesting_duration`. | `vault_logic.ak` (`validate_execute_rescue`) | `fail_rescue_to_attacker_address_instead_of_vesting` |
| **Compromised or original owner reclaiming rescued funds via `Cancel` after `recovery_time`** | `ExecuteRescue` enforces `v_datum.locker == datum.beneficiary`, revoking the original owner's `Cancel` authority in `ContractsLibrary` `vesting/linear` (`validate_cancel`) so only the beneficiary can claim or sweep after `recovery_time`. | `vault_logic.ak` (`validate_execute_rescue`), `recovery_vesting.ak` | `fail_rescue_setting_owner_as_vesting_locker`, `fail_owner_cannot_cancel_rescued_vesting_after_recovery_time` |
| **Premature rescue while owner is active and heartbeat is fresh** | `ExecuteRescue` requires either (`now > last_heartbeat + heartbeat_interval` AND `>=1` guardian/beneficiary) OR (`status == Frozen` AND `>= guardian_threshold` distinct guardians). | `vault_logic.ak` (`validate_execute_rescue`) | `fail_rescue_before_heartbeat_expiry_when_active` |
| **Sybil / duplicate guardian key inflating M-of-N quorum** | `datum_well_formed` rejects duplicate guardian keys (`list.unique(guardians) == guardians`) and `count_distinct_guardian_signatures` deduplicates before counting. | `vault_logic.ak` (`datum_well_formed`, `count_distinct_guardian_signatures`) | `fail_rescue_with_duplicate_guardian_in_datum` |
| **Minting counterfeit Vault NFTs or replaying vault creation** | `CreateVault` consumes `seed_utxo` (one-shot) and enforces `mints_exact_vault_nft(tx, own_policy, 1)` with no extra asset names. | `vault_logic.ak` (`validate_create_vault`) | `fail_create_vault_with_extra_nft` |
| **Unbounded guardian list DoS / malformed protocol settings** | `protocol_settings` (`ContractsLibrary` `settings`) enforces `validate_protocol_config`: `min_heartbeat_ms > 0` and `0 < max_guardians <= 15`, plus timelocked `Propose` -> `Apply`. | `protocol_settings.ak` (`validate_protocol_config`) | `fail_protocol_settings_invalid_max_guardians` |
| **Double-satisfaction / UTxO merge attacks on linear vesting claims** | Delegated directly to `ContractsLibrary` `contracts_library/vesting/linear.{validate_claim, validate_cancel}` (enforces per-instance clean continuations, finite lower bound, inline datum, and `bundle_well_formed`). | `recovery_vesting.ak` | `recovery_vesting_claim_and_cancel_compose` |

---

## Composability Guarantees (`ContractsLibrary` Architecture §1.1)

None of the 9eleven validators assert global transaction input counts, global output counts, total transaction value, or exact signatory sets. All authorization uses `contracts_library/authorization.{is_authorized}`, allowing `owner` and `beneficiary` to be either a standard `VerificationKey` or a `Script` credential (withdraw-0 pattern, e.g. a `ContractsLibrary` Smart Wallet or DAO).
