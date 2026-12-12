//// 9eleven Emergency Vault & Guardian Treasury — On-Chain Multivalidator.
////
//// Combines a one-shot Vault NFT minting policy and spending state machine
//// into a single parameterized multivalidator (`mint` + `spend`).

use aiken/crypto.{ScriptHash}
use cardano/address.{Script}
use cardano/assets.{PolicyId}
use cardano/transaction.{OutputReference, Transaction, find_input}
use nine_eleven/types.{
  BurnVault, CloseVault, CreateVault, ExecuteRescue, Heartbeat,
  Trigger911Freeze, Unfreeze, VaultDatum, VaultMintRedeemer, VaultSpendRedeemer,
  Withdraw,
}
use nine_eleven/vault_logic.{
  validate_burn_vault, validate_close_vault, validate_create_vault,
  validate_execute_rescue, validate_freeze, validate_heartbeat,
  validate_unfreeze, validate_withdraw,
}

validator emergency_vault(
  seed_utxo: OutputReference,
  vesting_script_hash: ScriptHash,
) {
  mint(redeemer: VaultMintRedeemer, own_policy: PolicyId, self: Transaction) {
    when redeemer is {
      CreateVault { out_ix } ->
        validate_create_vault(seed_utxo, out_ix, own_policy, self)
      BurnVault -> validate_burn_vault(own_policy, self)
    }
  }

  spend(
    datum: Option<VaultDatum>,
    redeemer: VaultSpendRedeemer,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(vault_datum) = datum
    expect Some(own_input) = find_input(self.inputs, own_ref)
    expect Script(own_policy) = own_input.output.address.payment_credential

    when redeemer is {
      Heartbeat { out_ix } ->
        validate_heartbeat(vault_datum, out_ix, own_input.output, own_policy, self)
      Withdraw { out_ix } ->
        validate_withdraw(vault_datum, out_ix, own_input.output, own_policy, self)
      Trigger911Freeze { out_ix } ->
        validate_freeze(vault_datum, out_ix, own_input.output, own_policy, self)
      Unfreeze { out_ix } ->
        validate_unfreeze(vault_datum, out_ix, own_input.output, own_policy, self)
      ExecuteRescue { vesting_out_ix } ->
        validate_execute_rescue(
          vesting_script_hash,
          vault_datum,
          vesting_out_ix,
          own_input.output,
          own_policy,
          self,
        )
      CloseVault -> validate_close_vault(vault_datum, own_policy, self)
    }
  }

  else(_) {
    fail
  }
}
