import { describe, expect, it } from "vitest";

import {
  getBundledValidators,
  hasBundledBlueprint,
  NineElevenContract,
  VAULT_NFT_NAME_HEX,
} from "./contract.js";

const bundled = hasBundledBlueprint();

const SEED_UTXO = {
  txHash: "0000000000000000000000000000000000000000000000000000000000000000",
  outputIndex: 0,
};

const SAMPLE_VKH = "11111111111111111111111111111111111111111111111111111111";

describe("9eleven off-chain SDK", () => {
  it.runIf(bundled)(
    "bundles emergency_vault, recovery_vesting, and protocol_settings validators",
    () => {
      const v = getBundledValidators();
      expect(v.emergencyVaultMint.length).toBeGreaterThan(0);
      expect(v.emergencyVaultSpend.length).toBeGreaterThan(0);
      expect(v.recoveryVestingSpend.length).toBeGreaterThan(0);
      expect(v.protocolSettingsMint.length).toBeGreaterThan(0);
      expect(v.protocolSettingsSpend.length).toBeGreaterThan(0);
    },
  );

  it.runIf(bundled)(
    "derives deterministic preprod addresses and policy IDs for all 3 validators",
    () => {
      const contract = new NineElevenContract({
        provider: undefined as never,
        wallet: undefined as never,
        network: "preprod",
      });

      const scripts = contract.getVaultScripts(SEED_UTXO);
      expect(scripts.policyId).toMatch(/^[0-9a-f]{56}$/);
      expect(scripts.vestingScriptHash).toMatch(/^[0-9a-f]{56}$/);
      expect(scripts.vaultAddress.startsWith("addr_test")).toBe(true);
      expect(scripts.vestingAddress.startsWith("addr_test")).toBe(true);
      expect(scripts.vaultNftUnit).toBe(scripts.policyId + VAULT_NFT_NAME_HEX);

      const settings = contract.getProtocolSettingsScripts(
        SEED_UTXO,
        SAMPLE_VKH,
        SAMPLE_VKH,
        86_400_000,
      );
      expect(settings.policyId).toMatch(/^[0-9a-f]{56}$/);
      expect(settings.address.startsWith("addr_test")).toBe(true);
    },
  );
});
