import { NextResponse } from "next/server";
import { PublicKey, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { getServerSession } from "@/lib/auth";
import { getConnection } from "@/lib/solana-server";

export async function POST() {
  const session = await getServerSession();
  if (!session?.publicKey) {
    return NextResponse.json(
      { success: false, error: "Wallet no desbloqueada" },
      { status: 401 }
    );
  }

  try {
    const connection = getConnection();
    const pubkey = new PublicKey(session.publicKey);

    const { blockhash, lastValidBlockHeight } =
      await connection.getLatestBlockhash();
    const sig = await connection.requestAirdrop(pubkey, 2 * LAMPORTS_PER_SOL);
    await connection.confirmTransaction(
      { signature: sig, blockhash, lastValidBlockHeight },
      "confirmed"
    );

    return NextResponse.json({ success: true, signature: sig, amount: "2 SOL" });
  } catch (err) {
    console.error("faucet/sol error:", err);
    return NextResponse.json(
      {
        success: false,
        error:
          "Error al solicitar airdrop (solo funciona en localnet/devnet). Detalle: " +
          String(err),
      },
      { status: 500 }
    );
  }
}
