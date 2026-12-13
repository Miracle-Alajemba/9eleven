import { existsSync } from "node:fs";

import { config as loadDotenv } from "dotenv";
import { MeshWallet, resolvePaymentKeyHash, YaciProvider } from "@meshsdk/core";
import { describe, expect, it } from "vitest";

import {
  decodeVaultDatum,
  decodeVestingDatum,
  hasBundledBlueprint,
  NineElevenContract,
} from "./contract.js";
import { resolveNetwork } from "./node.js";

for (const path of ["../.env", ".env.local", ".env"]) {
  if (existsSync(path)) loadDotenv({ path, override: false });
}

const indexerUrl = (process.env.INDEXER_URL ?? "").trim();
const adminUrl = (process.env.YACI_ADMIN_URL ?? "http://localhost:10000").trim();
const canRun = indexerUrl !== "" && hasBundledBlueprint();
const requireDevnet =
  (process.env.CARDANO_INIT_REQUIRE_DEVNET ?? "").trim() !== "";

if (requireDevnet && indexerUrl !== "" && !hasBundledBlueprint()) {
  describe("9eleven full lifecycle on Yaci devnet", () => {
    it("must run under CARDANO_INIT_REQUIRE_DEVNET (devnet is live)", () => {
      throw new Error(
        "Devnet is live but no bundled blueprint — build the on-chain component first.",
      );
    });
  });
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function poll<T>(
  fn: () => Promise<T>,
  ok: (v: T) => boolean,
  tries = 60,
  ms = 1000,
): Promise<T> {
  let last!: T;
  for (let i = 0; i < tries; i++) {
    last = await fn();
    if (ok(last)) return last;
    await wait(ms);
  }
  throw new Error("timed out waiting for devnet state");
}

async function confirmed(
  provider: YaciProvider,
  txHash: string,
  tries = 60,
  ms = 1000,
): Promise<void> {
  for (let i = 0; i < tries; i++) {
    try {
      const utxos = await provider.fetchUTxOs(txHash);
      if (utxos.length > 0) return;
    } catch {
      // not indexed yet
    }
    await wait(ms);
  }
  throw new Error(`tx ${txHash} was not confirmed on devnet in time`);
}

(canRun ? describe : describe.skip)(
  "9eleven full E2E lifecycle on Yaci devnet",
  () => {
    it(
      "CreateVault -> Heartbeat (+topup) -> Trigger911Freeze -> ExecuteRescue (into ContractsLibrary Vesting) -> Claim",
      async () => {
        const provider = new YaciProvider(indexerUrl, adminUrl);

        const brewed = MeshWallet.brew();
        const words = Array.isArray(brewed) ? brewed : String(brewed).split(" ");
        const wallet = new MeshWallet({
          networkId: 0,
          fetcher: provider,
          submitter: provider,
          key: { type: "mnemonic", words },
        });
        await wallet.init();
        const address = await wallet.getChangeAddress();
        const vkh = resolvePaymentKeyHash(address);

        await provider.addressTopup(address, "10");
        await provider.addressTopup(address, "10000");
        await poll(
          () => provider.fetchAddressUTxOs(address),
          (utxos) => utxos.length >= 2,
        );

        const network = await resolveNetwork(
          {
            network: "preprod",
            networkId: 0,
            provider: { kind: "yaci", url: indexerUrl, adminUrl },
            mnemonic: words,
          },
          provider,
        );

        const contract = new NineElevenContract({ provider, network, wallet });

        // Read devnet's current latest block time so validity ranges align with chain clock.
        const latestBlock = await provider.get("blocks/latest");
        const chainNowMs = Number(latestBlock.time) * 1000;

        // 1. CreateVault: mint 911_VAULT NFT and lock 10 ADA.
        const { built: createTx, seedUtxo } = await contract.createVault({
          depositLovelace: 10_000_000n,
          guardians: [vkh],
          guardianThreshold: 1,
          beneficiaryAddress: address,
          heartbeatIntervalMs: 3_600_000,
          recoveryVestingDurationMs: 2_000, // 2s vesting for rapid E2E claim
          nowMs: chainNowMs - 5_000,
        });
        await createTx.sign();
        await createTx.submit();
        await confirmed(provider, createTx.txHash);

        const vaultUtxo1 = await contract.getScriptUtxo(createTx.txHash);
        expect(vaultUtxo1).toBeDefined();
        expect(decodeVaultDatum(vaultUtxo1!.output.plutusData!).status.kind).toBe(
          "Active",
        );

        // 2. Heartbeat + 2 ADA top-up (10 -> 12 ADA).
        const b2 = await provider.get("blocks/latest");
        const t2 = Number(b2.time) * 1000;
        const hbTx = await contract.heartbeat(
          vaultUtxo1!,
          seedUtxo,
          t2,
          2_000_000n,
        );
        await hbTx.sign();
        await hbTx.submit();
        await confirmed(provider, hbTx.txHash);

        const vaultUtxo2 = await contract.getScriptUtxo(hbTx.txHash);
        expect(vaultUtxo2).toBeDefined();

        // 3. Trigger911Freeze (circuit-breaker: Active -> Frozen, 12 ADA preserved).
        const b3 = await provider.get("blocks/latest");
        const t3 = Number(b3.time) * 1000;
        const freezeTx = await contract.trigger911Freeze(
          vaultUtxo2!,
          seedUtxo,
          t3,
          vkh,
        );
        await freezeTx.sign();
        await freezeTx.submit();
        await confirmed(provider, freezeTx.txHash);

        const vaultUtxo3 = await contract.getScriptUtxo(freezeTx.txHash);
        expect(vaultUtxo3).toBeDefined();
        expect(decodeVaultDatum(vaultUtxo3!.output.plutusData!).status.kind).toBe(
          "Frozen",
        );

        // 4. ExecuteRescue: burns Vault NFT and locks 12 ADA into ContractsLibrary recovery_vesting.
        const b4 = await provider.get("blocks/latest");
        const t4 = Number(b4.time) * 1000;
        const rescueTx = await contract.executeRescue(
          vaultUtxo3!,
          seedUtxo,
          t4,
          [vkh],
        );
        await rescueTx.sign();
        await rescueTx.submit();
        await confirmed(provider, rescueTx.txHash);

        const vestingUtxo = await contract.getScriptUtxo(rescueTx.txHash);
        expect(vestingUtxo).toBeDefined();
        const vDatum = decodeVestingDatum(vestingUtxo!.output.plutusData!);
        expect(vDatum.lovelaceTotal).toBe(12_000_000n);
        expect(vDatum.locker).toEqual(vDatum.beneficiary);

        // 5. Wait 3s for 2s linear vesting to complete, then Claim 100% from recovery_vesting.
        await wait(3_500);
        const b5 = await provider.get("blocks/latest");
        const t5 = Math.max(Number(b5.time) * 1000, vDatum.endTimeMs + 1_000);
        const claimTx = await contract.claimRecoveryVesting(vestingUtxo!, t5);
        await claimTx.sign();
        await claimTx.submit();
        await confirmed(provider, claimTx.txHash);
        expect(claimTx.txHash).toMatch(/^[0-9a-f]{64}$/);
      },
      180_000,
    );
  },
);
