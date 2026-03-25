import { NextRequest, NextResponse } from "next/server";
import { PublicKey, Transaction } from "@solana/web3.js";
import {
  getOrCreateAssociatedTokenAccount,
  createTransferInstruction,
  getAccount,
} from "@solana/spl-token";
import { connectDB } from "@/lib/mongodb";
import Bono from "@/models/Bono";
import Compra from "@/models/Compra";
import { getServerSession } from "@/lib/auth";
import {
  getConnection,
  keypairFromSessionKey,
  extractAnchorError,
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

  const { recipientPublicKey, quantity } = await req.json();
  if (!recipientPublicKey || !quantity || quantity < 1) {
    return NextResponse.json(
      { success: false, error: "Destinatario y cantidad requeridos" },
      { status: 400 }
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
    const senderPubkey = new PublicKey(session.publicKey!);
    const recipientPubkey = new PublicKey(recipientPublicKey);

    const senderBondATA = await getOrCreateAssociatedTokenAccount(
      connection,
      keypair,
      BOND_MINT_PDA,
      senderPubkey
    );

    // Validar saldo antes de transferir
    const senderAccount = await getAccount(connection, senderBondATA.address).catch(() => null);
    const senderBalance = senderAccount ? Number(senderAccount.amount) : 0;
    if (senderBalance < quantity) {
      return NextResponse.json(
        { success: false, error: `Saldo insuficiente: tienes ${senderBalance} bonos, intentas transferir ${quantity}` },
        { status: 400 }
      );
    }
    const recipientBondATA = await getOrCreateAssociatedTokenAccount(
      connection,
      keypair, // paga el fee de la nueva ATA
      BOND_MINT_PDA,
      recipientPubkey
    );

    const transferIx = createTransferInstruction(
      senderBondATA.address,
      recipientBondATA.address,
      senderPubkey,
      BigInt(quantity)
    );

    const tx = new Transaction().add(transferIx);
    const { blockhash } = await connection.getLatestBlockhash();
    tx.recentBlockhash = blockhash;
    tx.feePayer = senderPubkey;
    tx.sign(keypair);

    const sig = await connection.sendRawTransaction(tx.serialize());
    await connection.confirmTransaction(sig, "confirmed");

    // Registrar en MongoDB
    await Compra.create([
      {
        username: session.sub,
        walletPublicKey: session.publicKey,
        bonoId: bono._id,
        bondMintAddress: bono.bondMintAddress,
        quantity,
        pricePerBond: bono.nominalValue,
        txSignature: sig,
        type: "transfer_out",
        counterpartyPublicKey: recipientPublicKey,
      },
    ]);

    return NextResponse.json({ success: true, signature: sig });
  } catch (err) {
    console.error("transfer error:", err);
    return NextResponse.json({ success: false, error: extractAnchorError(err) }, { status: 500 });
  }
}
