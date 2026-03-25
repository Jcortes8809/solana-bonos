import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { getServerSession } from "@/lib/auth";
import { getConnection, BOND_MINT_PDA, EUROCOIN_MINT_PDA } from "@/lib/solana-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession();
  if (!session?.publicKey) {
    return NextResponse.json({ success: false, error: "Wallet no desbloqueada" }, { status: 401 });
  }

  try {
    const connection = getConnection();
    const pubkey = new PublicKey(session.publicKey);
    const bondATA = getAssociatedTokenAddressSync(BOND_MINT_PDA, pubkey);
    const euroATA = getAssociatedTokenAddressSync(EUROCOIN_MINT_PDA, pubkey);

    const [bondBal, euroBal, solBal] = await Promise.all([
      connection.getTokenAccountBalance(bondATA).catch(() => null),
      connection.getTokenAccountBalance(euroATA).catch(() => null),
      connection.getBalance(pubkey),
    ]);

    return NextResponse.json({
      success: true,
      bonds: bondBal?.value.uiAmount ?? 0,
      eurocc: euroBal?.value.uiAmount ?? 0,
      sol: solBal / 1e9,
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: String(err) }, { status: 500 });
  }
}
