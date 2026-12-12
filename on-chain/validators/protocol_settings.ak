//// 9eleven Protocol Settings — thin wrapper over `ContractsLibrary` Settings.
////
//// Stores global protocol parameters (`ProtocolConfig`) in a single NFT-backed
//// UTxO with timelocked `Propose` -> `Apply` governance.

use cardano/address.{Credential}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction}
use contracts_library/settings/reference.{reference_mint, reference_spend}
use contracts_library/settings/types.{MintRedeemer, SettingsDatum, SpendRedeemer} as settings_types
use nine_eleven/types.{ProtocolConfig, settings_nft_name}

/// Admissible settings value predicate: must decode cleanly as `ProtocolConfig`
/// with positive heartbeat floor and bounded guardian count.
pub fn validate_protocol_config(data: Data) -> Bool {
  expect cfg: ProtocolConfig = data
  cfg.min_heartbeat_ms > 0 && cfg.max_guardians > 0 && cfg.max_guardians <= 15
}

validator protocol_settings(
  seed_utxo: OutputReference,
  propose_auth: Credential,
  apply_auth: Credential,
  apply_delay: Int,
) {
  mint(redeemer: MintRedeemer, own_policy: PolicyId, self: Transaction) {
    reference_mint(
      seed_utxo,
      apply_auth,
      settings_nft_name,
      redeemer,
      own_policy,
      self,
      validate_protocol_config,
    )
  }

  spend(
    datum: Option<SettingsDatum>,
    redeemer: SpendRedeemer,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    reference_spend(
      propose_auth,
      apply_auth,
      apply_delay,
      datum,
      redeemer,
      own_ref,
      self,
      validate_protocol_config,
    )
  }

  else(_) {
    fail
  }
}
