import { MeshWallet, resolvePaymentKeyHash } from "@meshsdk/core";

import {
  getBundledValidators,
  hasBundledBlueprint,
  NineElevenContract,
} from "./contract.js";
import { createNineElevenContractFromEnv, loadEnv } from "./node.js";

const [, , command] = process.argv;

async function main() {
  if (command === "gen-wallet") {
    const brewed = MeshWallet.brew();
    const words = Array.isArray(brewed) ? brewed : String(brewed).split(" ");
    const wallet = new MeshWallet({
      networkId: 0,
      key: { type: "mnemonic", words },
    });
    await wallet.init();
    const address = await wallet.getChangeAddress();
    const vkh = resolvePaymentKeyHash(address);
    console.log(JSON.stringify({ address, paymentKeyHash: vkh, mnemonic: words.join(" ") }, null, 2));
    return;
  }

  console.log("9eleven Off-Chain SDK Status");
  console.log(`  Blueprint bundled: ${hasBundledBlueprint() ? "yes" : "no"}`);
  if (hasBundledBlueprint()) {
    const v = getBundledValidators();
    const previewContract = new NineElevenContract({
      provider: undefined as never,
      wallet: undefined as never,
      network: "preprod",
    });
    const vesting = previewContract.getRecoveryVestingScript();
    console.log(`  emergency_vault:   ${v.emergencyVaultMint.length} hex chars`);
    console.log(`  protocol_settings: ${v.protocolSettingsMint.length} hex chars`);
    console.log(`  recovery_vesting:  ${vesting.address} (hash: ${vesting.hash})`);
  }

  const envRes = loadEnv();
  if (!envRes.ok) {
    console.log(`  Chain env:         not configured (missing: ${envRes.missing.join(", ")})`);
    return;
  }

  if (command === "deploy-preprod") {
    const { contract, wallet } = await createNineElevenContractFromEnv({
      env: envRes.env,
    });
    const address = await wallet.getChangeAddress();
    const ownerVkh = resolvePaymentKeyHash(address);
    console.log(`  Deploying 9eleven demo vault from ${address} on ${envRes.env.network}...`);
    const { built, seedUtxo, scripts } = await contract.createVault({
      depositLovelace: 5_000_000n,
      guardians: [ownerVkh],
      guardianThreshold: 1,
      beneficiaryAddress: address,
      heartbeatIntervalMs: 86_400_000,
      recoveryVestingDurationMs: 3_600_000,
    });
    await built.sign();
    const txHash = await built.submit();
    console.log(
      JSON.stringify(
        {
          network: envRes.env.network,
          txHash,
          seedUtxo,
          vaultAddress: scripts.vaultAddress,
          vaultPolicyId: scripts.policyId,
          vaultNftUnit: scripts.vaultNftUnit,
          recoveryVestingAddress: scripts.vestingAddress,
          recoveryVestingHash: scripts.vestingScriptHash,
        },
        null,
        2,
      ),
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
