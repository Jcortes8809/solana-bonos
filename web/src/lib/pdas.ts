import { PublicKey } from "@solana/web3.js";
import { PROGRAM_ID } from "./constants";

export const [BOND_CONFIG_PDA] = PublicKey.findProgramAddressSync(
  [Buffer.from("bond_config")],
  PROGRAM_ID
);

export const [EUROCOIN_MINT_PDA] = PublicKey.findProgramAddressSync(
  [Buffer.from("eurocoin_mint")],
  PROGRAM_ID
);

export const [BOND_MINT_PDA] = PublicKey.findProgramAddressSync(
  [Buffer.from("bond_mint")],
  PROGRAM_ID
);

export const [TREASURY_PDA] = PublicKey.findProgramAddressSync(
  [Buffer.from("treasury")],
  PROGRAM_ID
);

/** PDA de cupón cobrado. Anchor no la auto-resuelve (seed incluye arg de instrucción). */
export function deriveCouponClaimPDA(
  investor: PublicKey,
  couponIndex: number
): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("coupon_claim"),
      BOND_CONFIG_PDA.toBuffer(),
      investor.toBuffer(),
      Buffer.from([couponIndex]),
    ],
    PROGRAM_ID
  );
  return pda;
}

/** PDA del registro de reembolso. Anchor la auto-resuelve en redeem_bond. */
export function deriveRedemptionRecordPDA(investor: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("redemption"),
      BOND_CONFIG_PDA.toBuffer(),
      investor.toBuffer(),
    ],
    PROGRAM_ID
  );
  return pda;
}
