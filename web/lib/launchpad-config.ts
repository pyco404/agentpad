import type { PublicKey } from "@solana/web3.js";
import { AGENT_REWARDS_WALLET, LAUNCH_FEE_LAMPORTS, LAUNCH_FEE_RECIPIENT, PLATFORM_WALLET, isAgpadMint } from "./launchpad-fees";
import type { FeeSplit, LaunchpadConfig } from "./launchpad";

/** Every launch except AGPAD's: all creator fees to the agent reward wallet. */
export const LAUNCH_FEE_SPLIT: FeeSplit = { agents: 100, platform: 0 };
/** AGPAD itself: 80% to the deployer (platform) wallet, 20% to agent rewards. */
export const AGPAD_FEE_SPLIT: FeeSplit = { agents: 20, platform: 80 };

export const launchConfig: LaunchpadConfig = {
  launchFeeLamports: LAUNCH_FEE_LAMPORTS,
  launchFeeRecipient: LAUNCH_FEE_RECIPIENT,
  minimumUsd: 20,
  feeSplit: LAUNCH_FEE_SPLIT,
  launcherShare: 0,
  perTokenCap: null,
  agpMultiplier: 1.3,
  launchMultiplier: 1,
  maxImageBytes: 2_000_000,
  agentsEnabled: true,
};

/** The creator fee recipients locked on chain at launch. Pump refuses a 0% shareholder, so an unpaid wallet is left out. */
export function feeWalletsFor(agpad: boolean): { address: string; shareBps: number }[] {
  return agpad
    ? [{ address: PLATFORM_WALLET, shareBps: 8000 }, { address: AGENT_REWARDS_WALLET, shareBps: 2000 }]
    : [{ address: AGENT_REWARDS_WALLET, shareBps: 10_000 }];
}

export const feeSplitFor = (mint: PublicKey | string): FeeSplit => isAgpadMint(mint) ? AGPAD_FEE_SPLIT : LAUNCH_FEE_SPLIT;
