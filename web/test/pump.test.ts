import { afterEach, describe, expect, it, vi } from "vitest";
import { ComputeBudgetInstruction, Keypair, PublicKey, SystemInstruction, SystemProgram, VersionedTransaction } from "@solana/web3.js";
import { solToLamports } from "../lib/launchpad-validation";
import { compileLaunch, launchInstructions } from "../lib/pump-transaction";
import { verifyFeeSharing, verifySignedLaunch } from "../lib/pump-verification";
import { AGENT_REWARDS_WALLET, LAUNCH_FEE_LAMPORTS, LAUNCH_FEE_RECIPIENT, PLATFORM_WALLET } from "../lib/launchpad-fees";
import { feeWalletsFor } from "../lib/launchpad-config";
import { LaunchStore } from "../lib/launchpad-store";
import { pump } from "../lib/pump-sdk";
import type { LaunchForm } from "../lib/launchpad";
import { globalFixture, sharedTable } from "./pump-fixture";

async function fixture(initialBuySol = "0", agpad = false) {
  const user = Keypair.generate();
  const mint = Keypair.generate();
  const global = globalFixture();
  const form: LaunchForm = { name: "A".repeat(32), ticker: "ABCDEFGHIJ", description: "Test", image: "", links: {}, creator: user.publicKey.toBase58(), initialBuySol };
  const instructions = await launchInstructions({ form, mint: mint.publicKey, uri: "https://ipfs.io/ipfs/Qm" + "a".repeat(44), global, feeConfig: null, agpad });
  // A shared table is built for a different wallet/mint. A per-test table of
  // the real launch's dynamic PDAs would hide an oversized production packet.
  const table = await sharedTable(global);
  const transaction = compileLaunch({ instructions, user: user.publicKey, mint, blockhash: Keypair.generate().publicKey.toBase58(), lookupTable: table });
  return { user, mint, form, instructions, transaction, table };
}

describe("Pump launch transaction", () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  it.each(["0", "0.1"])("fits the network packet limit with a %s SOL buy and pays the launch fee to agent rewards", async (amount) => {
    const { instructions, transaction, user, mint } = await fixture(amount);
    expect(transaction.serialize().length).toBeLessThanOrEqual(1232);
    const transfer = SystemInstruction.decodeTransfer(instructions.at(-1)!);
    expect(transfer.fromPubkey.equals(user.publicKey)).toBe(true);
    expect(transfer.toPubkey.toBase58()).toBe(LAUNCH_FEE_RECIPIENT);
    expect(LAUNCH_FEE_RECIPIENT).toBe(AGENT_REWARDS_WALLET);
    expect(transfer.lamports).toBe(50_000_000n);
    expect(transfer.lamports).toBe(BigInt(LAUNCH_FEE_LAMPORTS));
    expect(instructions[4]!.programId.equals(pump.PUMP_FEE_PROGRAM_ID)).toBe(true);
    if (amount !== "0") {
      const buy = instructions.at(-2)!;
      expect(buy.programId.equals(pump.PUMP_PROGRAM_ID)).toBe(true);
      expect(buy.data.readBigUInt64LE(16)).toBe(100_000_000n);
      expect(buy.keys.some((key) => key.pubkey.equals(pump.creatorVaultPda(pump.feeSharingConfigPda(mint.publicKey))))).toBe(true);
    }
  });
  it.each(["0", "0.1"])("launches AGPAD with a %s SOL buy: 80/20 to the deployer and agent rewards, no launch fee, within the packet limit", async (amount) => {
    const { instructions, transaction } = await fixture(amount, true);
    expect(transaction.serialize().length).toBeLessThanOrEqual(1232);
    expect(instructions.some((i) => i.programId.equals(SystemProgram.programId))).toBe(false);
    expect(feeWalletsFor(true)).toEqual([{ address: PLATFORM_WALLET, shareBps: 8000 }, { address: AGENT_REWARDS_WALLET, shareBps: 2000 }]);
    expect(feeWalletsFor(false)).toEqual([{ address: AGENT_REWARDS_WALLET, shareBps: 10_000 }]);
  });
  it("pays a 0.0003 SOL priority fee, so a busy network does not drop the launch", async () => {
    const { instructions } = await fixture();
    const { units } = ComputeBudgetInstruction.decodeSetComputeUnitLimit(instructions[0]!);
    const { microLamports } = ComputeBudgetInstruction.decodeSetComputeUnitPrice(instructions[1]!);
    expect(units * Number(microLamports) / 1e6).toBe(300_000);
  });
  it("requires wallet and mint signatures and rejects changed instructions", async () => {
    const { transaction, user } = await fixture();
    const prepared = Buffer.from(transaction.serialize()).toString("base64");
    expect(() => verifySignedLaunch(prepared, prepared)).toThrow("signature");
    transaction.sign([user]);
    const signed = Buffer.from(transaction.serialize()).toString("base64");
    expect(verifySignedLaunch(prepared, signed).serialize()).toEqual(transaction.serialize());
    const changed = VersionedTransaction.deserialize(transaction.serialize());
    changed.message.recentBlockhash = Keypair.generate().publicKey.toBase58();
    changed.sign([user]);
    expect(() => verifySignedLaunch(prepared, Buffer.from(changed.serialize()).toString("base64"))).toThrow("changed");
  });
  it("verifies the exact fee recipients and lock, irrespective of shareholder ordering", () => {
    const mint = Keypair.generate().publicKey;
    const config = { mint, version: 2, status: { active: {} }, admin: PublicKey.default, adminRevoked: true, shareholders: feeWalletsFor(false).map((wallet) => ({ address: new PublicKey(wallet.address), shareBps: wallet.shareBps })).reverse() };
    expect(() => verifyFeeSharing(config, mint)).not.toThrow();
    expect(() => verifyFeeSharing({ ...config, adminRevoked: false }, mint)).toThrow("locked");
    expect(() => verifyFeeSharing({ ...config, shareholders: [{ address: Keypair.generate().publicKey, shareBps: 10_000 }] }, mint)).toThrow();
    expect(() => verifyFeeSharing(config, Keypair.generate().publicKey)).toThrow();
    expect(() => verifyFeeSharing({ ...config, status: { paused: {} } }, mint)).toThrow("not active");
  });
  it("holds AGPAD's mint to the 80/20 split and every other mint to 100% agent rewards", () => {
    const agpad = Keypair.generate().publicKey;
    const other = Keypair.generate().publicKey;
    vi.stubEnv("NEXT_PUBLIC_AGP_MINT", agpad.toBase58());
    const config = (mint: PublicKey, agpadSplit: boolean) => ({ mint, version: 2, status: { active: {} }, admin: PublicKey.default, adminRevoked: true,
      shareholders: feeWalletsFor(agpadSplit).map((wallet) => ({ address: new PublicKey(wallet.address), shareBps: wallet.shareBps })) });
    expect(() => verifyFeeSharing(config(agpad, true), agpad)).not.toThrow();
    expect(() => verifyFeeSharing(config(agpad, false), agpad)).toThrow();
    expect(() => verifyFeeSharing(config(other, false), other)).not.toThrow();
    // A launch that copies AGPAD's split is not AGPAD, and is not in the game.
    expect(() => verifyFeeSharing(config(other, true), other)).toThrow();
  });
  it("keeps launch IDs and mint addresses unique in durable storage", async () => {
    const store = new LaunchStore(":memory:");
    const { form } = await fixture();
    const record = { id: crypto.randomUUID(), owner: form.creator, createdAt: Date.now(), form, mint: Keypair.generate().publicKey.toBase58(), uri: "ipfs://metadata", imageUrl: "ipfs://image", transaction: "prepared", lastValidBlockHeight: 100, signature: null, signed: null, confirmed: false, failure: null };
    store.reserve(record.id, record.owner);
    expect(() => store.reserve(record.id, record.owner)).toThrow("already");
    store.insert(record);
    expect(store.get(record.id)).toEqual(record);
    expect(() => store.insert(record)).toThrow();
    expect(() => store.insert({ ...record, id: crypto.randomUUID() })).toThrow();
    store.db.close();
  });
});

describe("Exact SOL amounts", () => {
  it.each([["", 0], ["0.1", 100_000_000], ["0.000000001", 1], ["1.123456789", 1_123_456_789]])("parses %s", (input, expected) => expect(solToLamports(String(input))).toBe(expected));
  it.each(["-1", "NaN", "1e9", "0.0000000001", "1.2.3", "99999999999999999999"])("rejects %s", (input) => expect(() => solToLamports(input)).toThrow());
});
