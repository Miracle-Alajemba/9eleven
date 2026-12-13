//// Reusable, composable validation logic for the 9eleven Emergency Vault.
////
//// Composes directly with `ContractsLibrary`:
//// - `contracts_library/authorization.{is_authorized}` for pluggable credentials
//// - `contracts_library/vesting/types.{VestedAsset, VestingDatum}` and
////   `contracts_library/vesting/linear.{bundle_well_formed}` for rescue payouts.

use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{ScriptHash, VerificationKeyHash}
use aiken/interval.{Finite}
use cardano/address.{Address, Script}
use cardano/assets.{Lovelace, PolicyId}
use cardano/transaction.{
  InlineDatum, Output, OutputReference, Transaction, find_input,
}
use contracts_library/authorization
use contracts_library/vesting/linear.{bundle_well_formed}
use contracts_library/vesting/types.{VestedAsset, VestingDatum} as vesting_types
use nine_eleven/types.{
  Active, Frozen, VaultDatum, default_cancel_buffer_ms, vault_nft_name,
}

/// Minimum ADA kept in a continuing vault UTxO to stay above ledger min-UTxO.
pub const min_vault_lovelace: Lovelace = 2_000_000

/// Count how many **distinct** guardians from `guardians` signed `extra_signatories`.
/// Deduplicates `guardians` so a malformed datum with repeated keys cannot bypass M-of-N.
pub fn count_distinct_guardian_signatures(
  guardians: List<VerificationKeyHash>,
  extra_signatories: List<VerificationKeyHash>,
) -> Int {
  let unique_guardians = list.unique(guardians)
  list.count(unique_guardians, fn(g) { list.has(extra_signatories, g) })
}

/// Verify that a `VaultDatum` is structurally well-formed.
pub fn datum_well_formed(datum: VaultDatum) -> Bool {
  let unique_guardians = list.unique(datum.guardians)
  let guardian_count = list.length(unique_guardians)
  guardian_count == list.length(datum.guardians) && datum.guardian_threshold > 0 && datum.guardian_threshold <= guardian_count && datum.heartbeat_interval > 0 && datum.last_heartbeat >= 0 && datum.recovery_vesting_duration > 0
}

/// Verify that `output` sits at `expected_address`, carries 1 unit of the Vault NFT,
/// has no attached reference script, and holds the exact expected `VaultDatum` inline.
pub fn is_valid_vault_continuation(
  output: Output,
  expected_address: Address,
  own_policy: PolicyId,
  expected_datum: VaultDatum,
) -> Bool {
  let expected_inline: Data = expected_datum
  output.address == expected_address && output.reference_script == None && assets.quantity_of(
    output.value,
    own_policy,
    vault_nft_name,
  ) == 1 && when output.datum is {
    InlineDatum(raw) -> raw == expected_inline
    _ -> False
  }
}

/// Verify that the transaction mints exactly `expected_qty` of `vault_nft_name`
/// under `own_policy` and no other asset names under `own_policy`.
pub fn mints_exact_vault_nft(
  tx: Transaction,
  own_policy: PolicyId,
  expected_qty: Int,
) -> Bool {
  when
    tx.mint
      |> assets.tokens(own_policy)
      |> dict.to_pairs()
  is {
    [Pair(name, qty)] -> name == vault_nft_name && qty == expected_qty
    _ -> False
  }
}

/// Validate one-shot creation of a 9eleven Emergency Vault.
pub fn validate_create_vault(
  seed_utxo: OutputReference,
  out_ix: Int,
  own_policy: PolicyId,
  tx: Transaction,
) -> Bool {
  // 1. One-shot guarantee: seed_utxo MUST be consumed.
  expect Some(_) = find_input(tx.inputs, seed_utxo)

  // 2. Mint exactly 1 Vault NFT.
  expect mints_exact_vault_nft(tx, own_policy, 1)

  // 3. Output at out_ix MUST be at this script's address with inline well-formed Active datum.
  expect Some(vault_out) = list.at(tx.outputs, out_ix)
  expect Script(out_hash) = vault_out.address.payment_credential
  expect out_hash == own_policy
  expect vault_out.reference_script == None
  expect assets.quantity_of(vault_out.value, own_policy, vault_nft_name) == 1
  expect InlineDatum(raw_datum) = vault_out.datum
  expect datum: VaultDatum = raw_datum

  // Initial vault must be Active, well-formed, and hold at least min_vault_lovelace.
  datum.status == Active && datum_well_formed(datum) && assets.lovelace_of(
    vault_out.value,
  ) >= min_vault_lovelace
}

/// Validate burning the Vault NFT (only allowed on CloseVault or ExecuteRescue).
pub fn validate_burn_vault(own_policy: PolicyId, tx: Transaction) -> Bool {
  mints_exact_vault_nft(tx, own_policy, -1)
}

/// Validate owner `Heartbeat` check-in: proves liveness, updates `last_heartbeat`,
/// and preserves (or increases) locked ADA.
pub fn validate_heartbeat(
  datum: VaultDatum,
  out_ix: Int,
  own_input: Output,
  own_policy: PolicyId,
  tx: Transaction,
) -> Bool {
  expect datum.status == Active
  expect datum_well_formed(datum)
  expect
    authorization.is_authorized(
      datum.owner,
      tx.extra_signatories,
      tx.withdrawals,
    )
  expect Finite(now) = tx.validity_range.lower_bound.bound_type
  expect now >= datum.last_heartbeat

  expect Some(cont) = list.at(tx.outputs, out_ix)
  let expected_datum = VaultDatum { ..datum, last_heartbeat: now }

  is_valid_vault_continuation(cont, own_input.address, own_policy, expected_datum) && assets.lovelace_of(
    cont.value,
  ) >= assets.lovelace_of(own_input.value)
}

/// Validate owner `Withdraw` while the vault is `Active`.
/// Preserves the Vault NFT, keeps datum unchanged, and leaves at least `min_vault_lovelace`.
pub fn validate_withdraw(
  datum: VaultDatum,
  out_ix: Int,
  own_input: Output,
  own_policy: PolicyId,
  tx: Transaction,
) -> Bool {
  expect datum.status == Active
  expect datum_well_formed(datum)
  expect
    authorization.is_authorized(
      datum.owner,
      tx.extra_signatories,
      tx.withdrawals,
    )
  expect Some(cont) = list.at(tx.outputs, out_ix)

  is_valid_vault_continuation(cont, own_input.address, own_policy, datum) && assets.lovelace_of(
    cont.value,
  ) >= min_vault_lovelace
}

/// Validate `Trigger911Freeze` (Emergency Circuit-Breaker):
/// Any single guardian (1-of-N) OR the owner can freeze an `Active` vault immediately.
/// Security invariant: 100% of ADA value MUST remain locked in the continuing vault UTxO.
pub fn validate_freeze(
  datum: VaultDatum,
  out_ix: Int,
  own_input: Output,
  own_policy: PolicyId,
  tx: Transaction,
) -> Bool {
  expect datum.status == Active
  expect datum_well_formed(datum)

  let is_owner =
    authorization.is_authorized(
      datum.owner,
      tx.extra_signatories,
      tx.withdrawals,
    )
  let is_any_guardian =
    count_distinct_guardian_signatures(datum.guardians, tx.extra_signatories) >= 1
  expect is_owner || is_any_guardian

  expect Finite(now) = tx.validity_range.lower_bound.bound_type
  expect Some(cont) = list.at(tx.outputs, out_ix)
  let expected_datum = VaultDatum { ..datum, status: Frozen { frozen_at: now } }

  is_valid_vault_continuation(cont, own_input.address, own_policy, expected_datum) && assets.lovelace_of(
    cont.value,
  ) >= assets.lovelace_of(own_input.value)
}

/// Validate `Unfreeze`: requires owner authorization AND guardian quorum (`guardian_threshold`).
/// Preserves 100% of vault value and resets `last_heartbeat` to `now`.
pub fn validate_unfreeze(
  datum: VaultDatum,
  out_ix: Int,
  own_input: Output,
  own_policy: PolicyId,
  tx: Transaction,
) -> Bool {
  expect Frozen { .. } = datum.status
  expect datum_well_formed(datum)
  expect
    authorization.is_authorized(
      datum.owner,
      tx.extra_signatories,
      tx.withdrawals,
    )
  expect
    count_distinct_guardian_signatures(datum.guardians, tx.extra_signatories) >= datum.guardian_threshold

  expect Finite(now) = tx.validity_range.lower_bound.bound_type
  expect Some(cont) = list.at(tx.outputs, out_ix)
  let expected_datum =
    VaultDatum { ..datum, status: Active, last_heartbeat: now }

  is_valid_vault_continuation(cont, own_input.address, own_policy, expected_datum) && assets.lovelace_of(
    cont.value,
  ) >= assets.lovelace_of(own_input.value)
}

/// Validate `ExecuteRescue`:
/// Triggered either by:
///   (A) Dead-Man's Switch expiry (`now > last_heartbeat + heartbeat_interval`) with
///       at least 1 guardian OR the beneficiary authorizing; OR
///   (B) Emergency Freeze (`status == Frozen`) with M-of-N guardian quorum signing.
///
/// Cross-contract security invariant:
///   1. The Vault NFT is burned (vault is closed permanently).
///   2. All rescued ADA (at least `input_lovelace - max_rescue_fee_allowance`) MUST be
///      sent to `vesting_script_hash` (`recovery_vesting`, powered by `ContractsLibrary`)
///      with a valid inline `VestingDatum` matching the vault's `beneficiary` (as both
///      `beneficiary` and `locker`, so the original/possibly-compromised owner cannot
///      invoke `Cancel` after `recovery_time`) and `recovery_vesting_duration`.
pub fn validate_execute_rescue(
  vesting_script_hash: ScriptHash,
  datum: VaultDatum,
  vesting_out_ix: Int,
  own_input: Output,
  own_policy: PolicyId,
  tx: Transaction,
) -> Bool {
  expect datum_well_formed(datum)
  expect Finite(now) = tx.validity_range.lower_bound.bound_type

  let guardian_sigs =
    count_distinct_guardian_signatures(datum.guardians, tx.extra_signatories)
  let beneficiary_auth =
    authorization.is_authorized(
      datum.beneficiary,
      tx.extra_signatories,
      tx.withdrawals,
    )

  let dead_mans_switch_ready =
    now > datum.last_heartbeat + datum.heartbeat_interval && (
      guardian_sigs >= 1 || beneficiary_auth
    )
  let frozen_quorum_ready =
    when datum.status is {
      Frozen { .. } -> guardian_sigs >= datum.guardian_threshold
      Active -> False
    }

  expect dead_mans_switch_ready || frozen_quorum_ready

  // Vault NFT must be burned so the vault cannot be replayed.
  expect mints_exact_vault_nft(tx, own_policy, -1)

  // Rescued funds must land at the `recovery_vesting` script address.
  expect Some(vesting_out) = list.at(tx.outputs, vesting_out_ix)
  expect Script(dest_hash) = vesting_out.address.payment_credential
  expect dest_hash == vesting_script_hash
  expect vesting_out.reference_script == None

  // Decode and strictly verify the ContractsLibrary `VestingDatum`.
  expect InlineDatum(raw_vesting) = vesting_out.datum
  expect v_datum: VestingDatum = raw_vesting

  let rescued_lovelace = assets.lovelace_of(vesting_out.value)
  let input_lovelace = assets.lovelace_of(own_input.value)

  // Allow up to 2 ADA for transaction fee when vault pays its own rescue fee,
  // while guaranteeing the rescued vesting output holds the bulk of vault funds.
  let min_rescued =
    if input_lovelace > 2_000_000 {
      input_lovelace - 2_000_000
    } else {
      input_lovelace
    }

  expect rescued_lovelace >= min_rescued
  expect v_datum.beneficiary == datum.beneficiary
  expect v_datum.locker == datum.beneficiary
  expect v_datum.start_time >= now
  expect v_datum.end_time == v_datum.start_time + datum.recovery_vesting_duration
  expect v_datum.recovery_time >= v_datum.end_time + default_cancel_buffer_ms
  expect bundle_well_formed(v_datum.vesting)

  // Ensure the ADA bundle in `VestingDatum` protects the full rescued lovelace.
  expect [VestedAsset { policy, name, total }] = v_datum.vesting
  policy == assets.ada_policy_id && name == assets.ada_asset_name && total == rescued_lovelace
}

/// Validate `CloseVault`: owner cleanly closes an `Active` vault and burns the Vault NFT.
pub fn validate_close_vault(
  datum: VaultDatum,
  own_policy: PolicyId,
  tx: Transaction,
) -> Bool {
  expect datum.status == Active
  expect datum_well_formed(datum)
  expect
    authorization.is_authorized(
      datum.owner,
      tx.extra_signatories,
      tx.withdrawals,
    )
  mints_exact_vault_nft(tx, own_policy, -1)
}
