#!/usr/bin/env node
/**
 * MCP Server – Sistema de BonoDeuda en Solana
 *
 * Herramientas expuestas:
 *   get_bond_info          → Lee la configuración del bono on-chain
 *   get_balance            → Saldo de EuroCoin y BonoDeuda de una wallet
 *   get_coupon_status      → Qué cupones ha cobrado una wallet
 *   buy_bond               → Compra bonos con EuroCoin
 *   transfer_bond          → Transfiere bonos entre wallets (SPL directo)
 *   claim_coupon           → Cobra un cupón anual
 *   redeem_bond            → Reembolso al vencimiento
 *   mint_eurocoin          → Acuña EuroCoin (solo emisor)
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import * as anchor from "@coral-xyz/anchor";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  SYSVAR_RENT_PUBKEY,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountInstruction,
  createTransferInstruction,
  getOrCreateAssociatedTokenAccount,
  getAccount,
} from "@solana/spl-token";
import bs58 from "bs58";
import IDL from "./idl/solana_bonos.json";

// ─── CONFIGURACIÓN ────────────────────────────────────────────────────────────

const RPC_URL = process.env.SOLANA_RPC_URL ?? "http://127.0.0.1:8899";
const PROGRAM_ID = new PublicKey(
  "9feSC4kjBJ877cRLiEPoLJo6huGuTAji9ktymnStgHDv"
);
const EUROCOIN_MULTIPLIER = 1_000_000;
const COUPON_LABELS = [
  "Cupón 1 (21 abr 2026)",
  "Cupón 2 (21 abr 2027)",
  "Cupón 3 (21 abr 2028)",
  "Cupón 4 (21 abr 2029)",
] as const;

// PDAs con seeds constantes (auto-calculadas al inicio)
const [BOND_CONFIG_PDA] = PublicKey.findProgramAddressSync(
  [Buffer.from("bond_config")],
  PROGRAM_ID
);
const [EUROCOIN_MINT_PDA] = PublicKey.findProgramAddressSync(
  [Buffer.from("eurocoin_mint")],
  PROGRAM_ID
);
const [BOND_MINT_PDA] = PublicKey.findProgramAddressSync(
  [Buffer.from("bond_mint")],
  PROGRAM_ID
);
const [TREASURY_PDA] = PublicKey.findProgramAddressSync(
  [Buffer.from("treasury")],
  PROGRAM_ID
);

// ─── HELPERS ─────────────────────────────────────────────────────────────────

/**
 * Convierte una clave secreta base58 o ruta de archivo JSON en un Keypair.
 * Acepta:
 *  - base58 string (formato Phantom / Solana Playground)
 *  - JSON array string (formato solana-keygen: "[1,2,3,...]")
 */
function keypairFromInput(input: string): Keypair {
  try {
    const arr = JSON.parse(input);
    if (Array.isArray(arr)) {
      return Keypair.fromSecretKey(Uint8Array.from(arr));
    }
  } catch {
    // no es JSON array
  }
  return Keypair.fromSecretKey(bs58.decode(input));
}

function buildProgram(keypair: Keypair): anchor.Program {
  const connection = new Connection(RPC_URL, "confirmed");
  const wallet = new anchor.Wallet(keypair);
  const provider = new anchor.AnchorProvider(connection, wallet, {
    commitment: "confirmed",
  });
  return new anchor.Program(IDL as anchor.Idl, provider);
}

function buildReadonlyProgram(): anchor.Program {
  return buildProgram(Keypair.generate());
}

function deriveCouponClaimPDA(investor: PublicKey, couponIndex: number): PublicKey {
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

function deriveRedemptionRecordPDA(investor: PublicKey): PublicKey {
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

function ok(data: object): { content: Array<{ type: "text"; text: string }> } {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

function err(msg: string): {
  content: Array<{ type: "text"; text: string }>;
  isError: true;
} {
  return { content: [{ type: "text", text: `Error: ${msg}` }], isError: true };
}

// ─── SERVIDOR MCP ─────────────────────────────────────────────────────────────

const server = new McpServer({
  name: "solana-bonos",
  version: "1.0.0",
});

// ──────────────────────────────────────────────────────────────────────────────
//  HERRAMIENTA: get_bond_info
// ──────────────────────────────────────────────────────────────────────────────
server.tool(
  "get_bond_info",
  "Devuelve la configuración completa del bono: nominal, cupón, prima de reembolso, " +
    "fechas de pago, total de bonos emitidos y saldo de la tesorería.",
  {},
  async () => {
    try {
      const program = buildReadonlyProgram();
      const connection = new Connection(RPC_URL, "confirmed");

      const cfg = await program.account["bondConfig"].fetch(BOND_CONFIG_PDA);
      const treasuryBalance = await connection.getTokenAccountBalance(TREASURY_PDA);

      return ok({
        program_id: PROGRAM_ID.toBase58(),
        bond_config_pda: BOND_CONFIG_PDA.toBase58(),
        eurocoin_mint: EUROCOIN_MINT_PDA.toBase58(),
        bond_mint: BOND_MINT_PDA.toBase58(),
        treasury: TREASURY_PDA.toBase58(),
        authority: (cfg as any).authority.toBase58(),
        nominal_value: Number((cfg as any).nominalValue),
        coupon_rate_percent: Number((cfg as any).couponRateBps) / 100,
        redemption_rate_percent: Number((cfg as any).redemptionRateBps) / 100,
        emission_date: new Date(Number((cfg as any).emissionDate) * 1000).toISOString().slice(0, 10),
        maturity_date: new Date(Number((cfg as any).maturityDate) * 1000).toISOString().slice(0, 10),
        coupon_dates: (cfg as any).couponDates.map((ts: any, i: number) => ({
          label: COUPON_LABELS[i],
          date: new Date(Number(ts) * 1000).toISOString().slice(0, 10),
          amount_eur: Number((cfg as any).nominalValue) * Number((cfg as any).couponRateBps) / 10000,
        })),
        total_bonds_issued: Number((cfg as any).totalBondsIssued),
        total_eurocoin_raised_eur: Number((cfg as any).totalEurocoinRaised) / EUROCOIN_MULTIPLIER,
        treasury_balance_eur: Number(treasuryBalance.value.uiAmount),
        skip_time_checks: (cfg as any).skipTimeChecks,
        cash_flows_per_bond: {
          "2026-04-21": "+40 EUR (Cupón 1)",
          "2027-04-21": "+40 EUR (Cupón 2)",
          "2028-04-21": "+40 EUR (Cupón 3)",
          "2029-04-21": "+1110 EUR (Cupón 4 + Nominal + Prima de reembolso)",
        },
      });
    } catch (e: any) {
      return err(e.message);
    }
  }
);

// ──────────────────────────────────────────────────────────────────────────────
//  HERRAMIENTA: get_balance
// ──────────────────────────────────────────────────────────────────────────────
server.tool(
  "get_balance",
  "Devuelve el saldo de EuroCoin y BonoDeuda de una wallet. " +
    "Pasa la dirección pública (base58) de la wallet.",
  {
    wallet_address: z
      .string()
      .describe("Dirección pública (base58) de la wallet"),
  },
  async ({ wallet_address }: { wallet_address: string }) => {
    try {
      const wallet = new PublicKey(wallet_address);
      const connection = new Connection(RPC_URL, "confirmed");

      const eurocoinATA = getAssociatedTokenAddressSync(EUROCOIN_MINT_PDA, wallet);
      const bondATA = getAssociatedTokenAddressSync(BOND_MINT_PDA, wallet);

      let eurocoinBalance = 0;
      let bondBalance = 0;

      try {
        const info = await connection.getTokenAccountBalance(eurocoinATA);
        eurocoinBalance = Number(info.value.uiAmount);
      } catch {
        /* ATA no creada */
      }

      try {
        const info = await connection.getTokenAccountBalance(bondATA);
        bondBalance = Number(info.value.uiAmount);
      } catch {
        /* ATA no creada */
      }

      const solBalance = await connection.getBalance(wallet);

      return ok({
        wallet: wallet_address,
        sol_balance: solBalance / 1e9,
        eurocoin_balance_eur: eurocoinBalance,
        bond_balance: bondBalance,
        eurocoin_ata: eurocoinATA.toBase58(),
        bond_ata: bondATA.toBase58(),
      });
    } catch (e: any) {
      return err(e.message);
    }
  }
);

// ──────────────────────────────────────────────────────────────────────────────
//  HERRAMIENTA: get_coupon_status
// ──────────────────────────────────────────────────────────────────────────────
server.tool(
  "get_coupon_status",
  "Muestra cuáles de los 4 cupones anuales ha cobrado ya una wallet y si ha redimido los bonos.",
  {
    wallet_address: z
      .string()
      .describe("Dirección pública (base58) de la wallet del inversor"),
  },
  async ({ wallet_address }: { wallet_address: string }) => {
    try {
      const investor = new PublicKey(wallet_address);
      const connection = new Connection(RPC_URL, "confirmed");

      const couponDates = [
        "2026-04-21",
        "2027-04-21",
        "2028-04-21",
        "2029-04-21",
      ];

      const couponStatus = await Promise.all(
        [0, 1, 2, 3].map(async (i) => {
          const pda = deriveCouponClaimPDA(investor, i);
          const accountInfo = await connection.getAccountInfo(pda);
          if (accountInfo) {
            const program = buildReadonlyProgram();
            const claim = await program.account["couponClaim"].fetch(pda);
            return {
              index: i,
              label: COUPON_LABELS[i],
              date: couponDates[i],
              claimed: true,
              amount_eur: Number((claim as any).amountClaimed) / EUROCOIN_MULTIPLIER,
              pda: pda.toBase58(),
            };
          }
          return {
            index: i,
            label: COUPON_LABELS[i],
            date: couponDates[i],
            claimed: false,
            amount_eur: null,
            pda: pda.toBase58(),
          };
        })
      );

      const redemptionPDA = deriveRedemptionRecordPDA(investor);
      const redemptionInfo = await connection.getAccountInfo(redemptionPDA);
      let redemptionStatus = { redeemed: false, bonds_redeemed: null, amount_eur: null };

      if (redemptionInfo) {
        const program = buildReadonlyProgram();
        const rec = await program.account["redemptionRecord"].fetch(redemptionPDA);
        redemptionStatus = {
          redeemed: true,
          bonds_redeemed: Number((rec as any).bondsRedeemed),
          amount_eur: Number((rec as any).amountReceived) / EUROCOIN_MULTIPLIER,
        };
      }

      return ok({
        wallet: wallet_address,
        coupons: couponStatus,
        redemption: redemptionStatus,
      });
    } catch (e: any) {
      return err(e.message);
    }
  }
);

// ──────────────────────────────────────────────────────────────────────────────
//  HERRAMIENTA: buy_bond
// ──────────────────────────────────────────────────────────────────────────────
server.tool(
  "buy_bond",
  "Compra tokens BonoDeuda pagando bond_count × 1 000 EuroCoin. " +
    "Las cuentas ATA se crean automáticamente si no existen. " +
    "Acepta la clave secreta en base58 o como array JSON (formato solana-keygen).",
  {
    buyer_keypair: z
      .string()
      .describe("Clave secreta del comprador en base58 o array JSON"),
    bond_count: z
      .number()
      .int()
      .positive()
      .describe("Número de bonos a comprar (cada uno cuesta 1 000 EUR)"),
  },
  async ({
    buyer_keypair,
    bond_count,
  }: {
    buyer_keypair: string;
    bond_count: number;
  }) => {
    try {
      const buyer = keypairFromInput(buyer_keypair);
      const program = buildProgram(buyer);
      const connection = new Connection(RPC_URL, "confirmed");

      // Crear ATAs si no existen
      const eurocoinATA = await getOrCreateAssociatedTokenAccount(
        connection,
        buyer,
        EUROCOIN_MINT_PDA,
        buyer.publicKey
      );
      const bondATA = await getOrCreateAssociatedTokenAccount(
        connection,
        buyer,
        BOND_MINT_PDA,
        buyer.publicKey
      );

      const tx = await program.methods
        .buyBond(new anchor.BN(bond_count))
        .accounts({
          buyer: buyer.publicKey,
          buyerEurocoinAccount: eurocoinATA.address,
          buyerBondAccount: bondATA.address,
        } as any)
        .rpc();

      // Leer balances post-compra
      const newEuroBalance = await connection.getTokenAccountBalance(eurocoinATA.address);
      const newBondBalance = await connection.getTokenAccountBalance(bondATA.address);

      return ok({
        success: true,
        transaction: tx,
        buyer: buyer.publicKey.toBase58(),
        bonds_purchased: bond_count,
        eurocoin_spent_eur: bond_count * 1000,
        new_eurocoin_balance_eur: Number(newEuroBalance.value.uiAmount),
        new_bond_balance: Number(newBondBalance.value.uiAmount),
      });
    } catch (e: any) {
      return err(e.message);
    }
  }
);

// ──────────────────────────────────────────────────────────────────────────────
//  HERRAMIENTA: transfer_bond
// ──────────────────────────────────────────────────────────────────────────────
server.tool(
  "transfer_bond",
  "Transfiere tokens BonoDeuda de una wallet a otra (transferencia SPL directa). " +
    "La cuenta ATA del receptor se crea automáticamente si no existe.",
  {
    sender_keypair: z
      .string()
      .describe("Clave secreta del emisor en base58 o array JSON"),
    recipient_address: z
      .string()
      .describe("Dirección pública (base58) del receptor"),
    amount: z
      .number()
      .int()
      .positive()
      .describe("Número de tokens BonoDeuda a transferir"),
  },
  async ({
    sender_keypair,
    recipient_address,
    amount,
  }: {
    sender_keypair: string;
    recipient_address: string;
    amount: number;
  }) => {
    try {
      const sender = keypairFromInput(sender_keypair);
      const recipient = new PublicKey(recipient_address);
      const connection = new Connection(RPC_URL, "confirmed");

      const senderBondATA = getAssociatedTokenAddressSync(BOND_MINT_PDA, sender.publicKey);
      const recipientBondATA = getAssociatedTokenAddressSync(BOND_MINT_PDA, recipient);

      const tx = new Transaction();

      // Crear ATA del receptor si no existe
      const recipientATAInfo = await connection.getAccountInfo(recipientBondATA);
      if (!recipientATAInfo) {
        tx.add(
          createAssociatedTokenAccountInstruction(
            sender.publicKey,
            recipientBondATA,
            recipient,
            BOND_MINT_PDA
          )
        );
      }

      tx.add(
        createTransferInstruction(
          senderBondATA,
          recipientBondATA,
          sender.publicKey,
          amount
        )
      );

      const { blockhash } = await connection.getLatestBlockhash();
      tx.recentBlockhash = blockhash;
      tx.feePayer = sender.publicKey;
      tx.sign(sender);

      const sig = await connection.sendRawTransaction(tx.serialize());
      await connection.confirmTransaction(sig, "confirmed");

      return ok({
        success: true,
        transaction: sig,
        sender: sender.publicKey.toBase58(),
        recipient: recipient_address,
        amount_transferred: amount,
      });
    } catch (e: any) {
      return err(e.message);
    }
  }
);

// ──────────────────────────────────────────────────────────────────────────────
//  HERRAMIENTA: claim_coupon
// ──────────────────────────────────────────────────────────────────────────────
server.tool(
  "claim_coupon",
  "Cobra el cupón anual de índice coupon_index (0=2026, 1=2027, 2=2028, 3=2029). " +
    "El pago es proporcional a los bonos que posee el inversor. " +
    "Solo se puede cobrar una vez por índice.",
  {
    investor_keypair: z
      .string()
      .describe("Clave secreta del inversor en base58 o array JSON"),
    coupon_index: z
      .number()
      .int()
      .min(0)
      .max(3)
      .describe("Índice del cupón: 0=2026, 1=2027, 2=2028, 3=2029"),
  },
  async ({
    investor_keypair,
    coupon_index,
  }: {
    investor_keypair: string;
    coupon_index: number;
  }) => {
    try {
      const investor = keypairFromInput(investor_keypair);
      const program = buildProgram(investor);
      const connection = new Connection(RPC_URL, "confirmed");

      // ATA de BonoDeuda y EuroCoin del inversor
      const bondATA = getAssociatedTokenAddressSync(BOND_MINT_PDA, investor.publicKey);
      const eurocoinATA = await getOrCreateAssociatedTokenAccount(
        connection,
        investor,
        EUROCOIN_MINT_PDA,
        investor.publicKey
      );

      // Verificar que tiene bonos
      const bondBalance = await connection.getTokenAccountBalance(bondATA);
      const bondsOwned = Number(bondBalance.value.amount);
      if (bondsOwned === 0) {
        return err("No tienes tokens BonoDeuda en esta wallet");
      }

      // Derivar la PDA del coupon_claim (Anchor no la auto-resuelve)
      const couponClaimPDA = deriveCouponClaimPDA(investor.publicKey, coupon_index);

      const euroBefore = await connection.getTokenAccountBalance(eurocoinATA.address);

      const tx = await program.methods
        .claimCoupon(coupon_index)
        .accounts({
          investor: investor.publicKey,
          couponClaim: couponClaimPDA,
          investorBondAccount: bondATA,
          investorEurocoinAccount: eurocoinATA.address,
        } as any)
        .rpc();

      const euroAfter = await connection.getTokenAccountBalance(eurocoinATA.address);
      const earned =
        (Number(euroAfter.value.amount) - Number(euroBefore.value.amount)) /
        EUROCOIN_MULTIPLIER;

      return ok({
        success: true,
        transaction: tx,
        investor: investor.publicKey.toBase58(),
        coupon_index,
        coupon_label: COUPON_LABELS[coupon_index],
        bonds_owned: bondsOwned,
        coupon_earned_eur: earned,
        coupon_claim_pda: couponClaimPDA.toBase58(),
      });
    } catch (e: any) {
      return err(e.message);
    }
  }
);

// ──────────────────────────────────────────────────────────────────────────────
//  HERRAMIENTA: redeem_bond
// ──────────────────────────────────────────────────────────────────────────────
server.tool(
  "redeem_bond",
  "Reembolsa todos los BonoDeuda al vencimiento. " +
    "El inversor recibe nominal (1 000 EUR) + prima de reembolso (70 EUR) por cada bono. " +
    "El cupón final debe cobrarse con claim_coupon(3) por separado. " +
    "Los tokens BonoDeuda se queman. Solo se puede ejecutar una vez.",
  {
    investor_keypair: z
      .string()
      .describe("Clave secreta del inversor en base58 o array JSON"),
  },
  async ({ investor_keypair }: { investor_keypair: string }) => {
    try {
      const investor = keypairFromInput(investor_keypair);
      const program = buildProgram(investor);
      const connection = new Connection(RPC_URL, "confirmed");

      const bondATA = getAssociatedTokenAddressSync(BOND_MINT_PDA, investor.publicKey);
      const eurocoinATA = await getOrCreateAssociatedTokenAccount(
        connection,
        investor,
        EUROCOIN_MINT_PDA,
        investor.publicKey
      );

      const bondBalanceBefore = await connection.getTokenAccountBalance(bondATA);
      const bondsOwned = Number(bondBalanceBefore.value.amount);
      if (bondsOwned === 0) {
        return err("No tienes tokens BonoDeuda para redimir");
      }

      const euroBefore = await connection.getTokenAccountBalance(eurocoinATA.address);

      const tx = await program.methods
        .redeemBond()
        .accounts({
          investor: investor.publicKey,
          investorBondAccount: bondATA,
          investorEurocoinAccount: eurocoinATA.address,
        } as any)
        .rpc();

      const euroAfter = await connection.getTokenAccountBalance(eurocoinATA.address);
      const received =
        (Number(euroAfter.value.amount) - Number(euroBefore.value.amount)) /
        EUROCOIN_MULTIPLIER;

      return ok({
        success: true,
        transaction: tx,
        investor: investor.publicKey.toBase58(),
        bonds_redeemed: bondsOwned,
        received_eur: received,
        breakdown: {
          nominal_eur: bondsOwned * 1000,
          premium_eur: bondsOwned * 70,
          total_eur: bondsOwned * 1070,
        },
        note: "Los tokens BonoDeuda han sido quemados. Cobrar el cupón 4 (2029) con claim_coupon si no se hizo antes.",
      });
    } catch (e: any) {
      return err(e.message);
    }
  }
);

// ──────────────────────────────────────────────────────────────────────────────
//  HERRAMIENTA: mint_eurocoin
// ──────────────────────────────────────────────────────────────────────────────
server.tool(
  "mint_eurocoin",
  "Acuña EuroCoin a una wallet destinataria. Solo el emisor (authority) puede llamar esto. " +
    "Útil para distribuir EuroCoin en desarrollo y para financiar la tesorería.",
  {
    authority_keypair: z
      .string()
      .describe("Clave secreta del emisor (authority) en base58 o array JSON"),
    recipient_address: z
      .string()
      .describe(
        "Dirección pública del receptor. Usa 'treasury' para fondear la tesorería."
      ),
    amount_eur: z
      .number()
      .positive()
      .describe("Cantidad de EuroCoin a acuñar (en EUR enteros)"),
  },
  async ({
    authority_keypair,
    recipient_address,
    amount_eur,
  }: {
    authority_keypair: string;
    recipient_address: string;
    amount_eur: number;
  }) => {
    try {
      const authority = keypairFromInput(authority_keypair);
      const program = buildProgram(authority);
      const connection = new Connection(RPC_URL, "confirmed");

      // Resolver el destinatario: 'treasury' → PDA, o dirección pública
      let recipientTokenAccount: PublicKey;
      if (recipient_address.toLowerCase() === "treasury") {
        recipientTokenAccount = TREASURY_PDA;
      } else {
        const recipientPubkey = new PublicKey(recipient_address);
        recipientTokenAccount = await getOrCreateAssociatedTokenAccount(
          connection,
          authority,
          EUROCOIN_MINT_PDA,
          recipientPubkey
        ).then((a) => a.address);
      }

      const amountBase = Math.round(amount_eur * EUROCOIN_MULTIPLIER);

      const tx = await program.methods
        .mintEurocoin(new anchor.BN(amountBase))
        .accounts({
          authority: authority.publicKey,
          recipientTokenAccount,
        } as any)
        .rpc();

      const newBalance = await connection.getTokenAccountBalance(recipientTokenAccount);

      return ok({
        success: true,
        transaction: tx,
        authority: authority.publicKey.toBase58(),
        recipient_token_account: recipientTokenAccount.toBase58(),
        minted_eur: amount_eur,
        new_balance_eur: Number(newBalance.value.uiAmount),
      });
    } catch (e: any) {
      return err(e.message);
    }
  }
);

// ─── ARRANQUE ─────────────────────────────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`MCP Server solana-bonos arrancado. RPC: ${RPC_URL}`);
}

main().catch((e) => {
  console.error("Error fatal:", e);
  process.exit(1);
});
