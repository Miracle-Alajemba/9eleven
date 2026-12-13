//// Comprehensive unit & adversarial security tests for 9eleven validators.

use aiken/interval
use cardano/address.{Address, Script, VerificationKey}
use cardano/assets.{ada_asset_name, ada_policy_id, from_asset, from_lovelace, merge}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction, placeholder,
}
use contracts_library/vesting/linear.{validate_cancel, validate_claim}
use contracts_library/vesting/types.{VestedAsset, VestingDatum} as vesting_types
use nine_eleven/types.{
  Active, Frozen, VaultDatum, default_cancel_buffer_ms, vault_nft_name,
}
use nine_eleven/vault_logic.{
  validate_burn_vault, validate_close_vault, validate_create_vault,
  validate_execute_rescue, validate_freeze, validate_heartbeat,
  validate_unfreeze, validate_withdraw,
}

const owner_vkh = #"11111111111111111111111111111111111111111111111111111111"
const guardian_a = #"22222222222222222222222222222222222222222222222222222222"
const guardian_b = #"33333333333333333333333333333333333333333333333333333333"
const guardian_c = #"44444444444444444444444444444444444444444444444444444444"
const beneficiary_vkh = #"55555555555555555555555555555555555555555555555555555555"
const attacker_vkh = #"66666666666666666666666666666666666666666666666666666666"

const vault_policy = #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
const vesting_hash = #"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
const seed_tx_hash = #"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"

fn seed_ref() -> OutputReference {
  OutputReference { transaction_id: seed_tx_hash, output_index: 0 }
}

fn vault_address() -> Address {
  Address { payment_credential: Script(vault_policy), stake_credential: None }
}

fn vesting_address() -> Address {
  Address { payment_credential: Script(vesting_hash), stake_credential: None }
}

fn attacker_address() -> Address {
  Address {
    payment_credential: VerificationKey(attacker_vkh),
    stake_credential: None,
  }
}

fn base_datum() -> VaultDatum {
  VaultDatum {
    owner: VerificationKey(owner_vkh),
    guardians: [guardian_a, guardian_b, guardian_c],
    guardian_threshold: 2,
    beneficiary: VerificationKey(beneficiary_vkh),
    heartbeat_interval: 600_000,
    last_heartbeat: 1_000_000,
    recovery_vesting_duration: 3_600_000,
    status: Active,
  }
}

fn vault_output(lovelace: Int, datum: VaultDatum) -> Output {
  Output {
    address: vault_address(),
    value: merge(
      from_lovelace(lovelace),
      from_asset(vault_policy, vault_nft_name, 1),
    ),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}

fn mock_seed_input() -> Input {
  Input {
    output_reference: seed_ref(),
    output: Output {
      address: Address {
        payment_credential: VerificationKey(owner_vkh),
        stake_credential: None,
      },
      value: from_lovelace(50_000_000),
      datum: NoDatum,
      reference_script: None,
    },
  }
}

// =========================== HAPPY PATH TESTS =================================

test create_vault_succeeds() {
  let tx =
    Transaction {
      ..placeholder,
      inputs: [mock_seed_input()],
      outputs: [vault_output(20_000_000, base_datum())],
      mint: from_asset(vault_policy, vault_nft_name, 1),
    }
  validate_create_vault(seed_ref(), 0, vault_policy, tx)
}

test heartbeat_with_topup_succeeds() {
  let d = base_datum()
  let own_in = vault_output(20_000_000, d)
  let updated = VaultDatum { ..d, last_heartbeat: 1_200_000 }
  let tx =
    Transaction {
      ..placeholder,
      outputs: [vault_output(25_000_000, updated)],
      extra_signatories: [owner_vkh],
      validity_range: interval.after(1_200_000),
    }
  validate_heartbeat(d, 0, own_in, vault_policy, tx)
}

test withdraw_active_vault_succeeds() {
  let d = base_datum()
  let own_in = vault_output(20_000_000, d)
  let tx =
    Transaction {
      ..placeholder,
      outputs: [vault_output(10_000_000, d)],
      extra_signatories: [owner_vkh],
    }
  validate_withdraw(d, 0, own_in, vault_policy, tx)
}

test single_guardian_trigger_911_freeze_succeeds() {
  let d = base_datum()
  let own_in = vault_output(20_000_000, d)
  let frozen_d = VaultDatum { ..d, status: Frozen { frozen_at: 1_100_000 } }
  let tx =
    Transaction {
      ..placeholder,
      outputs: [vault_output(20_000_000, frozen_d)],
      extra_signatories: [guardian_b],
      validity_range: interval.after(1_100_000),
    }
  validate_freeze(d, 0, own_in, vault_policy, tx)
}

test unfreeze_with_owner_and_quorum_succeeds() {
  let d = VaultDatum { ..base_datum(), status: Frozen { frozen_at: 1_100_000 } }
  let own_in = vault_output(20_000_000, d)
  let active_d = VaultDatum { ..d, status: Active, last_heartbeat: 1_150_000 }
  let tx =
    Transaction {
      ..placeholder,
      outputs: [vault_output(20_000_000, active_d)],
      extra_signatories: [owner_vkh, guardian_a, guardian_c],
      validity_range: interval.after(1_150_000),
    }
  validate_unfreeze(d, 0, own_in, vault_policy, tx)
}

test execute_rescue_dead_mans_switch_into_vesting_succeeds() {
  let d = base_datum()
  let own_in = vault_output(20_000_000, d)
  let now = 1_700_000 // > 1_000_000 + 600_000
  let rescued = 19_000_000
  let v_datum =
    VestingDatum {
      beneficiary: d.beneficiary,
      locker: d.beneficiary,
      vesting: [
        VestedAsset {
          policy: ada_policy_id,
          name: ada_asset_name,
          total: rescued,
        },
      ],
      start_time: now,
      end_time: now + d.recovery_vesting_duration,
      recovery_time: now + d.recovery_vesting_duration + default_cancel_buffer_ms,
    }
  let vesting_out =
    Output {
      address: vesting_address(),
      value: from_lovelace(rescued),
      datum: InlineDatum(v_datum),
      reference_script: None,
    }
  let tx =
    Transaction {
      ..placeholder,
      outputs: [vesting_out],
      mint: from_asset(vault_policy, vault_nft_name, -1),
      extra_signatories: [guardian_a],
      validity_range: interval.after(now),
    }
  validate_execute_rescue(vesting_hash, d, 0, own_in, vault_policy, tx) && validate_burn_vault(
    vault_policy,
    tx,
  )
}

test execute_rescue_frozen_quorum_into_vesting_succeeds() {
  let d = VaultDatum { ..base_datum(), status: Frozen { frozen_at: 1_100_000 } }
  let own_in = vault_output(20_000_000, d)
  let now = 1_200_000 // heartbeat NOT expired, but frozen + 2-of-3 guardians
  let rescued = 19_500_000
  let v_datum =
    VestingDatum {
      beneficiary: d.beneficiary,
      locker: d.beneficiary,
      vesting: [
        VestedAsset {
          policy: ada_policy_id,
          name: ada_asset_name,
          total: rescued,
        },
      ],
      start_time: now,
      end_time: now + d.recovery_vesting_duration,
      recovery_time: now + d.recovery_vesting_duration + default_cancel_buffer_ms,
    }
  let vesting_out =
    Output {
      address: vesting_address(),
      value: from_lovelace(rescued),
      datum: InlineDatum(v_datum),
      reference_script: None,
    }
  let tx =
    Transaction {
      ..placeholder,
      outputs: [vesting_out],
      mint: from_asset(vault_policy, vault_nft_name, -1),
      extra_signatories: [guardian_a, guardian_b],
      validity_range: interval.after(now),
    }
  validate_execute_rescue(vesting_hash, d, 0, own_in, vault_policy, tx)
}

test close_active_vault_succeeds() {
  let d = base_datum()
  let tx =
    Transaction {
      ..placeholder,
      mint: from_asset(vault_policy, vault_nft_name, -1),
      extra_signatories: [owner_vkh],
    }
  validate_close_vault(d, vault_policy, tx)
}

test recovery_vesting_claim_and_cancel_compose() {
  let start = 2_000_000
  let end = 5_600_000
  let recovery = end + default_cancel_buffer_ms
  let v_datum =
    VestingDatum {
      beneficiary: VerificationKey(beneficiary_vkh),
      locker: VerificationKey(beneficiary_vkh),
      vesting: [
        VestedAsset {
          policy: ada_policy_id,
          name: ada_asset_name,
          total: 20_000_000,
        },
      ],
      start_time: start,
      end_time: end,
      recovery_time: recovery,
    }
  let v_in =
    Output {
      address: vesting_address(),
      value: from_lovelace(20_000_000),
      datum: InlineDatum(v_datum),
      reference_script: None,
    }
  let claim_tx =
    Transaction {
      ..placeholder,
      inputs: [Input { output_reference: seed_ref(), output: v_in }],
      outputs: [
        Output {
          address: vesting_address(),
          value: from_lovelace(10_000_000),
          datum: InlineDatum(v_datum),
          reference_script: None,
        },
      ],
      extra_signatories: [beneficiary_vkh],
      validity_range: interval.after(3_800_000), // 50% vested
    }
  let cancel_tx =
    Transaction {
      ..placeholder,
      extra_signatories: [beneficiary_vkh],
      validity_range: interval.entirely_after(recovery),
    }
  validate_claim(v_datum, v_in, claim_tx) && validate_cancel(v_datum, cancel_tx)
}

test fail_owner_cannot_cancel_rescued_vesting_after_recovery_time() fail {
  let start = 2_000_000
  let end = 5_600_000
  let recovery = end + default_cancel_buffer_ms
  let v_datum =
    VestingDatum {
      beneficiary: VerificationKey(beneficiary_vkh),
      locker: VerificationKey(beneficiary_vkh),
      vesting: [
        VestedAsset {
          policy: ada_policy_id,
          name: ada_asset_name,
          total: 20_000_000,
        },
      ],
      start_time: start,
      end_time: end,
      recovery_time: recovery,
    }
  let owner_cancel_tx =
    Transaction {
      ..placeholder,
      extra_signatories: [owner_vkh],
      validity_range: interval.entirely_after(recovery),
    }
  validate_cancel(v_datum, owner_cancel_tx)
}

test fail_rescue_setting_owner_as_vesting_locker() fail {
  let d = VaultDatum { ..base_datum(), status: Frozen { frozen_at: 1_100_000 } }
  let own_in = vault_output(20_000_000, d)
  let now = 1_200_000
  let rescued = 19_500_000
  let v_datum =
    VestingDatum {
      beneficiary: d.beneficiary,
      locker: d.owner, // must be rejected so owner cannot cancel after recovery_time
      vesting: [
        VestedAsset {
          policy: ada_policy_id,
          name: ada_asset_name,
          total: rescued,
        },
      ],
      start_time: now,
      end_time: now + d.recovery_vesting_duration,
      recovery_time: now + d.recovery_vesting_duration + default_cancel_buffer_ms,
    }
  let vesting_out =
    Output {
      address: vesting_address(),
      value: from_lovelace(rescued),
      datum: InlineDatum(v_datum),
      reference_script: None,
    }
  let tx =
    Transaction {
      ..placeholder,
      outputs: [vesting_out],
      mint: from_asset(vault_policy, vault_nft_name, -1),
      extra_signatories: [guardian_a, guardian_b],
      validity_range: interval.after(now),
    }
  validate_execute_rescue(vesting_hash, d, 0, own_in, vault_policy, tx)
}

// ==================== ADVERSARIAL / SECURITY TESTS ============================

test fail_withdraw_while_frozen() fail {
  let d = VaultDatum { ..base_datum(), status: Frozen { frozen_at: 1_100_000 } }
  let own_in = vault_output(20_000_000, d)
  let tx =
    Transaction {
      ..placeholder,
      outputs: [vault_output(10_000_000, d)],
      extra_signatories: [owner_vkh],
    }
  validate_withdraw(d, 0, own_in, vault_policy, tx)
}

test fail_rogue_guardian_draining_during_freeze() fail {
  let d = base_datum()
  let own_in = vault_output(20_000_000, d)
  let frozen_d = VaultDatum { ..d, status: Frozen { frozen_at: 1_100_000 } }
  let tx =
    Transaction {
      ..placeholder,
      outputs: [vault_output(5_000_000, frozen_d)], // tries to steal 15 ADA!
      extra_signatories: [guardian_a],
      validity_range: interval.after(1_100_000),
    }
  validate_freeze(d, 0, own_in, vault_policy, tx)
}

test fail_rescue_to_attacker_address_instead_of_vesting() fail {
  let d = VaultDatum { ..base_datum(), status: Frozen { frozen_at: 1_100_000 } }
  let own_in = vault_output(20_000_000, d)
  let now = 1_200_000
  let v_datum =
    VestingDatum {
      beneficiary: d.beneficiary,
      locker: d.owner,
      vesting: [
        VestedAsset {
          policy: ada_policy_id,
          name: ada_asset_name,
          total: 19_000_000,
        },
      ],
      start_time: now,
      end_time: now + d.recovery_vesting_duration,
      recovery_time: now + d.recovery_vesting_duration + default_cancel_buffer_ms,
    }
  let bad_out =
    Output {
      address: attacker_address(),
      value: from_lovelace(19_000_000),
      datum: InlineDatum(v_datum),
      reference_script: None,
    }
  let tx =
    Transaction {
      ..placeholder,
      outputs: [bad_out],
      mint: from_asset(vault_policy, vault_nft_name, -1),
      extra_signatories: [guardian_a, guardian_b],
      validity_range: interval.after(now),
    }
  validate_execute_rescue(vesting_hash, d, 0, own_in, vault_policy, tx)
}

test fail_rescue_before_heartbeat_expiry_when_active() fail {
  let d = base_datum()
  let own_in = vault_output(20_000_000, d)
  let now = 1_200_000 // heartbeat expires at 1_600_000
  let v_datum =
    VestingDatum {
      beneficiary: d.beneficiary,
      locker: d.owner,
      vesting: [
        VestedAsset {
          policy: ada_policy_id,
          name: ada_asset_name,
          total: 19_000_000,
        },
      ],
      start_time: now,
      end_time: now + d.recovery_vesting_duration,
      recovery_time: now + d.recovery_vesting_duration + default_cancel_buffer_ms,
    }
  let vesting_out =
    Output {
      address: vesting_address(),
      value: from_lovelace(19_000_000),
      datum: InlineDatum(v_datum),
      reference_script: None,
    }
  let tx =
    Transaction {
      ..placeholder,
      outputs: [vesting_out],
      mint: from_asset(vault_policy, vault_nft_name, -1),
      extra_signatories: [guardian_a, guardian_b, guardian_c],
      validity_range: interval.after(now),
    }
  validate_execute_rescue(vesting_hash, d, 0, own_in, vault_policy, tx)
}

test fail_rescue_with_duplicate_guardian_in_datum() fail {
  let dup_datum =
    VaultDatum {
      ..base_datum(),
      guardians: [guardian_a, guardian_a],
      guardian_threshold: 2,
      status: Frozen { frozen_at: 1_100_000 },
    }
  let own_in = vault_output(20_000_000, dup_datum)
  let now = 1_200_000
  let v_datum =
    VestingDatum {
      beneficiary: dup_datum.beneficiary,
      locker: dup_datum.owner,
      vesting: [
        VestedAsset {
          policy: ada_policy_id,
          name: ada_asset_name,
          total: 19_000_000,
        },
      ],
      start_time: now,
      end_time: now + dup_datum.recovery_vesting_duration,
      recovery_time: now + dup_datum.recovery_vesting_duration + default_cancel_buffer_ms,
    }
  let vesting_out =
    Output {
      address: vesting_address(),
      value: from_lovelace(19_000_000),
      datum: InlineDatum(v_datum),
      reference_script: None,
    }
  let tx =
    Transaction {
      ..placeholder,
      outputs: [vesting_out],
      mint: from_asset(vault_policy, vault_nft_name, -1),
      extra_signatories: [guardian_a],
      validity_range: interval.after(now),
    }
  validate_execute_rescue(vesting_hash, dup_datum, 0, own_in, vault_policy, tx)
}

test fail_create_vault_with_extra_nft() fail {
  let tx =
    Transaction {
      ..placeholder,
      inputs: [mock_seed_input()],
      outputs: [vault_output(20_000_000, base_datum())],
      mint: from_asset(vault_policy, vault_nft_name, 2),
    }
  validate_create_vault(seed_ref(), 0, vault_policy, tx)
}
