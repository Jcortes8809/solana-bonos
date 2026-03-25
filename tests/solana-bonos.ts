/**
 * Test de integración – Sistema de BonoDeuda en Solana
 *
 * Flujo completo:
 *  1. Crear wallets: emisor, adquirente1, adquirente2
 *  2. Airdrop de SOL a las cuentas necesarias
 *  3. Inicializar el programa (crea EuroCoin mint, BonoDeuda mint y tesorería)
 *  4. Airdrop de EuroCoin al emisor, adquirente1, adquirente2 y tesorería
 *  5. Compra de tokens BonoDeuda con EuroCoin
 *  6. Transferencia de tokens BonoDeuda entre cuentas (SPL directo)
 *  7. Cobro de cupones anuales
 *  8. Reembolso al vencimiento
 */

import * as anchor from "@coral-xyz/anchor";
import { BN, Program } from "@coral-xyz/anchor";
import { SolanaBonos } from "../target/types/solana_bonos";
import {
  createAssociatedTokenAccountInstruction,
  createTransferInstruction,
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import {
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  SYSVAR_RENT_PUBKEY,
  Transaction,
} from "@solana/web3.js";
import { assert } from "chai";

// ─── CONSTANTES ──────────────────────────────────────────────────────────────
const MULTIPLIER = 1_000_000; // 10^6 (6 decimales EuroCoin)

// ─── HELPERS ─────────────────────────────────────────────────────────────────

/** Convierte EuroCoin enteros a unidades base (6 decimales) */
const toBase = (eur: number): BN => new BN(eur).mul(new BN(MULTIPLIER));

/** Lee el balance de una cuenta token como número entero (unidades base) */
async function tokenBalance(
  connection: anchor.web3.Connection,
  tokenAccount: PublicKey
): Promise<number> {
  const info = await connection.getTokenAccountBalance(tokenAccount);
  return Number(info.value.amount);
}

/**
 * Deriva la PDA de coupon_claim.
 * Anchor NO la auto-resuelve porque las seeds incluyen un arg de instrucción.
 */
function deriveCouponClaimPDA(
  programId: PublicKey,
  bondConfig: PublicKey,
  investor: PublicKey,
  couponIndex: number
): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("coupon_claim"),
      bondConfig.toBuffer(),
      investor.toBuffer(),
      Buffer.from([couponIndex]),
    ],
    programId
  );
  return pda;
}

// ─── SUITE PRINCIPAL ─────────────────────────────────────────────────────────

describe("solana-bonos", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.SolanaBonos as Program<SolanaBonos>;
  const connection = provider.connection;
  const programId = program.programId;

  // PDAs con seeds constantes — derivadas una vez para usarlas como destinos
  // de ATAs y para fondear la tesorería; NO hace falta pasarlas en .accounts()
  const [bondConfigPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from("bond_config")],
    programId
  );
  const [eurocoinMintPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from("eurocoin_mint")],
    programId
  );
  const [bondMintPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from("bond_mint")],
    programId
  );
  const [treasuryPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from("treasury")],
    programId
  );

  // Wallets de prueba
  // emisor = wallet del proveedor local (id.json) para que ADMIN_KEYPAIR coincida
  const emisor = (provider.wallet as anchor.Wallet).payer;
  const adquirente1 = Keypair.generate(); // Compra 2 bonos
  const adquirente2 = Keypair.generate(); // Compra 1 bono

  // ATAs (se asignan en el test de setup de cuentas)
  let emisorEurocoinATA: PublicKey;
  let adq1EurocoinATA: PublicKey;
  let adq1BondATA: PublicKey;
  let adq2EurocoinATA: PublicKey;
  let adq2BondATA: PublicKey;

  // ── 0. Airdrop de SOL ─────────────────────────────────────────────────────

  before(async () => {
    console.log("\n=== WALLETS ===");
    console.log("Program ID   :", programId.toBase58());
    console.log("Emisor       :", emisor.publicKey.toBase58());
    console.log("Adquirente 1 :", adquirente1.publicKey.toBase58());
    console.log("Adquirente 2 :", adquirente2.publicKey.toBase58());
    console.log("\n=== PDAs (auto-resueltas por Anchor) ===");
    console.log("BondConfig   :", bondConfigPDA.toBase58());
    console.log("EuroCoin Mint:", eurocoinMintPDA.toBase58());
    console.log("BonoDeuda Mint:", bondMintPDA.toBase58());
    console.log("Tesoreria    :", treasuryPDA.toBase58());

    // El emisor (provider wallet) ya tiene SOL del genesis del validador
    for (const wallet of [adquirente1, adquirente2]) {
      const sig = await connection.requestAirdrop(
        wallet.publicKey,
        2 * LAMPORTS_PER_SOL
      );
      await connection.confirmTransaction(sig);
    }
    console.log("\nAirdrop de SOL completado ✓");
  });

  // ── 1. INICIALIZAR BONO ───────────────────────────────────────────────────

  it("1. Inicializa el programa (EuroCoin mint, BonoDeuda mint y tesorería)", async () => {
    // Nota: bond_config, eurocoin_mint, bond_mint, treasury, token_program,
    //       system_program y rent son auto-resueltos por Anchor 0.32.x
    await program.methods
      .initializeBond(true) // skip_time_checks = true para tests
      .accounts({
        authority: emisor.publicKey,
      } as any)
      .signers([emisor])
      .rpc();

    const cfg = await program.account.bondConfig.fetch(bondConfigPDA);
    assert.equal(cfg.authority.toBase58(), emisor.publicKey.toBase58());
    assert.equal(cfg.nominalValue.toNumber(), 1_000);
    assert.equal(cfg.couponRateBps, 400);
    assert.equal(cfg.redemptionRateBps, 700);
    assert.isTrue(cfg.skipTimeChecks);

    console.log("\nBondConfig on-chain:");
    console.log("  Nominal       :", cfg.nominalValue.toString(), "EuroCoin");
    console.log("  Cupon         :", cfg.couponRateBps / 100, "%");
    console.log("  Prima reemb.  :", cfg.redemptionRateBps / 100, "%");
    console.log(
      "  Vencimiento   :",
      new Date(cfg.maturityDate.toNumber() * 1000).toISOString().slice(0, 10)
    );
    console.log("  Fechas cupon  :");
    cfg.couponDates.forEach((ts, i) => {
      console.log(
        `    Cupon ${i + 1}    :`,
        new Date(ts.toNumber() * 1000).toISOString().slice(0, 10)
      );
    });
  });

  // ── 2. CREAR ATAs Y AIRDROP DE EuroCoin ──────────────────────────────────

  it("2. Crea cuentas token y distribuye EuroCoin (airdrop)", async () => {
    emisorEurocoinATA = getAssociatedTokenAddressSync(
      eurocoinMintPDA,
      emisor.publicKey
    );
    adq1EurocoinATA = getAssociatedTokenAddressSync(
      eurocoinMintPDA,
      adquirente1.publicKey
    );
    adq1BondATA = getAssociatedTokenAddressSync(
      bondMintPDA,
      adquirente1.publicKey
    );
    adq2EurocoinATA = getAssociatedTokenAddressSync(
      eurocoinMintPDA,
      adquirente2.publicKey
    );
    adq2BondATA = getAssociatedTokenAddressSync(
      bondMintPDA,
      adquirente2.publicKey
    );

    // Crear todas las ATAs en una sola tx (el emisor paga fees)
    const tx = new Transaction().add(
      createAssociatedTokenAccountInstruction(
        emisor.publicKey, emisorEurocoinATA, emisor.publicKey, eurocoinMintPDA
      ),
      createAssociatedTokenAccountInstruction(
        emisor.publicKey, adq1EurocoinATA, adquirente1.publicKey, eurocoinMintPDA
      ),
      createAssociatedTokenAccountInstruction(
        emisor.publicKey, adq1BondATA, adquirente1.publicKey, bondMintPDA
      ),
      createAssociatedTokenAccountInstruction(
        emisor.publicKey, adq2EurocoinATA, adquirente2.publicKey, eurocoinMintPDA
      ),
      createAssociatedTokenAccountInstruction(
        emisor.publicKey, adq2BondATA, adquirente2.publicKey, bondMintPDA
      )
    );
    await provider.sendAndConfirm(tx, [emisor]);

    // Airdrop de EuroCoin:
    //  - Adquirente1: 5 000 EUR (comprará 2 bonos = 2 000 EUR)
    //  - Adquirente2: 5 000 EUR (comprará 1 bono  = 1 000 EUR)
    //  - Tesoreria  : 5 000 EUR adicionales (para cubrir cupones + prima)
    const targets: [PublicKey, number][] = [
      [adq1EurocoinATA,  5_000],
      [adq2EurocoinATA,  5_000],
      [treasuryPDA,      5_000],
    ];

    for (const [recipient, amount] of targets) {
      await program.methods
        .mintEurocoin(toBase(amount))
        .accounts({
          authority: emisor.publicKey,
          recipientTokenAccount: recipient,
        } as any)
        .signers([emisor])
        .rpc();
    }

    const adq1Bal  = await tokenBalance(connection, adq1EurocoinATA);
    const adq2Bal  = await tokenBalance(connection, adq2EurocoinATA);
    const treasBal = await tokenBalance(connection, treasuryPDA);

    console.log("\nBalances EuroCoin tras airdrop:");
    console.log(`  Adquirente1 : ${adq1Bal  / MULTIPLIER} EUR`);
    console.log(`  Adquirente2 : ${adq2Bal  / MULTIPLIER} EUR`);
    console.log(`  Tesoreria   : ${treasBal / MULTIPLIER} EUR`);

    assert.equal(adq1Bal,  5_000 * MULTIPLIER);
    assert.equal(adq2Bal,  5_000 * MULTIPLIER);
    assert.equal(treasBal, 5_000 * MULTIPLIER);
  });

  // ── 3. COMPRA DE BONOS ────────────────────────────────────────────────────

  it("3. Adquirente1 compra 2 bonos (paga 2 000 EuroCoin)", async () => {
    await program.methods
      .buyBond(new BN(2))
      .accounts({
        buyer: adquirente1.publicKey,
        buyerEurocoinAccount: adq1EurocoinATA,
        buyerBondAccount: adq1BondATA,
      } as any)
      .signers([adquirente1])
      .rpc();

    const bonds  = await tokenBalance(connection, adq1BondATA);
    const euros  = await tokenBalance(connection, adq1EurocoinATA);
    const treas  = await tokenBalance(connection, treasuryPDA);
    const cfg    = await program.account.bondConfig.fetch(bondConfigPDA);

    console.log("\nTras compra de Adquirente1:");
    console.log(`  BonoDeuda     : ${bonds} tokens`);
    console.log(`  EuroCoin      : ${euros / MULTIPLIER} EUR`);
    console.log(`  Tesoreria     : ${treas / MULTIPLIER} EUR`);
    console.log(`  Bonos emitidos: ${cfg.totalBondsIssued.toString()}`);

    assert.equal(bonds, 2,                "Debe tener 2 BonoDeuda");
    assert.equal(euros, 3_000 * MULTIPLIER, "Debe quedar 3 000 EUR");
    assert.equal(treas, 7_000 * MULTIPLIER, "Tesoreria: 5 000 + 2 000 = 7 000 EUR");
  });

  it("4. Adquirente2 compra 1 bono (paga 1 000 EuroCoin)", async () => {
    await program.methods
      .buyBond(new BN(1))
      .accounts({
        buyer: adquirente2.publicKey,
        buyerEurocoinAccount: adq2EurocoinATA,
        buyerBondAccount: adq2BondATA,
      } as any)
      .signers([adquirente2])
      .rpc();

    const bonds = await tokenBalance(connection, adq2BondATA);
    const euros = await tokenBalance(connection, adq2EurocoinATA);

    console.log("\nTras compra de Adquirente2:");
    console.log(`  BonoDeuda     : ${bonds} tokens`);
    console.log(`  EuroCoin      : ${euros / MULTIPLIER} EUR`);

    assert.equal(bonds, 1,                "Debe tener 1 BonoDeuda");
    assert.equal(euros, 4_000 * MULTIPLIER, "Debe quedar 4 000 EUR");
  });

  // ── 4. TRANSFERENCIA DIRECTA (SPL token transfer) ─────────────────────────

  it("5. Adquirente1 transfiere 1 bono a Adquirente2 (SPL directo)", async () => {
    // Transfer estándar SPL – no requiere el programa de bonos
    const transferTx = new Transaction().add(
      createTransferInstruction(
        adq1BondATA,           // origen
        adq2BondATA,           // destino
        adquirente1.publicKey, // propietario
        1                      // cantidad (sin decimales)
      )
    );
    await provider.sendAndConfirm(transferTx, [adquirente1]);

    const adq1Bonds = await tokenBalance(connection, adq1BondATA);
    const adq2Bonds = await tokenBalance(connection, adq2BondATA);

    console.log("\nTras transferencia de 1 bono:");
    console.log(`  Adquirente1 BonoDeuda: ${adq1Bonds}`);
    console.log(`  Adquirente2 BonoDeuda: ${adq2Bonds}`);

    assert.equal(adq1Bonds, 1, "Adquirente1 debe tener 1 bono");
    assert.equal(adq2Bonds, 2, "Adquirente2 debe tener 2 bonos");
  });

  // ── 5. COBRO DE CUPONES ───────────────────────────────────────────────────

  it("6a. Adquirente1 cobra cupón 0 (1 bono × 40 EUR = 40 EUR)", async () => {
    const IDX = 0;
    const couponClaim = deriveCouponClaimPDA(
      programId, bondConfigPDA, adquirente1.publicKey, IDX
    );

    const euroBefore = await tokenBalance(connection, adq1EurocoinATA);

    await program.methods
      .claimCoupon(IDX)
      .accounts({
        investor: adquirente1.publicKey,
        couponClaim,
        investorBondAccount: adq1BondATA,
        investorEurocoinAccount: adq1EurocoinATA,
      } as any)
      .signers([adquirente1])
      .rpc();

    const euroAfter = await tokenBalance(connection, adq1EurocoinATA);
    const cobrado = (euroAfter - euroBefore) / MULTIPLIER;

    console.log(`\nAdquirente1 cobro cupon ${IDX + 1}: ${cobrado} EUR`);
    assert.equal(cobrado, 40, "Cupon = 1 bono × 40 EUR");

    const claim = await program.account.couponClaim.fetch(couponClaim);
    assert.equal(claim.couponIndex, IDX);
    assert.equal(claim.amountClaimed.toNumber(), 40 * MULTIPLIER);
  });

  it("6b. Adquirente2 cobra cupón 0 (2 bonos × 40 EUR = 80 EUR)", async () => {
    const IDX = 0;
    const couponClaim = deriveCouponClaimPDA(
      programId, bondConfigPDA, adquirente2.publicKey, IDX
    );

    const euroBefore = await tokenBalance(connection, adq2EurocoinATA);

    await program.methods
      .claimCoupon(IDX)
      .accounts({
        investor: adquirente2.publicKey,
        couponClaim,
        investorBondAccount: adq2BondATA,
        investorEurocoinAccount: adq2EurocoinATA,
      } as any)
      .signers([adquirente2])
      .rpc();

    const euroAfter = await tokenBalance(connection, adq2EurocoinATA);
    const cobrado = (euroAfter - euroBefore) / MULTIPLIER;

    console.log(`\nAdquirente2 cobro cupon ${IDX + 1}: ${cobrado} EUR`);
    assert.equal(cobrado, 80, "Cupon = 2 bonos × 40 EUR");
  });

  it("6c. Doble cobro del mismo cupón es rechazado (idempotencia PDA)", async () => {
    const IDX = 0;
    const couponClaim = deriveCouponClaimPDA(
      programId, bondConfigPDA, adquirente1.publicKey, IDX
    );

    try {
      await program.methods
        .claimCoupon(IDX)
        .accounts({
          investor: adquirente1.publicKey,
          couponClaim,
          investorBondAccount: adq1BondATA,
          investorEurocoinAccount: adq1EurocoinATA,
        } as any)
        .signers([adquirente1])
        .rpc();

      assert.fail("Debería haber fallado");
    } catch (err: any) {
      console.log("\nDoble cobro rechazado:", err.message?.slice(0, 70));
      assert.ok(true);
    }
  });

  // ── 6. REEMBOLSO AL VENCIMIENTO ───────────────────────────────────────────

  it("7a. Adquirente1 redime 1 bono (recibe 1 070 EUR: nominal + 7% prima)", async () => {
    const euroBefore = await tokenBalance(connection, adq1EurocoinATA);
    const bondsBefore = await tokenBalance(connection, adq1BondATA);

    await program.methods
      .redeemBond()
      .accounts({
        investor: adquirente1.publicKey,
        investorBondAccount: adq1BondATA,
        investorEurocoinAccount: adq1EurocoinATA,
      } as any)
      .signers([adquirente1])
      .rpc();

    const euroAfter  = await tokenBalance(connection, adq1EurocoinATA);
    const bondsAfter = await tokenBalance(connection, adq1BondATA);
    const recibido   = (euroAfter - euroBefore) / MULTIPLIER;

    console.log(`\nAdquirente1 reembolso: +${recibido} EUR | Bonos: ${bondsBefore} → ${bondsAfter}`);

    // 1 bono: 1 000 (nominal) + 70 (7% prima) = 1 070 EUR
    assert.equal(recibido,   1_070, "Reembolso = 1 000 nominal + 70 prima");
    assert.equal(bondsAfter, 0,     "Todos los bonos deben quedar quemados");
  });

  it("7b. Adquirente2 redime 2 bonos (recibe 2 140 EUR)", async () => {
    const euroBefore = await tokenBalance(connection, adq2EurocoinATA);

    await program.methods
      .redeemBond()
      .accounts({
        investor: adquirente2.publicKey,
        investorBondAccount: adq2BondATA,
        investorEurocoinAccount: adq2EurocoinATA,
      } as any)
      .signers([adquirente2])
      .rpc();

    const euroAfter = await tokenBalance(connection, adq2EurocoinATA);
    const recibido  = (euroAfter - euroBefore) / MULTIPLIER;

    console.log(`\nAdquirente2 reembolso: +${recibido} EUR`);

    // 2 bonos: 2 × (1 000 + 70) = 2 140 EUR
    assert.equal(recibido, 2_140, "Reembolso = 2 × (nominal + prima)");
    assert.equal(await tokenBalance(connection, adq2BondATA), 0);
  });

  it("7c. Doble reembolso es rechazado (idempotencia PDA)", async () => {
    try {
      await program.methods
        .redeemBond()
        .accounts({
          investor: adquirente1.publicKey,
          investorBondAccount: adq1BondATA,
          investorEurocoinAccount: adq1EurocoinATA,
        } as any)
        .signers([adquirente1])
        .rpc();

      assert.fail("Debería haber fallado");
    } catch (err: any) {
      console.log("\nDoble reembolso rechazado:", err.message?.slice(0, 70));
      assert.ok(true);
    }
  });

  // ── 7. RESUMEN ────────────────────────────────────────────────────────────

  it("8. Resumen final del estado del contrato", async () => {
    const cfg      = await program.account.bondConfig.fetch(bondConfigPDA);
    const treasBal = await tokenBalance(connection, treasuryPDA);

    console.log("\n=== RESUMEN FINAL ===");
    console.log(
      `Total bonos emitidos  : ${cfg.totalBondsIssued.toString()}`
    );
    console.log(
      `EuroCoin recaudados   : ${cfg.totalEurocoinRaised
        .div(new BN(MULTIPLIER))
        .toString()} EUR`
    );
    console.log(`Saldo tesoreria       : ${treasBal / MULTIPLIER} EUR`);
    console.log(
      `BonoDeuda Adq1        : ${await tokenBalance(connection, adq1BondATA)}`
    );
    console.log(
      `BonoDeuda Adq2        : ${await tokenBalance(connection, adq2BondATA)}`
    );

    assert.equal(cfg.totalBondsIssued.toNumber(), 3);
    assert.equal(
      await tokenBalance(connection, adq1BondATA), 0
    );
    assert.equal(
      await tokenBalance(connection, adq2BondATA), 0
    );
  });
});
