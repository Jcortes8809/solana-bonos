import { NextRequest, NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getOrCreateAssociatedTokenAccount, getAccount } from "@solana/spl-token";
import * as anchor from "@coral-xyz/anchor";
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
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession();
  if (!session?.privateKey) {
    return NextResponse.json(
      { success: false, error: "Wallet no desbloqueada" },
      { status: 401 }
    );
  }

  const { quantity } = await req.json();
  if (!quantity || quantity < 1) {
    return NextResponse.json({ success: false, error: "Cantidad inválida" }, { status: 400 });
  }

  await connectDB();
  const bono = await Bono.findById(params.id);
  if (!bono) {
    return NextResponse.json({ success: false, error: "Bono no encontrado" }, { status: 404 });
  }

  try {
    const connection = getConnection();
    const keypair = keypairFromSessionKey(session.privateKey);
    const buyerPubkey = new PublicKey(session.publicKey!);

    // Asegurar que existen las ATAs
    const eurocoinATA = await getOrCreateAssociatedTokenAccount(
      connection,
      keypair,
      EUROCOIN_MINT_PDA,
      buyerPubkey
    );
    const bondATA = await getOrCreateAssociatedTokenAccount(
      connection,
      keypair,
      BOND_MINT_PDA,
      buyerPubkey
    );

    // Validar saldo de EUROCC antes de llamar on-chain
    const eurocoinAccount = await getAccount(connection, eurocoinATA.address).catch(() => null);
    const eurocoinBalance = eurocoinAccount ? Number(eurocoinAccount.amount) / 1_000_000 : 0;
    const cost = quantity * bono.nominalValue;
    if (eurocoinBalance < cost) {
      return NextResponse.json(
        {
          success: false,
          error: `Fondos insuficientes: tienes ${eurocoinBalance.toLocaleString()} EUROCC, necesitas ${cost.toLocaleString()} EUROCC (${quantity} × ${bono.nominalValue.toLocaleString()})`,
        },
        { status: 400 }
      );
    }

    const program = buildProgram(connection, keypair);
    const sig = await program.methods
      .buyBond(new anchor.BN(quantity))
      .accounts({
        buyer: buyerPubkey,
        buyerEurocoinAccount: eurocoinATA.address,
        buyerBondAccount: bondATA.address,
      } as never)
      .signers([keypair])
      .rpc();

    // Guardar compra en MongoDB
    await Compra.create({
      username: session.sub,
      walletPublicKey: session.publicKey,
      bonoId: bono._id,
      bondMintAddress: bono.bondMintAddress,
      quantity,
      pricePerBond: bono.nominalValue,
      txSignature: sig,
      type: "buy",
    });

    // Actualizar totalSupply del bono
    await Bono.findByIdAndUpdate(params.id, { $inc: { totalSupply: quantity } });

    return NextResponse.json({ success: true, signature: sig });
  } catch (err) {
    console.error("buy bond error:", err);
    return NextResponse.json({ success: false, error: extractAnchorError(err) }, { status: 500 });
  }
}
