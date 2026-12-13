//// 9eleven Recovery Vesting — thin wrapper over `ContractsLibrary` Linear Vesting.
////
//// When a 9eleven Emergency Vault executes a rescue (via Dead-Man's Switch or
//// Frozen Guardian Quorum), rescued funds are locked at this validator's address
//// with `beneficiary` set as both `beneficiary` and `locker` so the beneficiary
//// claims linearly over `recovery_vesting_duration` and the original (possibly
//// compromised) vault owner cannot invoke `Cancel` after `recovery_time`.

use cardano/transaction.{OutputReference, Transaction, find_input}
use contracts_library/vesting/linear.{validate_cancel, validate_claim}
use contracts_library/vesting/types.{Cancel, Claim, VestingDatum, VestingRedeemer}

validator recovery_vesting {
  spend(
    datum: Option<VestingDatum>,
    redeemer: VestingRedeemer,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(vesting_datum) = datum
    when redeemer is {
      Claim -> {
        expect Some(own_input) = find_input(self.inputs, own_ref)
        validate_claim(vesting_datum, own_input.output, self)
      }
      Cancel -> validate_cancel(vesting_datum, self)
    }
  }

  else(_) {
    fail
  }
}
