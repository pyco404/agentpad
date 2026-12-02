import { Keypair, PublicKey } from "@solana/web3.js";

/** Mandatory per-token anti-spam fee, separate from buys and network fees. AGPAD's own launch is exempt. */
export const LAUNCH_FEE_LAMPORTS = 50_000_000;

/**
 * Receiving addresses must be supplied explicitly; no fallback wallets.
 *
 * The platform wallet is agentpad's deployer: it launches AGPAD and takes 80% of AGPAD's
 * creator fees. The agent reward wallet takes the other 20% of AGPAD's, all of every
 * other launch's creator fees, and every other launch's launch fee.
 */
export const PLATFORM_WALLET = process.env.PUMP_PLATFORM_WALLET?.trim() ?? "";
export const AGENT_REWARDS_WALLET = process.env.PUMP_AGENT_REWARDS_WALLET?.trim() ?? "";
export const LAUNCH_FEE_RECIPIENT = AGENT_REWARDS_WALLET;

export function feeWalletsReady(): boolean {
  try {
    if (!PLATFORM_WALLET || !AGENT_REWARDS_WALLET) return false;
    const platform = new PublicKey(PLATFORM_WALLET);
    const agents = new PublicKey(AGENT_REWARDS_WALLET);
    return PublicKey.isOnCurve(platform.toBytes()) && PublicKey.isOnCurve(agents.toBytes()) && !platform.equals(agents);
  } catch { return false; }
}

/**
 * AGPAD's own mint: the published address once it has launched, otherwise the reserved
 * keypair's address. Only the deployer launching ticker AGPAD is given the reserved mint
 * (launchpad-server's mintForLaunch), so no other launch can land on this address.
 */
export function agpadMint(): string {
  const published = process.env.NEXT_PUBLIC_AGP_MINT?.trim();
  if (published) return published;
  const secret = process.env.GAMINE_LAUNCH_MINT_SECRET;
  if (!secret) return "";
  try { return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(secret))).publicKey.toBase58(); } catch { return ""; }
}

export function isAgpadMint(mint: PublicKey | string): boolean {
  const agpad = agpadMint();
  return agpad !== "" && agpad === (typeof mint === "string" ? mint : mint.toBase58());
}
