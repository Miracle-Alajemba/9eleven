//// Core on-chain types for the 9eleven Emergency Vault & Guardian Treasury protocol.
////
//// Designed for composability with Input Output's `ContractsLibrary`:
//// - Pluggable `Credential` authorization (`contracts_library/authorization`)
//// - Recovery payouts flow into `contracts_library/vesting/linear` (`VestingDatum`)
//// - Global protocol parameters live in `contracts_library/settings` (`SettingsDatum`)

use aiken/crypto.{VerificationKeyHash}
use cardano/address.{Credential}

/// Canonical asset name of the one-shot Vault thread-token NFT ("911_VAULT").
pub const vault_nft_name: ByteArray = "911_VAULT"

/// Canonical asset name of the protocol settings NFT ("911_SETTINGS").
pub const settings_nft_name: ByteArray = "911_SETTINGS"

/// Minimum safety window added after `end_time` for the `recovery_time`
/// required by `contracts_library/vesting/linear` (1 day in milliseconds).
pub const default_cancel_buffer_ms: Int = 86_400_000

/// Global protocol configuration stored inside `SettingsDatum.current`
/// via `contracts_library/settings`.
pub type ProtocolConfig {
  /// Minimum allowed heartbeat interval (milliseconds) to prevent accidental lockups.
  min_heartbeat_ms: Int,
  /// Maximum number of guardians allowed per vault (bounded for tx size safety).
  max_guardians: Int,
  /// Global circuit-breaker flag managed by timelocked protocol settings governance.
  global_pause: Bool,
}

/// Lifecycle status of a 9eleven Emergency Vault.
pub type VaultStatus {
  /// Normal operation: owner can heartbeat, top-up, withdraw, or close.
  Active
  /// Emergency 911 circuit-breaker engaged: withdrawals blocked; guardians can
  /// rescue funds into `recovery_vesting` or owner + quorum can unfreeze.
  Frozen { frozen_at: Int }
}

/// Inline datum carried by the Vault UTxO (authenticated by the one-shot Vault NFT).
pub type VaultDatum {
  /// Vault owner credential (VerificationKey or Script via withdraw-0, e.g. Smart Wallet).
  owner: Credential,
  /// Distinct guardian verification key hashes who can freeze (1-of-N) or rescue (M-of-N).
  guardians: List<VerificationKeyHash>,
  /// Number of distinct guardians required for unfreeze and emergency rescue (0 < threshold <= len).
  guardian_threshold: Int,
  /// Recovery beneficiary credential who receives linear vesting upon `ExecuteRescue`.
  beneficiary: Credential,
  /// Maximum milliseconds allowed between owner heartbeats before Dead-Man's Switch triggers.
  heartbeat_interval: Int,
  /// POSIX timestamp (ms) of the last proven owner heartbeat.
  last_heartbeat: Int,
  /// Linear vesting duration (ms) enforced on rescued funds in `recovery_vesting`.
  recovery_vesting_duration: Int,
  /// Current vault status (`Active` or `Frozen`).
  status: VaultStatus,
}

/// Redeemer for the `emergency_vault` minting policy (one-shot Vault NFT).
pub type VaultMintRedeemer {
  /// Mint exactly 1 Vault NFT and initialize the vault UTxO at `out_ix`.
  CreateVault { out_ix: Int }
  /// Burn the Vault NFT when closing or executing emergency rescue.
  BurnVault
}

/// Redeemer for the `emergency_vault` spending validator.
pub type VaultSpendRedeemer {
  /// Owner proves liveness, refreshes `last_heartbeat`, and may top up vault funds.
  Heartbeat { out_ix: Int }
  /// Owner withdraws funds while the vault is `Active`, keeping the vault NFT in `out_ix`.
  Withdraw { out_ix: Int }
  /// Emergency 911 circuit-breaker: any 1 guardian OR owner freezes the vault immediately.
  /// 100% of vault value MUST remain locked in `out_ix`.
  Trigger911Freeze { out_ix: Int }
  /// Owner + guardian quorum resume normal operation (`Frozen` -> `Active`).
  Unfreeze { out_ix: Int }
  /// Triggered on Dead-Man's Switch expiry OR (`Frozen` + M-of-N guardians):
  /// burns the Vault NFT and locks rescued ADA into `recovery_vesting` at `vesting_out_ix`.
  ExecuteRescue { vesting_out_ix: Int }
  /// Owner closes an `Active` vault and burns the Vault NFT.
  CloseVault
}
