/**
 * Utilidades Solana para uso exclusivo en el servidor (API Routes).
 * No importar desde componentes cliente.
 */
import * as anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";

/**
 * Extrae un mensaje de error legible de excepciones de Anchor/web3.js.
 * Hay una incompatibilidad entre Anchor 0.32 y web3.js 1.98.x donde
 * SendTransactionError puede mostrar "Unknown action 'undefined'" en lugar
 * del error real. Esta función recupera el mensaje útil.
 */
export function extractAnchorError(err: unknown): string {
  if (!err || typeof err !== "object") return String(err);
  const e = err as Record<string, unknown>;

  // Nuevo formato web3.js 1.98+: transactionMessage tiene el error real
  if (typeof e.transactionMessage === "string" && e.transactionMessage) {
    const logs = Array.isArray(e.transactionLogs) ? e.transactionLogs as string[] : [];
    const programLog = logs.find((l) => l.includes("Program log:") && (l.includes("Error") || l.includes("error") || l.includes("AnchorError")));
    if (programLog) return programLog.replace("Program log: ", "");
    return e.transactionMessage;
  }

  // Anchor captura el error y lo re-envuelve con constructor antiguo:
  // SendTransactionError(message, logs) → message se pierde, pero
  // el error original suele estar en la causa o en el log
  const msg = typeof e.message === "string" ? e.message : "";

  // Si el mensaje ya es útil (no es el genérico de versión rota), usarlo
  if (msg && !msg.startsWith("Unknown action") && !msg.startsWith("failed to send")) {
    return msg;
  }

  // Intentar obtener logs del error original
  const logs = Array.isArray(e.logs) ? e.logs as string[]
    : Array.isArray(e.transactionLogs) ? e.transactionLogs as string[]
    : [];
  const programLog = logs.find((l) => l.includes("Program log:") && (l.includes("Error") || l.includes("AnchorError")));
  if (programLog) return programLog.replace("Program log: ", "");

  // Error: 0x1 → custom program error code
  if (typeof e.code === "number") return `Error del programa: código ${e.code}`;

  return msg || String(err);
}
import IDL from "./solana_bonos.json";

const RPC =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL ??
  process.env.NEXT_PUBLIC_SOLANA_RPC ??
  "http://127.0.0.1:8899";

export function getConnection(): Connection {
  return new Connection(RPC, "confirmed");
}

/** Keypair admin (deployer del programa — tiene autoridad sobre mint_eurocoin) */
export function getAdminKeypair(): Keypair {
  const raw = process.env.ADMIN_KEYPAIR;
  if (!raw) throw new Error("ADMIN_KEYPAIR no definido en .env.local");
  const arr = JSON.parse(raw) as number[];
  return Keypair.fromSecretKey(Uint8Array.from(arr));
}

/** Reconstruye un Keypair desde el formato "[1,2,...,64]" guardado en sesión */
export function keypairFromSessionKey(privateKeyJson: string): Keypair {
  const arr = JSON.parse(privateKeyJson) as number[];
  return Keypair.fromSecretKey(Uint8Array.from(arr));
}

function buildProvider(connection: Connection, keypair: Keypair) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const wallet: any = {
    publicKey: keypair.publicKey,
    payer: keypair,
    signTransaction: async <T extends anchor.web3.Transaction | anchor.web3.VersionedTransaction>(tx: T) => {
      if (tx instanceof anchor.web3.Transaction) tx.partialSign(keypair);
      return tx;
    },
    signAllTransactions: async <T extends anchor.web3.Transaction | anchor.web3.VersionedTransaction>(txs: T[]) => {
      txs.forEach((tx) => {
        if (tx instanceof anchor.web3.Transaction) tx.partialSign(keypair);
      });
      return txs;
    },
  };
  return new anchor.AnchorProvider(connection, wallet, { commitment: "confirmed" });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function buildProgram(connection: Connection, keypair: Keypair): any {
  const provider = buildProvider(connection, keypair);
  return new anchor.Program(IDL as anchor.Idl, provider);
}

/** Programa de solo lectura (para consultar cuentas sin firmar) */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function buildReadOnlyProgram(connection: Connection): any {
  const dummy = Keypair.generate();
  return buildProgram(connection, dummy);
}

// PDAs precalculadas
const PROGRAM_ID = new PublicKey(
  (IDL as { address: string }).address
);

export const BOND_CONFIG_PDA = PublicKey.findProgramAddressSync(
  [Buffer.from("bond_config")],
  PROGRAM_ID
)[0];

export const EUROCOIN_MINT_PDA = PublicKey.findProgramAddressSync(
  [Buffer.from("eurocoin_mint")],
  PROGRAM_ID
)[0];

export const BOND_MINT_PDA = PublicKey.findProgramAddressSync(
  [Buffer.from("bond_mint")],
  PROGRAM_ID
)[0];

export const TREASURY_PDA = PublicKey.findProgramAddressSync(
  [Buffer.from("treasury")],
  PROGRAM_ID
)[0];

export function deriveCouponClaimPDA(
  investorPubkey: PublicKey,
  couponIndex: number
): PublicKey {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from("coupon_claim"),
      BOND_CONFIG_PDA.toBuffer(),
      investorPubkey.toBuffer(),
      Buffer.from([couponIndex]),
    ],
    PROGRAM_ID
  )[0];
}

export function deriveRedemptionRecordPDA(investorPubkey: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from("redemption"),
      BOND_CONFIG_PDA.toBuffer(),
      investorPubkey.toBuffer(),
    ],
    PROGRAM_ID
  )[0];
}
