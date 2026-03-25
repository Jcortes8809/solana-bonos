#!/usr/bin/env node
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var import_mcp = require("@modelcontextprotocol/sdk/server/mcp.js");
var import_stdio = require("@modelcontextprotocol/sdk/server/stdio.js");
var import_zod = require("zod");
var anchor = __toESM(require("@coral-xyz/anchor"));
var import_web3 = require("@solana/web3.js");
var import_spl_token = require("@solana/spl-token");
var import_bs58 = __toESM(require("bs58"));
var import_solana_bonos = __toESM(require("./idl/solana_bonos.json"));
const RPC_URL = process.env.SOLANA_RPC_URL ?? "http://127.0.0.1:8899";
const PROGRAM_ID = new import_web3.PublicKey(
  "9feSC4kjBJ877cRLiEPoLJo6huGuTAji9ktymnStgHDv"
);
const EUROCOIN_MULTIPLIER = 1e6;
const COUPON_LABELS = [
  "Cup\xF3n 1 (21 abr 2026)",
  "Cup\xF3n 2 (21 abr 2027)",
  "Cup\xF3n 3 (21 abr 2028)",
  "Cup\xF3n 4 (21 abr 2029)"
];
const [BOND_CONFIG_PDA] = import_web3.PublicKey.findProgramAddressSync(
  [Buffer.from("bond_config")],
  PROGRAM_ID
);
const [EUROCOIN_MINT_PDA] = import_web3.PublicKey.findProgramAddressSync(
  [Buffer.from("eurocoin_mint")],
  PROGRAM_ID
);
const [BOND_MINT_PDA] = import_web3.PublicKey.findProgramAddressSync(
  [Buffer.from("bond_mint")],
  PROGRAM_ID
);
const [TREASURY_PDA] = import_web3.PublicKey.findProgramAddressSync(
  [Buffer.from("treasury")],
  PROGRAM_ID
);
function keypairFromInput(input) {
  try {
    const arr = JSON.parse(input);
    if (Array.isArray(arr)) {
      return import_web3.Keypair.fromSecretKey(Uint8Array.from(arr));
    }
  } catch {
  }
  return import_web3.Keypair.fromSecretKey(import_bs58.default.decode(input));
}
function buildProgram(keypair) {
  const connection = new import_web3.Connection(RPC_URL, "confirmed");
  const wallet = new anchor.Wallet(keypair);
  const provider = new anchor.AnchorProvider(connection, wallet, {
    commitment: "confirmed"
  });
  return new anchor.Program(import_solana_bonos.default, provider);
}
function buildReadonlyProgram() {
  return buildProgram(import_web3.Keypair.generate());
}
function deriveCouponClaimPDA(investor, couponIndex) {
  const [pda] = import_web3.PublicKey.findProgramAddressSync(
    [
      Buffer.from("coupon_claim"),
      BOND_CONFIG_PDA.toBuffer(),
      investor.toBuffer(),
      Buffer.from([couponIndex])
    ],
    PROGRAM_ID
  );
  return pda;
}
function deriveRedemptionRecordPDA(investor) {
  const [pda] = import_web3.PublicKey.findProgramAddressSync(
    [
      Buffer.from("redemption"),
      BOND_CONFIG_PDA.toBuffer(),
      investor.toBuffer()
    ],
    PROGRAM_ID
  );
  return pda;
}
function ok(data) {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}
function err(msg) {
  return { content: [{ type: "text", text: `Error: ${msg}` }], isError: true };
}
const server = new import_mcp.McpServer({
  name: "solana-bonos",
  version: "1.0.0"
});
server.tool(
  "get_bond_info",
  "Devuelve la configuraci\xF3n completa del bono: nominal, cup\xF3n, prima de reembolso, fechas de pago, total de bonos emitidos y saldo de la tesorer\xEDa.",
  {},
  async () => {
    try {
      const program = buildReadonlyProgram();
      const connection = new import_web3.Connection(RPC_URL, "confirmed");
      const cfg = await program.account["bondConfig"].fetch(BOND_CONFIG_PDA);
      const treasuryBalance = await connection.getTokenAccountBalance(TREASURY_PDA);
      return ok({
        program_id: PROGRAM_ID.toBase58(),
        bond_config_pda: BOND_CONFIG_PDA.toBase58(),
        eurocoin_mint: EUROCOIN_MINT_PDA.toBase58(),
        bond_mint: BOND_MINT_PDA.toBase58(),
        treasury: TREASURY_PDA.toBase58(),
        authority: cfg.authority.toBase58(),
        nominal_value: Number(cfg.nominalValue),
        coupon_rate_percent: Number(cfg.couponRateBps) / 100,
        redemption_rate_percent: Number(cfg.redemptionRateBps) / 100,
        emission_date: new Date(Number(cfg.emissionDate) * 1e3).toISOString().slice(0, 10),
        maturity_date: new Date(Number(cfg.maturityDate) * 1e3).toISOString().slice(0, 10),
        coupon_dates: cfg.couponDates.map((ts, i) => ({
          label: COUPON_LABELS[i],
          date: new Date(Number(ts) * 1e3).toISOString().slice(0, 10),
          amount_eur: Number(cfg.nominalValue) * Number(cfg.couponRateBps) / 1e4
        })),
        total_bonds_issued: Number(cfg.totalBondsIssued),
        total_eurocoin_raised_eur: Number(cfg.totalEurocoinRaised) / EUROCOIN_MULTIPLIER,
        treasury_balance_eur: Number(treasuryBalance.value.uiAmount),
        skip_time_checks: cfg.skipTimeChecks,
        cash_flows_per_bond: {
          "2026-04-21": "+40 EUR (Cup\xF3n 1)",
          "2027-04-21": "+40 EUR (Cup\xF3n 2)",
          "2028-04-21": "+40 EUR (Cup\xF3n 3)",
          "2029-04-21": "+1110 EUR (Cup\xF3n 4 + Nominal + Prima de reembolso)"
        }
      });
    } catch (e) {
      return err(e.message);
    }
  }
);
server.tool(
  "get_balance",
  "Devuelve el saldo de EuroCoin y BonoDeuda de una wallet. Pasa la direcci\xF3n p\xFAblica (base58) de la wallet.",
  {
    wallet_address: import_zod.z.string().describe("Direcci\xF3n p\xFAblica (base58) de la wallet")
  },
  async ({ wallet_address }) => {
    try {
      const wallet = new import_web3.PublicKey(wallet_address);
      const connection = new import_web3.Connection(RPC_URL, "confirmed");
      const eurocoinATA = (0, import_spl_token.getAssociatedTokenAddressSync)(EUROCOIN_MINT_PDA, wallet);
      const bondATA = (0, import_spl_token.getAssociatedTokenAddressSync)(BOND_MINT_PDA, wallet);
      let eurocoinBalance = 0;
      let bondBalance = 0;
      try {
        const info = await connection.getTokenAccountBalance(eurocoinATA);
        eurocoinBalance = Number(info.value.uiAmount);
      } catch {
      }
      try {
        const info = await connection.getTokenAccountBalance(bondATA);
        bondBalance = Number(info.value.uiAmount);
      } catch {
      }
      const solBalance = await connection.getBalance(wallet);
      return ok({
        wallet: wallet_address,
        sol_balance: solBalance / 1e9,
        eurocoin_balance_eur: eurocoinBalance,
        bond_balance: bondBalance,
        eurocoin_ata: eurocoinATA.toBase58(),
        bond_ata: bondATA.toBase58()
      });
    } catch (e) {
      return err(e.message);
    }
  }
);
server.tool(
  "get_coupon_status",
  "Muestra cu\xE1les de los 4 cupones anuales ha cobrado ya una wallet y si ha redimido los bonos.",
  {
    wallet_address: import_zod.z.string().describe("Direcci\xF3n p\xFAblica (base58) de la wallet del inversor")
  },
  async ({ wallet_address }) => {
    try {
      const investor = new import_web3.PublicKey(wallet_address);
      const connection = new import_web3.Connection(RPC_URL, "confirmed");
      const couponDates = [
        "2026-04-21",
        "2027-04-21",
        "2028-04-21",
        "2029-04-21"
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
              amount_eur: Number(claim.amountClaimed) / EUROCOIN_MULTIPLIER,
              pda: pda.toBase58()
            };
          }
          return {
            index: i,
            label: COUPON_LABELS[i],
            date: couponDates[i],
            claimed: false,
            amount_eur: null,
            pda: pda.toBase58()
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
          bonds_redeemed: Number(rec.bondsRedeemed),
          amount_eur: Number(rec.amountReceived) / EUROCOIN_MULTIPLIER
        };
      }
      return ok({
        wallet: wallet_address,
        coupons: couponStatus,
        redemption: redemptionStatus
      });
    } catch (e) {
      return err(e.message);
    }
  }
);
server.tool(
  "buy_bond",
  "Compra tokens BonoDeuda pagando bond_count \xD7 1 000 EuroCoin. Las cuentas ATA se crean autom\xE1ticamente si no existen. Acepta la clave secreta en base58 o como array JSON (formato solana-keygen).",
  {
    buyer_keypair: import_zod.z.string().describe("Clave secreta del comprador en base58 o array JSON"),
    bond_count: import_zod.z.number().int().positive().describe("N\xFAmero de bonos a comprar (cada uno cuesta 1 000 EUR)")
  },
  async ({
    buyer_keypair,
    bond_count
  }) => {
    try {
      const buyer = keypairFromInput(buyer_keypair);
      const program = buildProgram(buyer);
      const connection = new import_web3.Connection(RPC_URL, "confirmed");
      const eurocoinATA = await (0, import_spl_token.getOrCreateAssociatedTokenAccount)(
        connection,
        buyer,
        EUROCOIN_MINT_PDA,
        buyer.publicKey
      );
      const bondATA = await (0, import_spl_token.getOrCreateAssociatedTokenAccount)(
        connection,
        buyer,
        BOND_MINT_PDA,
        buyer.publicKey
      );
      const tx = await program.methods.buyBond(new anchor.BN(bond_count)).accounts({
        buyer: buyer.publicKey,
        buyerEurocoinAccount: eurocoinATA.address,
        buyerBondAccount: bondATA.address
      }).rpc();
      const newEuroBalance = await connection.getTokenAccountBalance(eurocoinATA.address);
      const newBondBalance = await connection.getTokenAccountBalance(bondATA.address);
      return ok({
        success: true,
        transaction: tx,
        buyer: buyer.publicKey.toBase58(),
        bonds_purchased: bond_count,
        eurocoin_spent_eur: bond_count * 1e3,
        new_eurocoin_balance_eur: Number(newEuroBalance.value.uiAmount),
        new_bond_balance: Number(newBondBalance.value.uiAmount)
      });
    } catch (e) {
      return err(e.message);
    }
  }
);
server.tool(
  "transfer_bond",
  "Transfiere tokens BonoDeuda de una wallet a otra (transferencia SPL directa). La cuenta ATA del receptor se crea autom\xE1ticamente si no existe.",
  {
    sender_keypair: import_zod.z.string().describe("Clave secreta del emisor en base58 o array JSON"),
    recipient_address: import_zod.z.string().describe("Direcci\xF3n p\xFAblica (base58) del receptor"),
    amount: import_zod.z.number().int().positive().describe("N\xFAmero de tokens BonoDeuda a transferir")
  },
  async ({
    sender_keypair,
    recipient_address,
    amount
  }) => {
    try {
      const sender = keypairFromInput(sender_keypair);
      const recipient = new import_web3.PublicKey(recipient_address);
      const connection = new import_web3.Connection(RPC_URL, "confirmed");
      const senderBondATA = (0, import_spl_token.getAssociatedTokenAddressSync)(BOND_MINT_PDA, sender.publicKey);
      const recipientBondATA = (0, import_spl_token.getAssociatedTokenAddressSync)(BOND_MINT_PDA, recipient);
      const tx = new import_web3.Transaction();
      const recipientATAInfo = await connection.getAccountInfo(recipientBondATA);
      if (!recipientATAInfo) {
        tx.add(
          (0, import_spl_token.createAssociatedTokenAccountInstruction)(
            sender.publicKey,
            recipientBondATA,
            recipient,
            BOND_MINT_PDA
          )
        );
      }
      tx.add(
        (0, import_spl_token.createTransferInstruction)(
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
        amount_transferred: amount
      });
    } catch (e) {
      return err(e.message);
    }
  }
);
server.tool(
  "claim_coupon",
  "Cobra el cup\xF3n anual de \xEDndice coupon_index (0=2026, 1=2027, 2=2028, 3=2029). El pago es proporcional a los bonos que posee el inversor. Solo se puede cobrar una vez por \xEDndice.",
  {
    investor_keypair: import_zod.z.string().describe("Clave secreta del inversor en base58 o array JSON"),
    coupon_index: import_zod.z.number().int().min(0).max(3).describe("\xCDndice del cup\xF3n: 0=2026, 1=2027, 2=2028, 3=2029")
  },
  async ({
    investor_keypair,
    coupon_index
  }) => {
    try {
      const investor = keypairFromInput(investor_keypair);
      const program = buildProgram(investor);
      const connection = new import_web3.Connection(RPC_URL, "confirmed");
      const bondATA = (0, import_spl_token.getAssociatedTokenAddressSync)(BOND_MINT_PDA, investor.publicKey);
      const eurocoinATA = await (0, import_spl_token.getOrCreateAssociatedTokenAccount)(
        connection,
        investor,
        EUROCOIN_MINT_PDA,
        investor.publicKey
      );
      const bondBalance = await connection.getTokenAccountBalance(bondATA);
      const bondsOwned = Number(bondBalance.value.amount);
      if (bondsOwned === 0) {
        return err("No tienes tokens BonoDeuda en esta wallet");
      }
      const couponClaimPDA = deriveCouponClaimPDA(investor.publicKey, coupon_index);
      const euroBefore = await connection.getTokenAccountBalance(eurocoinATA.address);
      const tx = await program.methods.claimCoupon(coupon_index).accounts({
        investor: investor.publicKey,
        couponClaim: couponClaimPDA,
        investorBondAccount: bondATA,
        investorEurocoinAccount: eurocoinATA.address
      }).rpc();
      const euroAfter = await connection.getTokenAccountBalance(eurocoinATA.address);
      const earned = (Number(euroAfter.value.amount) - Number(euroBefore.value.amount)) / EUROCOIN_MULTIPLIER;
      return ok({
        success: true,
        transaction: tx,
        investor: investor.publicKey.toBase58(),
        coupon_index,
        coupon_label: COUPON_LABELS[coupon_index],
        bonds_owned: bondsOwned,
        coupon_earned_eur: earned,
        coupon_claim_pda: couponClaimPDA.toBase58()
      });
    } catch (e) {
      return err(e.message);
    }
  }
);
server.tool(
  "redeem_bond",
  "Reembolsa todos los BonoDeuda al vencimiento. El inversor recibe nominal (1 000 EUR) + prima de reembolso (70 EUR) por cada bono. El cup\xF3n final debe cobrarse con claim_coupon(3) por separado. Los tokens BonoDeuda se queman. Solo se puede ejecutar una vez.",
  {
    investor_keypair: import_zod.z.string().describe("Clave secreta del inversor en base58 o array JSON")
  },
  async ({ investor_keypair }) => {
    try {
      const investor = keypairFromInput(investor_keypair);
      const program = buildProgram(investor);
      const connection = new import_web3.Connection(RPC_URL, "confirmed");
      const bondATA = (0, import_spl_token.getAssociatedTokenAddressSync)(BOND_MINT_PDA, investor.publicKey);
      const eurocoinATA = await (0, import_spl_token.getOrCreateAssociatedTokenAccount)(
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
      const tx = await program.methods.redeemBond().accounts({
        investor: investor.publicKey,
        investorBondAccount: bondATA,
        investorEurocoinAccount: eurocoinATA.address
      }).rpc();
      const euroAfter = await connection.getTokenAccountBalance(eurocoinATA.address);
      const received = (Number(euroAfter.value.amount) - Number(euroBefore.value.amount)) / EUROCOIN_MULTIPLIER;
      return ok({
        success: true,
        transaction: tx,
        investor: investor.publicKey.toBase58(),
        bonds_redeemed: bondsOwned,
        received_eur: received,
        breakdown: {
          nominal_eur: bondsOwned * 1e3,
          premium_eur: bondsOwned * 70,
          total_eur: bondsOwned * 1070
        },
        note: "Los tokens BonoDeuda han sido quemados. Cobrar el cup\xF3n 4 (2029) con claim_coupon si no se hizo antes."
      });
    } catch (e) {
      return err(e.message);
    }
  }
);
server.tool(
  "mint_eurocoin",
  "Acu\xF1a EuroCoin a una wallet destinataria. Solo el emisor (authority) puede llamar esto. \xDAtil para distribuir EuroCoin en desarrollo y para financiar la tesorer\xEDa.",
  {
    authority_keypair: import_zod.z.string().describe("Clave secreta del emisor (authority) en base58 o array JSON"),
    recipient_address: import_zod.z.string().describe(
      "Direcci\xF3n p\xFAblica del receptor. Usa 'treasury' para fondear la tesorer\xEDa."
    ),
    amount_eur: import_zod.z.number().positive().describe("Cantidad de EuroCoin a acu\xF1ar (en EUR enteros)")
  },
  async ({
    authority_keypair,
    recipient_address,
    amount_eur
  }) => {
    try {
      const authority = keypairFromInput(authority_keypair);
      const program = buildProgram(authority);
      const connection = new import_web3.Connection(RPC_URL, "confirmed");
      let recipientTokenAccount;
      if (recipient_address.toLowerCase() === "treasury") {
        recipientTokenAccount = TREASURY_PDA;
      } else {
        const recipientPubkey = new import_web3.PublicKey(recipient_address);
        recipientTokenAccount = await (0, import_spl_token.getOrCreateAssociatedTokenAccount)(
          connection,
          authority,
          EUROCOIN_MINT_PDA,
          recipientPubkey
        ).then((a) => a.address);
      }
      const amountBase = Math.round(amount_eur * EUROCOIN_MULTIPLIER);
      const tx = await program.methods.mintEurocoin(new anchor.BN(amountBase)).accounts({
        authority: authority.publicKey,
        recipientTokenAccount
      }).rpc();
      const newBalance = await connection.getTokenAccountBalance(recipientTokenAccount);
      return ok({
        success: true,
        transaction: tx,
        authority: authority.publicKey.toBase58(),
        recipient_token_account: recipientTokenAccount.toBase58(),
        minted_eur: amount_eur,
        new_balance_eur: Number(newBalance.value.uiAmount)
      });
    } catch (e) {
      return err(e.message);
    }
  }
);
async function main() {
  const transport = new import_stdio.StdioServerTransport();
  await server.connect(transport);
  console.error(`MCP Server solana-bonos arrancado. RPC: ${RPC_URL}`);
}
main().catch((e) => {
  console.error("Error fatal:", e);
  process.exit(1);
});
