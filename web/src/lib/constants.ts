import { PublicKey } from "@solana/web3.js";

export const PROGRAM_ID = new PublicKey(
  "9feSC4kjBJ877cRLiEPoLJo6huGuTAji9ktymnStgHDv"
);

export const EUROCOIN_DECIMALS = 6;
export const EUROCOIN_MULTIPLIER = 1_000_000;
export const NOMINAL_VALUE = 1_000; // EUR
export const COUPON_RATE_PERCENT = 4; // %
export const REDEMPTION_RATE_PERCENT = 7; // %

export const COUPON_LABELS = [
  "Cupón 1 · 21 abr 2026",
  "Cupón 2 · 21 abr 2027",
  "Cupón 3 · 21 abr 2028",
  "Cupón 4 · 21 abr 2029",
] as const;

export const RPC_ENDPOINT =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "http://127.0.0.1:8899";
