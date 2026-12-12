//// Unit & security tests for `protocol_settings` (`ContractsLibrary` Settings wrapper).

use aiken/interval
use cardano/address.{Address, Script, VerificationKey}
use cardano/assets.{from_asset, from_lovelace, merge}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction, placeholder,
}
use contracts_library/settings/reference.{reference_mint, reference_spend}
use contracts_library/settings/types.{
  Apply, Close, Mint, Propose, SettingsDatum,
} as settings_types
use nine_eleven/types.{ProtocolConfig, settings_nft_name}

const admin_vkh = #"11111111111111111111111111111111111111111111111111111111"
const settings_policy = #"dddddddddddddddddddddddddddddddddddddddddddddddddddddddd"
const seed_tx_hash = #"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"

fn validate_protocol_config(data: Data) -> Bool {
  expect cfg: ProtocolConfig = data
  cfg.min_heartbeat_ms > 0 && cfg.max_guardians > 0 && cfg.max_guardians <= 15
}

fn seed_ref() -> OutputReference {
  OutputReference { transaction_id: seed_tx_hash, output_index: 0 }
}

fn settings_address() -> Address {
  Address {
    payment_credential: Script(settings_policy),
    stake_credential: None,
  }
}

fn valid_config() -> ProtocolConfig {
  ProtocolConfig {
    min_heartbeat_ms: 60_000,
    max_guardians: 7,
    global_pause: False,
  }
}

fn settings_output(d: SettingsDatum) -> Output {
  Output {
    address: settings_address(),
    value: merge(
      from_lovelace(2_000_000),
      from_asset(settings_policy, settings_nft_name, 1),
    ),
    datum: InlineDatum(d),
    reference_script: None,
  }
}

test protocol_settings_mint_succeeds() {
  let cfg_data: Data = valid_config()
  let d = SettingsDatum { current: cfg_data, next: None, next_apply: None }
  let seed_in =
    Input {
      output_reference: seed_ref(),
      output: Output {
        address: Address {
          payment_credential: VerificationKey(admin_vkh),
          stake_credential: None,
        },
        value: from_lovelace(10_000_000),
        datum: NoDatum,
        reference_script: None,
      },
    }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [seed_in],
      outputs: [settings_output(d)],
      mint: from_asset(settings_policy, settings_nft_name, 1),
      extra_signatories: [admin_vkh],
    }
  reference_mint(
    seed_ref(),
    VerificationKey(admin_vkh),
    settings_nft_name,
    Mint { out_ix: 0 },
    settings_policy,
    tx,
    validate_protocol_config,
  )
}

test protocol_settings_propose_and_apply_succeeds() {
  let cur: Data = valid_config()
  let proposed: Data =
    ProtocolConfig {
      min_heartbeat_ms: 120_000,
      max_guardians: 5,
      global_pause: True,
    }
  let d0 = SettingsDatum { current: cur, next: None, next_apply: None }
  let d1 =
    SettingsDatum {
      current: cur,
      next: Some(proposed),
      next_apply: Some(2_000_000),
    }
  let d2 = SettingsDatum { current: proposed, next: None, next_apply: None }

  let propose_tx =
    Transaction {
      ..placeholder,
      inputs: [
        Input { output_reference: seed_ref(), output: settings_output(d0) },
      ],
      outputs: [settings_output(d1)],
      extra_signatories: [admin_vkh],
      validity_range: interval.between(1_000_000, 1_100_000),
    }

  let apply_tx =
    Transaction {
      ..placeholder,
      inputs: [
        Input { output_reference: seed_ref(), output: settings_output(d1) },
      ],
      outputs: [settings_output(d2)],
      extra_signatories: [admin_vkh],
      validity_range: interval.entirely_after(2_000_000),
    }

  let ok_propose =
    reference_spend(
      VerificationKey(admin_vkh),
      VerificationKey(admin_vkh),
      500_000,
      Some(d0),
      Propose { out_ix: 0 },
      seed_ref(),
      propose_tx,
      validate_protocol_config,
    )
  let ok_apply =
    reference_spend(
      VerificationKey(admin_vkh),
      VerificationKey(admin_vkh),
      500_000,
      Some(d1),
      Apply { out_ix: 0 },
      seed_ref(),
      apply_tx,
      validate_protocol_config,
    )
  ok_propose && ok_apply
}

test fail_protocol_settings_invalid_max_guardians() fail {
  let bad_cfg: Data =
    ProtocolConfig {
      min_heartbeat_ms: 60_000,
      max_guardians: 99, // exceeds cap of 15
      global_pause: False,
    }
  let d = SettingsDatum { current: bad_cfg, next: None, next_apply: None }
  let seed_in =
    Input {
      output_reference: seed_ref(),
      output: Output {
        address: Address {
          payment_credential: VerificationKey(admin_vkh),
          stake_credential: None,
        },
        value: from_lovelace(10_000_000),
        datum: NoDatum,
        reference_script: None,
      },
    }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [seed_in],
      outputs: [settings_output(d)],
      mint: from_asset(settings_policy, settings_nft_name, 1),
      extra_signatories: [admin_vkh],
    }
  reference_mint(
    seed_ref(),
    VerificationKey(admin_vkh),
    settings_nft_name,
    Mint { out_ix: 0 },
    settings_policy,
    tx,
    validate_protocol_config,
  )
}

test protocol_settings_close_succeeds() {
  let cfg_data: Data = valid_config()
  let d = SettingsDatum { current: cfg_data, next: None, next_apply: None }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [
        Input { output_reference: seed_ref(), output: settings_output(d) },
      ],
      mint: from_asset(settings_policy, settings_nft_name, -1),
      extra_signatories: [admin_vkh],
    }
  reference_spend(
    VerificationKey(admin_vkh),
    VerificationKey(admin_vkh),
    500_000,
    Some(d),
    Close,
    seed_ref(),
    tx,
    validate_protocol_config,
  )
}
