import { NextRequest, NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { getServerSession } from "@/lib/auth";
import { getConnection, BOND_MINT_PDA, EUROCOIN_MINT_PDA } from "@/lib/solana-server";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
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

    const bondATA = getAssociatedTokenAddressSync(BOND_MINT_PDA, pubkey);
    const euroATA = getAssociatedTokenAddressSync(EUROCOIN_MINT_PDA, pubkey);

    const [bondBalance, euroBalance, solBalance] = await Promise.all([
      connection.getTokenAccountBalance(bondATA).catch(() => ({ value: { uiAmount: 0 } })),
      connection.getTokenAccountBalance(euroATA).catch(() => ({ value: { uiAmount: 0 } })),
      connection.getBalance(pubkey),
    ]);

    return NextResponse.json({
      success: true,
      bonds: bondBalance.value.uiAmount ?? 0,
      eurocc: euroBalance.value.uiAmount ?? 0,
      sol: solBalance / 1e9,
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: String(err) }, { status: 500 });
  }
}
