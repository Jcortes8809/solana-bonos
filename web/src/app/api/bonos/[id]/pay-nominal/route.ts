/**
 * POST /api/bonos/[id]/pay-nominal
 * El bonista llama a redeem_bond on-chain para recuperar nominal + prima.
 */
import { NextRequest, NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getOrCreateAssociatedTokenAccount, getAccount } from "@solana/spl-token";
import { connectDB } from "@/lib/mongodb";
import Bono from "@/models/Bono";
import Compra from "@/models/Compra";
import { getServerSession } from "@/lib/auth";
import {
  getConnection,
  buildProgram,
  keypairFromSessionKey,
  extractAnchorError,
  EUROCOIN_MINT_PDA,
  BOND_MINT_PDA,
} from "@/lib/solana-server";

export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession();
  if (!session?.privateKey) {
    return NextResponse.json(
      { success: false, error: "Wallet no desbloqueada" },
      { status: 401 }
    );
  }

  await connectDB();
  const bono = await Bono.findById(params.id);
  if (!bono) {
    return NextResponse.json({ success: false, error: "Bono no encontrado" }, { status: 404 });
  }

  try {
    const connection = getConnection();
    const keypair = keypairFromSessionKey(session.privateKey);
    const investorPubkey = new PublicKey(session.publicKey!);

    const eurocoinATA = await getOrCreateAssociatedTokenAccount(
      connection,
      keypair,
      EUROCOIN_MINT_PDA,
      investorPubkey
    );
    const bondATA = await getOrCreateAssociatedTokenAccount(
      connection,
      keypair,
      BOND_MINT_PDA,
      investorPubkey
    );

    // Validar que el inversor tiene bonos antes de llamar on-chain
    const bondAccount = await getAccount(connection, bondATA.address).catch(() => null);
    const bondBalance = bondAccount ? Number(bondAccount.amount) : 0;
    if (bondBalance === 0) {
      return NextResponse.json(
        { success: false, error: "No tienes tokens BonoDeuda. Debes comprar bonos primero." },
        { status: 400 }
      );
    }

    const program = buildProgram(connection, keypair);
    const sig = await program.methods
      .redeemBond()
      .accounts({
        investor: investorPubkey,
        investorEurocoinAccount: eurocoinATA.address,
        investorBondAccount: bondATA.address,
      } as never)
      .signers([keypair])
      .rpc();

    // Registrar reembolso en MongoDB para mantener historial coherente
    await Compra.create({
      username: session.sub,
      walletPublicKey: session.publicKey,
      bonoId: bono._id,
      bondMintAddress: bono.bondMintAddress,
      quantity: bondBalance,   // todos los bonos que tenía
      pricePerBond: bono.nominalValue,
      txSignature: sig,
      type: "transfer_out",    // sale de su posición
    });

    return NextResponse.json({ success: true, signature: sig });
  } catch (err) {
    console.error("pay-nominal error:", err);
    return NextResponse.json(
      { success: false, error: extractAnchorError(err) },
      { status: 500 }
    );
  }
}
