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
    const { contract, wallet, provider } = await createNineElevenContractFromEnv({
      env: envRes.env,
    });
    const address = await wallet.getChangeAddress();
    const ownerVkh = resolvePaymentKeyHash(address);
    console.log(`  Deploying 9eleven protocol from ${address} on ${envRes.env.network}...`);

    // 1. Deploy live Emergency Vault (minting 911_VAULT NFT + locking 5 ADA)
    const { built: vaultTx, seedUtxo: vaultSeed, scripts } = await contract.createVault({
      depositLovelace: 5_000_000n,
      guardians: [ownerVkh],
      guardianThreshold: 1,
      beneficiaryAddress: address,
      heartbeatIntervalMs: 86_400_000,
      recoveryVestingDurationMs: 3_600_000,
    });
    await vaultTx.sign();
    await vaultTx.submit();
    const vaultTxHash = vaultTx.txHash;
    console.log(`  ✓ emergency_vault deployed: ${vaultTxHash}`);

    // Wait briefly for change UTxO to be indexed before deploying protocol_settings
    console.log("  Waiting for Preprod confirmation before deploying protocol_settings...");
    for (let i = 0; i < 40; i++) {
      try {
        const u = await provider.fetchUTxOs(vaultTxHash);
        if (u.length > 0) break;
      } catch {
        // still propagating
      }
      await new Promise((r) => setTimeout(r, 3_000));
    }

    // 2. Deploy live Protocol Settings (ContractsLibrary Settings, minting 911_SETTINGS NFT)
    const settingsRes = await contract.createProtocolSettings({
      minHeartbeatMs: 60_000,
      maxGuardians: 7,
      globalPause: false,
      applyDelayMs: 3_600_000,
    });
    await settingsRes.built.sign();
    await settingsRes.built.submit();
    const settingsTxHash = settingsRes.built.txHash;
    console.log(`  ✓ protocol_settings deployed: ${settingsTxHash}`);

    console.log(
      JSON.stringify(
        {
          network: envRes.env.network,
          emergencyVault: {
            txHash: vaultTxHash,
            seedUtxo: vaultSeed,
            address: scripts.vaultAddress,
            policyId: scripts.policyId,
            nftUnit: scripts.vaultNftUnit,
          },
          protocolSettings: {
            txHash: settingsTxHash,
            seedUtxo: settingsRes.seedUtxo,
            address: settingsRes.address,
            policyId: settingsRes.policyId,
            nftUnit: settingsRes.nftUnit,
          },
          recoveryVesting: {
            address: scripts.vestingAddress,
            scriptHash: scripts.vestingScriptHash,
          },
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
