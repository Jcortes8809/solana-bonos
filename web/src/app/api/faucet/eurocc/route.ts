import { NextRequest, NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getOrCreateAssociatedTokenAccount } from "@solana/spl-token";
import * as anchor from "@coral-xyz/anchor";
import { getServerSession } from "@/lib/auth";
import {
  getConnection,
  getAdminKeypair,
  buildProgram,
  EUROCOIN_MINT_PDA,
} from "@/lib/solana-server";

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session?.publicKey) {
    return NextResponse.json(
      { success: false, error: "Wallet no desbloqueada" },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const amountEur: number = Number(body.amount) || 5000;

  try {
    const connection = getConnection();
    const adminKeypair = getAdminKeypair();
    const recipientPubkey = new PublicKey(session.publicKey);

    // Crear ATA del receptor si no existe (admin paga el rent)
    const recipientATA = await getOrCreateAssociatedTokenAccount(
      connection,
      adminKeypair,
      EUROCOIN_MINT_PDA,
      recipientPubkey
    );

    const program = buildProgram(connection, adminKeypair);

    // amountEur * 1_000_000 — seguro como Number (max ~9 billion < MAX_SAFE_INTEGER)
    const amountBase = new anchor.BN(amountEur).muln(1_000_000);

    const sig = await program.methods
      .mintEurocoin(amountBase)
      .accounts({
        authority: adminKeypair.publicKey,
        recipientTokenAccount: recipientATA.address,
      } as never)
      .rpc(); // el admin es el wallet — no añadir como signer adicional

    return NextResponse.json({
      success: true,
      signature: sig,
      amount: `${amountEur} EUROCC`,
    });
  } catch (err) {
    console.error("faucet/eurocc error:", err);
    return NextResponse.json(
      { success: false, error: String(err) },
      { status: 500 }
    );
  }
}
