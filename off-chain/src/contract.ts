import {
  applyParamsToScript,
  builtinByteString,
  BuiltTx,
  ConStr,
  deserializeAddress,
  deserializeDatum,
  guard,
  IFetcher,
  ISubmitter,
  mConStr,
  mConStr0,
  mConStr1,
  mConStr2,
  mConStr3,
  mint,
  NetworkInput,
  output,
  outputReference,
  type PartEntry,
  resolvePaymentKeyHash,
  resolveScriptHash,
  spend,
  stringToHex,
  TxBuilder,
  TxWallet,
  UTxO,
  validity,
  type Data,
} from "@meshsdk/core";

import { bundledBlueprint } from "./blueprint.generated.js";

/** Plutus language version compiled by Aiken. */
export const LANGUAGE_VERSION = "V3" as const;

/** Canonical Vault NFT asset name ("911_VAULT") in UTF-8 and hex. */
export const VAULT_NFT_NAME = "911_VAULT";
export const VAULT_NFT_NAME_HEX = stringToHex(VAULT_NFT_NAME);

/** Canonical Protocol Settings NFT asset name ("911_SETTINGS") in UTF-8 and hex. */
export const SETTINGS_NFT_NAME = "911_SETTINGS";
export const SETTINGS_NFT_NAME_HEX = stringToHex(SETTINGS_NFT_NAME);

/** Default cancel buffer after vesting end_time (1 day in ms, matches on-chain). */
export const DEFAULT_CANCEL_BUFFER_MS = 86_400_000;

/** Minimum lovelace kept in a continuing vault UTxO (2 ADA). */
export const MIN_VAULT_LOVELACE = 2_000_000n;

export type Blueprint = {
  validators: {
    title: string;
    compiledCode: string;
    hash?: string;
    [key: string]: unknown;
  }[];
  [key: string]: unknown;
};

export type NineElevenValidators = {
  emergencyVaultMint: string;
  emergencyVaultSpend: string;
  recoveryVestingSpend: string;
  protocolSettingsMint: string;
  protocolSettingsSpend: string;
};

export type SeedUtxo = {
  txHash: string;
  outputIndex: number;
};

export type CredentialData =
  | { type: "key"; hash: string }
  | { type: "script"; hash: string };

export type VaultStatusState =
  | { kind: "Active" }
  | { kind: "Frozen"; frozenAt: number };

export type VaultDatumState = {
  owner: CredentialData;
  guardians: string[];
  guardianThreshold: number;
  beneficiary: CredentialData;
  heartbeatIntervalMs: number;
  lastHeartbeatMs: number;
  recoveryVestingDurationMs: number;
  status: VaultStatusState;
};

export type VestingDatumState = {
  beneficiary: CredentialData;
  locker: CredentialData;
  lovelaceTotal: bigint;
  startTimeMs: number;
  endTimeMs: number;
  recoveryTimeMs: number;
};

export type VaultScripts = {
  vaultScript: string;
  policyId: string;
  vaultAddress: string;
  vaultNftUnit: string;
  vestingScript: string;
  vestingScriptHash: string;
  vestingAddress: string;
};

export type NineElevenProvider = IFetcher & ISubmitter;

export type NineElevenContractInput = {
  provider: NineElevenProvider;
  network: NetworkInput;
  wallet: TxWallet;
  blueprint?: Blueprint;
};

export function findValidator(blueprint: Blueprint, suffix: string): string {
  const validator = blueprint.validators.find(
    (v) => v.title === suffix || v.title.endsWith(`.${suffix}`),
  );
  if (!validator) {
    const known = blueprint.validators.map((v) => v.title).join(", ");
    throw new Error(
      `Validator "${suffix}" not found in blueprint. Available: ${known}`,
    );
  }
  return validator.compiledCode;
}

export function getNineElevenValidators(
  blueprint: Blueprint,
): NineElevenValidators {
  return {
    emergencyVaultMint: findValidator(blueprint, "emergency_vault.mint"),
    emergencyVaultSpend: findValidator(blueprint, "emergency_vault.spend"),
    recoveryVestingSpend: findValidator(blueprint, "recovery_vesting.spend"),
    protocolSettingsMint: findValidator(blueprint, "protocol_settings.mint"),
    protocolSettingsSpend: findValidator(blueprint, "protocol_settings.spend"),
  };
}

export { bundledBlueprint };

export function hasBundledBlueprint(): boolean {
  return bundledBlueprint !== null;
}

export function getBundledValidators(): NineElevenValidators {
  if (bundledBlueprint === null) {
    throw new Error(
      "No blueprint was bundled into this build. Run `just build-on-chain` first.",
    );
  }
  return getNineElevenValidators(bundledBlueprint);
}

// ==================== PLUTUS DATA ENCODERS / DECODERS =======================

export function encodeCredential(cred: CredentialData): Data {
  return cred.type === "key"
    ? mConStr0([cred.hash])
    : mConStr1([cred.hash]);
}

export function encodeVaultStatus(status: VaultStatusState): Data {
  return status.kind === "Active"
    ? mConStr0([])
    : mConStr1([status.frozenAt]);
}

export function encodeVaultDatum(d: VaultDatumState): Data {
  return mConStr0([
    encodeCredential(d.owner),
    d.guardians,
    d.guardianThreshold,
    encodeCredential(d.beneficiary),
    d.heartbeatIntervalMs,
    d.lastHeartbeatMs,
    d.recoveryVestingDurationMs,
    encodeVaultStatus(d.status),
  ]);
}

export function encodeVestingDatum(v: VestingDatumState): Data {
  return mConStr0([
    encodeCredential(v.beneficiary),
    encodeCredential(v.locker),
    [mConStr0(["", "", Number(v.lovelaceTotal)])],
    v.startTimeMs,
    v.endTimeMs,
    v.recoveryTimeMs,
  ]);
}

function decodeCredential(raw: ConStr): CredentialData {
  const hash = (raw.fields[0] as { bytes: string }).bytes;
  return Number(raw.constructor) === 0
    ? { type: "key", hash }
    : { type: "script", hash };
}

export function decodeVaultDatum(plutusDataHex: string): VaultDatumState {
  const raw = deserializeDatum<ConStr>(plutusDataHex);
  const f = raw.fields;
  const owner = decodeCredential(f[0] as ConStr);
  const guardians = ((f[1] as { list: { bytes: string }[] }).list ?? []).map(
    (g) => g.bytes,
  );
  const guardianThreshold = Number((f[2] as { int: number | bigint }).int);
  const beneficiary = decodeCredential(f[3] as ConStr);
  const heartbeatIntervalMs = Number((f[4] as { int: number | bigint }).int);
  const lastHeartbeatMs = Number((f[5] as { int: number | bigint }).int);
  const recoveryVestingDurationMs = Number(
    (f[6] as { int: number | bigint }).int,
  );
  const statusRaw = f[7] as ConStr;
  const status: VaultStatusState =
    Number(statusRaw.constructor) === 0
      ? { kind: "Active" }
      : {
          kind: "Frozen",
          frozenAt: Number((statusRaw.fields[0] as { int: number | bigint }).int),
        };
  return {
    owner,
    guardians,
    guardianThreshold,
    beneficiary,
    heartbeatIntervalMs,
    lastHeartbeatMs,
    recoveryVestingDurationMs,
    status,
  };
}

export function decodeVestingDatum(plutusDataHex: string): VestingDatumState {
  const raw = deserializeDatum<ConStr>(plutusDataHex);
  const f = raw.fields;
  const beneficiary = decodeCredential(f[0] as ConStr);
  const locker = decodeCredential(f[1] as ConStr);
  const assetsList = (f[2] as { list: ConStr[] }).list ?? [];
  const firstAsset = assetsList[0];
  const lovelaceTotal = firstAsset
    ? BigInt((firstAsset.fields[2] as { int: number | bigint }).int)
    : 0n;
  return {
    beneficiary,
    locker,
    lovelaceTotal,
    startTimeMs: Number((f[3] as { int: number | bigint }).int),
    endTimeMs: Number((f[4] as { int: number | bigint }).int),
    recoveryTimeMs: Number((f[5] as { int: number | bigint }).int),
  };
}

export function getUtxoLovelace(utxo: UTxO): bigint {
  const entry = utxo.output.amount.find((a) => a.unit === "lovelace");
  return entry ? BigInt(entry.quantity) : 0n;
}

// ==================== NINE ELEVEN CONTRACT SDK ==============================

export type CreateVaultParams = {
  /** Initial lovelace to deposit into the emergency vault (minimum 2 ADA). */
  depositLovelace: bigint;
  /** Distinct guardian payment key hashes (56-char hex). */
  guardians: string[];
  /** Number of distinct guardians required for unfreeze & frozen rescue. */
  guardianThreshold: number;
  /** Recovery beneficiary address (bech32) or payment key hash. */
  beneficiaryAddress: string;
  /** Maximum ms between owner heartbeats before Dead-Man's Switch triggers. */
  heartbeatIntervalMs: number;
  /** Linear vesting duration (ms) applied to rescued funds. */
  recoveryVestingDurationMs: number;
  /** Current POSIX timestamp in ms (recorded as initial `last_heartbeat`). */
  nowMs?: number;
};

export class NineElevenContract {
  private readonly provider: NineElevenProvider;
  private readonly wallet: TxWallet;
  private readonly builder: TxBuilder;
  private readonly validators: NineElevenValidators;

  constructor(input: NineElevenContractInput) {
    this.provider = input.provider;
    this.wallet = input.wallet;
    this.builder = new TxBuilder({
      network: input.network,
      provider: input.provider,
    });
    this.validators = input.blueprint
      ? getNineElevenValidators(input.blueprint)
      : getBundledValidators();
  }

  /** Unparameterized `recovery_vesting` script (ContractsLibrary Linear Vesting). */
  getRecoveryVestingScript(): {
    code: string;
    hash: string;
    address: string;
  } {
    const code = this.validators.recoveryVestingSpend;
    const address = this.builder.scriptAddress({
      code,
      version: LANGUAGE_VERSION,
    });
    const hash = deserializeAddress(address).scriptHash;
    return { code, hash, address };
  }

  /** Derive the parameterized `emergency_vault` script, policyId, and addresses. */
  getVaultScripts(seedUtxo: SeedUtxo): VaultScripts {
    const vesting = this.getRecoveryVestingScript();
    const vaultScript = applyParamsToScript(
      this.validators.emergencyVaultMint,
      [
        outputReference(seedUtxo.txHash, seedUtxo.outputIndex),
        builtinByteString(vesting.hash),
      ],
      "JSON",
    );
    const policyId = resolveScriptHash(vaultScript, LANGUAGE_VERSION);
    const vaultAddress = this.builder.scriptAddress({
      code: vaultScript,
      version: LANGUAGE_VERSION,
    });
    return {
      vaultScript,
      policyId,
      vaultAddress,
      vaultNftUnit: policyId + VAULT_NFT_NAME_HEX,
      vestingScript: vesting.code,
      vestingScriptHash: vesting.hash,
      vestingAddress: vesting.address,
    };
  }

  /** Derive the parameterized `protocol_settings` script (ContractsLibrary Settings). */
  getProtocolSettingsScripts(
    seedUtxo: SeedUtxo,
    proposeAuthVkh: string,
    applyAuthVkh: string,
    applyDelayMs: number,
  ): { script: string; policyId: string; address: string; nftUnit: string } {
    const script = applyParamsToScript(
      this.validators.protocolSettingsMint,
      [
        outputReference(seedUtxo.txHash, seedUtxo.outputIndex),
        { constructor: 0, fields: [builtinByteString(proposeAuthVkh)] },
        { constructor: 0, fields: [builtinByteString(applyAuthVkh)] },
        { int: applyDelayMs },
      ],
      "JSON",
    );
    const policyId = resolveScriptHash(script, LANGUAGE_VERSION);
    const address = this.builder.scriptAddress({
      code: script,
      version: LANGUAGE_VERSION,
    });
    return {
      script,
      policyId,
      address,
      nftUnit: policyId + SETTINGS_NFT_NAME_HEX,
    };
  }

  /**
   * Create a new 9eleven Emergency Vault:
   * Consumes a seed UTxO, mints 1 one-shot `911_VAULT` NFT, and locks initial
   * ADA with an inline `VaultDatum` at the vault script address.
   */
  createVault = async (
    params: CreateVaultParams,
  ): Promise<{ built: BuiltTx; seedUtxo: SeedUtxo; scripts: VaultScripts }> => {
    const { utxos, changeAddress } = await this.builder.readPayer(this.wallet);
    const seed = utxos[0];
    if (!seed) throw new Error("No UTxOs found in wallet to seed the vault");

    const ownerVkh = resolvePaymentKeyHash(changeAddress);
    const beneficiaryVkh = params.beneficiaryAddress.startsWith("addr")
      ? resolvePaymentKeyHash(params.beneficiaryAddress)
      : params.beneficiaryAddress;

    const seedUtxo: SeedUtxo = {
      txHash: seed.txHash,
      outputIndex: seed.outputIndex,
    };
    const scripts = this.getVaultScripts(seedUtxo);
    const nowMs = params.nowMs ?? Date.now();

    const datum: VaultDatumState = {
      owner: { type: "key", hash: ownerVkh },
      guardians: params.guardians,
      guardianThreshold: params.guardianThreshold,
      beneficiary: { type: "key", hash: beneficiaryVkh },
      heartbeatIntervalMs: params.heartbeatIntervalMs,
      lastHeartbeatMs: nowMs,
      recoveryVestingDurationMs: params.recoveryVestingDurationMs,
      status: { kind: "Active" },
    };

    const built = await this.builder.build(
      [
        spend.pubKey({ utxo: seed, label: "seed" }),
        mint.plutus({
          script: { code: scripts.vaultScript, version: LANGUAGE_VERSION },
          redeemer: { data: mConStr0([0]) },
          assets: { [VAULT_NFT_NAME_HEX]: 1n },
        }),
        output({
          address: scripts.vaultAddress,
          value: {
            lovelace: params.depositLovelace,
            [scripts.vaultNftUnit]: 1n,
          },
          datum: { type: "inline", data: encodeVaultDatum(datum) },
          label: "vault",
        }),
      ],
      { payer: this.wallet },
    );

    return { built, seedUtxo, scripts };
  };

  /**
   * Owner Heartbeat Check-in: proves liveness, updates `last_heartbeat`, and
   * optionally tops up the vault balance.
   */
  heartbeat = async (
    vaultUtxo: UTxO,
    seedUtxo: SeedUtxo,
    nowMs: number,
    topUpLovelace = 0n,
  ): Promise<BuiltTx> => {
    const scripts = this.getVaultScripts(seedUtxo);
    const datum = decodeVaultDatum(vaultUtxo.output.plutusData!);
    const currentLovelace = getUtxoLovelace(vaultUtxo);
    const updatedDatum: VaultDatumState = {
      ...datum,
      lastHeartbeatMs: nowMs,
    };

    return this.builder.build(
      [
        spend.plutus({
          utxo: vaultUtxo,
          script: { code: scripts.vaultScript, version: LANGUAGE_VERSION },
          redeemer: { data: mConStr0([0]) },
          label: "vaultIn",
        }),
        output({
          address: scripts.vaultAddress,
          value: {
            lovelace: currentLovelace + topUpLovelace,
            [scripts.vaultNftUnit]: 1n,
          },
          datum: { type: "inline", data: encodeVaultDatum(updatedDatum) },
          label: "vaultOut",
        }),
        guard.pubKey({ keyHash: datum.owner.hash }),
        validity({ from: nowMs, until: nowMs + 300_000 }),
      ],
      { payer: this.wallet },
    );
  };

  /**
   * Owner normal withdrawal while vault is `Active`.
   */
  withdraw = async (
    vaultUtxo: UTxO,
    seedUtxo: SeedUtxo,
    withdrawLovelace: bigint,
  ): Promise<BuiltTx> => {
    const scripts = this.getVaultScripts(seedUtxo);
    const datum = decodeVaultDatum(vaultUtxo.output.plutusData!);
    const currentLovelace = getUtxoLovelace(vaultUtxo);
    const remaining = currentLovelace - withdrawLovelace;
    if (remaining < MIN_VAULT_LOVELACE) {
      throw new Error(
        `Remaining vault balance (${remaining}) must be at least ${MIN_VAULT_LOVELACE} lovelace`,
      );
    }

    return this.builder.build(
      [
        spend.plutus({
          utxo: vaultUtxo,
          script: { code: scripts.vaultScript, version: LANGUAGE_VERSION },
          redeemer: { data: mConStr1([0]) },
          label: "vaultIn",
        }),
        output({
          address: scripts.vaultAddress,
          value: {
            lovelace: remaining,
            [scripts.vaultNftUnit]: 1n,
          },
          datum: { type: "inline", data: encodeVaultDatum(datum) },
          label: "vaultOut",
        }),
        guard.pubKey({ keyHash: datum.owner.hash }),
      ],
      { payer: this.wallet },
    );
  };

  /**
   * Trigger 911 Emergency Freeze (Circuit-Breaker):
   * Any single guardian (1-of-N) OR the owner freezes the vault immediately.
   * 100% of vault funds remain locked on-chain.
   */
  trigger911Freeze = async (
    vaultUtxo: UTxO,
    seedUtxo: SeedUtxo,
    nowMs: number,
    signerVkh: string,
  ): Promise<BuiltTx> => {
    const scripts = this.getVaultScripts(seedUtxo);
    const datum = decodeVaultDatum(vaultUtxo.output.plutusData!);
    const currentLovelace = getUtxoLovelace(vaultUtxo);
    const frozenDatum: VaultDatumState = {
      ...datum,
      status: { kind: "Frozen", frozenAt: nowMs },
    };

    return this.builder.build(
      [
        spend.plutus({
          utxo: vaultUtxo,
          script: { code: scripts.vaultScript, version: LANGUAGE_VERSION },
          redeemer: { data: mConStr2([0]) },
          label: "vaultIn",
        }),
        output({
          address: scripts.vaultAddress,
          value: {
            lovelace: currentLovelace,
            [scripts.vaultNftUnit]: 1n,
          },
          datum: { type: "inline", data: encodeVaultDatum(frozenDatum) },
          label: "vaultOut",
        }),
        guard.pubKey({ keyHash: signerVkh }),
        validity({ from: nowMs, until: nowMs + 300_000 }),
      ],
      { payer: this.wallet },
    );
  };

  /**
   * Unfreeze a Frozen vault: requires owner + guardian_threshold distinct guardians.
   */
  unfreeze = async (
    vaultUtxo: UTxO,
    seedUtxo: SeedUtxo,
    nowMs: number,
    guardianSigners: string[],
  ): Promise<BuiltTx> => {
    const scripts = this.getVaultScripts(seedUtxo);
    const datum = decodeVaultDatum(vaultUtxo.output.plutusData!);
    const currentLovelace = getUtxoLovelace(vaultUtxo);
    const activeDatum: VaultDatumState = {
      ...datum,
      lastHeartbeatMs: nowMs,
      status: { kind: "Active" },
    };

    return this.builder.build(
      [
        spend.plutus({
          utxo: vaultUtxo,
          script: { code: scripts.vaultScript, version: LANGUAGE_VERSION },
          redeemer: { data: mConStr3([0]) },
          label: "vaultIn",
        }),
        output({
          address: scripts.vaultAddress,
          value: {
            lovelace: currentLovelace,
            [scripts.vaultNftUnit]: 1n,
          },
          datum: { type: "inline", data: encodeVaultDatum(activeDatum) },
          label: "vaultOut",
        }),
        guard.pubKey({ keyHash: datum.owner.hash }),
        ...guardianSigners.map((keyHash) => guard.pubKey({ keyHash })),
        validity({ from: nowMs, until: nowMs + 300_000 }),
      ],
      { payer: this.wallet },
    );
  };

  /**
   * Execute 911 Rescue: burns the Vault NFT and locks rescued ADA into
   * `recovery_vesting` (`ContractsLibrary` Linear Vesting) with inline `VestingDatum`.
   */
  executeRescue = async (
    vaultUtxo: UTxO,
    seedUtxo: SeedUtxo,
    nowMs: number,
    signerVkhs: string[],
  ): Promise<BuiltTx> => {
    const scripts = this.getVaultScripts(seedUtxo);
    const datum = decodeVaultDatum(vaultUtxo.output.plutusData!);
    const rescuedLovelace = getUtxoLovelace(vaultUtxo);

    const startTimeMs = nowMs + 1_000;
    const endTimeMs = startTimeMs + datum.recoveryVestingDurationMs;
    const vestingDatum: VestingDatumState = {
      beneficiary: datum.beneficiary,
      locker: datum.beneficiary,
      lovelaceTotal: rescuedLovelace,
      startTimeMs,
      endTimeMs,
      recoveryTimeMs: endTimeMs + DEFAULT_CANCEL_BUFFER_MS,
    };

    return this.builder.build(
      [
        spend.plutus({
          utxo: vaultUtxo,
          script: { code: scripts.vaultScript, version: LANGUAGE_VERSION },
          redeemer: { data: mConStr(4, [0]) },
          label: "vaultIn",
        }),
        mint.plutus({
          script: { code: scripts.vaultScript, version: LANGUAGE_VERSION },
          redeemer: { data: mConStr1([]) },
          assets: { [VAULT_NFT_NAME_HEX]: -1n },
        }),
        output({
          address: scripts.vestingAddress,
          value: { lovelace: rescuedLovelace },
          datum: { type: "inline", data: encodeVestingDatum(vestingDatum) },
          label: "recoveryVesting",
        }),
        ...signerVkhs.map((keyHash) => guard.pubKey({ keyHash })),
        validity({ from: nowMs, until: nowMs + 300_000 }),
      ],
      { payer: this.wallet },
    );
  };

  /**
   * Claim vested ADA from `recovery_vesting` (ContractsLibrary Linear Vesting).
   * If `nowMs >= endTimeMs`, claims 100% with no continuation output needed;
   * otherwise preserves the unvested remainder in a clean continuing output.
   */
  claimRecoveryVesting = async (
    vestingUtxo: UTxO,
    nowMs: number,
  ): Promise<BuiltTx> => {
    const vesting = this.getRecoveryVestingScript();
    const vDatum = decodeVestingDatum(vestingUtxo.output.plutusData!);
    const currentLovelace = getUtxoLovelace(vestingUtxo);

    const vested =
      nowMs <= vDatum.startTimeMs
        ? 0n
        : nowMs >= vDatum.endTimeMs
          ? vDatum.lovelaceTotal
          : (vDatum.lovelaceTotal * BigInt(nowMs - vDatum.startTimeMs)) /
            BigInt(vDatum.endTimeMs - vDatum.startTimeMs);

    const requiredRemainder = vDatum.lovelaceTotal - vested;
    const actions: PartEntry[] = [
      spend.plutus({
        utxo: vestingUtxo,
        script: { code: vesting.code, version: LANGUAGE_VERSION },
        redeemer: { data: mConStr0([]) },
        label: "vestingIn",
      }),
    ];

    if (nowMs < vDatum.endTimeMs) {
      const contLovelace =
        requiredRemainder > MIN_VAULT_LOVELACE
          ? requiredRemainder
          : MIN_VAULT_LOVELACE;
      if (contLovelace >= currentLovelace) {
        throw new Error("Nothing claimable yet (vested amount below min-ADA)");
      }
      actions.push(
        output({
          address: vestingUtxo.output.address,
          value: { lovelace: contLovelace },
          datum: { type: "inline", data: encodeVestingDatum(vDatum) },
          label: "vestingCont",
        }),
      );
    }

    actions.push(
      guard.pubKey({ keyHash: vDatum.beneficiary.hash }),
      validity({ from: nowMs, until: nowMs + 300_000 }),
    );

    return this.builder.build(actions, { payer: this.wallet });
  };

  /**
   * Cleanly close an `Active` vault and burn its `911_VAULT` NFT.
   */
  closeVault = async (vaultUtxo: UTxO, seedUtxo: SeedUtxo): Promise<BuiltTx> => {
    const scripts = this.getVaultScripts(seedUtxo);
    const datum = decodeVaultDatum(vaultUtxo.output.plutusData!);

    return this.builder.build(
      [
        spend.plutus({
          utxo: vaultUtxo,
          script: { code: scripts.vaultScript, version: LANGUAGE_VERSION },
          redeemer: { data: mConStr(5, []) },
          label: "vaultIn",
        }),
        mint.plutus({
          script: { code: scripts.vaultScript, version: LANGUAGE_VERSION },
          redeemer: { data: mConStr1([]) },
          assets: { [VAULT_NFT_NAME_HEX]: -1n },
        }),
        guard.pubKey({ keyHash: datum.owner.hash }),
      ],
      { payer: this.wallet },
    );
  };

  /**
   * Initialize the on-chain `protocol_settings` UTxO (`ContractsLibrary` Settings)
   * with a one-shot `911_SETTINGS` NFT and initial `ProtocolConfig`.
   */
  createProtocolSettings = async (params: {
    minHeartbeatMs: number;
    maxGuardians: number;
    globalPause?: boolean;
    applyDelayMs?: number;
  }): Promise<{
    built: BuiltTx;
    seedUtxo: SeedUtxo;
    policyId: string;
    address: string;
    nftUnit: string;
  }> => {
    const { utxos, changeAddress } = await this.builder.readPayer(this.wallet);
    const seed = utxos[0];
    if (!seed) throw new Error("No UTxOs found in wallet to seed protocol_settings");

    const adminVkh = resolvePaymentKeyHash(changeAddress);
    const seedUtxo: SeedUtxo = {
      txHash: seed.txHash,
      outputIndex: seed.outputIndex,
    };
    const applyDelayMs = params.applyDelayMs ?? 3_600_000;
    const settings = this.getProtocolSettingsScripts(
      seedUtxo,
      adminVkh,
      adminVkh,
      applyDelayMs,
    );

    const configData = mConStr0([
      params.minHeartbeatMs,
      params.maxGuardians,
      params.globalPause ? mConStr1([]) : mConStr0([]),
    ]);
    const settingsDatum = mConStr0([configData, mConStr1([]), mConStr1([])]);

    const built = await this.builder.build(
      [
        spend.pubKey({ utxo: seed, label: "settingsSeed" }),
        mint.plutus({
          script: { code: settings.script, version: LANGUAGE_VERSION },
          redeemer: { data: mConStr0([0]) },
          assets: { [SETTINGS_NFT_NAME_HEX]: 1n },
        }),
        output({
          address: settings.address,
          value: { lovelace: 2_000_000n, [settings.nftUnit]: 1n },
          datum: { type: "inline", data: settingsDatum },
          label: "protocolSettings",
        }),
        guard.pubKey({ keyHash: adminVkh }),
      ],
      { payer: this.wallet },
    );

    return {
      built,
      seedUtxo,
      policyId: settings.policyId,
      address: settings.address,
      nftUnit: settings.nftUnit,
    };
  };

  /** Find the script UTxO carrying an inline datum from a confirmed tx. */
  getScriptUtxo = async (txHash: string): Promise<UTxO | undefined> => {
    const utxos = await this.provider.fetchUTxOs(txHash);
    return utxos.find((u) => u.output.plutusData !== undefined);
  };
}
